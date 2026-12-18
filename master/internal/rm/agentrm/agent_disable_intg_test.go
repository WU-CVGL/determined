//go:build integration

package agentrm_test

import (
	"context"
	"fmt"
	"net"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/require"
	"gopkg.in/guregu/null.v3"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/determined-ai/determined/master/internal/db"
	"github.com/determined-ai/determined/master/pkg/aproto"
	"github.com/determined-ai/determined/master/pkg/device"
	"github.com/determined-ai/determined/master/pkg/model"
	"github.com/determined-ai/determined/master/pkg/ws"
	"github.com/determined-ai/determined/master/test/testutils/fixtures"
	"github.com/determined-ai/determined/proto/pkg/agentv1"
	"github.com/determined-ai/determined/proto/pkg/apiv1"
)

const disableTestReconnectWait = 2 * time.Second

// disableTestAgent plays an agent process over the master's agent websocket.
type disableTestAgent struct {
	t       *testing.T
	port    int
	id      string
	devices []device.Device
	socket  *ws.WebSocket[*aproto.AgentMessage, *aproto.MasterMessage]
}

// connect opens the agent's websocket, retrying while the master still holds the previous one, and
// sends AgentStarted.
func (a *disableTestAgent) connect(reconnect bool) {
	a.t.Helper()
	url := fmt.Sprintf("ws://localhost:%d/agents?id=%s&version=dev&reconnect=%t&hostname=test",
		a.port, a.id, reconnect)
	deadline := time.Now().Add(10 * time.Second)
	for {
		conn, resp, err := websocket.DefaultDialer.Dial(url, nil)
		if resp != nil && resp.Body != nil {
			_ = resp.Body.Close()
		}
		if err == nil {
			socket, err := ws.Wrap[*aproto.AgentMessage, *aproto.MasterMessage]("agent-"+a.id, conn)
			require.NoError(a.t, err)
			a.socket = socket
			break
		}
		require.True(a.t, time.Now().Before(deadline), "connecting agent %s: %s", a.id, err)
		time.Sleep(50 * time.Millisecond)
	}
	// Read what the master sends, as an agent does.
	go func(socket *ws.WebSocket[*aproto.AgentMessage, *aproto.MasterMessage]) {
		for range socket.Inbox {
		}
	}(a.socket)
	a.socket.Outbox <- &aproto.MasterMessage{AgentStarted: &aproto.AgentStarted{
		Version:          "dev",
		Devices:          a.devices,
		ResourcePoolName: "default",
	}}
}

// disconnect closes the agent's websocket gracefully, as an agent that stops does.
func (a *disableTestAgent) disconnect() {
	a.t.Helper()
	require.NoError(a.t, a.socket.Close())
	a.socket = nil
}

// adminCredentials logs in as the built-in admin, which has the default password unless the
// database was migrated before the master first started.
func adminCredentials(t *testing.T, cl apiv1.DeterminedClient) context.Context {
	t.Helper()
	var hash null.String
	require.NoError(t, db.Bun().QueryRow(
		`SELECT password_hash FROM users WHERE username = 'admin'`).Scan(&hash))
	req := &apiv1.LoginRequest{Username: "admin"}
	if hash.String != "" {
		req.Password = fixtures.DefaultUserPassword
	}
	resp, err := cl.Login(context.Background(), req)
	require.NoError(t, err)
	return metadata.AppendToOutgoingContext(
		context.Background(), "x-user-token", "Bearer "+resp.Token)
}

func freePort(t *testing.T) int {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port
}

// An administrator's disable, with or without drain, survives the agent disconnecting and
// registering again, whether it comes back within its pool's agent_reconnect_wait or after it.
// Only an enable, also of an agent that is not connected, enables it.
func TestAgentDisableSurvivesReregistration(t *testing.T) {
	c, err := fixtures.DefaultMasterConfig()
	require.NoError(t, err)
	c.Port = freePort(t)
	for _, rm := range c.ResourceManagers() {
		for i := range rm.ResourcePools {
			rm.ResourcePools[i].AgentReconnectWait = model.Duration(disableTestReconnectWait)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	_, _, cl, _, err := fixtures.RunMaster(ctx, c)
	require.NoError(t, err)
	creds := adminCredentials(t, cl)

	run := time.Now().Format("150405.000000")
	a := &disableTestAgent{t: t, port: c.Port, id: "disable-intg-" + run}
	for i := 0; i < 2; i++ {
		a.devices = append(a.devices, device.Device{
			ID: device.ID(i), Brand: "test", UUID: fmt.Sprintf("GPU-%s-%d", run, i), Type: device.CUDA,
		})
	}
	t.Cleanup(func() {
		_, _ = cl.EnableAgent(creds, &apiv1.EnableAgentRequest{AgentId: a.id})
	})

	getAgent := func() (*agentv1.Agent, error) {
		resp, err := cl.GetAgent(creds, &apiv1.GetAgentRequest{AgentId: a.id})
		if err != nil {
			return nil, err
		}
		return resp.Agent, nil
	}
	// awaitRegistered returns the agent once its slots are known.
	awaitRegistered := func() *agentv1.Agent {
		t.Helper()
		deadline := time.Now().Add(10 * time.Second)
		for {
			agent, err := getAgent()
			if err == nil && len(agent.Slots) == len(a.devices) {
				return agent
			}
			require.True(t, time.Now().Before(deadline), "agent did not register: %v", err)
			time.Sleep(50 * time.Millisecond)
		}
	}
	// awaitGone waits for the master to drop the agent at the end of its reconnect wait.
	awaitGone := func() {
		t.Helper()
		deadline := time.Now().Add(disableTestReconnectWait + 10*time.Second)
		for {
			_, err := getAgent()
			if status.Code(err) == codes.NotFound {
				return
			}
			require.True(t, time.Now().Before(deadline), "agent was not dropped: %v", err)
			time.Sleep(50 * time.Millisecond)
		}
	}
	requireState := func(agent *agentv1.Agent, enabled, draining bool) {
		t.Helper()
		require.Equal(t, enabled, agent.Enabled, "agent enabled")
		require.Equal(t, draining, agent.Draining, "agent draining")
		require.Len(t, agent.Slots, len(a.devices))
		for id, s := range agent.Slots {
			require.Equal(t, enabled, s.Enabled, "slot %s enabled", id)
			require.Equal(t, draining, s.Draining, "slot %s draining", id)
		}
	}
	// reregister makes the agent disconnect and register again after its reconnect wait.
	reregister := func() *agentv1.Agent {
		t.Helper()
		before, err := getAgent()
		require.NoError(t, err)
		a.disconnect()
		awaitGone()
		a.connect(false)
		agent := awaitRegistered()
		require.True(t, agent.RegisteredTime.AsTime().After(before.RegisteredTime.AsTime()),
			"the agent registered again")
		return agent
	}

	a.connect(false)
	requireState(awaitRegistered(), true, false)

	_, err = cl.DisableAgent(creds, &apiv1.DisableAgentRequest{AgentId: a.id, Drain: true})
	require.NoError(t, err)

	t.Log("past the reconnect wait: the agent registers again disabled and draining")
	requireState(reregister(), false, true)

	t.Log("within the reconnect wait: the agent is restored disabled and draining")
	before, err := getAgent()
	require.NoError(t, err)
	a.disconnect()
	a.connect(true)
	// Past the wait, an agent that had not reconnected would be gone.
	time.Sleep(disableTestReconnectWait + time.Second)
	agent, err := getAgent()
	require.NoError(t, err)
	require.Equal(t, before.RegisteredTime.AsTime(), agent.RegisteredTime.AsTime(),
		"the agent reconnected within the wait")
	requireState(agent, false, true)

	t.Log("a disable without drain survives too")
	_, err = cl.EnableAgent(creds, &apiv1.EnableAgentRequest{AgentId: a.id})
	require.NoError(t, err)
	_, err = cl.DisableAgent(creds, &apiv1.DisableAgentRequest{AgentId: a.id, Drain: false})
	require.NoError(t, err)
	requireState(reregister(), false, false)

	t.Log("an agent enabled while it is not connected registers enabled")
	a.disconnect()
	awaitGone()
	enabled, err := cl.EnableAgent(creds, &apiv1.EnableAgentRequest{AgentId: a.id})
	require.NoError(t, err)
	require.True(t, enabled.Agent.Enabled)
	_, err = cl.EnableAgent(creds, &apiv1.EnableAgentRequest{AgentId: a.id})
	require.Equal(t, codes.NotFound, status.Code(err), "nothing is left to enable")
	a.connect(false)
	requireState(awaitRegistered(), true, false)

	t.Log("an enabled agent stays enabled when it registers again")
	requireState(reregister(), true, false)

	// Leave no agent state for a later master to restore.
	a.disconnect()
	awaitGone()
}

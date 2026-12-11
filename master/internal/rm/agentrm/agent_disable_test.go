package agentrm

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/pkg/errors"
	"github.com/sirupsen/logrus"
	"github.com/stretchr/testify/require"

	"github.com/determined-ai/determined/master/internal/rm/tasklist"
	"github.com/determined-ai/determined/master/pkg/aproto"
	"github.com/determined-ai/determined/master/pkg/device"
	"github.com/determined-ai/determined/master/pkg/syncx/queue"
	"github.com/determined-ai/determined/proto/pkg/apiv1"
)

// memAgentDisables keeps disables in memory; err, when set, fails every call.
type memAgentDisables struct {
	mu  sync.Mutex
	m   map[aproto.ID]agentDisable
	err error
}

func newMemAgentDisables() *memAgentDisables {
	return &memAgentDisables{m: map[aproto.ID]agentDisable{}}
}

func (s *memAgentDisables) get(_ context.Context, id aproto.ID) (*agentDisable, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return nil, s.err
	}
	d, ok := s.m[id]
	if !ok {
		return nil, nil
	}
	return &d, nil
}

func (s *memAgentDisables) list(context.Context) (map[aproto.ID]agentDisable, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return nil, s.err
	}
	result := make(map[aproto.ID]agentDisable, len(s.m))
	for id, d := range s.m {
		result[id] = d
	}
	return result, nil
}

func (s *memAgentDisables) put(_ context.Context, id aproto.ID, draining bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return s.err
	}
	s.m[id] = agentDisable{AgentID: id, Draining: draining, DisabledAt: time.Now()}
	return nil
}

func (s *memAgentDisables) remove(_ context.Context, id aproto.ID) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return false, s.err
	}
	_, ok := s.m[id]
	delete(s.m, id)
	return ok, nil
}

func testDevices(n int) []device.Device {
	devices := make([]device.Device, 0, n)
	for i := 0; i < n; i++ {
		devices = append(devices, device.Device{
			ID: device.ID(i), Brand: "nvda", UUID: fmt.Sprintf("GPU-%d", i), Type: device.CUDA,
		})
	}
	return devices
}

// newStartedTestAgent returns a started agent with n slots, registered with the given disable, set
// up as agent.agentStarted does but without the database.
func newStartedTestAgent(
	t *testing.T, store agentDisables, disable *agentDisable, n int,
) *agent {
	t.Helper()
	id := aproto.ID("disable-test-agent")
	a := &agent{
		syslog:             logrus.WithField("id", id),
		id:                 id,
		agentUpdates:       queue.New[agentUpdatedEvent](),
		resourcePoolName:   "default",
		agentReconnectWait: time.Hour,
		started:            true,
		disables:           store,
	}
	a.agentState = newAgentState(id, 100)
	a.agentState.handler = a
	a.agentState.resourcePoolName = a.resourcePoolName
	if disable != nil {
		a.agentState.applyDisable(disable)
	}
	a.agentState.initSlots(testDevices(n))
	t.Cleanup(func() {
		a.mu.Lock()
		defer a.mu.Unlock()
		a.cancelReconnectTimers()
	})
	return a
}

// requireAgentState checks the agent's state and that every slot has it.
func requireAgentState(t *testing.T, a *agent, enabled, draining bool) {
	t.Helper()
	a.mu.Lock()
	summary := a.summarize()
	free := a.agentState.numEmptySlots()
	a.mu.Unlock()

	require.Equal(t, enabled, summary.Enabled, "agent enabled")
	require.Equal(t, draining, summary.Draining, "agent draining")
	require.NotEmpty(t, summary.Slots)
	for id, s := range summary.Slots {
		require.Equal(t, enabled, s.Enabled, "slot %s enabled", id)
		require.Equal(t, draining, s.Draining, "slot %s draining", id)
	}
	if enabled {
		require.Equal(t, len(summary.Slots), free)
	} else {
		require.Zero(t, free, "a disabled agent takes no work")
	}
}

func disconnect(a *agent) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.socketDisconnected()
}

func reconnect(a *agent) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.cancelReconnectTimers()
	a.recover()
}

func TestAgentDisableRecordedAndKeptOverReconnect(t *testing.T) {
	for _, drain := range []bool{true, false} {
		t.Run(fmt.Sprintf("drain=%t", drain), func(t *testing.T) {
			store := newMemAgentDisables()
			a := newStartedTestAgent(t, store, nil, 2)
			requireAgentState(t, a, true, false)

			_, err := a.DisableAgent(&apiv1.DisableAgentRequest{AgentId: string(a.id), Drain: drain})
			require.NoError(t, err)
			require.Equal(t, drain, store.m[a.id].Draining)
			requireAgentState(t, a, false, drain)

			// While the agent is away, it drains and cannot be enabled.
			disconnect(a)
			requireAgentState(t, a, false, true)
			_, err = a.EnableAgent(&apiv1.EnableAgentRequest{AgentId: string(a.id)})
			require.ErrorIs(t, err, errRecovering)
			require.Contains(t, store.m, a.id)

			// Back within the reconnect wait: as the administrator left it.
			reconnect(a)
			requireAgentState(t, a, false, drain)

			_, err = a.EnableAgent(&apiv1.EnableAgentRequest{AgentId: string(a.id)})
			require.NoError(t, err)
			require.NotContains(t, store.m, a.id)
			requireAgentState(t, a, true, false)

			disconnect(a)
			reconnect(a)
			requireAgentState(t, a, true, false)
		})
	}
}

func TestAgentDisableStoreFailureChangesNothing(t *testing.T) {
	store := newMemAgentDisables()
	a := newStartedTestAgent(t, store, nil, 2)

	store.err = errors.New("database is down")
	_, err := a.DisableAgent(&apiv1.DisableAgentRequest{AgentId: string(a.id), Drain: true})
	require.ErrorContains(t, err, "database is down")
	requireAgentState(t, a, true, false)

	store.err = nil
	_, err = a.DisableAgent(&apiv1.DisableAgentRequest{AgentId: string(a.id), Drain: true})
	require.NoError(t, err)

	store.err = errors.New("database is down")
	_, err = a.EnableAgent(&apiv1.EnableAgentRequest{AgentId: string(a.id)})
	require.ErrorContains(t, err, "database is down")
	requireAgentState(t, a, false, true)
}

// An agent registering again, after its reconnect wait or a restart, starts from its disable.
func TestAgentRegistersWithItsDisable(t *testing.T) {
	for _, drain := range []bool{true, false} {
		t.Run(fmt.Sprintf("drain=%t", drain), func(t *testing.T) {
			store := newMemAgentDisables()
			d := &agentDisable{AgentID: "disable-test-agent", Draining: drain}

			// Before its AgentStarted, the agent shows its disable.
			pending := &agent{id: d.AgentID, registrationDisable: d}
			summary := pending.summarize()
			require.False(t, summary.Enabled)
			require.Equal(t, drain, summary.Draining)

			a := newStartedTestAgent(t, store, d, 3)
			requireAgentState(t, a, false, drain)

			// Enabling a registered agent enables all its slots.
			_, err := a.EnableAgent(&apiv1.EnableAgentRequest{AgentId: string(a.id)})
			require.NoError(t, err)
			requireAgentState(t, a, true, false)
		})
	}
}

func TestApplyDisable(t *testing.T) {
	s := newAgentState("a", 0)
	s.applyDisable(&agentDisable{Draining: true})
	require.False(t, s.enabled)
	require.True(t, s.draining)
	s.applyDisable(&agentDisable{Draining: false})
	require.False(t, s.enabled)
	require.False(t, s.draining)
	s.applyDisable(nil)
	require.True(t, s.enabled)
	require.False(t, s.draining)
}

// A slot restored from a disabled agent's snapshot can be enabled again with the agent.
func TestRestoredDisabledAgentCanBeEnabled(t *testing.T) {
	devices := testDevices(2)
	snapshot := agentSnapshot{
		AgentID:          "restored",
		UUID:             "6f1c1a0e-5b7e-4bfc-9a35-4c6f3b7c1d2e",
		ResourcePoolName: "default",
		UserEnabled:      false,
		UserDraining:     true,
	}
	for _, d := range devices {
		snapshot.Slots = append(snapshot.Slots, slotData{Device: d, UserEnabled: false})
	}
	state, err := newAgentStateFromSnapshot(snapshot)
	require.NoError(t, err)
	state.handler = &agent{}

	state.enable()
	state.patchAllSlotsState(patchAllSlotsState{enabled: &state.enabled, drain: &state.draining})
	for _, s := range state.getSlotsSummary("/") {
		require.True(t, s.Enabled)
		require.False(t, s.Draining)
	}
	require.Equal(t, 2, state.numEmptySlots())
}

func TestEnableAgentThatIsNotConnected(t *testing.T) {
	store := newMemAgentDisables()
	svc := &agents{
		syslog:   logrus.WithField("component", "agents"),
		agents:   tasklist.NewRegistry[aproto.ID, *agent](),
		disables: store,
	}
	require.NoError(t, store.put(context.Background(), "gone", true))

	resp, err := svc.enable(&apiv1.EnableAgentRequest{AgentId: "gone"})
	require.NoError(t, err)
	require.True(t, resp.Agent.Enabled)
	require.NotContains(t, store.m, aproto.ID("gone"))

	_, err = svc.enable(&apiv1.EnableAgentRequest{AgentId: "gone"})
	require.ErrorContains(t, err, "not found")

	store.err = errors.New("database is down")
	_, err = svc.enable(&apiv1.EnableAgentRequest{AgentId: "gone"})
	require.ErrorContains(t, err, "database is down")
}

//go:build integration

package agentrm

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/determined-ai/determined/master/internal/config"
	"github.com/determined-ai/determined/master/pkg/aproto"
	"github.com/determined-ai/determined/master/pkg/device"
	"github.com/determined-ai/determined/master/pkg/model"
)

// A master restart restores each agent disabled as the administrator left it, whatever its
// snapshot says: the snapshot is written on agent and container events, not on enable or disable.
func TestRestoredAgentKeepsItsDisable(t *testing.T) {
	ctx := context.Background()
	store := dbAgentDisables{}
	run := time.Now().Format("150405.000000")
	pool := config.ResourcePoolConfig{
		PoolName:                 "disable-restore-" + run,
		MaxAuxContainersPerAgent: 100,
		AgentReconnectWait:       model.Duration(time.Hour),
	}

	type want struct{ enabled, draining bool }
	cases := []struct {
		name             string
		snapshotEnabled  bool
		snapshotDraining bool
		disable          *agentDisable
		want             want
	}{
		{"disabled after the last snapshot", true, false, &agentDisable{Draining: true}, want{false, true}},
		{"disabled without drain", true, false, &agentDisable{Draining: false}, want{false, false}},
		{"enabled after the last snapshot", false, true, nil, want{true, false}},
		{"never disabled", true, false, nil, want{true, false}},
	}
	ids := make([]aproto.ID, len(cases))
	for i, tc := range cases {
		id := aproto.ID(fmt.Sprintf("disable-restore-%s-%d", run, i))
		ids[i] = id
		state := newAgentState(id, 100)
		state.handler = &agent{}
		state.resourcePoolName = pool.PoolName
		state.enabled = tc.snapshotEnabled
		state.draining = tc.snapshotDraining
		state.initSlots([]device.Device{
			{ID: 0, Brand: "test", UUID: fmt.Sprintf("GPU-%s-0", id), Type: device.CUDA},
			{ID: 1, Brand: "test", UUID: fmt.Sprintf("GPU-%s-1", id), Type: device.CUDA},
		})
		require.NoError(t, state.persist())
		if tc.disable != nil {
			require.NoError(t, store.put(ctx, id, tc.disable.Draining))
		}
	}
	t.Cleanup(func() {
		for _, id := range ids {
			_, _ = store.remove(ctx, id)
		}
		_ = clearAgentStates(ids)
	})

	registry, err := newPoolRegistry([]config.ResourcePoolConfig{pool})
	require.NoError(t, err)
	svc, _ := newAgentService(registry, restoreTestAgentOptions(), true)

	for i, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			a, ok := svc.get(ids[i])
			require.True(t, ok, "agent restored")
			a.mu.Lock()
			defer a.mu.Unlock()
			defer a.stop(nil)

			// Awaiting its reconnect, the agent takes no work; on reconnect it returns to the
			// administrator's state, its slots too.
			require.True(t, a.awaitingReconnect)
			require.Equal(t, tc.want.enabled, a.preDisconnectEnabled, "enabled after reconnect")
			require.Equal(t, tc.want.draining, a.preDisconnectDraining, "draining after reconnect")

			a.recover()
			summary := a.summarize()
			require.Equal(t, tc.want.enabled, summary.Enabled)
			require.Equal(t, tc.want.draining, summary.Draining)
			require.Len(t, summary.Slots, 2)
			for id, s := range summary.Slots {
				require.Equal(t, tc.want.enabled, s.Enabled, "slot %s enabled", id)
				require.Equal(t, tc.want.draining, s.Draining, "slot %s draining", id)
			}
			if tc.want.enabled {
				require.Equal(t, 2, a.agentState.numEmptySlots())
			} else {
				require.Zero(t, a.agentState.numEmptySlots())
			}
		})
	}
}

// The disable table round-trips, and a disable replaces an earlier one.
func TestDBAgentDisables(t *testing.T) {
	ctx := context.Background()
	store := dbAgentDisables{}
	id := aproto.ID("disable-db-" + time.Now().Format("150405.000000"))
	t.Cleanup(func() { _, _ = store.remove(ctx, id) })

	d, err := store.get(ctx, id)
	require.NoError(t, err)
	require.Nil(t, d)

	require.NoError(t, store.put(ctx, id, true))
	require.NoError(t, store.put(ctx, id, false))
	d, err = store.get(ctx, id)
	require.NoError(t, err)
	require.NotNil(t, d)
	require.False(t, d.Draining)
	require.False(t, d.DisabledAt.IsZero())

	all, err := store.list(ctx)
	require.NoError(t, err)
	require.Contains(t, all, id)

	removed, err := store.remove(ctx, id)
	require.NoError(t, err)
	require.True(t, removed)
	removed, err = store.remove(ctx, id)
	require.NoError(t, err)
	require.False(t, removed)
}

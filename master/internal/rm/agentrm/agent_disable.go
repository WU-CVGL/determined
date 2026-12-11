package agentrm

import (
	"context"
	"database/sql"
	"time"

	"github.com/pkg/errors"
	"github.com/uptrace/bun"

	"github.com/determined-ai/determined/master/internal/db"
	"github.com/determined-ai/determined/master/pkg/aproto"
)

// agentDisable is an administrator's disable of an agent, kept by agent ID. It outlasts the agent's
// connection and the master: an agent registers disabled while its record exists, whether it
// reconnects within its pool's agent_reconnect_wait, registers again after it, or is restored
// after a master restart. Only an enable deletes the record, also for an agent that is not
// connected. An agent that never comes back keeps its one record, which affects only its ID.
type agentDisable struct {
	bun.BaseModel `bun:"table:resourcemanagers_agent_disabled"`

	AgentID    aproto.ID `bun:"agent_id,pk"`
	Draining   bool      `bun:"draining,notnull"`
	DisabledAt time.Time `bun:"disabled_at,nullzero,notnull,default:current_timestamp"`
}

// agentDisables stores administrators' disables of agents.
type agentDisables interface {
	// get returns the agent's disable, or nil if it is enabled.
	get(ctx context.Context, id aproto.ID) (*agentDisable, error)
	// list returns all disables by agent ID.
	list(ctx context.Context) (map[aproto.ID]agentDisable, error)
	// put records a disable of the agent, replacing an earlier one.
	put(ctx context.Context, id aproto.ID, draining bool) error
	// remove deletes the agent's disable and reports whether there was one.
	remove(ctx context.Context, id aproto.ID) (bool, error)
}

// dbAgentDisables keeps the disables in the database.
type dbAgentDisables struct{}

func (dbAgentDisables) get(ctx context.Context, id aproto.ID) (*agentDisable, error) {
	var d agentDisable
	err := db.Bun().NewSelect().Model(&d).Where("agent_id = ?", id).Scan(ctx)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return nil, nil
	case err != nil:
		return nil, errors.Wrapf(err, "reading the disable of agent %s", id)
	}
	return &d, nil
}

func (dbAgentDisables) list(ctx context.Context) (map[aproto.ID]agentDisable, error) {
	var ds []agentDisable
	if err := db.Bun().NewSelect().Model(&ds).Scan(ctx); err != nil {
		return nil, errors.Wrap(err, "reading the disables of agents")
	}
	result := make(map[aproto.ID]agentDisable, len(ds))
	for _, d := range ds {
		result[d.AgentID] = d
	}
	return result, nil
}

func (dbAgentDisables) put(ctx context.Context, id aproto.ID, draining bool) error {
	d := agentDisable{AgentID: id, Draining: draining, DisabledAt: time.Now()}
	_, err := db.Bun().NewInsert().Model(&d).
		On("CONFLICT (agent_id) DO UPDATE").
		Set("draining = EXCLUDED.draining, disabled_at = EXCLUDED.disabled_at").
		Exec(ctx)
	return errors.Wrapf(err, "recording the disable of agent %s", id)
}

func (dbAgentDisables) remove(ctx context.Context, id aproto.ID) (bool, error) {
	res, err := db.Bun().NewDelete().Model((*agentDisable)(nil)).
		Where("agent_id = ?", id).
		Exec(ctx)
	if err != nil {
		return false, errors.Wrapf(err, "deleting the disable of agent %s", id)
	}
	n, err := res.RowsAffected()
	if err != nil {
		return false, errors.Wrapf(err, "deleting the disable of agent %s", id)
	}
	return n > 0, nil
}

// applyDisable sets the agent-level state from the agent's disable record: disabled, and draining
// as the administrator chose, with a record, enabled without one. It does not touch the slots.
func (a *agentState) applyDisable(d *agentDisable) {
	if d == nil {
		a.enabled = true
		a.draining = false
		return
	}
	a.enabled = false
	a.draining = d.Draining
}

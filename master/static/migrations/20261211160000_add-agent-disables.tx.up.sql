-- An administrator's disable of an agent, by agent ID. It outlasts the agent's connection and the
-- master: the agent registers disabled until an administrator enables it, which deletes the row.
CREATE TABLE resourcemanagers_agent_disabled (
    agent_id    TEXT PRIMARY KEY,
    draining    BOOLEAN NOT NULL,
    disabled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The agents that a restart of an earlier master would restore disabled, from their snapshots.
INSERT INTO resourcemanagers_agent_disabled (agent_id, draining)
SELECT agent_id, COALESCE(user_draining, FALSE)
FROM resourcemanagers_agent_agentstate
WHERE user_enabled IS FALSE;

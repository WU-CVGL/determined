-- Seed only the cluster policy from Logs. Existing jobs keep a NULL Resources audience.
ALTER TABLE job_privacy_policy DROP CONSTRAINT job_privacy_policy_kind_check,
    ADD CONSTRAINT job_privacy_policy_kind_check CHECK (kind IN ('title', 'logs', 'config', 'resources'));

INSERT INTO job_privacy_policy (kind, sharing_allowed, new_job_audience)
SELECT 'resources', sharing_allowed, new_job_audience
FROM job_privacy_policy WHERE kind = 'logs';

ALTER TABLE user_job_privacy
    ADD COLUMN share_resources BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN new_job_resources_audience TEXT[] CHECK (new_job_resources_audience <@ ARRAY['authenticated']);

ALTER TABLE jobs ADD COLUMN resources_audience TEXT[] CHECK (resources_audience <@ ARRAY['authenticated']);

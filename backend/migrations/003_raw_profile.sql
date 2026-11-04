CREATE TABLE raw.ig_profile_snapshots (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON raw.ig_profile_snapshots (user_id, fetched_at DESC);
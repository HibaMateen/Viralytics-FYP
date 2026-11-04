CREATE TABLE staging.profiles (
  id bigserial PRIMARY KEY,
  snapshot_id bigint NOT NULL UNIQUE REFERENCES raw.ig_profile_snapshots(id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  ig_user_id text NOT NULL,
  username text NOT NULL,
  display_name text,
  account_type text,
  profile_picture_url text,
  followers_count integer,
  follows_count integer,
  media_count integer,
  snapshot_at timestamptz NOT NULL
);

CREATE INDEX ON staging.profiles (user_id, snapshot_at DESC);
CREATE TABLE raw.ig_media_insights (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  ig_media_id text NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON raw.ig_media_insights (user_id, ig_media_id, fetched_at DESC);

ALTER TABLE staging.posts
  ADD COLUMN media_url text,
  ADD COLUMN reach int,
  ADD COLUMN saved int,
  ADD COLUMN shares int,
  ADD COLUMN likes int,
  ADD COLUMN total_interactions int,
  ADD COLUMN views int;

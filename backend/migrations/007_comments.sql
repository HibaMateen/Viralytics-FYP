CREATE TABLE raw.ig_comments (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  ig_media_id text NOT NULL,
  ig_comment_id text NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON raw.ig_comments (user_id, ig_media_id, fetched_at DESC);

CREATE TABLE staging.comments (
  user_id bigint NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  ig_comment_id text NOT NULL,
  ig_media_id text NOT NULL,
  username text,
  text text,
  like_count int,
  posted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ig_comment_id)
);

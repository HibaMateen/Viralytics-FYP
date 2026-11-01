CREATE TABLE app.users (
  id bigserial PRIMARY KEY,
  ig_user_id text NOT NULL UNIQUE,
  username text NOT NULL,
  account_type text,
  access_token_enc text NOT NULL,
  token_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
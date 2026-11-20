create table raw.ig_media_snapshots (
  id          bigserial primary key,
  user_id     bigint not null references app.users(id),
  ig_media_id text not null,
  payload     jsonb not null,
  fetched_at  timestamptz not null default now()
);
create index on raw.ig_media_snapshots (user_id, ig_media_id, fetched_at desc);

create table staging.posts (
  user_id        bigint not null references app.users(id),
  ig_media_id    text not null,
  caption        text,
  media_type     text,
  product_type   text,
  permalink      text,
  thumbnail_url  text,
  posted_at      timestamptz,
  like_count     int,
  comments_count int,
  updated_at     timestamptz not null default now(),
  primary key (user_id, ig_media_id)
);
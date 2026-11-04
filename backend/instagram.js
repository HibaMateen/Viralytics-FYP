import pool from './db.js';
import { decrypt } from './crypto.js';

const FIELDS = 'user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count';

export async function fetchProfileToRaw(userId) {
  const u = await pool.query('SELECT access_token_enc FROM app.users WHERE id = $1', [userId]);
  if (!u.rowCount) throw new Error('user not found');
  const token = decrypt(u.rows[0].access_token_enc);

  const url = new URL('https://graph.instagram.com/me');
  url.search = new URLSearchParams({ fields: FIELDS, access_token: token });
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error('profile fetch failed: ' + JSON.stringify(json));

  const ins = await pool.query(
    `INSERT INTO raw.ig_profile_snapshots (user_id, payload)
     VALUES ($1, $2) RETURNING id, fetched_at`,
    [userId, json]
  );
  return ins.rows[0];
}
export async function stagePending() {
  const r = await pool.query(`
    INSERT INTO staging.profiles
      (snapshot_id, user_id, ig_user_id, username, display_name, account_type,
       profile_picture_url, followers_count, follows_count, media_count, snapshot_at)
    SELECT
      s.id,
      s.user_id,
      COALESCE(s.payload->>'user_id', s.payload->>'id'),
      btrim(s.payload->>'username'),
      NULLIF(btrim(s.payload->>'name'), ''),
      s.payload->>'account_type',
      s.payload->>'profile_picture_url',
      (s.payload->>'followers_count')::int,
      (s.payload->>'follows_count')::int,
      (s.payload->>'media_count')::int,
      s.fetched_at
    FROM raw.ig_profile_snapshots s
    WHERE s.payload->>'username' IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM staging.profiles p WHERE p.snapshot_id = s.id)
    RETURNING snapshot_id`);
  return r.rowCount;
}
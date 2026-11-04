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
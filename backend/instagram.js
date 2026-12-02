import pool from './db.js';
import { encrypt, decrypt } from './crypto.js';

const PROFILE_FIELDS =
  'user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count';
const MEDIA_FIELDS =
  'id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp,like_count,comments_count';

async function refreshToken(userId, currentToken) {
  const url = new URL('https://graph.instagram.com/refresh_access_token');
  url.search = new URLSearchParams({
    grant_type: 'ig_refresh_token',
    access_token: currentToken,
  });
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error('token refresh failed: ' + JSON.stringify(json));

  await pool.query(
    `UPDATE app.users
     SET access_token_enc = $2,
         token_expires_at = now() + make_interval(secs => $3),
         updated_at = now()
     WHERE id = $1`,
    [userId, encrypt(json.access_token), json.expires_in]
  );
  return json.access_token;
}

export async function getToken(userId) {
  const u = await pool.query(
    `SELECT access_token_enc,
            token_expires_at < now() AS expired,
            token_expires_at < now() + interval '30 days' AS due,
            updated_at < now() - interval '1 day' AS old_enough
     FROM app.users WHERE id = $1`,
    [userId]
  );
  if (!u.rowCount) throw new Error('user not found');
  const row = u.rows[0];
  if (row.expired) throw new Error('token expired, login again');

  const token = decrypt(row.access_token_enc);
  if (row.due && row.old_enough) {
    try {
      return await refreshToken(userId, token);
    } catch (e) {
      console.error(e.message); // refresh fail ho to purana token chalao, wo abhi valid hai
    }
  }
  return token;
}

// ---------- Profile ----------
export async function fetchProfileToRaw(userId) {
  const token = await getToken(userId);

  const url = new URL('https://graph.instagram.com/me');
  url.search = new URLSearchParams({ fields: PROFILE_FIELDS, access_token: token });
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

export async function stagePending(userId = null) {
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
    WHERE ($1::bigint IS NULL OR s.user_id = $1)
      AND s.payload->>'username' IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM staging.profiles p WHERE p.snapshot_id = s.id)
    RETURNING snapshot_id`, [userId]);
  return r.rowCount;
}

// ---------- Media / Posts ----------
export async function fetchMediaToRaw(userId, maxPages = 5) {
  const token = await getToken(userId);

  const first = new URL('https://graph.instagram.com/me/media');
  first.search = new URLSearchParams({ fields: MEDIA_FIELDS, limit: '50', access_token: token });

  let url = first.toString();
  const items = [];
  for (let i = 0; i < maxPages && url; i++) {
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok) throw new Error('media fetch failed: ' + JSON.stringify(json));
    items.push(...json.data);
    url = json.paging?.next ?? null;
  }
  if (!items.length) return { fetched_at: null, count: 0 };

  // JSON.stringify zaroori hai, warna pg array ko postgres array samajhta hai
  const ins = await pool.query(
    `INSERT INTO raw.ig_media_snapshots (user_id, ig_media_id, payload)
     SELECT $1, m->>'id', m FROM jsonb_array_elements($2::jsonb) m
     RETURNING fetched_at::text AS fetched_at`,
    [userId, JSON.stringify(items)]
  );
  return { fetched_at: ins.rows[0].fetched_at, count: ins.rowCount };
}
export async function stagePosts(userId, fetchedAt) {
  const r = await pool.query(
    `INSERT INTO staging.posts
       (user_id, ig_media_id, caption, media_type, product_type, media_url,
        permalink, thumbnail_url, posted_at, like_count, comments_count, updated_at)
     SELECT s.user_id, s.ig_media_id,
            s.payload->>'caption',
            s.payload->>'media_type',
            s.payload->>'media_product_type',
            s.payload->>'media_url',
            s.payload->>'permalink',
            s.payload->>'thumbnail_url',
            (s.payload->>'timestamp')::timestamptz,
            (s.payload->>'like_count')::int,
            (s.payload->>'comments_count')::int,
            now()
     FROM raw.ig_media_snapshots s
     WHERE s.user_id = $1 AND s.fetched_at = $2::timestamptz
     ON CONFLICT (user_id, ig_media_id) DO UPDATE SET
       caption = EXCLUDED.caption,
       media_url = EXCLUDED.media_url,
       like_count = EXCLUDED.like_count,
       comments_count = EXCLUDED.comments_count,
       thumbnail_url = EXCLUDED.thumbnail_url,
       updated_at = now()`,
    [userId, fetchedAt]
  );
  return r.rowCount;
}

// ---------- Media Insights ----------
export async function fetchInsightsToRaw(userId) {
  const token = await getToken(userId);
  const posts = await pool.query(
    'SELECT ig_media_id, media_type FROM staging.posts WHERE user_id = $1', [userId]);
  let ok = 0, failed = 0;
  for (const p of posts.rows) {
    let metric = 'reach,saved,shares,total_interactions';
    if (p.media_type === 'VIDEO') metric += ',views';
    const url = new URL(`https://graph.instagram.com/${p.ig_media_id}/insights`);
    url.search = new URLSearchParams({ metric, access_token: token });
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok) { failed++; console.error('insights failed', p.ig_media_id, JSON.stringify(json)); continue; }
    await pool.query(
      'INSERT INTO raw.ig_media_insights (user_id, ig_media_id, payload) VALUES ($1,$2,$3)',
      [userId, p.ig_media_id, json]);
    ok++;
  }
  return { ok, failed };
}

export async function stageInsights(userId) {
  const rows = await pool.query(
    `SELECT DISTINCT ON (ig_media_id) ig_media_id, payload
     FROM raw.ig_media_insights WHERE user_id = $1
     ORDER BY ig_media_id, fetched_at DESC`, [userId]);
  for (const r of rows.rows) {
    const m = {};
    for (const d of r.payload.data ?? []) m[d.name] = d.values?.[0]?.value ?? null;
    await pool.query(
      `UPDATE staging.posts SET reach=$3, saved=$4, shares=$5, total_interactions=$6, views=$7
       WHERE user_id=$1 AND ig_media_id=$2`,
      [userId, r.ig_media_id, m.reach ?? null, m.saved ?? null, m.shares ?? null,
       m.total_interactions ?? null, m.views ?? null]);
  }
  return rows.rowCount;
}
// ---------- Comments ----------
export async function fetchCommentsToRaw(userId) {
  const token = await getToken(userId);
  const posts = await pool.query(
    'SELECT ig_media_id FROM staging.posts WHERE user_id = $1 AND comments_count > 0', [userId]);
  let ok = 0, failed = 0;
  for (const p of posts.rows) {
    const first = new URL(`https://graph.instagram.com/${p.ig_media_id}/comments`);
    first.search = new URLSearchParams({
      fields: 'id,text,username,timestamp,like_count', limit: '100', access_token: token });
    let url = first.toString();
    for (let i = 0; i < 3 && url; i++) {
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) { failed++; console.error('comments failed', p.ig_media_id, JSON.stringify(json)); url = null; break; }
      for (const c of json.data ?? []) {
        await pool.query(
          `INSERT INTO raw.ig_comments (user_id, ig_media_id, ig_comment_id, payload) VALUES ($1,$2,$3,$4)`,
          [userId, p.ig_media_id, c.id, JSON.stringify(c)]);
        ok++;
      }
      url = json.paging?.next ?? null;
    }
  }
  return { ok, failed, postsChecked: posts.rows.length };
}

export async function stageComments(userId) {
  const r = await pool.query(
    `INSERT INTO staging.comments (user_id, ig_comment_id, ig_media_id, username, text, like_count, posted_at, updated_at)
     SELECT DISTINCT ON (ig_comment_id) user_id, ig_comment_id, ig_media_id,
            payload->>'username', payload->>'text',
            (payload->>'like_count')::int, (payload->>'timestamp')::timestamptz, now()
     FROM raw.ig_comments WHERE user_id = $1
     ORDER BY ig_comment_id, fetched_at DESC
     ON CONFLICT (user_id, ig_comment_id) DO UPDATE SET
       text = EXCLUDED.text, like_count = EXCLUDED.like_count, updated_at = now()`,
    [userId]);
  return r.rowCount;
}

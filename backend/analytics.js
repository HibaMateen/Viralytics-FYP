import pool from './db.js';

const ENG = `(COALESCE(like_count,0) + COALESCE(comments_count,0) + COALESCE(saved,0) + COALESCE(shares,0))`;

async function latestFollowers(userId) {
  const r = await pool.query(
    `SELECT followers_count FROM staging.profiles WHERE user_id = $1
     ORDER BY snapshot_at DESC, id DESC LIMIT 1`, [userId]);
  return r.rows[0]?.followers_count ?? 0;
}
export async function overview(userId) {
  const followers = await latestFollowers(userId);
  const r = await pool.query(
    `SELECT count(*)::int AS posts,
            count(reach)::int AS posts_with_reach,
            COALESCE(round(avg(reach))::int, 0) AS avg_reach,
            COALESCE(round(avg(${ENG}), 2), 0) AS avg_engagement,
            COALESCE(sum(reach), 0)::int AS total_reach,
            COALESCE(sum(saved), 0)::int AS total_saves,
            COALESCE(sum(shares), 0)::int AS total_shares
     FROM staging.posts WHERE user_id = $1`, [userId]);
  const o = r.rows[0];
  o.followers = followers;
  o.ef_ratio = followers > 0 ? Number((o.avg_engagement / followers * 100).toFixed(2)) : 0;
  o.err = o.avg_reach > 0 ? Number((o.avg_engagement / o.avg_reach * 100).toFixed(2)) : 0;
  return o;
}

export async function formats(userId) {
  const followers = await latestFollowers(userId);
  const r = await pool.query(
    `SELECT COALESCE(NULLIF(product_type,''), media_type) AS format,
            count(*)::int AS posts,
            round(avg(reach))::int AS avg_reach,
            COALESCE(round(avg(${ENG}), 2), 0) AS avg_engagement,
            COALESCE(round(avg(saved), 2), 0) AS avg_saves,
            COALESCE(round(avg(shares), 2), 0) AS avg_shares
     FROM staging.posts WHERE user_id = $1
     GROUP BY 1 ORDER BY avg_engagement DESC`, [userId]);
  for (const f of r.rows)
    f.ef_ratio = followers > 0 ? Number((f.avg_engagement / followers * 100).toFixed(2)) : 0;
  return r.rows;
}

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

export async function bestTime(userId) {
  const r = await pool.query(
    `SELECT extract(dow  FROM posted_at AT TIME ZONE 'Asia/Karachi')::int AS dow,
            extract(hour FROM posted_at AT TIME ZONE 'Asia/Karachi')::int AS hour,
            count(*)::int AS posts,
            round(avg(${ENG}), 2) AS avg_engagement,
            round(avg(reach))::int AS avg_reach
     FROM staging.posts WHERE user_id = $1 AND posted_at IS NOT NULL
     GROUP BY 1, 2 ORDER BY (count(*) >= 2) DESC, avg_engagement DESC`, [userId]);
  return r.rows.map(x => ({ ...x, day: DAYS[x.dow] }));
}

export async function trends(userId) {
  const f = await pool.query(
    `SELECT snapshot_at::date AS date, max(followers_count)::int AS followers
     FROM staging.profiles WHERE user_id = $1 GROUP BY 1 ORDER BY 1`, [userId]);
  const w = await pool.query(
    `SELECT date_trunc('week', posted_at)::date AS week,
            count(*)::int AS posts,
            sum(${ENG})::int AS engagement,
            COALESCE(sum(reach), 0)::int AS reach
     FROM staging.posts WHERE user_id = $1 AND posted_at IS NOT NULL
     GROUP BY 1 ORDER BY 1`, [userId]);
  return { followers: f.rows, weekly: w.rows };
}

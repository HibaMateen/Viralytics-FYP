import { Router } from 'express';
import pool from './db.js';
import { fetchProfileToRaw, stagePending, fetchMediaToRaw, stagePosts, fetchInsightsToRaw, stageInsights,fetchCommentsToRaw, stageComments} from './instagram.js';
import {overview, formats, bestTime, trends } from './analytics.js';
import { publishReel } from './publish.js';
const r = Router();

// DEV ONLY: no sessions yet, act as the first user in app.users
r.use(async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'login required' });
    }
    const devId = process.env.DEV_USER_ID;
    const u = devId
    ? await pool.query('SELECT id FROM app.users WHERE id = $1', [devId])
    : await pool.query('SELECT id FROM app.users ORDER BY id LIMIT 1');
    if (!u.rowCount) return res.status(401).json({ error: 'no user, login first' });
    req.userId = u.rows[0].id;
    next();
  } catch (e) {
    next(e);
  }
});

r.post('/sync', async (req, res) => {
  try {
    const snapshot = await fetchProfileToRaw(req.userId);
    const staged = await stagePending();
    res.json({ ok: true, snapshot, staged });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});
r.get('/profile', async (req, res) => {
  try {
    const p = await pool.query(
      `SELECT username, followers_count, follows_count, media_count, snapshot_at
       FROM staging.profiles
       WHERE user_id = $1
       ORDER BY snapshot_at DESC, id DESC
       LIMIT 1`,
      [req.userId]
    );
    if (!p.rowCount) return res.status(404).json({ error: 'no data yet, press Sync' });
    res.json(p.rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
r.post('/sync-posts', async (req, res) => {
  try {
    const raw = await fetchMediaToRaw(req.userId);
    if (!raw.count) return res.json({ ok: true, fetched: 0, staged: 0 });
    const staged = await stagePosts(req.userId, raw.fetched_at);
    const ins = await fetchInsightsToRaw(req.userId);
    const insStaged = await stageInsights(req.userId);
    res.json({ ok: true, fetched: raw.count, staged });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

r.get('/posts', async (req, res) => {
  try {
    const p = await pool.query(
      `SELECT ig_media_id, caption, media_type, product_type, permalink,
              thumbnail_url, posted_at, like_count, comments_count,
              media_url,reach,saved,shares,total_interactions,views
       FROM staging.posts
       WHERE user_id = $1
       ORDER BY posted_at DESC
       LIMIT 50`,
      [req.userId]
    );
    res.json(p.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
export default r;
r.post('/sync-comments', async (req, res) => {
  try {
    const raw = await fetchCommentsToRaw(req.userId);
    const staged = await stageComments(req.userId);
    res.json({ ok: true, fetched: raw.ok, failed: raw.failed, postsChecked: raw.postsChecked, staged });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

r.get('/comments', async (req, res) => {
  try {
    const c = await pool.query(
      `SELECT ig_comment_id, ig_media_id, username, text, like_count, posted_at
       FROM staging.comments WHERE user_id = $1 ORDER BY posted_at DESC LIMIT 100`,
      [req.userId]);
    res.json(c.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
r.get('/analytics/overview', async (req, res) => {
  try { res.json(await overview(req.userId)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
r.get('/analytics/formats', async (req, res) => {
  try { res.json(await formats(req.userId)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
r.get('/analytics/best-time', async (req, res) => {
  try { res.json(await bestTime(req.userId)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
r.get('/analytics/trends', async (req, res) => {
  try { res.json(await trends(req.userId)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
r.post('/publish-test', async (req, res) => {
  try {
    const url = process.env.TEST_VIDEO_URL;
    if (!url) return res.status(400).json({ error: 'TEST_VIDEO_URL backend/.env mein nahi hai' });
    const out = await publishReel(req.userId, url, 'publish');
    res.json({ ok: true, ...out });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
r.post('/schedule', async (req, res) => {
  try {
    const { media_url, caption, scheduled_at } = req.body || {};
    if (!media_url || !scheduled_at) return res.status(400).json({ error: 'media_url aur scheduled_at chahiye' });
    const when = new Date(scheduled_at);
    if (isNaN(when)) return res.status(400).json({ error: 'scheduled_at ghalat hai' });
    const ins = await pool.query(
      `INSERT INTO app.scheduled_posts (user_id, caption, media_url, scheduled_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.userId, caption || '', media_url, when.toISOString()]);
    res.json(ins.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

r.get('/scheduled', async (req, res) => {
  try {
    const p = await pool.query(
      `SELECT * FROM app.scheduled_posts WHERE user_id = $1 ORDER BY scheduled_at DESC LIMIT 50`,
      [req.userId]);
    res.json(p.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

r.delete('/scheduled/:id', async (req, res) => {
  try {
    const d = await pool.query(
      `DELETE FROM app.scheduled_posts WHERE id = $1 AND user_id = $2 AND status = 'scheduled' RETURNING id`,
      [req.params.id, req.userId]);
    if (!d.rowCount) return res.status(404).json({ error: 'scheduled post nahi mili ya publish ho chuki hai' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

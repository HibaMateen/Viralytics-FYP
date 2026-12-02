import { prototype } from './prototype.js';
import { sessionUser } from './session.js';
import { Router } from 'express';
import pool from './db.js';
import { fetchProfileToRaw, stagePending, fetchMediaToRaw, stagePosts, fetchInsightsToRaw, stageInsights,fetchCommentsToRaw, stageComments} from './instagram.js';
import {overview, formats, bestTime, trends } from './analytics.js';
import { publishReel } from './publish.js';
const r = Router();

r.use(async (req, res, next) => {
  const session = sessionUser(req)
  const id = session?.id
  if (!id) return res.status(401).json({ error: 'Connect Instagram to continue.' })
  const account = (await pool.query(
    'SELECT id, username, account_type, token_expires_at > now() AS active FROM app.users WHERE id = $1', [id]
  )).rows[0]
  if (!account) return res.status(401).json({ error: 'Account disconnected.' })
  req.userId = id
  req.canPublish = account.active && session.publishing
  if (req.path === '/account' && req.method === 'GET') return res.json({ id, username: account.username, type: account.account_type, active: account.active, publishing: req.canPublish && Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) })
  next()
})

r.post('/sync', async (req, res) => {
  try {
    const snapshot = await fetchProfileToRaw(req.userId);
    const staged = await stagePending(req.userId);
    res.json({ ok: true, snapshot, staged });
  } catch (e) {
    console.error('Instagram sync failed:', e.name);
    res.status(500).json({ ok: false, error: 'The request could not be completed.' });
  }
});
r.get('/profile', async (req, res) => {
  try {
    const p = await pool.query(
      `SELECT username, display_name, profile_picture_url, followers_count, follows_count, media_count, snapshot_at
       FROM staging.profiles
       WHERE user_id = $1
       ORDER BY snapshot_at DESC, id DESC
       LIMIT 1`,
      [req.userId]
    );
    if (!p.rowCount) return res.status(404).json({ error: 'no data yet, press Sync' });
    res.json(p.rows[0]);
  } catch (e) {
    res.status(500).json({ error: 'The request could not be completed.' });
  }
});
r.post('/sync-posts', async (req, res) => {
  try {
    const raw = await fetchMediaToRaw(req.userId);
    if (!raw.count) return res.json({ ok: true, fetched: 0, staged: 0 });
    const staged = await stagePosts(req.userId, raw.fetched_at);
    const ins = await fetchInsightsToRaw(req.userId);
    await stageInsights(req.userId);
    res.json({ ok: true, fetched: raw.count, staged, insightsFailed: ins.failed });
  } catch (e) {
    console.error('Instagram sync failed:', e.name);
    res.status(500).json({ ok: false, error: 'The request could not be completed.' });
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
       LIMIT 250`,
      [req.userId]
    );
    res.json(p.rows);
  } catch (e) {
    res.status(500).json({ error: 'The request could not be completed.' });
  }
});
r.post('/sync-comments', async (req, res) => {
  try {
    const raw = await fetchCommentsToRaw(req.userId);
    const staged = await stageComments(req.userId);
    res.json({ ok: true, fetched: raw.ok, failed: raw.failed, postsChecked: raw.postsChecked, staged });
  } catch (e) {
    console.error('Instagram sync failed:', e.name);
    res.status(500).json({ ok: false, error: 'The request could not be completed.' });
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
    res.status(500).json({ error: 'The request could not be completed.' });
  }
});
r.get('/analytics/overview', async (req, res) => {
  try { res.json(await overview(req.userId)); }
  catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});
r.get('/analytics/formats', async (req, res) => {
  try { res.json(await formats(req.userId)); }
  catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});
r.get('/analytics/best-time', async (req, res) => {
  try { res.json(await bestTime(req.userId)); }
  catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});
r.get('/analytics/trends', async (req, res) => {
  try { res.json(await trends(req.userId)); }
  catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});
r.post('/publish-test', async (req, res) => {
  try {
    if (!req.canPublish || req.body?.confirm_publish !== true) return res.status(403).json({ error: 'Publishing permission and explicit confirmation are required.' });
    const url = process.env.TEST_VIDEO_URL;
    if (!url) return res.status(400).json({ error: 'TEST_VIDEO_URL backend/.env mein nahi hai' });
    const out = await publishReel(req.userId, url, 'publish');
    res.json({ ok: true, ...out });
  } catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});
r.post('/schedule', async (req, res) => {
  try {
    if (!req.canPublish) return res.status(403).json({ error: 'Instagram publishing permission is unavailable.' });
    const { media_url, caption, scheduled_at } = req.body || {};
    if (!media_url || typeof scheduled_at !== 'string' || (caption != null && (typeof caption !== 'string' || caption.length > 2200))) return res.status(400).json({ error: 'media_url aur scheduled_at chahiye' });
    const when = new Date(scheduled_at);
    if (isNaN(when) || when <= new Date()) return res.status(400).json({ error: 'scheduled_at ghalat hai' });
    if (req.body.confirm_publish !== true) return res.status(400).json({ error: 'Confirm Instagram publishing first.' });
    const host = process.env.CLOUDINARY_CLOUD_NAME;
    if (!host || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET ||
        typeof media_url !== 'string' || !media_url.startsWith('https://res.cloudinary.com/' + host + '/video/upload/')) {
      return res.status(400).json({ error: 'Configured Cloudinary video hosting is required.' });
    }
    const ins = await pool.query(
      `INSERT INTO app.scheduled_posts (user_id, caption, media_url, scheduled_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.userId, caption || '', media_url, when.toISOString()]);
    res.json(ins.rows[0]);
  } catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});

r.get('/scheduled', async (req, res) => {
  try {
    const p = await pool.query(
      `SELECT * FROM app.scheduled_posts WHERE user_id = $1 ORDER BY scheduled_at DESC LIMIT 50`,
      [req.userId]);
    res.json(p.rows);
  } catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});

r.delete('/scheduled/:id', async (req, res) => {
  try {
    const d = await pool.query(
      `DELETE FROM app.scheduled_posts WHERE id = $1 AND user_id = $2 AND status = 'scheduled' RETURNING id`,
      [req.params.id, req.userId]);
    if (!d.rowCount) return res.status(404).json({ error: 'scheduled post nahi mili ya publish ho chuki hai' });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: 'The request could not be completed.' }); }
});

const features = new Set(['dashboard','post','report','sentiment','engagement','best-time','recommendations','weekly','captions','alerts','niche','assistant','ideas','topics']);
r.post('/prototype/:feature', async (req,res) => {
  if (!features.has(req.params.feature)) return res.status(404).json({error:'Unknown prototype feature.'});
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({error:'Expected a JSON object.'});
  const data = await prototype(req.params.feature,req.body,req.userId);
  if (data == null) return res.status(400).json({error:'Invalid inputs or unavailable data.'});
  res.json({source:'instagram',processing:'prototype rules',data});
});

export default r;

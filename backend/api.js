import { Router } from 'express';
import pool from './db.js';
import { fetchProfileToRaw, stagePending } from './instagram.js';

const r = Router();

// DEV ONLY: no sessions yet, act as the first user in app.users
r.use(async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'login required' });
    }
    const u = await pool.query('SELECT id FROM app.users ORDER BY id LIMIT 1');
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

export default r;
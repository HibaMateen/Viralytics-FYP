import { pathToFileURL } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import pool from './db.js';
import authRouter from './auth.js';
import apiRouter from './api.js'; 
import { startScheduler } from './scheduler.js';  

const app = express();
const frontendOrigin = new URL(process.env.FRONTEND_URL || 'http://localhost:5173').origin;
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (origin === frontendOrigin) {
    res.vary('Origin');
    res.set('Access-Control-Allow-Origin', frontendOrigin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  }
  if (origin && origin !== frontendOrigin && !['GET','HEAD'].includes(req.method)) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) res.set('Cache-Control','no-store');
  next();
});
app.use(cookieParser());
app.use(express.json());
app.use('/auth', authRouter);
app.use('/api', apiRouter);  

app.get('/health', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT schema_name FROM information_schema.schemata
       WHERE schema_name IN ('raw','staging','analytics','app') ORDER BY 1`);
    res.json({ ok: true, schemas: r.rows.map(x => x.schema_name) });
  } catch (e) {
    res.status(500).json({ ok: false, error: 'Database connection unavailable.' });
  }
});

const port = process.env.PORT || 5000;
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error.status === 400 ? 400 : 500).json({ error: error.status === 400 ? 'Invalid request.' : 'The request could not be completed.' });
});
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startScheduler();
  app.listen(port, () => console.log('server on', port));
}
export default app;


import express from 'express';
import cookieParser from 'cookie-parser';
import pool from './db.js';
import authRouter from './auth.js';
import apiRouter from './api.js'; 
import { startScheduler } from './scheduler.js';  

const app = express();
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
    res.status(500).json({ ok: false, error: e.message });
  }
});

const port = process.env.PORT || 5000;
startScheduler();
app.listen(port, () => console.log('server on', port));


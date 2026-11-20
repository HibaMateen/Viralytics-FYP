import pool from './db.js';
import { deleteVideoByUrl } from './storage.js';
import { publishReel } from './publish.js';

let running = false;

export async function runSchedulerTick() {
  if (running) return;
  running = true;
  try {
    const due = await pool.query(
      `SELECT * FROM app.scheduled_posts
       WHERE status = 'scheduled' AND scheduled_at <= now()
       ORDER BY scheduled_at LIMIT 5`);
    for (const job of due.rows) {
      const claim = await pool.query(
        `UPDATE app.scheduled_posts SET status = 'publishing'
         WHERE id = $1 AND status = 'scheduled' RETURNING id`, [job.id]);
      if (!claim.rowCount) continue;
      try {
        const out = await publishReel(job.user_id, job.media_url, job.caption || '');
        await pool.query(
          `UPDATE app.scheduled_posts SET status = 'published', ig_media_id = $2,
             published_at = now(), error = NULL WHERE id = $1`,
          [job.id, out.media_id]);
        console.log('published scheduled post', job.id, out.media_id);
      try {
        const pending = await pool.query(
          `SELECT COUNT(*)::int AS n FROM app.scheduled_posts
           WHERE media_url = $1 AND id <> $2 AND status IN ('scheduled', 'publishing')`,
          [job.media_url, job.id]);
        if (pending.rows[0].n > 0) {
          console.log('storage cleanup skipped for post', job.id, '- same video used by a pending post');
        } else {
          const clean = await deleteVideoByUrl(job.media_url);
          console.log('storage cleanup', job.id, JSON.stringify(clean));
        }
      } catch (e) {
        console.error('storage cleanup failed', job.id, e.message);
      }

        
      } catch (e) {
        await pool.query(
          `UPDATE app.scheduled_posts SET status = 'failed', error = $2 WHERE id = $1`,
          [job.id, e.message]);
        console.error('scheduled post failed', job.id, e.message);
      }
    }
  } catch (e) {
    console.error('scheduler tick', e.message);
  } finally {
    running = false;
  }
}

export function startScheduler() {
  setInterval(runSchedulerTick, 30000);
  runSchedulerTick();
  console.log('scheduler on (30s)');
}

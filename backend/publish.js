import pool from './db.js';
import { getToken } from './instagram.js';

const GRAPH = 'https://graph.instagram.com/v21.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function publishReel(userId, videoUrl, caption) {
  const u = (await pool.query('SELECT ig_user_id FROM app.users WHERE id = $1', [userId])).rows[0];
  if (!u || !u.ig_user_id) throw new Error('ig_user_id missing for user');
  const token = await getToken(userId);

  // 1) Container banao
  const createRes = await fetch(`${GRAPH}/${u.ig_user_id}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ media_type: 'REELS', video_url: videoUrl, caption: caption || '', access_token: token }),
  });
  const create = await createRes.json();
  if (!create.id) throw new Error('Container failed: ' + JSON.stringify(create));

  // 2) Processing ka intezar (har 5 sec, zyada se zyada 2 minute)
  let status = '';
  for (let i = 0; i < 24; i++) {
    const s = await (await fetch(`${GRAPH}/${create.id}?fields=status_code,status&access_token=${token}`)).json();
    status = s.status_code || '';
    if (status === 'FINISHED') break;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error('Container status: ' + JSON.stringify(s));
    await sleep(5000);
  }
  if (status !== 'FINISHED') throw new Error('Container time par tayar nahi hua, last status: ' + status);

  // 3) Publish
  const pubRes = await fetch(`${GRAPH}/${u.ig_user_id}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ creation_id: create.id, access_token: token }),
  });
  const pub = await pubRes.json();
  if (!pub.id) throw new Error('Publish failed: ' + JSON.stringify(pub));
  return { container_id: create.id, media_id: pub.id };
}

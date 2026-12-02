import { startSession, endSession } from './session.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import pool from './db.js';
import { encrypt } from './crypto.js';

const r = Router();
const { IG_APP_ID, IG_APP_SECRET, IG_REDIRECT_URI } = process.env;

const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
const returnToApp = (res, status) => res.redirect(new URL('/?instagram=' + status, frontend).href);
r.post('/logout', (req, res) => { endSession(res); res.json({ ok: true }); });

r.get('/login', (req, res) => {
  if (!IG_APP_ID || !IG_APP_SECRET || !IG_REDIRECT_URI) return returnToApp(res, 'unconfigured');
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', secure: new URL(IG_REDIRECT_URI).protocol === 'https:', maxAge: 30 * 60 * 1000 });
  const url = new URL('https://www.instagram.com/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: IG_APP_ID,
    redirect_uri: IG_REDIRECT_URI,
    response_type: 'code',
    scope: 'instagram_business_basic,instagram_business_manage_insights,instagram_business_content_publish,instagram_business_manage_comments',
    state,
  });
  res.redirect(url.toString());
});

r.get('/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error) return returnToApp(res, 'cancelled');
    if (!code || !state || state !== req.cookies.oauth_state) {
      return returnToApp(res, 'invalid-state');
    }
    res.clearCookie('oauth_state');

    // 1. code -> short-lived token
    const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: IG_APP_ID,
        client_secret: IG_APP_SECRET,
        grant_type: 'authorization_code',
        redirect_uri: IG_REDIRECT_URI,
        code,
      }),
    });
    const shortJson = await shortRes.json();
    if (!shortRes.ok) throw new Error('short token: ' + JSON.stringify(shortJson));
    const shortToken = (shortJson.data?.[0] ?? shortJson).access_token;

    // 2. short -> long-lived token (60 days)
    const longUrl = new URL('https://graph.instagram.com/access_token');
    longUrl.search = new URLSearchParams({
      grant_type: 'ig_exchange_token',
      client_secret: IG_APP_SECRET,
      access_token: shortToken,
    });
    const longRes = await fetch(longUrl);
    const longJson = await longRes.json();
    if (!longRes.ok) throw new Error('long token: ' + JSON.stringify(longJson));
    const { access_token, expires_in } = longJson;

    // 3. who is this user
    const meUrl = new URL('https://graph.instagram.com/me');
    meUrl.search = new URLSearchParams({ fields: 'user_id,username,account_type', access_token });
    const me = await (await fetch(meUrl)).json();
    if (!me.username) throw new Error('me: ' + JSON.stringify(me));
    const igUserId = String(me.user_id ?? me.id);

    // 4. save (encrypted)
    const saved = await pool.query(
      `INSERT INTO app.users (ig_user_id, username, account_type, access_token_enc, token_expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))
       ON CONFLICT (ig_user_id) DO UPDATE SET
         username = EXCLUDED.username,
         account_type = EXCLUDED.account_type,
         access_token_enc = EXCLUDED.access_token_enc,
         token_expires_at = EXCLUDED.token_expires_at,
         updated_at = now() RETURNING id`,
      [igUserId, me.username, me.account_type, encrypt(access_token), expires_in]
    );

    const scopes = (shortJson.data?.[0] ?? shortJson).permissions;
    const canPublish = (Array.isArray(scopes) ? scopes : String(scopes || '').split(',')).includes('instagram_business_content_publish');
    startSession(res, saved.rows[0].id, canPublish);
    returnToApp(res, 'connected');
  } catch (e) {
    console.error('Instagram OAuth failed:', e.name);
    returnToApp(res, 'failed');
  }
});

export default r;
# Viralytics FYP-I

## Run locally

Use Node.js 24. Demo Mode runs without Instagram, PostgreSQL, or Express.

```powershell
cd E:\Viralytics\frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173. For local Live Mode, keep that hostname and port so the
browser, Vite proxy, and OAuth return URL agree.

In a second terminal, keep your existing `backend/.env` and start Express.

```powershell
cd E:\Viralytics\backend
npm.cmd ci
npm.cmd run dev
```

For a fresh database only, configure the values in `backend/example.env` and run
`npm.cmd run migrate` before starting Express. Set `PORT=5000` for the
default proxy and `FRONTEND_URL=http://localhost:5173` for local OAuth.
Use the existing `ENCRYPTION_KEY` with existing encrypted tokens. A fresh key
must be 32 bytes encoded as 64 hex characters.

Use **Settings → Connect Instagram**, authorize an eligible creator or business
account, and return to Viralytics. If the account has no imported data, click
**Sync Now**. Reconnect to replace an expired token or sign in to a different
account. Disconnect clears this browser's session. Previously confirmed
publishing jobs remain scheduled until canceled.

## Deploy the frontend to Vercel

1. Import the Git repository and set the project Root Directory to `frontend`.
2. Choose Vite, Node.js 24, build command `npm run build`, and output `dist`.
3. For a demo-only deployment, leave the variables in `.env.example` unset.
4. Deploy. The included SPA rewrite serves the app for direct URLs such as
   `/sentiment` and `/posts/demo-0-0`.

See [Vercel's Vite deployment guide](https://vercel.com/docs/frameworks/frontend/vite).

### Enable deployed Live Mode

- Host Express as a separate, long-running HTTPS service with access to
  PostgreSQL. Deploy the repository with both directories because Express
  imports shared analytics and template modules from `frontend/src`.
  Run backend commands inside `backend`. Keep the scheduler process active.
- Use same-site HTTPS custom domains such as `app.example.com` for Vercel
  and `api.example.com` for Express. Session cookies use SameSite=Lax.
  A frontend and API on unrelated domains will generally lose authentication
  on credentialed requests.
- Set backend `FRONTEND_URL=https://app.example.com`, and set
  `IG_REDIRECT_URI=https://api.example.com/auth/callback`. Register that exact
  HTTPS callback in Meta and configure the account and app permissions for
  basic profile, insights, comments, and publishing as applicable.
- Set `VITE_API_BASE_URL=https://api.example.com` in Vercel and redeploy.
  Keep Instagram, database, encryption, and Cloudinary API secrets exclusively
  in the backend environment.
- For optional Reel hosting, set the public cloud name and upload preset in
  Vercel using the names in `.env.example`. Configure the matching Cloudinary
  account and private credentials on Express. Publishing additionally requires
  a confirmed permission in the OAuth response and confirmation in the UI.

## Verification

From the repository root:

```powershell
node --test frontend/prototype.test.mjs backend/prototype.test.js
npm.cmd --prefix frontend run build
node frontend/browser-smoke.mjs
```

Set `VIRALYTICS_CHROME` to the Chrome executable if it uses a different path.
The smoke test launches a temporary headless browser, serves the production
bundle with no backend, and exercises direct routes and key workflows.
OAuth tests mock Meta and database queries. They do not require a creator login
and do not publish or write to the configured database.

## Processing and limits

E/F uses likes plus comments and the latest available follower count for every
post. Missing source metrics remain unavailable. Live analysis uses up to 250
stored posts and the 100 most recent stored comments. Demo comments are samples
of the displayed comment volume. Sentiment, predictions, recommendations, topic
groups, assistant replies, captions, and ideas use sample labels or deterministic
rules. Demo niche benchmarks are synthetic. Report CSV and browser print
preserve Unicode. Standard-font direct PDF export omits characters outside ASCII.

Drafts, saved content, preferences, alert state, and chat history stay in the
current browser and are partitioned by demo workspace or live account ID.
Demo publishing is simulated. Live publishing remains Reel-only.

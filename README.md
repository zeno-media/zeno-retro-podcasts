# Zeno Retro Podcasts

Multi-creator podcast hosting. Creators sign up, create shows, upload episodes, publish them and get an RSS feed for Apple Podcasts, Spotify and the rest.

- **Zeno** hosts the podcasts: audio, RSS feeds, publishing, distribution links and listener stats, through its REST API (`https://podcast-mcp.zenomedia.com/api/v1`, docs at `/swagger-ui/index.html`).
- **Supabase** runs the app: auth (magic link + Google), which user owns which Zeno podcast, cached episode state, and a temporary Storage bucket for uploads.
- **Next.js 16** (App Router, Tailwind 4) on **Netlify**.

**Companion app:** [Zeno Retro Radio](https://github.com/zeno-media/zeno-retro-radio) turns these podcasts into 24/7 radio stations. It shares this app's database and worker, which is why the migrations here include radio tables.

## Build with the Zeno MCP

This app was built with the [Zeno MCP](https://podcast-mcp.zenomedia.com/), which lets an AI assistant create and manage radio stations and podcasts. While running, the app calls the Zeno REST API with a server-side key.

To connect the MCP in Claude Code, then sign in with `/mcp`:

```bash
claude mcp add --transport http zeno https://podcast-mcp.zenomedia.com/mcp
```

For other assistants, add `https://podcast-mcp.zenomedia.com/mcp` as a remote MCP server. You can start in a free sandbox project, which has usage limits.

## How it fits together

```
Browser ──► Next.js route handlers ──► Zeno REST API   (ZENO_API_KEY, server only)
   │                 └──────────────► Supabase Postgres (service role, after an ownership check)
   └─ TUS upload ──► Supabase Storage `episode-uploads` (as the user, RLS: own folder only)

Next.js / pg_cron ──► Edge Function `zeno-worker`
                        ingest: streams the stored file into Zeno (no 6 MB serverless limit)
                        sync:   follows Zeno's upload task until the audio is ready, then deletes the temp file
```

**Uploading an episode**

1. `POST /api/shows/:id/episodes` creates a draft in Zeno and the `episodes` row (`draft`).
2. The browser uploads the file to Storage with TUS (resumable, 6 MB chunks).
3. `POST /api/episodes/:id/ingest` claims the row (`uploading`) and calls the worker, which streams the file to Zeno (`processing`).
4. pg_cron (every minute) and the open episode page (every 4 s) call `sync` until Zeno reports the audio ready (`ready`).
5. The creator publishes: `published`, and the episode shows up in the RSS feed and on `/p/:slug`.

**Security model.** Tables have RLS with owner-only `select`; there are no client write policies. All writes go through route handlers that check ownership (`lib/auth/guards.ts`) and then use the service role. The Zeno key and Supabase secret key never reach the browser. Someone else's show returns 404.

## Layout

| Path | What |
| --- | --- |
| `supabase/migrations/` | Schema, RLS, Storage bucket, pg_cron job |
| `supabase/functions/_shared/zeno.ts` | Dependency-free Zeno client, shared by Next.js and Deno |
| `supabase/functions/zeno-worker/` | Ingest + sync worker |
| `app/api/` | Route handlers (shows, episodes, publish, distribution) |
| `app/(app)/` | Signed-in dashboard: shows, episodes, analytics, settings |
| `app/p/[slug]/` | Public show page with player |
| `lib/` | Supabase clients, guards, Zeno wrapper, helpers |

## Setup

You need Node.js 22, a [Supabase](https://supabase.com) project and the Supabase CLI.

```bash
git clone https://github.com/zeno-media/zeno-retro-podcasts.git
cd zeno-retro-podcasts
```

1. **Supabase project.** Create one, then apply the migrations (`supabase link` + `supabase db push`, or the Supabase MCP).
   - Auth → URL configuration: add `https://<your-site>/auth/callback` (and `http://localhost:3000/auth/callback`; add port 3001 too if you run [Zeno Retro Radio](https://github.com/zeno-media/zeno-retro-radio)).
   - Optional: enable the Google provider.
   - Storage → Settings: raise the global upload size limit to fit episodes (the Free plan caps files at 50 MB; the bucket allows 500 MB).
2. **Zeno key.** At <https://podcast-mcp.zenomedia.com/api-key>, with your project selected, an owner/admin creates a **full-access** key (publish and delete need it).
3. **App env.** `cp .env.example .env.local` and fill it in (Supabase URL, publishable and secret keys, Zeno key, a random `WORKER_SECRET` such as `openssl rand -hex 32`). Then `npm install`.
4. **Worker.** Deploy the function, then push its secrets into Vault (the worker reads them from there; no dashboard secrets needed):
   ```bash
   supabase functions deploy zeno-worker --no-verify-jwt
   npm run sync:secrets
   ```
   pg_cron also needs the function URL in Vault (once per project):
   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/zeno-worker', 'zeno_worker_url');
   ```
5. **Run.** `npm run dev`. Email sign-in links land on `/auth/callback` (default template) or `/auth/confirm?token_hash=...` (token-hash template).
6. **Netlify.** Set the same env vars on the site and deploy; add the site's `/auth/callback` to Supabase Auth redirect URLs.

## Scripts

`npm run dev` · `npm run build` · `npm test` (Vitest) · `npm run lint` · `npm run typecheck`

**Fake data:** set `SEED_PASSWORD` in `.env.local` (12+ characters), then `npm run seed` adds 3 fake creators, 9 shows and ~50 episodes; rerunning replaces them. `npm run seed:clean` removes them. Seed accounts (`seed-rosie@example.com`, `seed-marcus@example.com`, `seed-june@example.com`) sign in with that password. To give three of the shows to your own account, set `SEED_EXTRA_OWNER` to its email. Seed rows exist only in Supabase (not in Zeno), so analytics and distribution links show as unavailable for them.

## Notes

- Zeno's sandbox project mode is free but capped; switch the project to production in Zeno when you launch. No code change needed.
- Analytics are read live from Zeno (`/accounts/stats/podcast/period`) for 7/30/90 days.

## License

[MIT](LICENSE). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

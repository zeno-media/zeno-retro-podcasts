# Zeno Retro Podcasts

[![CI](https://github.com/zeno-media/zeno-retro-podcasts/actions/workflows/ci.yml/badge.svg)](https://github.com/zeno-media/zeno-retro-podcasts/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Built with Zeno MCP](https://img.shields.io/badge/built%20with-Zeno%20MCP-1d4ed8.svg)](https://podcast-mcp.zenomedia.com/developers/?utm_source=github&utm_medium=readme&utm_campaign=zeno-retro-podcasts)

**Launch your own podcast platform.** Creators sign up, create shows, upload episodes, publish them and get an RSS feed for Apple Podcasts, Spotify and the rest.

**[Try it live](https://zeno-retro-podcasts.netlify.app)** · [Run it yourself](#setup) · [Build your own on Zeno](https://podcast-mcp.zenomedia.com/developers/quickstart/?utm_source=github&utm_medium=readme&utm_campaign=zeno-retro-podcasts)

[![Zeno Retro Podcasts home page](docs/images/home.png)](https://zeno-retro-podcasts.netlify.app)

Zeno handles the audio hosting, feeds and stats. This app adds the experience on top: creator accounts, a dashboard and public show pages.

- **Zeno** hosts the podcasts: audio, RSS feeds, publishing, distribution links and listener stats, through its REST API (`https://podcast-mcp.zenomedia.com/api/v1`, docs at `/swagger-ui/index.html`).
- **Supabase** runs the app: auth (magic link + Google), which user owns which Zeno podcast, cached episode state, and a temporary Storage bucket for uploads.
- **Next.js 16** (App Router, Tailwind 4) on **Netlify**.

**See also:** [Zeno Podcast to Radio](https://github.com/zeno-media/zeno-podcast-to-radio) turns any podcast's RSS feed into a 24/7 radio station. It is a separate app with its own Supabase project.

![A public show page built from demo data](docs/images/show.png)

## Do it with the Zeno MCP

This app was built with the [Zeno MCP](https://podcast-mcp.zenomedia.com/developers/?utm_source=github&utm_medium=readme&utm_campaign=zeno-retro-podcasts), which lets an AI assistant host and manage real podcasts for you. You can do the main steps of this app just by asking, with no code:

| Ask your assistant | Zeno MCP tools it can use |
| --- | --- |
| "Create a podcast called Kitchen Stories." | `createPodcast` |
| "Add an episode and give me a link to upload the audio." | `createPodcastEpisode`, `createUploadLink` |
| "Publish it and give me the RSS feed." | `publishPodcastEpisode`, `getRssFeed` |
| "Which podcast apps can I list it on?" | `listPodcastDistributionPlatforms` |
| "How many downloads did I get this month?" | `getPodcastStatsPeriod` |

### Connect it

**Claude Code:** this repo includes the MCP config ([`.mcp.json`](.mcp.json)). Open the folder in Claude Code, approve the `zeno` server, then run `/mcp` to sign in. To add it to another project:

```bash
claude mcp add --transport http --callback-port 39152 zeno https://podcast-mcp.zenomedia.com/mcp
```

Keep the `--callback-port` value: sign-in only accepts that port.

**Other assistants:** add `https://podcast-mcp.zenomedia.com/mcp` as a remote MCP server and sign in when asked.

You can start in a free sandbox project, which has usage limits. Deleting, publishing and buying need an extra confirmation step, so check what your assistant is about to do before you agree.

### Then build on it

Open this repo in your assistant and try:

> Using the Zeno MCP, look at my podcasts, then add a page to this app that compares downloads across all my shows.

The app itself calls the Zeno REST API with a server-side key. The API client is in [`supabase/functions/_shared/zeno.ts`](supabase/functions/_shared/zeno.ts).

## Setup

You need Node.js 22, a [Supabase](https://supabase.com) project and the Supabase CLI.

```bash
git clone https://github.com/zeno-media/zeno-retro-podcasts.git
cd zeno-retro-podcasts
```

1. **Supabase project.** Create one just for this app, then apply the migrations (`supabase link` + `supabase db push`, or the Supabase MCP).
   - Auth → URL configuration: add `https://<your-site>/auth/callback` (and `http://localhost:3000/auth/callback`).
   - Optional: enable the Google provider.
   - Storage → Settings: raise the global upload size limit to fit episodes (the Free plan caps files at 50 MB; the bucket allows 500 MB).
2. **Zeno key.** At [https://podcast-mcp.zenomedia.com/api-key](https://podcast-mcp.zenomedia.com/api-key?utm_source=github&utm_medium=readme&utm_campaign=zeno-retro-podcasts), with your project selected, an owner/admin creates a **full-access** key (publish and delete need it).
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

## Scripts

`npm run dev` · `npm run build` · `npm test` (Vitest) · `npm run lint` · `npm run typecheck`

**Fake data:** set `SEED_PASSWORD` in `.env.local` (12+ characters), then `npm run seed` adds 3 fake creators, 9 shows and ~50 episodes; rerunning replaces them. `npm run seed:clean` removes them. Seed accounts (`seed-rosie@example.com`, `seed-marcus@example.com`, `seed-june@example.com`) sign in with that password. To give three of the shows to your own account, set `SEED_EXTRA_OWNER` to its email. Seed rows exist only in Supabase (not in Zeno), so analytics and distribution links show as unavailable for them.

## Notes

- Zeno's sandbox project mode is free but capped; switch the project to production in Zeno when you launch. No code change needed.
- Analytics are read live from Zeno (`/accounts/stats/podcast/period`) for 7/30/90 days.

## License

[MIT](LICENSE). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md).

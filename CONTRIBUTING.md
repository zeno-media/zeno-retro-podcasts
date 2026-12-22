# Contributing

Bug fixes and clearer docs are welcome. For a bigger change, open an issue first.

Before opening a pull request, run:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

- Never commit `.env.local` or real keys. If a key leaks, revoke it straight away.
- [zeno-podcast-to-radio](https://github.com/zeno-media/zeno-podcast-to-radio) uses this database and worker, plus copies of `supabase/functions/_shared/`. Check that changes to those still work there.

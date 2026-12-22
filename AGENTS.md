<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Working with Zeno

- `.mcp.json` connects the Zeno MCP. Use it to look at real stations and podcasts while building.
- App code calls the Zeno REST API, not the MCP. Keep `ZENO_API_KEY` and `SUPABASE_SECRET_KEY` on the server.
- Ask before deleting, resetting or publishing anything in Zeno.
- Before finishing, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

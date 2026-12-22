// Pushes the zeno-worker's secrets from .env.local into Supabase Vault.
// Usage: npm run sync:secrets   (never prints secret values)
import { createClient } from '@supabase/supabase-js'

const need = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ZENO_API_KEY', 'WORKER_SECRET']
const missing = need.filter((k) => !process.env[k])
if (missing.length) {
  console.error(`Missing in .env.local: ${missing.join(', ')}`)
  process.exit(1)
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
})

const secrets = {
  zeno_api_key: process.env.ZENO_API_KEY,
  zeno_worker_secret: process.env.WORKER_SECRET,
  zeno_project_id: process.env.ZENO_PROJECT_ID,
  zeno_api_url: process.env.ZENO_API_URL,
}

for (const [name, value] of Object.entries(secrets)) {
  if (!value) continue
  const { error } = await db.rpc('set_worker_secret', { secret_name: name, secret_value: value })
  if (error) {
    console.error(`${name}: failed (${error.message})`)
    process.exit(1)
  }
  console.log(`${name}: saved`)
}

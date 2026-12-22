function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name} (see .env.example)`)
  return value
}

/** Safe in the browser: only NEXT_PUBLIC_* values. */
export const publicEnv = {
  supabaseUrl: () => required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: () =>
    required('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  siteUrl: () => process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
}

/** Server only. Never import from a client component. */
export const serverEnv = {
  supabaseSecretKey: () => required('SUPABASE_SECRET_KEY', process.env.SUPABASE_SECRET_KEY),
  zenoApiKey: () => required('ZENO_API_KEY', process.env.ZENO_API_KEY),
  zenoApiUrl: () => process.env.ZENO_API_URL || undefined,
  zenoProjectId: () => process.env.ZENO_PROJECT_ID || undefined,
  workerSecret: () => required('WORKER_SECRET', process.env.WORKER_SECRET),
  workerUrl: () =>
    process.env.ZENO_WORKER_URL || `${publicEnv.supabaseUrl().replace(/\/+$/, '')}/functions/v1/zeno-worker`,
}

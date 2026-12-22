// Fills Supabase with fake creators, shows and episodes for demos and UI work.
//
//   npm run seed          wipe previous seed data, then insert fresh data
//   npm run seed:clean    only wipe seed data
//
// Seed rows are marked so they never mix with real ones:
//   shows.zeno_podcast_key / episodes.zeno_episode_key start with "seed-"
//   seed accounts use seed-*@example.com
// Seeding needs SEED_PASSWORD (12+ characters) in .env.local: all seed accounts sign in with it.
// Seed shows do NOT exist in Zeno: analytics and distribution links show as unavailable for them.
// Published seed episodes reuse the audio of a real published episode when there is one, so players work.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })
const cleanOnly = process.argv.includes('--clean')
// Set SEED_EXTRA_OWNER to an existing account's email to give it three of the shows. Its password is not changed.
const EXTRA_OWNER = process.env.SEED_EXTRA_OWNER || 'seed-rosie@example.com'
// Every seed account gets this password. There is no default, so a public site never has a guessable login.
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? ''
if (!cleanOnly && SEED_PASSWORD.length < 12) {
  console.error('Set SEED_PASSWORD in .env.local (12+ characters, e.g. from `openssl rand -hex 12`) before seeding.')
  process.exit(1)
}

// ------------------------------------------------------------------ data
const CREATORS = [
  { email: 'seed-rosie@example.com', name: 'Rosie Delgado' },
  { email: 'seed-marcus@example.com', name: 'Marcus Bell' },
  { email: 'seed-june@example.com', name: 'June Okafor' },
]

const SHOWS = [
  {
    owner: EXTRA_OWNER, slug: 'vinyl-hour', title: 'Vinyl Hour', category: 'Music', author: 'Test Creator',
    description: 'One classic record, front to back, every week. We drop the needle, talk liner notes and argue about the B-sides.',
    episodes: ['Rumours, Side A', 'The Making of Pet Sounds', 'Why Motown Still Swings', 'Kind of Blue at 2 a.m.', 'Funk 101: The One', 'Abbey Road Medley Deep Dive', 'Soul Train Saturdays', 'The Lost B-Sides Special'],
  },
  {
    owner: EXTRA_OWNER, slug: 'late-night-static', title: 'Late Night Static', category: 'Society & Culture', author: 'Test Creator',
    description: 'Call-in stories from the graveyard shift. Truckers, night nurses, radio DJs and insomniacs tell us what happens after midnight.',
    episodes: ['The Trucker Who Saw the Lights', 'Night Shift at Mercy General', 'Diner Confessions', 'The Last Caller', 'Static Between Stations'],
  },
  {
    owner: EXTRA_OWNER, slug: 'the-cassette-club', title: 'The Cassette Club', category: 'Arts', author: 'Test Creator',
    description: 'Mixtape culture, one tape at a time. Listeners send us the mixes that changed their lives and we play the stories behind them.',
    episodes: ['Side A: First Love Mixes', 'Pencil Rewinding Masterclass', 'Road Trip Tapes', 'The Breakup Mix'],
  },
  {
    owner: 'seed-rosie@example.com', slug: 'disco-inferno-diaries', title: 'Disco Inferno Diaries', category: 'Music', author: 'Rosie Delgado',
    description: 'Glitter, basslines and the dance floors that started it all. Oral histories from the clubs of the disco era.',
    episodes: ['Studio 54 Opening Night', 'The Bassline That Ate New York', 'Roller Disco Revival', 'Mirror Balls & Mixing Desks', 'Last Dance at the Paradise Garage', 'Disco Demolition Night', 'Hi-NRG and Beyond'],
  },
  {
    owner: 'seed-rosie@example.com', slug: 'groovy-gardens', title: 'Groovy Gardens', category: 'Leisure', author: 'Rosie Delgado',
    description: 'Houseplants, macramé hangers and avocado-green kitchens. A cozy show about growing things the 70s way.',
    episodes: ['Spider Plants Forever', 'Macramé Hanger Basics', 'Terrariums in a Jar', 'Talking to Your Ferns'],
  },
  {
    owner: 'seed-marcus@example.com', slug: 'analog-minds', title: 'Analog Minds', category: 'Technology', author: 'Marcus Bell',
    description: 'Old tech, new ears. We take apart reel-to-reels, rotary phones and early home computers to see what made them tick.',
    episodes: ['Reel-to-Reel Restoration', 'The Rotary Phone Teardown', 'Inside the Walkman', 'Commodore Dreams', 'Why Tubes Sound Warm', 'Pong and the Birth of Arcades'],
  },
  {
    owner: 'seed-marcus@example.com', slug: 'drive-in-double-feature', title: 'Drive-In Double Feature', category: 'TV & Film', author: 'Marcus Bell',
    description: 'Two B-movies, one car, zero shame. Reviews of creature features and cult classics from the drive-in era.',
    episodes: ['Attack of the 50 Foot Review', 'Them! and The Blob', 'Beach Party Bingo', 'Midnight Movie Madness', 'Creature Double Bill'],
  },
  {
    owner: 'seed-june@example.com', slug: 'saturday-morning-rewind', title: 'Saturday Morning Rewind', category: 'Comedy', author: 'June Okafor',
    description: 'Cereal, cartoons and pajamas. We rewatch the Saturday morning shows we grew up on and rank the theme songs.',
    episodes: ['Theme Song Power Rankings', 'The Cereal Box Prize Episode', 'Toy Commercials, Ranked', 'Crossover Specials'],
  },
  {
    owner: 'seed-june@example.com', slug: 'the-polaroid-files', title: 'The Polaroid Files', category: 'History', author: 'June Okafor',
    description: 'Every photo has a story. Listeners send in old Polaroids and we track down the people and places in the frame.',
    episodes: ['The Woman at the Fair', 'A Station Wagon in Ohio', 'Birthday, 1977', 'The Band That Never Was', 'Two Strangers on a Pier', 'The Last Frame'],
  },
]

const NOTES = [
  'In this episode we dig into the stories, the people and the sounds that made it special.',
  'Grab your headphones: this one has deep cuts, surprise guests and at least one tangent about lava lamps.',
  'Listener mail, a few corrections from last week, and then straight into the main event.',
  'We were joined by a very special guest who was there when it all happened.',
]

// Deterministic pseudo-random so reruns look the same.
let seed = 1977
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = (arr) => arr[Math.floor(rand() * arr.length)]

// ------------------------------------------------------------------ helpers
async function listAllUsers() {
  const users = []
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 200) return users
  }
}

async function clean() {
  const { data: removed, error } = await db.from('shows').delete().like('zeno_podcast_key', 'seed-%').select('id')
  if (error) throw error
  const users = (await listAllUsers()).filter((u) => /^seed-.*@example\.com$/.test(u.email ?? ''))
  for (const u of users) {
    const { error: e } = await db.auth.admin.deleteUser(u.id)
    if (e) throw e
  }
  console.log(`Removed ${removed?.length ?? 0} seed shows (and their episodes) and ${users.length} seed accounts.`)
}

async function ensureUser(email, name) {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name },
  })
  if (error) throw error
  return data.user.id
}

// ------------------------------------------------------------------ main
await clean()
if (cleanOnly) process.exit(0)

const owners = new Map()
for (const c of CREATORS) owners.set(c.email, await ensureUser(c.email, c.name))
const extra = (await listAllUsers()).find((u) => u.email === EXTRA_OWNER)
if (extra) owners.set(EXTRA_OWNER, extra.id)
else console.log(`(${EXTRA_OWNER} not found: its shows are skipped)`)

// Reuse a real published episode's audio so seed players actually play.
const { data: realAudio } = await db
  .from('episodes')
  .select('audio_url')
  .eq('status', 'published')
  .not('audio_url', 'is', null)
  .not('zeno_episode_key', 'like', 'seed-%')
  .limit(1)
  .maybeSingle()
const audioUrl = realAudio?.audio_url ?? null

const DAY = 86400000
let showCount = 0
let episodeCount = 0

for (const [s, show] of SHOWS.entries()) {
  const ownerId = owners.get(show.owner)
  if (!ownerId) continue
  const showCreated = new Date(Date.now() - (220 + s * 9) * DAY)
  const { data: row, error } = await db
    .from('shows')
    .insert({
      owner_id: ownerId,
      zeno_podcast_key: `seed-${show.slug}`,
      slug: show.slug,
      title: show.title,
      description: show.description,
      author: show.author,
      category: show.category,
      language: 'en',
      explicit: false,
      rss_url: null,
      cover_url: null,
      created_at: showCreated.toISOString(),
    })
    .select('id')
    .single()
  if (error) throw new Error(`show ${show.slug}: ${error.message}`)
  showCount++

  const total = show.episodes.length
  const rows = show.episodes.map((title, i) => {
    const number = i + 1
    const isNewest = number === total
    const weeksAgo = total - number
    // Most are on air; the newest few show the other states. No 'uploading'/'processing':
    // the zeno-worker would look them up in Zeno, find nothing and mark them failed.
    let status = 'published'
    if (isNewest && s % 3 === 1) status = 'draft'
    else if (isNewest) status = 'ready'
    if (number === total - 1 && s === 3) status = 'unpublished'
    if (number === total - 1 && s === 5) status = 'failed'

    const publishedAt = new Date(Date.now() - (weeksAgo * 7 + 1) * DAY - Math.floor(rand() * 10) * 3600000)
    const onAirBefore = status === 'published' || status === 'unpublished'
    return {
      show_id: row.id,
      zeno_episode_key: `seed-${show.slug}-${number}`,
      title,
      description: `${pick(NOTES)}\n\n${title} — episode ${number} of ${show.title}.`,
      season: number > 5 ? 2 : 1,
      episode_number: number,
      explicit: false,
      duration_sec: status === 'draft' ? null : 18 * 60 + Math.floor(rand() * 57 * 60),
      audio_url: ['draft', 'failed'].includes(status) ? null : audioUrl,
      status,
      progress: status === 'draft' ? 0 : 100,
      error: status === 'failed' ? 'Zeno could not process the audio (FAILURE)' : null,
      published_at: onAirBefore ? publishedAt.toISOString() : null,
      created_at: new Date(publishedAt.getTime() - DAY).toISOString(),
    }
  })
  const { error: epErr } = await db.from('episodes').insert(rows)
  if (epErr) throw new Error(`episodes for ${show.slug}: ${epErr.message}`)
  episodeCount += rows.length
}

console.log(`Seeded ${CREATORS.length} creators, ${showCount} shows and ${episodeCount} episodes.`)
console.log(audioUrl ? 'Published seed episodes play the audio of a real episode.' : 'No real published audio found: seed players are hidden.')

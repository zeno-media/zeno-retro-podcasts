-- Zeno Podcast: core schema.
-- Supabase owns users and ownership; Zeno owns audio, RSS and publishing.
-- Clients only READ through RLS. Every write goes through the Next.js server
-- (service role) after an ownership check, so rows stay in step with Zeno.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- shows
create table public.shows (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users (id) on delete cascade,
  zeno_podcast_key  text not null unique,
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title             text not null,
  description       text not null default '',
  author            text not null default '',
  category          text,
  language          text not null default 'en',
  explicit          boolean not null default false,
  cover_url         text,
  rss_url           text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index shows_owner_id_idx on public.shows (owner_id);

alter table public.shows enable row level security;

create policy "shows: owner reads" on public.shows
  for select to authenticated using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------- episodes
create type public.episode_status as enum (
  'draft',        -- created in Zeno, waiting for the audio file
  'uploading',    -- file is being sent from Storage to Zeno
  'processing',   -- Zeno is processing the audio (upload task running)
  'ready',        -- audio ready, not published
  'published',
  'unpublished',
  'failed'
);

create table public.episodes (
  id                   uuid primary key default gen_random_uuid(),
  show_id              uuid not null references public.shows (id) on delete cascade,
  zeno_episode_key     text not null,
  title                text not null,
  description          text not null default '',
  season               integer check (season > 0),
  episode_number       integer check (episode_number > 0),
  explicit             boolean not null default false,
  duration_sec         integer,
  audio_url            text,
  status               public.episode_status not null default 'draft',
  progress             integer not null default 0 check (progress between 0 and 100),
  zeno_upload_task_id  text,
  storage_path         text,
  error                text,
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (show_id, zeno_episode_key)
);

create index episodes_show_id_idx on public.episodes (show_id, created_at desc);
create index episodes_pending_idx on public.episodes (status)
  where status in ('uploading', 'processing');

alter table public.episodes enable row level security;

create policy "episodes: owner reads" on public.episodes
  for select to authenticated using (
    exists (
      select 1 from public.shows s
      where s.id = episodes.show_id and s.owner_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------- access
-- RLS above decides which rows; these decide which tables the API may touch.
grant select on public.profiles, public.shows, public.episodes to authenticated;
grant update on public.profiles to authenticated;
grant all on public.profiles, public.shows, public.episodes to service_role;

-- ---------------------------------------------------------------- updated_at
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger shows_touch before update on public.shows
  for each row execute function public.touch_updated_at();
create trigger episodes_touch before update on public.episodes
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- storage
-- Temporary holding area for audio on its way to Zeno. Files are deleted
-- once Zeno has them. Path: {user_id}/{episode_id}.{ext}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'episode-uploads', 'episode-uploads', false, 524288000, -- 500 MB (streamed to Zeno)
  array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac',
        'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg', 'audio/flac']
);

create policy "episode-uploads: owner inserts into own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'episode-uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "episode-uploads: owner reads own folder" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'episode-uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

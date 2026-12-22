-- Zeno Podcast to Radio: turn a podcast into a 24/7 radio station.
-- A station is a Zeno station whose AutoDJ plays the podcast's episodes on
-- shuffle. The Zeno Radio app creates stations; the zeno-worker uploads tracks;
-- triggers here keep a show-based station in step with published episodes.
-- Same access model as the rest: clients only READ (RLS), the server writes.

-- ---------------------------------------------------------------- stations
create table public.radio_stations (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users (id) on delete cascade,
  source            text not null check (source in ('show', 'rss')),
  show_id           uuid unique references public.shows (id) on delete set null,
  rss_url           text,
  title             text not null,
  description       text not null default '',
  cover_url         text,
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  zeno_station_key  text not null unique,
  stream_url        text,
  page_url          text,
  max_tracks        integer check (max_tracks >= 0),
  feed_synced_at    timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((source = 'rss') = (rss_url is not null))
);

create index radio_stations_owner_id_idx on public.radio_stations (owner_id);

alter table public.radio_stations enable row level security;

create policy "radio_stations: owner reads" on public.radio_stations
  for select to authenticated using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------- tracks
create type public.radio_track_status as enum (
  'queued',      -- waiting to be sent to the station's AutoDJ
  'uploading',   -- audio is being streamed to Zeno
  'processing',  -- Zeno is processing it (AutoDJ upload task)
  'on_air',      -- in the AutoDJ playlist
  'removing',    -- to be deleted from the AutoDJ playlist
  'failed'
);

create table public.radio_tracks (
  id              uuid primary key default gen_random_uuid(),
  station_id      uuid not null references public.radio_stations (id) on delete cascade,
  episode_id      uuid references public.episodes (id) on delete set null,
  -- Episode id (show stations) or RSS item guid (feed stations).
  source_guid     text not null,
  title           text not null,
  audio_url       text,
  status          public.radio_track_status not null default 'queued',
  zeno_task_id    text,
  zeno_track_ref  text,
  error           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (station_id, source_guid)
);

create index radio_tracks_station_id_idx on public.radio_tracks (station_id, created_at desc);
create index radio_tracks_episode_id_idx on public.radio_tracks (episode_id);
create index radio_tracks_pending_idx on public.radio_tracks (status)
  where status in ('queued', 'uploading', 'processing', 'removing');

alter table public.radio_tracks enable row level security;

create policy "radio_tracks: owner reads" on public.radio_tracks
  for select to authenticated using (
    exists (
      select 1 from public.radio_stations s
      where s.id = radio_tracks.station_id and s.owner_id = (select auth.uid())
    )
  );

create trigger radio_stations_touch before update on public.radio_stations
  for each row execute function public.touch_updated_at();
create trigger radio_tracks_touch before update on public.radio_tracks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- episode sync
-- Publishing an episode of a show that has a station queues it for the AutoDJ;
-- unpublishing or deleting it takes it off again (the worker does the Zeno side).

create function app_private.radio_take_off(p_episode_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Never reached Zeno: just forget it.
  delete from public.radio_tracks
   where episode_id = p_episode_id
     and status in ('queued', 'failed')
     and zeno_track_ref is null;
  -- On Zeno, or on its way: the worker removes it.
  update public.radio_tracks
     set status = 'removing', error = null
   where episode_id = p_episode_id
     and status in ('uploading', 'processing', 'on_air', 'failed');
end;
$$;

create function app_private.radio_episode_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then
      perform app_private.radio_take_off(old.id);
    end if;
    return old;
  end if;

  if new.status = 'published' and old.status is distinct from 'published' then
    insert into public.radio_tracks (station_id, episode_id, source_guid, title, audio_url)
    select s.id, new.id, new.id::text, new.title, new.audio_url
      from public.radio_stations s
     where s.show_id = new.show_id
    on conflict (station_id, source_guid) do update
       set status = case when public.radio_tracks.zeno_track_ref is not null
                         then 'on_air'::public.radio_track_status
                         else 'queued'::public.radio_track_status end,
           episode_id = excluded.episode_id,
           title = excluded.title,
           audio_url = excluded.audio_url,
           error = null
     where public.radio_tracks.status in ('removing', 'failed');
  elsif old.status = 'published' and new.status is distinct from 'published' then
    perform app_private.radio_take_off(new.id);
  end if;
  return new;
end;
$$;

revoke execute on function app_private.radio_take_off(uuid) from public, anon, authenticated;
revoke execute on function app_private.radio_episode_changed() from public, anon, authenticated;

create trigger episodes_radio_sync
  after update of status on public.episodes
  for each row execute function app_private.radio_episode_changed();

create trigger episodes_radio_delete
  before delete on public.episodes
  for each row execute function app_private.radio_episode_changed();

-- ---------------------------------------------------------------- cron
-- The every-minute kick now also runs for radio work: pending tracks, and
-- feed stations due for a refresh (every 30 minutes).
create or replace function app_private.kick_zeno_worker()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  secret text;
begin
  if not exists (select 1 from public.episodes where status in ('uploading', 'processing'))
     and not exists (select 1 from public.radio_tracks where status in ('queued', 'uploading', 'processing', 'removing'))
     and not exists (
       select 1 from public.radio_stations
        where source = 'rss'
          and (feed_synced_at is null or feed_synced_at < now() - interval '30 minutes')
     )
  then
    return;
  end if;

  select decrypted_secret into fn_url
    from vault.decrypted_secrets where name = 'zeno_worker_url';
  select decrypted_secret into secret
    from vault.decrypted_secrets where name = 'zeno_worker_secret';

  if fn_url is null or secret is null then
    raise warning 'zeno worker secrets missing in vault';
    return;
  end if;

  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-worker-secret', secret
    ),
    body := jsonb_build_object('action', 'sync'),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke execute on function app_private.kick_zeno_worker() from public, anon, authenticated;

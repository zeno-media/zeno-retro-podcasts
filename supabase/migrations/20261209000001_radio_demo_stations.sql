-- Demo radio stations: fake stations for demos and UI work (Zeno Radio's
-- `npm run seed`). They exist only here, never in Zeno, so nothing may send
-- them to the zeno-worker:
--   * a track of a demo station skips the upload queue and is "on air" at once;
--   * taking an episode off the air just deletes its demo tracks.
-- Real stations behave exactly as before.

alter table public.radio_stations
  add column is_demo boolean not null default false;

create function app_private.radio_demo_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('queued', 'uploading', 'processing')
     and exists (select 1 from public.radio_stations s where s.id = new.station_id and s.is_demo)
  then
    new.status := 'on_air';
    new.zeno_task_id := null;
    new.zeno_track_ref := coalesce(new.zeno_track_ref, 'demo-' || new.id::text);
    new.error := null;
  end if;
  return new;
end;
$$;

revoke execute on function app_private.radio_demo_guard() from public, anon, authenticated;

create trigger radio_tracks_demo_guard
  before insert or update of status on public.radio_tracks
  for each row execute function app_private.radio_demo_guard();

create or replace function app_private.radio_take_off(p_episode_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Demo stations have nothing in Zeno to remove.
  delete from public.radio_tracks t
   using public.radio_stations s
   where t.station_id = s.id and s.is_demo and t.episode_id = p_episode_id;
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

revoke execute on function app_private.radio_take_off(uuid) from public, anon, authenticated;

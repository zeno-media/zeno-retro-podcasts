-- Every minute, ask the zeno-worker Edge Function to advance episodes that are
-- uploading/processing. The function URL and shared secret live in Vault:
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/zeno-worker', 'zeno_worker_url');
--   select vault.create_secret('<same value as WORKER_SECRET>', 'zeno_worker_secret');
-- (set once per environment; never committed)

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create function app_private.kick_zeno_worker()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  secret text;
begin
  -- Nothing to do: skip the HTTP call entirely.
  if not exists (
    select 1 from public.episodes where status in ('uploading', 'processing')
  ) then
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

select cron.schedule('zeno-worker-sync', '* * * * *', 'select app_private.kick_zeno_worker()');

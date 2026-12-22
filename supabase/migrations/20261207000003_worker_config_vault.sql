-- The zeno-worker reads its secrets (Zeno API key, shared worker secret) from
-- Vault instead of Edge Function env vars, so setup needs no dashboard step:
-- `npm run sync:secrets` pushes them from .env.local with the secret key.
-- Both functions are callable by service_role only.

create function public.get_worker_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('zeno_worker_secret', 'zeno_api_key', 'zeno_project_id', 'zeno_api_url');
$$;

create function public.set_worker_secret(secret_name text, secret_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
begin
  if secret_name not in ('zeno_worker_secret', 'zeno_api_key', 'zeno_project_id', 'zeno_api_url') then
    raise exception 'unknown worker secret %', secret_name;
  end if;
  if coalesce(secret_value, '') = '' then
    raise exception 'empty value for %', secret_name;
  end if;
  select id into existing from vault.secrets where name = secret_name;
  if existing is null then
    perform vault.create_secret(secret_value, secret_name);
  else
    perform vault.update_secret(existing, secret_value);
  end if;
end;
$$;

revoke execute on function public.get_worker_config() from public, anon, authenticated;
revoke execute on function public.set_worker_secret(text, text) from public, anon, authenticated;
grant execute on function public.get_worker_config() to service_role;
grant execute on function public.set_worker_secret(text, text) to service_role;

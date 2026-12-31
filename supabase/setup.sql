begin;

create table if not exists public.setline_entries (
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_key text not null check (entry_key ~ '^(preset\.[\w-]+|workout\.[\w-]+|weight\.[0-9-]+|draft\.(new|(preset|edit)\.[\w-]+)|active-preset|presets-initialized)$'),
  -- Preserve the journal's JSON serialization for its existing edit checks.
  body text,
  version uuid not null,
  revision bigint generated always as identity,
  primary key (owner_id, entry_key)
);
create index if not exists setline_entries_changes on public.setline_entries (owner_id, revision);
alter table public.setline_entries enable row level security;
revoke all on public.setline_entries from public, anon, authenticated;
grant select, insert, update on public.setline_entries to authenticated;
revoke all on sequence public.setline_entries_revision_seq from public, anon, authenticated;
grant usage on sequence public.setline_entries_revision_seq to authenticated;

drop policy if exists setline_own_entries on public.setline_entries;
create policy setline_own_entries on public.setline_entries for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create or replace function public.setline_sync(expected_owner uuid, since_revision bigint, changes jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner uuid := auth.uid();
  result jsonb;
begin
  if owner is null or expected_owner is distinct from owner then
    raise exception 'Sign in to the journal account' using errcode = '42501';
  end if;

  -- Serialize writers for this journal so a cursor never skips an uncommitted edit.
  if jsonb_array_length(changes) > 0 then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 0));
    insert into public.setline_entries as e (owner_id, entry_key, body, version)
    select owner, c.key, c.body, c.edit
    from jsonb_to_recordset(changes) as c(key text, body text, edit uuid)
    on conflict (owner_id, entry_key) do update
      set body = excluded.body, version = excluded.version, revision = default
      where e.version = (
        select c.base from jsonb_to_recordset(changes) as c(key text, base uuid)
        where c.key = excluded.entry_key
      );
  end if;

  -- Return changed records and the current version of every attempted write.
  -- A null body is a deletion, kept so offline devices can catch up.
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', e.entry_key, 'body', e.body, 'version', e.version, 'revision', e.revision
  )), '[]'::jsonb) into result
  from public.setline_entries e
  where e.owner_id = owner and (e.revision > since_revision or e.entry_key in (
    select c.key from jsonb_to_recordset(changes) as c(key text)
  ));
  return result;
end;
$$;

revoke all on function public.setline_sync(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.setline_sync(uuid, bigint, jsonb) to authenticated;
commit;

-- Defense in depth for the translation read-only rule. The RLS migration above
-- protects direct PostgREST table writes; this trigger also covers the older
-- SECURITY DEFINER dashboard_db_write/dashboard_rows_write helpers, which run
-- as the function owner and therefore bypass table RLS.
--
-- PostgREST records the API role in request.jwt.claim.role or request.jwt.claims.
-- Owner/service-role SQL continues to work, and no language rows are changed by
-- installing this trigger.

begin;

create or replace function public.app_language_files_write_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $fn$
declare
  v_claims jsonb;
  v_role text;
begin
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    v_claims := null;
  end;

  v_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    v_claims ->> 'role',
    current_user
  );

  if v_role in ('anon', 'authenticated') then
    if tg_op <> 'UPDATE' then
      raise exception 'Only Bishnupriya Manipuri (bpy) updates are allowed through the dashboard API.'
        using errcode = '42501';
    end if;
    if old.lang <> 'bpy' or new.lang <> 'bpy' then
      raise exception 'Bangla and English language files are read-only.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$fn$;

drop trigger if exists app_language_files_write_guard on public.app_language_files;
create trigger app_language_files_write_guard
  before insert or update or delete on public.app_language_files
  for each row execute function public.app_language_files_write_guard();

notify pgrst, 'reload schema';

commit;

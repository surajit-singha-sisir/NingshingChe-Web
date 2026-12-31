-- Close the older SECURITY DEFINER dashboard write path as well as direct
-- PostgREST writes. The API role is read from PostgREST's JWT settings; owner
-- and service-role administration retain their existing behavior.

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
    if not public.dashboard_has_permission('settings') then
      raise exception 'This needs the Settings permission to update Bishnupriya Manipuri.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$fn$;

notify pgrst, 'reload schema';

commit;

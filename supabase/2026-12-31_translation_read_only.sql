-- Translation dashboard: only Bishnupriya Manipuri (bpy) is writable through
-- the public Supabase API. Public SELECT remains unchanged. The Studio API also
-- checks the dashboard session and Settings permission before issuing its PATCH.
--
-- The existing broad table grants included INSERT/DELETE/TRUNCATE. RLS does not
-- make TRUNCATE safe, so remove those API-role privileges rather than relying on
-- a trigger or on a browser control. service_role and the table owner retain
-- their normal migration/administration access.

begin;

revoke insert, delete, truncate on public.app_language_files from anon, authenticated;

-- Replace the old all-language management policies. USING checks the old row;
-- WITH CHECK checks the new row, so changing lang itself cannot bypass the rule.
drop policy if exists app_language_files_manage_insert on public.app_language_files;
drop policy if exists app_language_files_manage_delete on public.app_language_files;
drop policy if exists app_language_files_manage_update on public.app_language_files;

create policy app_language_files_manage_update
  on public.app_language_files
  for update
  to anon, authenticated
  using (
    lang = 'bpy'
    and public.dashboard_has_permission('settings')
  )
  with check (
    lang = 'bpy'
    and public.dashboard_has_permission('settings')
  );

notify pgrst, 'reload schema';

commit;

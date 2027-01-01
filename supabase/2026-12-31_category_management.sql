-- Keep denormalized article category labels aligned when a category is renamed.
-- This is an update-only relationship safeguard; it does not delete or reassign articles.
create or replace function public.sync_category_relationship_snapshots()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.title is distinct from old.title or new.slug is distinct from old.slug then
    update public.blogs
       set category_title = new.title,
           category_slug = new.slug
     where category_id = new.id
       and (category_title is distinct from new.title
            or category_slug is distinct from new.slug);
  end if;
  return new;
end;
$$;

drop trigger if exists categories_sync_relationship_snapshots on public.categories;
create trigger categories_sync_relationship_snapshots
after update of title, slug on public.categories
for each row execute function public.sync_category_relationship_snapshots();

notify pgrst, 'reload schema';

-- Category covers are independent from article thumbnails.
-- Existing categories keep an empty thumbnail and use the icon fallback.
alter table public.categories
  add column if not exists thumbnail text not null default '';

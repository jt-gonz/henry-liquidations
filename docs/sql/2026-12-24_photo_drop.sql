-- Photo drop: products sent in from a private link (no login), waiting to be
-- processed at /admin/photo-inbox. Run once, as a whole. Safe to re-run.
--
-- Both tables have RLS on and no policies, and the bucket is private, so the
-- public key can't read or write any of it. Only the server (service role) can.

begin;

-- The private link. One is active at a time; replacing it stops the old one.
create table if not exists public.photo_drop_links (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (length(key) >= 20),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.photo_drop_links enable row level security;

create table if not exists public.photo_drops (
  id uuid primary key,
  price numeric not null check (price > 0),
  -- Paths in the photo-drops bucket, main photo first.
  photos text[] not null check (cardinality(photos) between 1 and 12),
  -- Photos of the tag, where the ID can be read.
  tag_photos text[] not null check (cardinality(tag_photos) between 1 and 3),
  status text not null default 'new' check (status in ('new', 'done', 'removed')),
  created_at timestamptz not null default now()
);
alter table public.photo_drops enable row level security;
create index if not exists photo_drops_status_created_idx
  on public.photo_drops (status, created_at desc);

comment on table public.photo_drops is
  'Products sent in from the private photo link. Not shown in the store. "removed" hides a row and keeps its photos.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-drops', 'photo-drops', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

commit;

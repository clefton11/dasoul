-- ============================================================
-- The Living Gallery — Supabase schema (Photos + Videos)
-- Run this in the Supabase SQL editor once per project.
-- Safe to re-run: uses IF NOT EXISTS + DO $$ blocks.
-- ============================================================

create extension if not exists "pgcrypto";

-- --- Enums ---------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'media_type_enum') then
    create type media_type_enum as enum ('image', 'video');
  end if;
  if not exists (select 1 from pg_type where typname = 'media_status') then
    create type media_status as enum ('pending', 'approved');
  end if;
end$$;

-- --- Media table ---------------------------------------------
create table if not exists public.media (
  id              uuid primary key default gen_random_uuid(),
  url             text not null,               -- public URL to the file
  storage_path    text not null,               -- path inside the "media" bucket
  media_type      media_type_enum not null,
  poster_url      text,                        -- video only: first-frame poster
  poster_path     text,                        -- video only: path in bucket
  status          media_status not null default 'pending',
  caption         text,
  dominant_color  text,                        -- e.g. "#8B7449"
  blurhash        text,
  width           integer,
  height          integer,
  duration        double precision,            -- video only, seconds
  taken_at        timestamptz,                 -- optional user-supplied timeline date
  created_at      timestamptz not null default now()
);

create index if not exists media_status_created_idx
  on public.media (status, created_at desc);
create index if not exists media_taken_at_idx
  on public.media (taken_at desc);

-- --- Row Level Security --------------------------------------
alter table public.media enable row level security;

drop policy if exists "public reads approved" on public.media;
create policy "public reads approved"
  on public.media for select
  using (status = 'approved');

drop policy if exists "anyone submits pending" on public.media;
create policy "anyone submits pending"
  on public.media for insert
  with check (status = 'pending');

drop policy if exists "auth reads all" on public.media;
create policy "auth reads all"
  on public.media for select
  to authenticated using (true);

drop policy if exists "auth inserts any" on public.media;
create policy "auth inserts any"
  on public.media for insert
  to authenticated with check (true);

drop policy if exists "auth updates all" on public.media;
create policy "auth updates all"
  on public.media for update
  to authenticated using (true) with check (true);

drop policy if exists "auth deletes all" on public.media;
create policy "auth deletes all"
  on public.media for delete
  to authenticated using (true);

-- --- Realtime ------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'media'
  ) then
    alter publication supabase_realtime add table public.media;
  end if;
end$$;

-- --- Storage bucket ("media") --------------------------------
-- Public reads, 50MB per file. Both images and videos accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  52428800,  -- 50 MB
  array[
    'image/jpeg','image/png','image/webp','image/avif','image/gif',
    'video/mp4','video/webm','video/quicktime'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media public upload" on storage.objects;
create policy "media public upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'media');

drop policy if exists "media public read" on storage.objects;
create policy "media public read"
  on storage.objects for select
  using (bucket_id = 'media');

drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'media');

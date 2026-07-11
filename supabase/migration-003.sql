-- ============================================================
-- The Living Gallery — Migration 003
-- Adds: folders (collections) — admin creates, everyone browses.
-- Safe to re-run.
-- ============================================================

-- --- Folders table -------------------------------------------
create table if not exists public.folders (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  slug            text not null unique,
  description     text,
  cover_media_id  uuid references public.media(id) on delete set null,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);

create index if not exists folders_sort_idx
  on public.folders (sort_order asc, created_at desc);

alter table public.folders enable row level security;

-- Public reads folders (needed to render tiles on the home page).
drop policy if exists "folders public read" on public.folders;
create policy "folders public read"
  on public.folders for select using (true);

-- Only signed-in admins manage folders.
drop policy if exists "folders auth insert" on public.folders;
create policy "folders auth insert"
  on public.folders for insert to authenticated with check (true);

drop policy if exists "folders auth update" on public.folders;
create policy "folders auth update"
  on public.folders for update to authenticated using (true) with check (true);

drop policy if exists "folders auth delete" on public.folders;
create policy "folders auth delete"
  on public.folders for delete to authenticated using (true);

-- --- Media: folder_id ----------------------------------------
alter table public.media
  add column if not exists folder_id uuid references public.folders(id) on delete set null;

create index if not exists media_folder_idx
  on public.media (folder_id);

-- --- Realtime ------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'folders'
  ) then
    alter publication supabase_realtime add table public.folders;
  end if;
end$$;

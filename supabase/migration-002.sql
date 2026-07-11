-- ============================================================
-- The Living Gallery — Migration 002
-- Adds: uploader name, reactions table.
-- Safe to re-run.
-- Paste the whole file into the Supabase SQL editor.
-- ============================================================

-- --- Media: uploader name ------------------------------------
alter table public.media
  add column if not exists uploader_name text;

create index if not exists media_uploader_idx
  on public.media (uploader_name);

-- --- Reactions -----------------------------------------------
create table if not exists public.reactions (
  id           uuid primary key default gen_random_uuid(),
  media_id     uuid not null references public.media(id) on delete cascade,
  emoji        text not null,
  fingerprint  text not null,                -- browser-local pseudo-user id
  created_at   timestamptz not null default now(),
  unique (media_id, fingerprint, emoji)
);

create index if not exists reactions_media_idx
  on public.reactions (media_id);

alter table public.reactions enable row level security;

drop policy if exists "reactions read" on public.reactions;
create policy "reactions read"
  on public.reactions for select using (true);

drop policy if exists "reactions insert" on public.reactions;
create policy "reactions insert"
  on public.reactions for insert with check (true);

-- Anyone can delete their own reaction (dedupe by fingerprint client-side).
-- Curator can delete anything (they're authenticated).
drop policy if exists "reactions delete" on public.reactions;
create policy "reactions delete"
  on public.reactions for delete using (true);

-- Add to realtime publication so counts update live.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'reactions'
  ) then
    alter publication supabase_realtime add table public.reactions;
  end if;
end$$;

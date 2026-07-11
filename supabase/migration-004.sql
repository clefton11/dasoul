-- ============================================================
-- The Living Gallery — Migration 004
-- Adds: location for each memory (name + optional coordinates).
-- Safe to re-run.
-- ============================================================

alter table public.media
  add column if not exists location_name text;

alter table public.media
  add column if not exists latitude  double precision;

alter table public.media
  add column if not exists longitude double precision;

-- Only index the rows that actually have coordinates.
create index if not exists media_location_idx
  on public.media (latitude, longitude)
  where latitude is not null and longitude is not null;

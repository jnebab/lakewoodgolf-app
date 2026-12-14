-- Lakewood Golf: cloud backup and sync tables.
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again.

-- One row per round. `data` is the round as the app stores it; deleted rounds
-- keep their row (deleted = true, data = null) so the deletion reaches every device.
create table if not exists public.rounds (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  client_updated_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists rounds_user_updated_idx on public.rounds (user_id, updated_at);

-- Course/slope ratings the user saved in Settings.
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  client_updated_at bigint not null,
  updated_at timestamptz not null default now()
);

-- Server time of every write, so each device fetches only what changed since its last sync.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists rounds_touch_updated_at on public.rounds;
create trigger rounds_touch_updated_at
  before insert or update on public.rounds
  for each row execute function public.touch_updated_at();

drop trigger if exists user_settings_touch_updated_at on public.user_settings;
create trigger user_settings_touch_updated_at
  before insert or update on public.user_settings
  for each row execute function public.touch_updated_at();

-- Row-level security: a signed-in user can only see and change their own rows.
alter table public.rounds enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "Own rounds" on public.rounds;
create policy "Own rounds" on public.rounds
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own settings" on public.user_settings;
create policy "Own settings" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Signed-in users reach the tables through the Data API; anonymous visitors don't.
revoke all on public.rounds, public.user_settings from anon;
grant select, insert, update, delete on public.rounds, public.user_settings to authenticated;

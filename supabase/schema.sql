-- راس مالك (RasMalak) — Supabase Schema
-- شغّل هذا السكريبت داخل SQL Editor في مشروع Supabase الخاص بك.
-- كل تاجر بياناته معزولة تماماً باستخدام Row Level Security (auth.uid() = user_id).

create table if not exists public.merchant_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  store_name text not null default 'متجري',
  trial_started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merchant_profiles enable row level security;

drop policy if exists "merchants_select_own_profile" on public.merchant_profiles;
create policy "merchants_select_own_profile"
  on public.merchant_profiles
  for select
  using (auth.uid() = user_id);

drop policy if exists "merchants_insert_own_profile" on public.merchant_profiles;
create policy "merchants_insert_own_profile"
  on public.merchant_profiles
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "merchants_update_own_profile" on public.merchant_profiles;
create policy "merchants_update_own_profile"
  on public.merchant_profiles
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.merchant_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  app_version text not null default '1.0.0',
  updated_at timestamptz not null default now()
);

alter table public.merchant_backups enable row level security;

drop policy if exists "merchants_select_own_backup" on public.merchant_backups;
create policy "merchants_select_own_backup"
  on public.merchant_backups
  for select
  using (auth.uid() = user_id);

drop policy if exists "merchants_insert_own_backup" on public.merchant_backups;
create policy "merchants_insert_own_backup"
  on public.merchant_backups
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "merchants_update_own_backup" on public.merchant_backups;
create policy "merchants_update_own_backup"
  on public.merchant_backups
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "merchants_delete_own_backup" on public.merchant_backups;
create policy "merchants_delete_own_backup"
  on public.merchant_backups
  for delete
  using (auth.uid() = user_id);

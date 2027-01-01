-- راس مالك (RasMalak) — Supabase Schema
-- شغّل هذا السكريبت داخل SQL Editor في مشروع Supabase الخاص بك.
-- كل تاجر بياناته معزولة تماماً باستخدام Row Level Security (auth.uid() = user_id).

create table if not exists public.merchant_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  store_name text not null default 'متجري',
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro')),
  pro_expires_at timestamptz,
  trial_started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merchant_profiles
  add column if not exists plan_tier text not null default 'free';
alter table public.merchant_profiles
  add column if not exists pro_expires_at timestamptz;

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
  with check (auth.uid() = user_id and plan_tier = 'free' and pro_expires_at is null);

drop policy if exists "merchants_update_own_profile" on public.merchant_profiles;
create policy "merchants_update_own_profile"
  on public.merchant_profiles
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.prevent_client_pro_escalation()
returns trigger
language plpgsql
as $$
begin
  if current_setting('role', true) = 'authenticated' then
    new.plan_tier := old.plan_tier;
    new.pro_expires_at := old.pro_expires_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_client_pro_escalation on public.merchant_profiles;
create trigger trg_prevent_client_pro_escalation
  before update on public.merchant_profiles
  for each row
  execute function public.prevent_client_pro_escalation();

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

grant usage on schema public to authenticated;
grant select, insert, update on public.merchant_profiles to authenticated;
grant select, insert, update, delete on public.merchant_backups to authenticated;

-- جدول معرّفات إشعارات التجار لإرسال تحديثات وميزات وعروض من «راس مالك»
create table if not exists public.merchant_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null default 'android',
  announcements_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.merchant_push_tokens enable row level security;

drop policy if exists "merchants_select_own_push_tokens" on public.merchant_push_tokens;
create policy "merchants_select_own_push_tokens"
  on public.merchant_push_tokens
  for select
  using (auth.uid() = user_id);

drop policy if exists "merchants_insert_own_push_tokens" on public.merchant_push_tokens;
create policy "merchants_insert_own_push_tokens"
  on public.merchant_push_tokens
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "merchants_update_own_push_tokens" on public.merchant_push_tokens;
create policy "merchants_update_own_push_tokens"
  on public.merchant_push_tokens
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "merchants_delete_own_push_tokens" on public.merchant_push_tokens;
create policy "merchants_delete_own_push_tokens"
  on public.merchant_push_tokens
  for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.merchant_push_tokens to authenticated;

-- دالة حذف الحساب نهائياً (مطلوبة لقبول التطبيق في Google Play و App Store)
-- تحذف فقط حساب المستخدم الحالي المسجّل دخوله، وتحذف تلقائياً ملفه ونسخه الاحتياطية ومعرفات الإشعارات.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

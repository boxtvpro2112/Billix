-- Billix one-time MFA recovery codes.
-- Run once in Supabase SQL Editor. Existing TOTP factors and user data are untouched.

create table if not exists public.mfa_recovery_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  unique(user_id, code_hash)
);
create index if not exists mfa_recovery_codes_user_idx
  on public.mfa_recovery_codes(user_id) where used_at is null;
alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated, public;

create table if not exists public.mfa_recovery_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.mfa_recovery_attempts enable row level security;
revoke all on public.mfa_recovery_attempts from anon, authenticated, public;

create or replace function public.billix_replace_recovery_codes(p_user_id uuid, p_hashes text[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or coalesce(array_length(p_hashes, 1), 0) <> 10
     or exists (select 1 from unnest(p_hashes) h where h !~ '^[0-9a-f]{64}$') then
    raise exception 'invalid recovery code batch';
  end if;
  delete from public.mfa_recovery_codes where user_id = p_user_id;
  insert into public.mfa_recovery_codes(user_id, code_hash)
  select p_user_id, h from unnest(p_hashes) h;
end;
$$;

create or replace function public.billix_consume_recovery_code(p_user_id uuid, p_hash text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window timestamptz;
  v_attempts integer;
  v_consumed integer;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  insert into public.mfa_recovery_attempts(user_id) values (p_user_id)
  on conflict (user_id) do nothing;
  select window_started_at, attempts into v_window, v_attempts
    from public.mfa_recovery_attempts where user_id = p_user_id for update;

  if v_window < now() - interval '15 minutes' then
    update public.mfa_recovery_attempts
      set window_started_at = now(), attempts = 0
      where user_id = p_user_id;
    v_attempts := 0;
  end if;
  if v_attempts >= 10 then
    return false;
  end if;

  update public.mfa_recovery_attempts
    set attempts = attempts + 1 where user_id = p_user_id;

  update public.mfa_recovery_codes
    set used_at = now()
    where user_id = p_user_id and code_hash = p_hash and used_at is null;
  get diagnostics v_consumed = row_count;
  return v_consumed = 1;
end;
$$;

revoke all on function public.billix_replace_recovery_codes(uuid, text[]) from public, anon, authenticated;
revoke all on function public.billix_consume_recovery_code(uuid, text) from public, anon, authenticated;
grant execute on function public.billix_replace_recovery_codes(uuid, text[]) to service_role;
grant execute on function public.billix_consume_recovery_code(uuid, text) to service_role;

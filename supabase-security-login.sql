-- Billix suspicious-login tracking
-- Run this SQL in Supabase SQL Editor before enabling the new API endpoints.

create table if not exists public.security_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  device_label text not null default 'Unknown device',
  ip_address inet,
  user_agent text,
  is_suspicious boolean not null default false,
  confirmation_status text not null default 'not_required'
    check (confirmation_status in ('not_required', 'pending', 'recognized', 'unrecognized')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create index if not exists security_login_events_user_created_idx
  on public.security_login_events (user_id, created_at desc);

create index if not exists security_login_events_created_idx
  on public.security_login_events (created_at);

create table if not exists public.security_login_confirmations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.security_login_events(id) on delete cascade,
  token_hash text not null unique,
  decision text not null check (decision in ('recognized', 'unrecognized')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists security_login_confirmations_expiry_idx
  on public.security_login_confirmations (expires_at);

alter table public.security_login_events enable row level security;
alter table public.security_login_confirmations enable row level security;

-- No direct client access. The Vercel API uses the server-only service_role key.
revoke all on table public.security_login_events from anon, authenticated;
revoke all on table public.security_login_confirmations from anon, authenticated;
grant select, insert, update, delete on table public.security_login_events to service_role;
grant select, insert, update, delete on table public.security_login_confirmations to service_role;

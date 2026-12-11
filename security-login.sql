-- Billix suspicious-login tracking.
-- Run this script once in Supabase SQL Editor.
create table if not exists public.security_login_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 device_id text not null,
 device_label text,
 ip_address inet,
 user_agent text,
 created_at timestamptz not null default now()
);
create index if not exists security_login_events_user_created_idx
 on public.security_login_events(user_id,created_at desc);
alter table public.security_login_events enable row level security;
-- No browser insert/update/delete policy: only the server function writes events
-- using the server-only service_role key. Users cannot read other users' records.
drop policy if exists "users_read_own_security_events" on public.security_login_events;
create policy "users_read_own_security_events"
 on public.security_login_events for select to authenticated
 using(user_id=auth.uid());
grant select on public.security_login_events to authenticated;
revoke insert,update,delete on public.security_login_events from anon,authenticated,public;

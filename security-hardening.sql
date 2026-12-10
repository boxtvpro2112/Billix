-- BILLIX security hardening (additive).
-- Run in Supabase SQL Editor after reviewing. This does not delete or rewrite user data.
begin;

-- Ensure the browser-facing anonymous role cannot directly read or modify financial tables.
revoke all on table public.businesses, public.items, public.transactions from anon;
revoke all on table public.businesses, public.items, public.transactions from public;

-- Authenticated users receive only the CRUD permissions required by the app.
grant select, insert, update, delete on table public.businesses, public.items, public.transactions to authenticated;

-- Explicitly keep RLS enabled on every financial table.
alter table public.businesses enable row level security;
alter table public.items enable row level security;
alter table public.transactions enable row level security;

-- Helpful indexes for ownership checks and common filtered queries.
create index if not exists businesses_user_id_id_idx on public.businesses(user_id, id);
create index if not exists items_business_id_id_idx on public.items(business_id, id);
create index if not exists transactions_business_date_created_idx
  on public.transactions(business_id, transaction_date desc, created_at desc);

commit;

-- Expected existing RLS policies from supabase-schema.sql:
-- businesses: business_owner_all (user_id = auth.uid())
-- items: item_owner_all (business belongs to auth.uid())
-- transactions: transaction_owner_all (business belongs to auth.uid(),
--              and any selected item belongs to the same business).
--
-- Never put a Supabase service_role/secret key in frontend code or Vercel
-- client-side environment variables. Use only the publishable/anon key in browser.
-- Configure MFA and Auth rate limits in Supabase Dashboard (see README).

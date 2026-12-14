-- BILLIX: Require Supabase MFA AAL2 for all financial data.
-- Additive migration. Existing ownership policies remain in place.
-- Run this file in Supabase SQL Editor after deploying the matching app.js.
begin;
alter table public.businesses enable row level security;
alter table public.items enable row level security;
alter table public.transactions enable row level security;
drop policy if exists billix_require_aal2_businesses on public.businesses;
create policy billix_require_aal2_businesses on public.businesses as restrictive for all to authenticated
using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists billix_require_aal2_items on public.items;
create policy billix_require_aal2_items on public.items as restrictive for all to authenticated
using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists billix_require_aal2_transactions on public.transactions;
create policy billix_require_aal2_transactions on public.transactions as restrictive for all to authenticated
using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
commit;

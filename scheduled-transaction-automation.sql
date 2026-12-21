create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.scheduled_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  description text not null check (length(btrim(description)) between 1 and 200),
  amount numeric(14,2) not null check (amount > 0),
  scheduled_at timestamptz not null,
  timezone_name text not null default 'Europe/Istanbul',
  note text,
  status text not null default 'pending' check (status in ('pending','completed','cancelled')),
  transaction_id uuid unique references public.transactions(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists scheduled_transactions_due_idx on public.scheduled_transactions (scheduled_at) where status = 'pending';
alter table public.scheduled_transactions enable row level security;
grant select, insert, update, delete on public.scheduled_transactions to authenticated;
drop policy if exists scheduled_transactions_select on public.scheduled_transactions;
create policy scheduled_transactions_select on public.scheduled_transactions for select to authenticated using ((select auth.jwt() ->> 'aal') = 'aal2' and (private.billix_is_business_owner(business_id) or exists (select 1 from public.business_partner_invites i where i.business_id = scheduled_transactions.business_id and i.invited_user_id = (select auth.uid()) and i.status = 'accepted')));
drop policy if exists scheduled_transactions_insert on public.scheduled_transactions;
create policy scheduled_transactions_insert on public.scheduled_transactions for insert to authenticated with check ((select auth.jwt() ->> 'aal') = 'aal2' and created_by = (select auth.uid()) and (private.billix_is_business_owner(business_id) or exists (select 1 from public.business_partner_invites i where i.business_id = scheduled_transactions.business_id and i.invited_user_id = (select auth.uid()) and i.status = 'accepted')));
drop policy if exists scheduled_transactions_update on public.scheduled_transactions;
create policy scheduled_transactions_update on public.scheduled_transactions for update to authenticated using ((select auth.jwt() ->> 'aal') = 'aal2' and (private.billix_is_business_owner(business_id) or exists (select 1 from public.business_partner_invites i where i.business_id = scheduled_transactions.business_id and i.invited_user_id = (select auth.uid()) and i.status = 'accepted'))) with check ((select auth.jwt() ->> 'aal') = 'aal2' and (private.billix_is_business_owner(business_id) or exists (select 1 from public.business_partner_invites i where i.business_id = scheduled_transactions.business_id and i.invited_user_id = (select auth.uid()) and i.status = 'accepted')));
drop policy if exists scheduled_transactions_delete on public.scheduled_transactions;
create policy scheduled_transactions_delete on public.scheduled_transactions for delete to authenticated using ((select auth.jwt() ->> 'aal') = 'aal2' and (private.billix_is_business_owner(business_id) or exists (select 1 from public.business_partner_invites i where i.business_id = scheduled_transactions.business_id and i.invited_user_id = (select auth.uid()) and i.status = 'accepted')));
create or replace function private.process_due_billix_scheduled_transactions() returns integer language plpgsql security definer set search_path = '' as $$
declare v_row public.scheduled_transactions%rowtype; v_transaction_id uuid; v_count integer := 0;
begin
  for v_row in select * from public.scheduled_transactions where status = 'pending' and scheduled_at <= now() order by scheduled_at for update skip locked loop
    insert into public.transactions (business_id,item_id,kind,description,quantity,unit_price,transaction_date,note)
    values (v_row.business_id,null,v_row.kind,v_row.description,1,v_row.amount,(v_row.scheduled_at at time zone v_row.timezone_name)::date,v_row.note)
    returning id into v_transaction_id;
    update public.scheduled_transactions set status='completed',transaction_id=v_transaction_id,completed_at=now() where id=v_row.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end; $$;
revoke all on function private.process_due_billix_scheduled_transactions() from public, anon, authenticated;
select cron.schedule('billix-process-scheduled-transactions','* * * * *','select private.process_due_billix_scheduled_transactions();');

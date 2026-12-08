-- BILLIX Supabase schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.businesses(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,name text not null check(length(trim(name)) between 1 and 120),sector text,created_at timestamptz not null default now());
create table if not exists public.items(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id) on delete cascade,name text not null,kind text not null check(kind in ('income','expense')),unit_price numeric(14,2) not null check(unit_price>=0),unit text not null default 'adet',note text,created_at timestamptz not null default now());
create table if not exists public.transactions(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id) on delete cascade,item_id uuid references public.items(id) on delete set null,kind text not null check(kind in ('income','expense')),description text not null,quantity numeric(14,3) not null default 1 check(quantity>0),unit_price numeric(14,2) not null check(unit_price>=0),total_amount numeric(16,2) generated always as(round(quantity*unit_price,2)) stored,transaction_date date not null default current_date,note text,created_at timestamptz not null default now());
create index if not exists businesses_user_idx on public.businesses(user_id);
create index if not exists items_business_idx on public.items(business_id);
create index if not exists tx_business_date_idx on public.transactions(business_id,transaction_date desc);
alter table public.businesses enable row level security;
alter table public.items enable row level security;
alter table public.transactions enable row level security;
drop policy if exists "business_owner_all" on public.businesses;
create policy "business_owner_all" on public.businesses for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists "item_owner_all" on public.items;
create policy "item_owner_all" on public.items for all to authenticated using(exists(select 1 from public.businesses b where b.id=items.business_id and b.user_id=auth.uid())) with check(exists(select 1 from public.businesses b where b.id=items.business_id and b.user_id=auth.uid()));
drop policy if exists "transaction_owner_all" on public.transactions;
create policy "transaction_owner_all" on public.transactions for all to authenticated using(exists(select 1 from public.businesses b where b.id=transactions.business_id and b.user_id=auth.uid())) with check(exists(select 1 from public.businesses b where b.id=transactions.business_id and b.user_id=auth.uid()) and (item_id is null or exists(select 1 from public.items i where i.id=transactions.item_id and i.business_id=transactions.business_id)));
-- Prices are copied to each transaction; editing an item never rewrites history.
-- Fixed costs: create an expense item (e.g. Rent / month), then record each billing period once.
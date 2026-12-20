-- Billix secure business partnerships. Requires verified AAL2 for every operation.
begin;

create table if not exists public.business_partner_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  business_name text not null,
  invited_email text not null,
  invited_user_id uuid references auth.users(id) on delete set null,
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','revoked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint business_partner_invites_email_format
    check (position('@' in invited_email) > 1)
);

create index if not exists business_partner_invites_business_idx
  on public.business_partner_invites(business_id, created_at desc);
create index if not exists business_partner_invites_email_idx
  on public.business_partner_invites(lower(invited_email), status);
create index if not exists business_partner_invites_user_idx
  on public.business_partner_invites(invited_user_id, status);
create unique index if not exists business_partner_invites_one_live_invite
  on public.business_partner_invites(business_id, lower(invited_email))
  where status in ('pending','accepted');

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.billix_is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select exists (
    select 1
    from public.businesses b
    where b.id = p_business_id
      and b.user_id = (select auth.uid())
  );
$;

revoke all on function private.billix_is_business_owner(uuid) from public, anon;
grant execute on function private.billix_is_business_owner(uuid) to authenticated;

alter table public.business_partner_invites enable row level security;
revoke all on table public.business_partner_invites from anon, public, authenticated;
grant select on public.business_partner_invites to authenticated;
grant insert (business_id,business_name,invited_email,invited_by,status)
  on public.business_partner_invites to authenticated;
grant update (status,invited_user_id,responded_at)
  on public.business_partner_invites to authenticated;

drop policy if exists billix_partner_invites_visible on public.business_partner_invites;
drop policy if exists billix_partner_invites_insert_owner on public.business_partner_invites;
drop policy if exists billix_partner_invites_update_authorized on public.business_partner_invites;
drop policy if exists billix_partner_invites_require_aal2 on public.business_partner_invites;

create policy billix_partner_invites_require_aal2
on public.business_partner_invites as restrictive for all to authenticated
using ((select auth.jwt() ->> 'aal') = 'aal2')
with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy billix_partner_invites_visible
on public.business_partner_invites for select to authenticated
using (
  invited_by = (select auth.uid())
  or invited_user_id = (select auth.uid())
  or lower(invited_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
);

create policy billix_partner_invites_insert_owner
on public.business_partner_invites for insert to authenticated
with check (
  invited_by = (select auth.uid())
  and invited_user_id is null
  and status = 'pending'
  and private.billix_is_business_owner(business_id)
);

create policy billix_partner_invites_update_authorized
on public.business_partner_invites for update to authenticated
using (
  invited_by = (select auth.uid())
  or (
    status = 'pending'
    and lower(invited_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
)
with check (
  (
    status = 'revoked'
    and invited_by = (select auth.uid())
    and private.billix_is_business_owner(business_id)
  )
  or (
    status in ('accepted','declined')
    and invited_user_id = (select auth.uid())
    and lower(invited_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
);

drop policy if exists billix_partner_business_read on public.businesses;
create policy billix_partner_business_read
on public.businesses for select to authenticated
using (
  exists (
    select 1 from public.business_partner_invites i
    where i.business_id = businesses.id
      and i.invited_user_id = (select auth.uid())
      and i.status = 'accepted'
  )
);

drop policy if exists billix_partner_items_all on public.items;
create policy billix_partner_items_all
on public.items for all to authenticated
using (
  exists (
    select 1 from public.business_partner_invites i
    where i.business_id = items.business_id
      and i.invited_user_id = (select auth.uid())
      and i.status = 'accepted'
  )
)
with check (
  exists (
    select 1 from public.business_partner_invites i
    where i.business_id = items.business_id
      and i.invited_user_id = (select auth.uid())
      and i.status = 'accepted'
  )
);

drop policy if exists billix_partner_transactions_all on public.transactions;
create policy billix_partner_transactions_all
on public.transactions for all to authenticated
using (
  exists (
    select 1 from public.business_partner_invites i
    where i.business_id = transactions.business_id
      and i.invited_user_id = (select auth.uid())
      and i.status = 'accepted'
  )
)
with check (
  exists (
    select 1 from public.business_partner_invites i
    where i.business_id = transactions.business_id
      and i.invited_user_id = (select auth.uid())
      and i.status = 'accepted'
  )
  and (
    item_id is null
    or exists (
      select 1 from public.items it
      where it.id = transactions.item_id
        and it.business_id = transactions.business_id
    )
  )
);

create or replace function public.billix_send_partner_invite(
  p_business_id uuid,
  p_email text
) returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_email,'')));
  v_name text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Oturum bulunamadı.'; end if;
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'İki aşamalı doğrulama gerekli.';
  end if;
  if v_email = '' or position('@' in v_email) < 2 then
    raise exception 'Geçerli bir e-posta adresi gir.';
  end if;
  if v_email = lower(coalesce((select auth.jwt() ->> 'email'),'')) then
    raise exception 'Kendi hesabına ortaklık isteği gönderemezsin.';
  end if;
  select name into v_name from public.businesses
    where id = p_business_id and user_id = v_uid;
  if v_name is null then raise exception 'Bu işletme için davet gönderme yetkin yok.'; end if;
  insert into public.business_partner_invites
    (business_id,business_name,invited_email,invited_by,status)
  values (p_business_id,v_name,v_email,v_uid,'pending')
  returning id into v_id;
  return v_id;
exception
  when unique_violation then
    raise exception 'Bu e-posta adresi için bekleyen veya kabul edilmiş bir ortaklık zaten var.';
end;
$$;

create or replace function public.billix_respond_partner_invite(
  p_invite_id uuid,
  p_accept boolean
) returns void
language plpgsql
security invoker
set search_path = pg_catalog, public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce((select auth.jwt() ->> 'email'),''));
  v_invite public.business_partner_invites%rowtype;
begin
  if v_uid is null then raise exception 'Oturum bulunamadı.'; end if;
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'İki aşamalı doğrulama gerekli.';
  end if;
  select * into v_invite from public.business_partner_invites
    where id = p_invite_id for update;
  if not found or v_invite.status <> 'pending'
     or lower(v_invite.invited_email) <> v_email then
    raise exception 'Bu davet bulunamadı, artık geçerli değil veya bu hesap için gönderilmedi.';
  end if;
  update public.business_partner_invites
    set status = case when p_accept then 'accepted' else 'declined' end,
        invited_user_id = v_uid,
        responded_at = now()
    where id = p_invite_id;
end;
$$;

create or replace function public.billix_revoke_partner_invite(
  p_invite_id uuid
) returns void
language plpgsql
security invoker
set search_path = pg_catalog, public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Oturum bulunamadı.'; end if;
  if (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'İki aşamalı doğrulama gerekli.';
  end if;
  update public.business_partner_invites i
    set status = 'revoked', responded_at = now()
    where i.id = p_invite_id
      and i.status in ('pending','accepted')
      and exists (
        select 1 from public.businesses b
        where b.id = i.business_id and b.user_id = v_uid
      );
  if not found then raise exception 'Ortaklık kaydı bulunamadı veya bu işlem için yetkin yok.'; end if;
end;
$$;

revoke all on function public.billix_send_partner_invite(uuid,text) from public, anon;
revoke all on function public.billix_respond_partner_invite(uuid,boolean) from public, anon;
revoke all on function public.billix_revoke_partner_invite(uuid) from public, anon;
grant execute on function public.billix_send_partner_invite(uuid,text) to authenticated;
grant execute on function public.billix_respond_partner_invite(uuid,boolean) to authenticated;
grant execute on function public.billix_revoke_partner_invite(uuid) to authenticated;

commit;

create or replace function private.process_due_billix_scheduled_transactions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.scheduled_transactions%rowtype;
  v_transaction_id uuid;
  v_count integer := 0;
begin
  for v_row in
    select *
    from public.scheduled_transactions
    where status = 'pending'
      and scheduled_at <= now()
    order by scheduled_at
    for update skip locked
  loop
    insert into public.transactions (
      business_id, item_id, kind, description, quantity,
      unit_price, transaction_date, note
    )
    values (
      v_row.business_id, null, v_row.kind, v_row.description, 1,
      v_row.amount,
      (v_row.scheduled_at at time zone v_row.timezone_name)::date,
      v_row.note
    )
    returning id into v_transaction_id;

    update public.scheduled_transactions
    set status = 'completed',
        transaction_id = v_transaction_id,
        completed_at = now()
    where id = v_row.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function private.process_due_billix_scheduled_transactions() from public, anon, authenticated;
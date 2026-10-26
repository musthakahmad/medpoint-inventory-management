-- Customer order progress and item availability responses.
-- Apply this after SUPABASE_CUSTOMER_ORDERS.sql in the Supabase SQL Editor.

alter table public.customer_order_requests
  drop constraint if exists customer_order_requests_status_check;

alter table public.customer_order_requests
  add constraint customer_order_requests_status_check
  check (status in (
    'pending', 'confirmed', 'preparing', 'ready_for_pickup',
    'out_for_delivery', 'completed', 'rejected'
  ));

create or replace function public.update_customer_order_status(
  order_id_input uuid,
  status_input text,
  pharmacy_note_input text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace uuid;
  current_status text;
  order_items jsonb;
  updated_row public.customer_order_requests%rowtype;
  valid_transition boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in before updating an order'; end if;
  select workspace_id, status, items into target_workspace, current_status, order_items
    from public.customer_order_requests where id = order_id_input for update;
  if target_workspace is null then raise exception 'Order request not found'; end if;
  if coalesce(public.current_workspace_role(target_workspace), '') not in ('owner', 'manager', 'pharmacist') then
    raise exception 'Only pharmacy management or a pharmacist can update customer orders';
  end if;

  valid_transition :=
    (current_status = 'pending' and status_input in ('confirmed', 'rejected')) or
    (current_status = 'confirmed' and status_input = 'preparing') or
    (current_status = 'preparing' and status_input in ('ready_for_pickup', 'out_for_delivery')) or
    (current_status in ('ready_for_pickup', 'out_for_delivery') and status_input = 'completed');
  if not valid_transition then raise exception 'This order cannot move from % to %', current_status, status_input; end if;
  if status_input = 'confirmed' and exists (
    select 1 from jsonb_array_elements(order_items) as line(item)
    where line.item ->> 'customer_decision' = 'pending'
  ) then
    raise exception 'Wait for the customer to accept or decline each suggested replacement before confirming';
  end if;
  if status_input = 'confirmed' and not exists (
    select 1 from jsonb_array_elements(order_items) as line(item)
    where coalesce(line.item ->> 'availability', 'available') = 'available'
  ) then
    raise exception 'This order has no available items to confirm';
  end if;

  update public.customer_order_requests
    set status = status_input,
        pharmacy_note = left(coalesce(pharmacy_note_input, ''), 500),
        decided_by = auth.uid(),
        updated_at = now()
    where id = order_id_input
    returning * into updated_row;
  return jsonb_build_object(
    'id', updated_row.id,
    'status', updated_row.status,
    'order_number', updated_row.order_number,
    'updated_at', updated_row.updated_at
  );
end;
$$;

create or replace function public.update_customer_order_item(
  order_id_input uuid,
  product_id_input text,
  availability_input text,
  alternative_name_input text default null,
  alternative_price_input numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace uuid;
  current_status text;
  old_items jsonb;
  new_items jsonb;
  updated_total numeric(12,2);
  matched_count integer;
  updated_row public.customer_order_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in before updating an order'; end if;
  if availability_input not in ('available', 'unavailable', 'alternative_offered') then
    raise exception 'Choose available, unavailable, or suggest a replacement';
  end if;
  if availability_input = 'alternative_offered' and (
    coalesce(alternative_name_input, '') !~ '[^[:space:]]' or length(alternative_name_input) > 160 or
    alternative_price_input is null or alternative_price_input < 0 or alternative_price_input > 100000
  ) then raise exception 'Enter a replacement name and a valid price'; end if;

  select workspace_id, status, items into target_workspace, current_status, old_items
    from public.customer_order_requests where id = order_id_input for update;
  if target_workspace is null then raise exception 'Order request not found'; end if;
  if coalesce(public.current_workspace_role(target_workspace), '') not in ('owner', 'manager', 'pharmacist') then
    raise exception 'Only pharmacy staff can update item availability';
  end if;
  if current_status <> 'pending' then raise exception 'Item availability can only be updated before confirming the order'; end if;

  select count(*) into matched_count from jsonb_array_elements(old_items) as line(item)
    where line.item ->> 'product_id' = product_id_input;
  if matched_count <> 1 then raise exception 'Requested item was not found'; end if;

  select jsonb_agg(
    case when line.item ->> 'product_id' = product_id_input then
      case availability_input
        when 'alternative_offered' then line.item || jsonb_build_object(
          'availability', 'alternative_offered',
          'alternative_name', trim(alternative_name_input),
          'alternative_unit_price', alternative_price_input,
          'customer_decision', 'pending'
        )
        when 'unavailable' then (line.item - 'alternative_name' - 'alternative_unit_price') || jsonb_build_object(
          'availability', 'unavailable', 'customer_decision', 'not_required'
        )
        else (line.item - 'alternative_name' - 'alternative_unit_price') || jsonb_build_object(
          'availability', 'available', 'customer_decision', 'not_required'
        )
      end
    else line.item end order by line.ordinality
  ) into new_items
  from jsonb_array_elements(old_items) with ordinality as line(item, ordinality);

  select coalesce(sum((line.item ->> 'quantity')::numeric * (line.item ->> 'unit_price')::numeric), 0)
    into updated_total
    from jsonb_array_elements(new_items) as line(item)
    where coalesce(line.item ->> 'availability', 'available') = 'available';

  update public.customer_order_requests
    set items = new_items, estimated_total = round(updated_total, 2), updated_at = now()
    where id = order_id_input
    returning * into updated_row;
  return jsonb_build_object('id', updated_row.id, 'items', updated_row.items, 'estimated_total', updated_row.estimated_total);
end;
$$;

create or replace function public.respond_customer_order_alternative(
  order_id_input uuid,
  product_id_input text,
  accept_input boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_items jsonb;
  new_items jsonb;
  target_customer uuid;
  target_status text;
  updated_total numeric(12,2);
  matched_count integer;
  updated_row public.customer_order_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to respond to an order replacement'; end if;
  select customer_user_id, status, items into target_customer, target_status, old_items
    from public.customer_order_requests where id = order_id_input for update;
  if target_customer is null then raise exception 'Order request not found'; end if;
  if accept_input is null then raise exception 'Choose whether to accept the replacement'; end if;
  if target_customer <> auth.uid() then raise exception 'Only the customer who placed this request can respond'; end if;
  if target_status <> 'pending' then raise exception 'This order is no longer waiting for item decisions'; end if;
  select count(*) into matched_count from jsonb_array_elements(old_items) as line(item)
    where line.item ->> 'product_id' = product_id_input
      and line.item ->> 'availability' = 'alternative_offered'
      and line.item ->> 'customer_decision' = 'pending';
  if matched_count <> 1 then raise exception 'No replacement is waiting for this item'; end if;

  select jsonb_agg(
    case when line.item ->> 'product_id' = product_id_input then
      case when accept_input then
        (line.item || jsonb_build_object(
          'product_id', coalesce(line.item ->> 'alternative_product_id', 'alternative:' || (line.item ->> 'product_id')),
          'name', line.item ->> 'alternative_name',
          'unit_price', (line.item ->> 'alternative_unit_price')::numeric,
          'availability', 'available', 'customer_decision', 'accepted'
        ))
      else line.item || jsonb_build_object('availability', 'unavailable', 'customer_decision', 'declined') end
    else line.item end order by line.ordinality
  ) into new_items
  from jsonb_array_elements(old_items) with ordinality as line(item, ordinality);

  select coalesce(sum((line.item ->> 'quantity')::numeric * (line.item ->> 'unit_price')::numeric), 0)
    into updated_total
    from jsonb_array_elements(new_items) as line(item)
    where coalesce(line.item ->> 'availability', 'available') = 'available';
  update public.customer_order_requests
    set items = new_items, estimated_total = round(updated_total, 2), updated_at = now()
    where id = order_id_input
    returning * into updated_row;
  return jsonb_build_object('id', updated_row.id, 'items', updated_row.items, 'estimated_total', updated_row.estimated_total);
end;
$$;

revoke all on function public.update_customer_order_status(uuid, text, text) from public;
revoke all on function public.update_customer_order_item(uuid, text, text, text, numeric) from public;
revoke all on function public.respond_customer_order_alternative(uuid, text, boolean) from public;
grant execute on function public.update_customer_order_status(uuid, text, text) to authenticated;
grant execute on function public.update_customer_order_item(uuid, text, text, text, numeric) to authenticated;
grant execute on function public.respond_customer_order_alternative(uuid, text, boolean) to authenticated;

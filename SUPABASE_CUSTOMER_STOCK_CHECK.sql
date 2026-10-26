-- Connect MedPoint customer checkout to the live staff inventory snapshot.
-- Apply after SUPABASE_CUSTOMER_ORDERS.sql and SUPABASE_INVENTIQ_MIGRATION.sql.
-- Orders are checked against stock and price but do not reserve or deduct stock.

create or replace function public.submit_customer_order(
  customer_name_input text,
  customer_phone_input text,
  delivery_address_input text,
  delivery_city_input text,
  delivery_pincode_input text,
  items_input jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace uuid;
  target_business uuid;
  workspace_payload jsonb;
  new_order_id uuid := gen_random_uuid();
  next_order_number text;
  line jsonb;
  inventory_item jsonb;
  batch jsonb;
  line_count integer;
  line_quantity integer;
  available_quantity integer;
  line_price numeric;
  total_estimate numeric := 0;
  stored_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in with your mobile number before placing an order request'; end if;
  if coalesce(customer_name_input, '') !~ '[^[:space:]]' or length(customer_name_input) > 100 then raise exception 'Enter a valid customer name'; end if;
  if customer_phone_input is distinct from (auth.jwt() ->> 'phone') then raise exception 'The verified mobile number does not match this account'; end if;
  if coalesce(delivery_address_input, '') !~ '[^[:space:]]' or length(delivery_address_input) > 300 then raise exception 'Enter a valid delivery address'; end if;
  if coalesce(delivery_city_input, '') !~ '[^[:space:]]' or length(delivery_city_input) > 100 then raise exception 'Enter a valid city'; end if;
  if delivery_pincode_input is null or delivery_pincode_input !~ '^[0-9]{6}$' then raise exception 'Enter a valid 6-digit PIN code'; end if;
  if jsonb_typeof(items_input) is distinct from 'array' then raise exception 'The basket is invalid'; end if;

  line_count := jsonb_array_length(items_input);
  if line_count < 1 or line_count > 30 then raise exception 'Your basket must contain between 1 and 30 product types'; end if;

  select w.id, b.id into target_workspace, target_business
  from public.workspaces w
  join public.businesses b on b.workspace_id = w.id and b.business_type = 'medical'
  where w.customer_store_enabled = true and b.active and b.shop_enabled
  limit 1;
  if target_workspace is null then raise exception 'The pharmacy has not enabled online order requests yet'; end if;

  -- Read one consistent inventory snapshot for the entire basket.
  select payload into workspace_payload
  from public.workspace_state
  where workspace_id = target_workspace
  for share;
  if workspace_payload is null or jsonb_typeof(workspace_payload -> 'medicines') is distinct from 'array' then
    raise exception 'The pharmacy stock catalogue is not available right now';
  end if;

  for line in select item from jsonb_array_elements(items_input) as items(item) loop
    if jsonb_typeof(line -> 'product_id') is distinct from 'string'
      or jsonb_typeof(line -> 'quantity') is distinct from 'number' then
      raise exception 'A basket item is invalid';
    end if;
    if (line ->> 'quantity')::numeric < 1 or (line ->> 'quantity')::numeric > 20
      or (line ->> 'quantity')::numeric <> trunc((line ->> 'quantity')::numeric) then
      raise exception 'A basket quantity must be a whole number from 1 to 20';
    end if;
    line_quantity := (line ->> 'quantity')::integer;

    select medicine into inventory_item
    from jsonb_array_elements(workspace_payload -> 'medicines') as products(medicine)
    where medicine ->> 'id' = line ->> 'product_id'
    limit 1;
    if inventory_item is null then
      raise exception 'This product is not listed in the pharmacy stock catalogue. Please remove it or contact the pharmacy.';
    end if;
    if coalesce((inventory_item ->> 'requiresPrescription')::boolean, false) then
      raise exception 'Prescription-only products must be handled by pharmacy staff';
    end if;

    if jsonb_typeof(inventory_item -> 'batches') = 'array'
      and jsonb_array_length(inventory_item -> 'batches') > 0 then
      available_quantity := 0;
      for batch in select item from jsonb_array_elements(inventory_item -> 'batches') as batches(item) loop
        if coalesce(batch ->> 'quantity', '') ~ '^[0-9]+$'
          and (batch ->> 'quantity')::integer > 0
          and coalesce(batch ->> 'expiryDate', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          and (batch ->> 'expiryDate')::date >= current_date then
          available_quantity := available_quantity + (batch ->> 'quantity')::integer;
        end if;
      end loop;
    else
      available_quantity := greatest(0, coalesce(nullif(inventory_item ->> 'stock', '')::integer, 0));
    end if;

    if available_quantity < line_quantity then
      raise exception 'Only % of % are currently available. Please update your basket and try again.',
        available_quantity, coalesce(inventory_item ->> 'name', 'this product');
    end if;

    line_price := coalesce(nullif(inventory_item ->> 'price', '')::numeric, 0);
    if line_price < 0 or line_price > 100000 then raise exception 'The pharmacy price for a basket item is invalid'; end if;
    total_estimate := total_estimate + line_quantity * line_price;
    stored_items := stored_items || jsonb_build_array(jsonb_build_object(
      'product_id', inventory_item ->> 'id',
      'name', inventory_item ->> 'name',
      'quantity', line_quantity,
      'unit_price', line_price
    ));
  end loop;

  if line_count <> (select count(distinct item ->> 'product_id') from jsonb_array_elements(items_input) as items(item)) then
    raise exception 'Remove duplicate products from your basket and try again';
  end if;

  next_order_number := 'MP-' || upper(substr(replace(new_order_id::text, '-', ''), 1, 10));
  insert into public.customer_order_requests (
    id, order_number, workspace_id, business_id, customer_user_id, customer_name, customer_phone,
    delivery_address, delivery_city, delivery_pincode, items, estimated_total
  ) values (
    new_order_id, next_order_number, target_workspace, target_business, auth.uid(), trim(customer_name_input),
    customer_phone_input, trim(delivery_address_input), trim(delivery_city_input),
    delivery_pincode_input, stored_items, round(total_estimate, 2)
  );

  return jsonb_build_object(
    'id', new_order_id,
    'order_number', next_order_number,
    'status', 'pending',
    'estimated_total', round(total_estimate, 2)
  );
end;
$$;

revoke all on function public.submit_customer_order(text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_customer_order(text, text, text, text, text, jsonb) to authenticated;

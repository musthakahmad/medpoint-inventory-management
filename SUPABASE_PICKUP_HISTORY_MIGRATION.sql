-- Adds customer pickup/delivery preference and keeps history readable through
-- the existing customer_order_requests row-level security policy.
-- Apply after SUPABASE_CUSTOMER_STOCK_CHECK.sql.

alter table public.customer_order_requests
  add column if not exists fulfillment_method text not null default 'delivery';

alter table public.customer_order_requests
  drop constraint if exists customer_order_requests_fulfillment_method_check;
alter table public.customer_order_requests
  add constraint customer_order_requests_fulfillment_method_check
  check (fulfillment_method in ('pickup', 'delivery'));

create or replace function public.submit_customer_order_with_fulfillment(
  customer_name_input text,
  customer_phone_input text,
  fulfillment_method_input text,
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
  result jsonb;
begin
  if fulfillment_method_input is null or fulfillment_method_input not in ('pickup', 'delivery') then
    raise exception 'Choose pharmacy pickup or home delivery';
  end if;
  if fulfillment_method_input = 'delivery' and (
    lower(trim(coalesce(delivery_city_input, ''))) <> 'sullia'
    or delivery_pincode_input <> '574239'
  ) then
    raise exception 'Home delivery is currently available only in Sullia, D.K. (PIN 574239)';
  end if;

  -- Reuse the existing server-side stock and price checks. For pickup, pass
  -- the pharmacy location as the legacy address fields required by that RPC.
  result := public.submit_customer_order(
    customer_name_input,
    customer_phone_input,
    case when fulfillment_method_input = 'pickup' then 'Customer pickup at MedPoint Pharmacy' else delivery_address_input end,
    case when fulfillment_method_input = 'pickup' then 'Sullia' else delivery_city_input end,
    case when fulfillment_method_input = 'pickup' then '574239' else delivery_pincode_input end,
    items_input
  );

  update public.customer_order_requests
    set fulfillment_method = fulfillment_method_input,
        delivery_address = case when fulfillment_method_input = 'pickup' then 'Pickup at MedPoint Pharmacy, Opp. KSRTC Bus Stand, Sullia, D.K.' else delivery_address end,
        delivery_city = case when fulfillment_method_input = 'pickup' then 'Sullia' else delivery_city end,
        delivery_pincode = case when fulfillment_method_input = 'pickup' then '574239' else delivery_pincode end
    where id = (result ->> 'id')::uuid
      and customer_user_id = auth.uid();

  return result || jsonb_build_object('fulfillment_method', fulfillment_method_input);
end;
$$;

revoke all on function public.submit_customer_order_with_fulfillment(text, text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_customer_order_with_fulfillment(text, text, text, text, text, text, jsonb) to authenticated;

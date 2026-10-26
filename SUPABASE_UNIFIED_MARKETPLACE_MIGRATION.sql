-- Atomic multi-department checkout for the unified InventIQ storefront.
-- Apply after SUPABASE_INVENTIQ_MIGRATION.sql and existing customer-order migrations.
create or replace function public.submit_unified_customer_order(
  customer_name_input text,
  customer_phone_input text,
  delivery_address_input text,
  delivery_city_input text,
  delivery_pincode_input text,
  order_groups_input jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  order_group jsonb;
  order_result jsonb;
  orders_result jsonb := '[]'::jsonb;
  shop_slug text;
begin
  if auth.uid() is null then
    raise exception 'Sign in with your mobile number before placing an order request';
  end if;
  if jsonb_typeof(order_groups_input) is distinct from 'array' then
    raise exception 'Your basket must contain products from 1 to 3 departments';
  end if;
  if jsonb_array_length(order_groups_input) not between 1 and 3 then
    raise exception 'Your basket must contain products from 1 to 3 departments';
  end if;
  if (select count(*) from jsonb_array_elements(order_groups_input)) <>
     (select count(distinct value->>'shop_slug') from jsonb_array_elements(order_groups_input)) then
    raise exception 'A department appears more than once in the basket';
  end if;

  for order_group in select value from jsonb_array_elements(order_groups_input)
  loop
    shop_slug := order_group->>'shop_slug';
    if coalesce(shop_slug, '') = '' or jsonb_typeof(order_group->'items') is distinct from 'array' then
      raise exception 'A department basket is invalid';
    end if;
    order_result := public.submit_customer_order_for_business(
      shop_slug,
      customer_name_input,
      customer_phone_input,
      delivery_address_input,
      delivery_city_input,
      delivery_pincode_input,
      order_group->'items'
    );
    orders_result := orders_result || jsonb_build_array(order_result);
  end loop;
  return orders_result;
end;
$$;
revoke all on function public.submit_unified_customer_order(text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_unified_customer_order(text, text, text, text, text, jsonb) to authenticated;

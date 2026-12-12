-- Fix customer checkout when Supabase's phone claim and browser phone differ
-- only by formatting (for example +91... versus 91...).
-- Compare normalized digits, then pass the verified JWT phone to the existing
-- order function so its strict check and saved order use the canonical value.

create or replace function public.submit_customer_order_with_options(
  customer_name_input text,
  customer_phone_input text,
  fulfillment_method_input text,
  prescription_path_input text,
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
  verified_phone text := auth.jwt() ->> 'phone';
begin
  if auth.uid() is null then
    raise exception 'Sign in before placing an order request';
  end if;

  if regexp_replace(coalesce(customer_phone_input, ''), '[^0-9]', '', 'g')
    is distinct from regexp_replace(coalesce(verified_phone, ''), '[^0-9]', '', 'g') then
    raise exception 'The verified mobile number does not match this account';
  end if;

  if fulfillment_method_input is null or fulfillment_method_input not in ('pickup', 'delivery') then
    raise exception 'Choose pharmacy pickup or home delivery';
  end if;

  if fulfillment_method_input = 'delivery'
    and (lower(trim(coalesce(delivery_city_input, ''))) <> 'sullia' or delivery_pincode_input <> '574239') then
    raise exception 'Home delivery is currently available only in Sullia, D.K. (PIN 574239)';
  end if;

  result := public.submit_customer_order_with_prescription(
    customer_name_input,
    verified_phone,
    prescription_path_input,
    case when fulfillment_method_input = 'pickup' then 'Customer pickup at MedPoint Pharmacy' else delivery_address_input end,
    case when fulfillment_method_input = 'pickup' then 'Sullia' else delivery_city_input end,
    case when fulfillment_method_input = 'pickup' then '574239' else delivery_pincode_input end,
    items_input
  );

  update public.customer_order_requests
  set fulfillment_method = fulfillment_method_input,
      delivery_address = case when fulfillment_method_input = 'pickup'
        then 'Pickup at MedPoint Pharmacy, Opp. KSRTC Bus Stand, Sullia, D.K.'
        else delivery_address end
  where id = (result ->> 'id')::uuid
    and customer_user_id = auth.uid();

  return result || jsonb_build_object('fulfillment_method', fulfillment_method_input);
end;
$$;

revoke all on function public.submit_customer_order_with_options(text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_customer_order_with_options(text, text, text, text, text, text, text, jsonb) to authenticated;

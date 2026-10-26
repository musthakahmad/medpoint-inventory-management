-- InventIQ multi-business extension for the existing MedPoint Supabase project.
-- Apply only after SUPABASE_SETUP.sql, SUPABASE_CUSTOMER_AUTH.sql, and
-- SUPABASE_CUSTOMER_ORDERS.sql. This migration is additive and keeps the
-- existing workspace snapshots, OTP provider settings, and POS payment flow.

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null unique,
  business_type text not null check (business_type in ('clothing', 'grocery', 'medical', 'electronics')),
  logo_url text not null default '',
  contact_phone text not null default '',
  address text not null default '',
  active boolean not null default true,
  shop_enabled boolean not null default false,
  delivery_enabled boolean not null default true,
  pickup_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Also update the allowed types when this file is applied to an existing install.
alter table public.businesses drop constraint if exists businesses_business_type_check;
alter table public.businesses add constraint businesses_business_type_check
  check (business_type in ('clothing', 'grocery', 'medical', 'electronics'));

create index if not exists businesses_owner_idx on public.businesses(owner_id, created_at);
create index if not exists businesses_type_active_idx on public.businesses(business_type, active);

alter table public.businesses enable row level security;
drop policy if exists "Members can view business profile" on public.businesses;
create policy "Members can view business profile" on public.businesses
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "Public can view enabled business shops" on public.businesses;
create policy "Public can view enabled business shops" on public.businesses
  for select to anon, authenticated using (active and shop_enabled);
drop policy if exists "Owners can update business profile" on public.businesses;
create policy "Owners can update business profile" on public.businesses
  for update to authenticated
  using (public.current_workspace_role(workspace_id) = 'owner')
  with check (public.current_workspace_role(workspace_id) = 'owner');
grant select on public.businesses to anon, authenticated;
grant update on public.businesses to authenticated;

-- Represent existing pharmacy workspaces as Medical businesses without moving
-- or deleting any workspace payload or customer order data.
insert into public.businesses (workspace_id, owner_id, name, slug, business_type, shop_enabled)
select w.id, w.owner_id, w.name,
  coalesce(nullif(trim(both '-' from regexp_replace(lower(w.name), '[^a-z0-9]+', '-', 'g')), ''), 'business')
    || '-' || left(replace(w.id::text, '-', ''), 8),
  'medical', coalesce(w.customer_store_enabled, false)
from public.workspaces w
on conflict (workspace_id) do nothing;

-- The original signup trigger creates the pharmacy workspace. Extend it so
-- future owner accounts also receive a Medical business profile by default.
create or replace function public.create_medpoint_workspace_for_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  new_workspace_id uuid;
  display_name text;
  business_slug text;
begin
  if new.raw_user_meta_data ->> 'account_type' = 'customer' then return new; end if;
  display_name := coalesce(nullif(new.raw_user_meta_data ->> 'workspace_name', ''), 'My Pharmacy');
  insert into public.workspaces (name, owner_id) values (display_name, new.id)
    returning id into new_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (new_workspace_id, new.id, 'owner');
  insert into public.workspace_state (workspace_id, payload, updated_by)
    values (new_workspace_id, '{}'::jsonb, new.id);
  business_slug := coalesce(nullif(trim(both '-' from regexp_replace(lower(display_name), '[^a-z0-9]+', '-', 'g')), ''), 'business')
    || '-' || left(replace(new_workspace_id::text, '-', ''), 8);
  insert into public.businesses (workspace_id, owner_id, name, slug, business_type)
    values (new_workspace_id, new.id, display_name, business_slug, 'medical');
  return new;
end;
$$;

-- One workspace remains one business. The owner can create additional
-- workspaces/businesses through the guarded RPC below.
create or replace function public.create_inventiq_business(name_input text, type_input text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  new_workspace_id uuid := gen_random_uuid();
  new_business_id uuid;
  clean_name text := trim(coalesce(name_input, ''));
  business_slug text;
begin
  if auth.uid() is null then raise exception 'Sign in to create a business'; end if;
  if not exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.role = 'owner'
  ) then raise exception 'Only an owner can create another business'; end if;
  if length(clean_name) not between 1 and 120 then raise exception 'Enter a business name up to 120 characters'; end if;
  if type_input not in ('clothing', 'grocery', 'medical', 'electronics') then raise exception 'Choose Clothing, Grocery, Medical, or Electronics'; end if;
  business_slug := coalesce(nullif(trim(both '-' from regexp_replace(lower(clean_name), '[^a-z0-9]+', '-', 'g')), ''), 'business')
    || '-' || left(replace(new_workspace_id::text, '-', ''), 8);

  insert into public.workspaces (id, name, owner_id) values (new_workspace_id, clean_name, auth.uid());
  insert into public.workspace_members (workspace_id, user_id, role) values (new_workspace_id, auth.uid(), 'owner');
  insert into public.workspace_state (workspace_id, payload, updated_by)
    values (new_workspace_id, '{}'::jsonb, auth.uid());
  insert into public.businesses (workspace_id, owner_id, name, slug, business_type)
    values (new_workspace_id, auth.uid(), clean_name, business_slug, type_input)
    returning id into new_business_id;

  perform public.seed_inventiq_business_products(new_business_id, type_input);

  return jsonb_build_object('id', new_business_id, 'workspace_id', new_workspace_id,
    'name', clean_name, 'slug', business_slug, 'business_type', type_input);
end;
$$;
revoke all on function public.create_inventiq_business(text, text) from public;
grant execute on function public.create_inventiq_business(text, text) to authenticated;

create table if not exists public.business_products (
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id text not null,
  name text not null check (length(trim(name)) between 1 and 160),
  description text not null default '',
  sku text not null default '',
  category text not null default 'General',
  image_url text not null default '',
  purchase_cost numeric(12,2) not null default 0 check (purchase_cost >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  minimum_stock integer not null default 0 check (minimum_stock >= 0),
  unit text not null default 'piece',
  supplier_name text not null default '',
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  requires_prescription boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, product_id)
);
alter table public.business_products add column if not exists supplier_name text not null default '';
create index if not exists business_products_catalog_idx on public.business_products(business_id, active, category);
create index if not exists business_products_low_stock_idx on public.business_products(business_id, stock_quantity, minimum_stock);
alter table public.business_products enable row level security;
drop policy if exists "Members read business products" on public.business_products;
create policy "Members read business products" on public.business_products
  for select to authenticated using (
    exists (select 1 from public.businesses b where b.id = business_id and public.is_workspace_member(b.workspace_id))
  );
drop policy if exists "Public reads active products in enabled shops" on public.business_products;
create policy "Public reads active products in enabled shops" on public.business_products
  for select to anon, authenticated using (
    active and exists (select 1 from public.businesses b where b.id = business_id and b.active and b.shop_enabled)
  );
drop policy if exists "Managers maintain business products" on public.business_products;
create policy "Managers maintain business products" on public.business_products
  for all to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and public.current_workspace_role(b.workspace_id) in ('owner', 'manager', 'pharmacist')))
  with check (exists (select 1 from public.businesses b where b.id = business_id and public.current_workspace_role(b.workspace_id) in ('owner', 'manager', 'pharmacist')));
grant select on public.business_products to anon, authenticated;
grant insert, update, delete on public.business_products to authenticated;

-- Give a newly created Clothing or Grocery business a useful, clearly
-- replaceable starter catalogue. These are example prices and stock values.
create or replace function public.seed_inventiq_business_products(business_id_input uuid, type_input text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target_workspace uuid;
  inserted_count integer;
begin
  select workspace_id into target_workspace from public.businesses
    where id = business_id_input and business_type = type_input and active;
  if target_workspace is null or public.current_workspace_role(target_workspace) <> 'owner' then
    raise exception 'Only this business owner can seed its starter catalogue';
  end if;
  if type_input not in ('clothing', 'grocery') then return 0; end if;

  if type_input = 'clothing' then
    insert into public.business_products (business_id, product_id, name, description, sku, category, image_url, purchase_cost, selling_price, stock_quantity, minimum_stock, unit, attributes)
    values
      (business_id_input, 'starter-cl-tee', 'Everyday Cotton T-Shirt', 'Soft regular-fit cotton T-shirt for daily wear.', 'CL-TEE-001', 'T-Shirts', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=82', 240, 399, 18, 3, 'piece', '{"size":"S, M, L, XL","colour":"Black, White, Navy","style":"Regular fit"}'::jsonb),
      (business_id_input, 'starter-cl-shirt', 'Casual Cotton Shirt', 'Breathable button-down shirt for work and weekends.', 'CL-SHR-001', 'Shirts', 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=82', 560, 899, 12, 2, 'piece', '{"size":"M, L, XL","colour":"Blue, White","style":"Casual"}'::jsonb),
      (business_id_input, 'starter-cl-hoodie', 'Classic Fleece Hoodie', 'Comfortable lightweight hoodie for cooler days.', 'CL-HOD-001', 'Outerwear', 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=82', 760, 1199, 8, 2, 'piece', '{"size":"M, L, XL","colour":"Grey, Black","style":"Hoodie"}'::jsonb),
      (business_id_input, 'starter-cl-jeans', 'Straight-Fit Denim Jeans', 'Everyday mid-rise denim with a straight leg.', 'CL-JNS-001', 'Bottoms', 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=82', 930, 1499, 10, 2, 'piece', '{"size":"30, 32, 34, 36","colour":"Indigo","style":"Straight fit"}'::jsonb),
      (business_id_input, 'starter-cl-sneakers', 'Everyday Sneakers', 'Lightweight casual sneakers with a cushioned sole.', 'CL-SNK-001', 'Footwear', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=82', 1120, 1799, 7, 2, 'pair', '{"size":"7, 8, 9, 10","colour":"Red, White","style":"Casual"}'::jsonb)
    on conflict (business_id, product_id) do nothing;
    insert into public.business_products (business_id, product_id, name, description, sku, category, image_url, purchase_cost, selling_price, stock_quantity, minimum_stock, unit, attributes)
    values
      (business_id_input, 'starter-cl-polo', 'Classic Cotton Polo T-Shirt', 'Cotton polo with a comfortable regular fit.', 'CL-POL-001', 'T-Shirts', 'https://images.unsplash.com/photo-1625910513413-5fc45e7d0c27?auto=format&fit=crop&w=900&q=82', 330, 549, 14, 3, 'piece', '{"size":"S, M, L, XL","colour":"Navy, White","style":"Polo"}'::jsonb),
      (business_id_input, 'starter-cl-kurta', 'Everyday Cotton Kurta', 'Lightweight straight-cut cotton kurta.', 'CL-KUR-001', 'Ethnic wear', 'https://images.unsplash.com/photo-1583391733956-6c78276477e7?auto=format&fit=crop&w=900&q=82', 510, 799, 9, 2, 'piece', '{"size":"S, M, L, XL","colour":"Blue, Maroon","style":"Straight cut"}'::jsonb),
      (business_id_input, 'starter-cl-leggings', 'Stretch Cotton Leggings', 'Soft stretch cotton leggings for daily wear.', 'CL-LEG-001', 'Bottoms', 'https://images.unsplash.com/photo-1506629905607-d9d9e3d7f1f8?auto=format&fit=crop&w=900&q=82', 260, 449, 15, 3, 'piece', '{"size":"S, M, L, XL","colour":"Black, Navy","style":"Stretch fit"}'::jsonb),
      (business_id_input, 'starter-cl-jacket', 'Lightweight Denim Jacket', 'Classic button-front denim jacket.', 'CL-JKT-001', 'Outerwear', 'https://images.unsplash.com/photo-1543076447-215ad9ba6923?auto=format&fit=crop&w=900&q=82', 980, 1599, 6, 2, 'piece', '{"size":"M, L, XL","colour":"Blue","style":"Regular fit"}'::jsonb),
      (business_id_input, 'starter-cl-chinos', 'Everyday Chino Trousers', 'Comfortable cotton-blend trousers for work or casual wear.', 'CL-TRS-001', 'Bottoms', 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=82', 680, 1099, 8, 2, 'piece', '{"size":"30, 32, 34, 36","colour":"Beige, Navy","style":"Slim fit"}'::jsonb),
      (business_id_input, 'starter-cl-socks', 'Cotton Ankle Socks · Pack of 3', 'Everyday breathable cotton-blend ankle socks.', 'CL-SOC-001', 'Accessories', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=82', 140, 249, 20, 4, 'pack', '{"size":"Free size","colour":"Black, White, Grey","style":"Ankle"}'::jsonb),
      (business_id_input, 'starter-cl-cap', 'Classic Cotton Cap', 'Adjustable cotton cap with a curved brim.', 'CL-CAP-001', 'Accessories', 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=82', 210, 349, 11, 2, 'piece', '{"size":"Adjustable","colour":"Black, Khaki","style":"Baseball cap"}'::jsonb),
      (business_id_input, 'starter-cl-dress', 'Floral Casual Dress', 'Lightweight everyday dress with a relaxed fit.', 'CL-DRS-001', 'Dresses', 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&q=82', 790, 1299, 7, 2, 'piece', '{"size":"S, M, L, XL","colour":"Floral print","style":"Casual"}'::jsonb),
      (business_id_input, 'starter-cl-cardigan', 'Soft Knit Cardigan', 'Layering cardigan with a comfortable knit finish.', 'CL-CAR-001', 'Outerwear', 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=82', 880, 1399, 6, 2, 'piece', '{"size":"M, L, XL","colour":"Cream, Grey","style":"Knit"}'::jsonb),
      (business_id_input, 'starter-cl-tote', 'Everyday Canvas Tote Bag', 'Reusable canvas carry bag for daily essentials.', 'CL-TOT-001', 'Accessories', 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=82', 240, 399, 13, 3, 'piece', '{"size":"One size","colour":"Natural, Black","style":"Tote"}'::jsonb)
    on conflict (business_id, product_id) do nothing;
  elsif type_input = 'grocery' then
    insert into public.business_products (business_id, product_id, name, description, sku, category, image_url, purchase_cost, selling_price, stock_quantity, minimum_stock, unit, attributes)
    values
      (business_id_input, 'starter-gr-rice', 'Everyday Rice', 'Long-grain rice for everyday home cooking.', 'GR-RIC-001', 'Staples', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=82', 520, 650, 24, 4, 'packet', '{"weight_or_volume":"10 kg","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-dal', 'Toor Dal', 'Kitchen staple, cleaned and packed.', 'GR-DAL-001', 'Staples', 'https://images.unsplash.com/photo-1515543904379-3d757ffee810?auto=format&fit=crop&w=900&q=82', 125, 165, 30, 5, 'packet', '{"weight_or_volume":"1 kg","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-oil', 'Sunflower Cooking Oil', 'Refined sunflower oil for everyday cooking.', 'GR-OIL-001', 'Cooking essentials', 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=900&q=82', 122, 155, 20, 4, 'litre', '{"weight_or_volume":"1 litre","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-milk', 'Fresh Toned Milk', 'Pasteurised milk. Keep refrigerated.', 'GR-MLK-001', 'Dairy', 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=900&q=82', 49, 62, 16, 3, 'litre', '{"weight_or_volume":"1 litre","expiry_date":"Check pack"}'::jsonb),
      (business_id_input, 'starter-gr-apples', 'Fresh Apples', 'Crisp seasonal apples, sold by weight.', 'GR-APL-001', 'Fresh produce', 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=82', 135, 180, 14, 3, 'kg', '{"weight_or_volume":"per kg","batch":"Seasonal"}'::jsonb)
    on conflict (business_id, product_id) do nothing;
    insert into public.business_products (business_id, product_id, name, description, sku, category, image_url, purchase_cost, selling_price, stock_quantity, minimum_stock, unit, attributes)
    values
      (business_id_input, 'starter-gr-atta', 'Whole Wheat Atta', 'Whole wheat flour for everyday cooking.', 'GR-ATT-001', 'Staples', 'https://images.unsplash.com/photo-1627485937980-221c88ac04f9?auto=format&fit=crop&w=900&q=82', 210, 275, 18, 4, 'packet', '{"weight_or_volume":"5 kg","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-sugar', 'Refined Sugar', 'Fine-grain sugar for tea and cooking.', 'GR-SUG-001', 'Staples', 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&w=900&q=82', 36, 48, 28, 5, 'kg', '{"weight_or_volume":"1 kg","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-tea', 'Assam Black Tea', 'Strong black tea leaves for daily brewing.', 'GR-TEA-001', 'Beverages', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=900&q=82', 105, 145, 16, 3, 'packet', '{"weight_or_volume":"250 g","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-eggs', 'Farm Fresh Eggs', 'Fresh eggs. Keep refrigerated and check the carton date.', 'GR-EGG-001', 'Dairy & eggs', 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=900&q=82', 58, 78, 12, 3, 'pack', '{"weight_or_volume":"6 eggs","expiry_date":"Check pack"}'::jsonb),
      (business_id_input, 'starter-gr-bread', 'Whole Wheat Bread', 'Sliced whole wheat loaf for everyday meals.', 'GR-BRD-001', 'Bakery', 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=82', 38, 55, 10, 2, 'loaf', '{"weight_or_volume":"400 g","expiry_date":"Check pack"}'::jsonb),
      (business_id_input, 'starter-gr-onions', 'Fresh Red Onions', 'Kitchen staple, sold by weight.', 'GR-ONI-001', 'Fresh produce', 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=82', 27, 40, 25, 5, 'kg', '{"weight_or_volume":"per kg","batch":"Seasonal"}'::jsonb),
      (business_id_input, 'starter-gr-tomatoes', 'Fresh Tomatoes', 'Ripe tomatoes for cooking and salads.', 'GR-TOM-001', 'Fresh produce', 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=900&q=82', 23, 36, 20, 4, 'kg', '{"weight_or_volume":"per kg","batch":"Seasonal"}'::jsonb),
      (business_id_input, 'starter-gr-bananas', 'Fresh Bananas', 'Ripe bananas sold by weight.', 'GR-BAN-001', 'Fresh produce', 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=82', 42, 60, 18, 4, 'kg', '{"weight_or_volume":"per kg","batch":"Seasonal"}'::jsonb),
      (business_id_input, 'starter-gr-coffee', 'Ground Coffee', 'Roasted ground coffee for everyday brewing.', 'GR-COF-001', 'Beverages', 'https://images.unsplash.com/photo-1559525839-b184a4d698c7?auto=format&fit=crop&w=900&q=82', 165, 220, 12, 2, 'packet', '{"weight_or_volume":"200 g","batch":"Sample batch"}'::jsonb),
      (business_id_input, 'starter-gr-dishwash', 'Dishwashing Liquid', 'Everyday dishwashing liquid for household cleaning.', 'GR-DWS-001', 'Household essentials', 'https://images.unsplash.com/photo-1585421514284-efb74c2b69ba?auto=format&fit=crop&w=900&q=82', 59, 85, 14, 3, 'bottle', '{"weight_or_volume":"500 ml"}'::jsonb)
    on conflict (business_id, product_id) do nothing;
  end if;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;
revoke all on function public.seed_inventiq_business_products(uuid, text) from public;
revoke all on function public.seed_inventiq_business_products(uuid, text) from anon, authenticated;

-- Owner-only idempotent refresh for stores created with an earlier catalog version.
create or replace function public.refresh_inventiq_starter_products(business_id_input uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target_workspace uuid;
  target_type text;
begin
  if auth.uid() is null then raise exception 'Sign in as the business owner to refresh sample products'; end if;
  select workspace_id, business_type into target_workspace, target_type
    from public.businesses where id = business_id_input and active;
  if target_workspace is null or public.current_workspace_role(target_workspace) <> 'owner' then
    raise exception 'Only this business owner can add the sample products';
  end if;
  return public.seed_inventiq_business_products(business_id_input, target_type);
end;
$$;
revoke all on function public.refresh_inventiq_starter_products(uuid) from public;
grant execute on function public.refresh_inventiq_starter_products(uuid) to authenticated;

-- Preserve the old medicine snapshot and mirror its public-safe fields into the
-- catalog. The workspace snapshot remains the source of truth for the existing
-- MedPoint inventory screens and batch logic.
insert into public.business_products (
  business_id, product_id, name, description, sku, category, image_url,
  purchase_cost, selling_price, stock_quantity, minimum_stock, unit,
  attributes, requires_prescription, active
)
select b.id, p->>'id', coalesce(p->>'name', 'Medicine'),
  coalesce(p->>'description', ''), coalesce(p->>'code', ''), coalesce(p->>'category', 'Medicines'),
  coalesce(p->>'image', ''), coalesce(nullif(p->>'costPrice', '')::numeric, 0),
  coalesce(nullif(p->>'price', '')::numeric, 0), coalesce(nullif(p->>'stock', '')::integer, 0),
  coalesce(nullif(p->>'minStockThreshold', '')::integer, 0), coalesce(p->>'form', 'unit'),
  p, coalesce((p->>'requiresPrescription')::boolean, false), true
from public.workspace_state s
join public.businesses b on b.workspace_id = s.workspace_id and b.business_type = 'medical'
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(s.payload->'medicines') = 'array' then s.payload->'medicines' else '[]'::jsonb end
) p
where p ? 'id'
on conflict (business_id, product_id) do nothing;

-- Add business ownership to existing online requests; they stay in their same
-- workspace and retain the same order numbers/status/history.
alter table public.customer_order_requests add column if not exists business_id uuid;
update public.customer_order_requests r set business_id = b.id
from public.businesses b where r.business_id is null and b.workspace_id = r.workspace_id;
alter table public.customer_order_requests alter column business_id set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'customer_order_requests_business_id_fkey') then
    alter table public.customer_order_requests add constraint customer_order_requests_business_id_fkey
      foreign key (business_id) references public.businesses(id) on delete cascade;
  end if;
end $$;
create index if not exists customer_order_requests_business_created_idx
  on public.customer_order_requests(business_id, created_at desc);

-- Remove the old single-public-shop restriction; each enabled shop is now
-- selected by its own business slug.
drop index if exists public.workspaces_single_customer_store_idx;

create or replace function public.get_public_business_catalog(slug_input text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business', jsonb_build_object('id', b.id, 'workspace_id', b.workspace_id, 'name', b.name,
      'slug', b.slug, 'business_type', b.business_type, 'logo_url', b.logo_url,
      'contact_phone', b.contact_phone, 'address', b.address,
      'delivery_enabled', b.delivery_enabled, 'pickup_enabled', b.pickup_enabled),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.product_id, 'name', p.name, 'description', p.description, 'sku', p.sku,
        'category', p.category, 'image', p.image_url, 'price', p.selling_price,
        'stock', p.stock_quantity, 'unit', p.unit, 'attributes', p.attributes,
        'requiresPrescription', p.requires_prescription
      ) order by p.category, p.name)
      from public.business_products p where p.business_id = b.id and p.active
    ), '[]'::jsonb)
  )
  from public.businesses b
  where b.slug = slug_input and b.active and b.shop_enabled
  limit 1;
$$;
revoke all on function public.get_public_business_catalog(text) from public;
grant execute on function public.get_public_business_catalog(text) to anon, authenticated;

-- Sync products from the existing Medical workspace snapshot into the public
-- catalog after normal MedPoint inventory edits. No stock or price comes from
-- the browser customer checkout payload.
create or replace function public.sync_medical_business_products(workspace_id_input uuid, medicines_input jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target_business uuid;
  synced_count integer;
begin
  if auth.uid() is null or public.current_workspace_role(workspace_id_input) not in ('owner', 'manager', 'pharmacist') then
    raise exception 'You do not have permission to sync this medical catalog';
  end if;
  select id into target_business from public.businesses where workspace_id = workspace_id_input and business_type = 'medical';
  if target_business is null then return 0; end if;
  if jsonb_typeof(medicines_input) is distinct from 'array' then raise exception 'Medical product list is invalid'; end if;
  insert into public.business_products (
    business_id, product_id, name, description, sku, category, image_url,
    purchase_cost, selling_price, stock_quantity, minimum_stock, unit,
    attributes, requires_prescription, active, updated_at
  )
  select target_business, p->>'id', coalesce(p->>'name', 'Medicine'), coalesce(p->>'description', ''),
    coalesce(p->>'code', ''), coalesce(p->>'category', 'Medicines'), coalesce(p->>'image', ''),
    coalesce(nullif(p->>'costPrice', '')::numeric, 0), coalesce(nullif(p->>'price', '')::numeric, 0),
    greatest(0, coalesce(nullif(p->>'stock', '')::integer, 0)),
    greatest(0, coalesce(nullif(p->>'minStockThreshold', '')::integer, 0)), coalesce(p->>'form', 'unit'),
    p, coalesce((p->>'requiresPrescription')::boolean, false), true, now()
  from jsonb_array_elements(medicines_input) p where p ? 'id'
  on conflict (business_id, product_id) do update set
    name = excluded.name, description = excluded.description, sku = excluded.sku,
    category = excluded.category, image_url = excluded.image_url,
    purchase_cost = excluded.purchase_cost, selling_price = excluded.selling_price,
    stock_quantity = excluded.stock_quantity, minimum_stock = excluded.minimum_stock,
    unit = excluded.unit, attributes = excluded.attributes,
    requires_prescription = excluded.requires_prescription, active = true, updated_at = now();
  get diagnostics synced_count = row_count;
  return synced_count;
end;
$$;
revoke all on function public.sync_medical_business_products(uuid, jsonb) from public;
grant execute on function public.sync_medical_business_products(uuid, jsonb) to authenticated;

-- Extend the old toggle so existing Medical settings continue to work while
-- enabling a shop is scoped to one business instead of a global singleton.
create or replace function public.set_customer_store_enabled(target_workspace uuid, enabled_input boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to manage the online shop'; end if;
  if public.current_workspace_role(target_workspace) not in ('owner', 'manager') then
    raise exception 'Only a workspace owner or manager can change online shop settings';
  end if;
  update public.workspaces set customer_store_enabled = enabled_input where id = target_workspace;
  if not found then raise exception 'Workspace not found'; end if;
  update public.businesses set shop_enabled = enabled_input, updated_at = now() where workspace_id = target_workspace;
  return enabled_input;
end;
$$;
revoke all on function public.set_customer_store_enabled(uuid, boolean) from public;
grant execute on function public.set_customer_store_enabled(uuid, boolean) to authenticated;

create or replace function public.submit_customer_order_for_business(
  business_slug_input text,
  customer_name_input text,
  customer_phone_input text,
  delivery_address_input text,
  delivery_city_input text,
  delivery_pincode_input text,
  items_input jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target_business public.businesses%rowtype;
  new_order_id uuid := gen_random_uuid();
  next_order_number text;
  line jsonb;
  product public.business_products%rowtype;
  item_quantity integer;
  total_estimate numeric := 0;
  stored_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in with your mobile number before placing an order request'; end if;
  if coalesce(customer_name_input, '') !~ '[^[:space:]]' or length(customer_name_input) > 100 then raise exception 'Enter a valid customer name'; end if;
  if customer_phone_input is distinct from (auth.jwt() ->> 'phone') then raise exception 'The verified mobile number does not match this account'; end if;
  if coalesce(delivery_address_input, '') !~ '[^[:space:]]' or length(delivery_address_input) > 300 then raise exception 'Enter a valid delivery address'; end if;
  if coalesce(delivery_city_input, '') !~ '[^[:space:]]' or length(delivery_city_input) > 100 then raise exception 'Enter a valid city'; end if;
  if delivery_pincode_input is null or delivery_pincode_input !~ '^[0-9]{6}$' then raise exception 'Enter a valid 6-digit PIN code'; end if;
  if jsonb_typeof(items_input) is distinct from 'array' then raise exception 'Your basket must contain 1 to 30 product types'; end if;
  if jsonb_array_length(items_input) not between 1 and 30 then raise exception 'Your basket must contain 1 to 30 product types'; end if;

  select * into target_business from public.businesses where slug = business_slug_input and active and shop_enabled for share;
  if target_business.id is null then raise exception 'This business shop is unavailable'; end if;

  for line in select item from jsonb_array_elements(items_input) as items(item) loop
    if jsonb_typeof(line->'product_id') is distinct from 'string'
      or jsonb_typeof(line->'quantity') is distinct from 'number'
      or (line->>'quantity')::numeric < 1 or (line->>'quantity')::numeric > 20
      or (line->>'quantity')::numeric <> trunc((line->>'quantity')::numeric) then
      raise exception 'A basket item is invalid';
    end if;
    item_quantity := (line->>'quantity')::integer;
    select * into product from public.business_products
      where business_id = target_business.id and product_id = line->>'product_id' and active for share;
    if product.product_id is null then raise exception 'A product is no longer available'; end if;
    if product.requires_prescription then raise exception 'Prescription-only products must be handled by pharmacy staff'; end if;
    if product.stock_quantity < item_quantity then raise exception 'Insufficient availability for %', product.name; end if;
    total_estimate := total_estimate + product.selling_price * item_quantity;
    stored_items := stored_items || jsonb_build_array(jsonb_build_object(
      'product_id', product.product_id, 'name', product.name, 'quantity', item_quantity,
      'unit_price', product.selling_price, 'unit', product.unit
    ));
  end loop;

  if (select count(*) from jsonb_array_elements(items_input) as items(item)) <>
     (select count(distinct item->>'product_id') from jsonb_array_elements(items_input) as items(item)) then
    raise exception 'Remove duplicate products from your basket and try again';
  end if;

  next_order_number := 'IQ-' || upper(substr(replace(new_order_id::text, '-', ''), 1, 10));
  insert into public.customer_order_requests (
    id, order_number, workspace_id, business_id, customer_user_id, customer_name,
    customer_phone, delivery_address, delivery_city, delivery_pincode, items, estimated_total
  ) values (
    new_order_id, next_order_number, target_business.workspace_id, target_business.id,
    auth.uid(), trim(customer_name_input), customer_phone_input, trim(delivery_address_input),
    trim(delivery_city_input), delivery_pincode_input, stored_items, round(total_estimate, 2)
  );
  return jsonb_build_object('id', new_order_id, 'order_number', next_order_number,
    'status', 'pending', 'estimated_total', round(total_estimate, 2));
end;
$$;
revoke all on function public.submit_customer_order_for_business(text, text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_customer_order_for_business(text, text, text, text, text, text, jsonb) to authenticated;

-- General business sales, with server-side price and stock checks. This is
-- separate from and does not modify the current Medical POS/QR payment flow.
create table if not exists public.business_sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sale_number text not null unique,
  cashier_id uuid not null references auth.users(id),
  payment_method text not null check (payment_method in ('Cash', 'Card', 'UPI / QR', 'Digital Wallet')),
  total numeric(12,2) not null check (total >= 0),
  estimated_cost numeric(12,2) not null check (estimated_cost >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.business_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.business_sales(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id text not null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  variant jsonb not null default '{}'::jsonb
);
create index if not exists business_sales_business_date_idx on public.business_sales(business_id, created_at desc);
create index if not exists business_sale_items_business_idx on public.business_sale_items(business_id, product_id);
alter table public.business_sales enable row level security;
alter table public.business_sale_items enable row level security;
drop policy if exists "Members view business sales" on public.business_sales;
create policy "Members view business sales" on public.business_sales for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists "Members view business sale items" on public.business_sale_items;
create policy "Members view business sale items" on public.business_sale_items for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and public.is_workspace_member(b.workspace_id)));
grant select on public.business_sales, public.business_sale_items to authenticated;

create or replace function public.complete_business_sale(
  business_id_input uuid, items_input jsonb, payment_method_input text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target_business public.businesses%rowtype;
  line jsonb;
  product public.business_products%rowtype;
  item_quantity integer;
  sale_id uuid := gen_random_uuid();
  sale_number text;
  total_amount numeric := 0;
  total_cost numeric := 0;
begin
  if auth.uid() is null then raise exception 'Sign in before completing a sale'; end if;
  select * into target_business from public.businesses where id = business_id_input for share;
  if target_business.id is null or public.current_workspace_role(target_business.workspace_id) not in ('owner','manager','pharmacist','cashier') then
    raise exception 'You do not have permission to sell for this business';
  end if;
  if payment_method_input not in ('Cash','Card','UPI / QR','Digital Wallet') then raise exception 'Choose a valid payment method'; end if;
  if jsonb_typeof(items_input) is distinct from 'array' then raise exception 'The sale basket is invalid'; end if;
  if jsonb_array_length(items_input) not between 1 and 50 then raise exception 'The sale basket is invalid'; end if;

  for line in select item from jsonb_array_elements(items_input) as items(item) loop
    if jsonb_typeof(line->'product_id') is distinct from 'string'
      or jsonb_typeof(line->'quantity') is distinct from 'number'
      or (line->>'quantity')::numeric < 1 or (line->>'quantity')::numeric > 1000
      or (line->>'quantity')::numeric <> trunc((line->>'quantity')::numeric) then raise exception 'A sale item is invalid'; end if;
    item_quantity := (line->>'quantity')::integer;
    select * into product from public.business_products
      where business_id = business_id_input and product_id = line->>'product_id' and active for update;
    if product.product_id is null then raise exception 'A product is no longer available'; end if;
    if product.stock_quantity < item_quantity then raise exception 'Insufficient stock for %', product.name; end if;
    total_amount := total_amount + product.selling_price * item_quantity;
    total_cost := total_cost + product.purchase_cost * item_quantity;
  end loop;

  if (select count(*) from jsonb_array_elements(items_input) as items(item)) <>
     (select count(distinct item->>'product_id') from jsonb_array_elements(items_input) as items(item)) then
    raise exception 'Remove duplicate products from the sale basket';
  end if;

  sale_number := 'IQ-' || upper(substr(replace(sale_id::text, '-', ''), 1, 10));
  insert into public.business_sales (id, business_id, workspace_id, sale_number, cashier_id, payment_method, total, estimated_cost)
    values (sale_id, target_business.id, target_business.workspace_id, sale_number, auth.uid(), payment_method_input, total_amount, total_cost);

  for line in select item from jsonb_array_elements(items_input) as items(item) loop
    item_quantity := (line->>'quantity')::integer;
    select * into product from public.business_products
      where business_id = business_id_input and product_id = line->>'product_id' and active for update;
    update public.business_products set stock_quantity = stock_quantity - item_quantity, updated_at = now()
      where business_id = business_id_input and product_id = product.product_id;
    insert into public.business_sale_items (sale_id, business_id, product_id, product_name, quantity, unit_price, unit_cost, variant)
      values (sale_id, target_business.id, product.product_id, product.name, item_quantity,
        product.selling_price, product.purchase_cost, coalesce(line->'variant', '{}'::jsonb));
  end loop;
  return jsonb_build_object('id', sale_id, 'sale_number', sale_number, 'total', total_amount,
    'estimated_cost', total_cost, 'estimated_profit', total_amount - total_cost);
end;
$$;
revoke all on function public.complete_business_sale(uuid, jsonb, text) from public;
grant execute on function public.complete_business_sale(uuid, jsonb, text) to authenticated;


-- Atomic multi-department checkout for the unified InventIQ storefront.
create or replace function public.submit_unified_customer_order(
  customer_name_input text,
  customer_phone_input text,
  delivery_address_input text,
  delivery_city_input text,
  delivery_pincode_input text,
  order_groups_input jsonb
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  order_group jsonb;
  order_result jsonb;
  orders_result jsonb := '[]'::jsonb;
  shop_slug text;
begin
  if auth.uid() is null then raise exception 'Sign in with your mobile number before placing an order request'; end if;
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
  for order_group in select value from jsonb_array_elements(order_groups_input) loop
    shop_slug := order_group->>'shop_slug';
    if coalesce(shop_slug, '') = '' or jsonb_typeof(order_group->'items') is distinct from 'array' then
      raise exception 'A department basket is invalid';
    end if;
    order_result := public.submit_customer_order_for_business(shop_slug, customer_name_input, customer_phone_input,
      delivery_address_input, delivery_city_input, delivery_pincode_input, order_group->'items');
    orders_result := orders_result || jsonb_build_array(order_result);
  end loop;
  return orders_result;
end;
$$;
revoke all on function public.submit_unified_customer_order(text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_unified_customer_order(text, text, text, text, text, jsonb) to authenticated;

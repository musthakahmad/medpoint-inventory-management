-- Business-specific suppliers for InventIQ.
-- Apply after SUPABASE_INVENTIQ_MIGRATION.sql.

create unique index if not exists businesses_id_workspace_idx
  on public.businesses(id, workspace_id);

create table if not exists public.business_suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 140),
  contact_person text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  notes text not null default '',
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_suppliers_business_workspace_check
    foreign key (business_id, workspace_id)
    references public.businesses(id, workspace_id) on delete cascade
);

create index if not exists business_suppliers_business_name_idx
  on public.business_suppliers(business_id, lower(name));
create index if not exists business_suppliers_workspace_active_idx
  on public.business_suppliers(workspace_id, active, name);

alter table public.business_suppliers enable row level security;
drop policy if exists "Workspace members read business suppliers" on public.business_suppliers;
create policy "Workspace members read business suppliers" on public.business_suppliers
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Business managers maintain suppliers" on public.business_suppliers;
create policy "Business managers maintain suppliers" on public.business_suppliers
  for all to authenticated
  using (public.current_workspace_role(workspace_id) in ('owner', 'manager', 'pharmacist'))
  with check (
    public.current_workspace_role(workspace_id) in ('owner', 'manager', 'pharmacist')
    and exists (
      select 1 from public.businesses b
      where b.id = business_suppliers.business_id
        and b.workspace_id = business_suppliers.workspace_id
    )
  );

grant select, insert, update on public.business_suppliers to authenticated;

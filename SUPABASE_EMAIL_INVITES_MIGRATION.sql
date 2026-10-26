-- Owner-managed email invitations for MedPoint / InventIQ workspaces.
-- Apply once in the Supabase SQL Editor. No service-role key is needed in the browser.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'pharmacist', 'cashier')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz
);

alter table public.workspace_invitations enable row level security;
revoke all on public.workspace_invitations from anon, authenticated;

create or replace function public.create_workspace_invitation(
  workspace_id_input uuid,
  email_input text,
  role_input text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  actor_role text;
  clean_email text := lower(trim(email_input));
  raw_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if actor_id is null then raise exception 'Sign in before inviting staff'; end if;
  if clean_email = '' or clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address';
  end if;
  if coalesce(role_input, '') not in ('manager', 'pharmacist', 'cashier') then raise exception 'Choose a valid staff role'; end if;

  select public.current_workspace_role(workspace_id_input) into actor_role;
  if coalesce(actor_role, '') not in ('owner', 'manager') then raise exception 'Only workspace owners or managers can invite staff'; end if;
  if actor_role = 'manager' and role_input = 'manager' then raise exception 'Only an owner can invite a manager'; end if;
  if exists (
    select 1 from public.workspace_members m
    join auth.users u on u.id = m.user_id
    where m.workspace_id = workspace_id_input and lower(u.email) = clean_email
  ) then raise exception 'This person is already a workspace member'; end if;

  insert into public.workspace_invitations (workspace_id, email, role, token_hash, invited_by)
  values (workspace_id_input, clean_email, role_input, encode(extensions.digest(raw_token, 'sha256'), 'hex'), actor_id);
  return raw_token;
end;
$$;

create or replace function public.accept_workspace_invitation(token_input text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  actor_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  invite_row public.workspace_invitations%rowtype;
begin
  if actor_id is null then raise exception 'Sign in with the invited email address first'; end if;
  if coalesce(token_input, '') = '' then raise exception 'Invitation link is missing its token'; end if;

  select * into invite_row
  from public.workspace_invitations i
  where i.token_hash = encode(extensions.digest(token_input, 'sha256'), 'hex')
  for update;

  if invite_row.id is null then raise exception 'This invitation link is invalid'; end if;
  if invite_row.accepted_at is not null then raise exception 'This invitation has already been used'; end if;
  if invite_row.expires_at <= now() then raise exception 'This invitation has expired; ask the owner to send a new one'; end if;
  if actor_email = '' or actor_email <> invite_row.email then raise exception 'Sign in using the email address this invitation was sent to'; end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (invite_row.workspace_id, actor_id, invite_row.role)
  on conflict (workspace_id, user_id) do nothing;
  update public.workspace_invitations set accepted_at = now() where id = invite_row.id;
  return invite_row.workspace_id;
end;
$$;

revoke all on function public.create_workspace_invitation(uuid, text, text) from public, anon;
revoke all on function public.accept_workspace_invitation(text) from public, anon;
grant execute on function public.create_workspace_invitation(uuid, text, text) to authenticated;
grant execute on function public.accept_workspace_invitation(text) to authenticated;

-- Avoid creating a separate empty pharmacy when a staff member accepts an email invite.
create or replace function public.create_medpoint_workspace_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  display_name text;
begin
  if new.raw_user_meta_data ->> 'account_type' in ('customer', 'staff') then return new; end if;
  display_name := coalesce(nullif(new.raw_user_meta_data ->> 'workspace_name', ''), 'My Pharmacy');
  insert into public.workspaces (name, owner_id) values (display_name, new.id)
    returning id into new_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (new_workspace_id, new.id, 'owner');
  insert into public.workspace_state (workspace_id, payload, updated_by)
    values (new_workspace_id, '{}'::jsonb, new.id);
  return new;
end;
$$;

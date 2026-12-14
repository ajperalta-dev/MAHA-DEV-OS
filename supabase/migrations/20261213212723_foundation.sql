create schema maha_private;
revoke all on schema maha_private from public;
grant usage on schema maha_private to authenticated;

create type public.maha_role as enum ('Owner','Administrator','Sales Partner','Account Manager','Consultant','Project Manager','Team Lead','Collaborator','Finance Manager','Client');
create table public.organizations (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 100)
);
create table public.memberships (
 org_id uuid references public.organizations, user_id uuid references auth.users on delete cascade,
 roles public.maha_role[] not null check(cardinality(roles)>0 and array_position(roles,null) is null),
 active boolean not null default true, joined_at timestamptz not null default now(),
 primary key(org_id,user_id)
);
create index memberships_by_user on public.memberships(user_id,org_id);
create table public.client_scopes (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), primary key(org_id,id)
);
create table public.project_scopes (
 org_id uuid, id uuid default gen_random_uuid(), client_id uuid not null,
 primary key(org_id,id), foreign key(org_id,client_id) references public.client_scopes
);
create index projects_by_client on public.project_scopes(org_id,client_id);
create table public.client_access (
 org_id uuid, user_id uuid, client_id uuid, primary key(org_id,user_id,client_id),
 foreign key(org_id,user_id) references public.memberships on delete cascade,
 foreign key(org_id,client_id) references public.client_scopes
);
create table public.project_access (
 org_id uuid, user_id uuid, project_id uuid, primary key(org_id,user_id,project_id),
 foreign key(org_id,user_id) references public.memberships on delete cascade,
 foreign key(org_id,project_id) references public.project_scopes
);
create index client_grants on public.client_access(org_id,client_id);
create index project_grants on public.project_access(org_id,project_id);
create table public.invitations (
 org_id uuid references public.organizations, email text check(email=lower(trim(email))),
 role public.maha_role not null check(role <> 'Owner'), invited_by uuid not null default auth.uid(),
 expires_at timestamptz not null default now()+interval '24 hours', primary key(org_id,email)
);

-- Only the caller's current membership is consulted, even for cross-member policies.
create function maha_private.allowed(o uuid, capability text) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from public.memberships where org_id=o and user_id=(select auth.uid()) and active and
 case capability
 when 'member' then true
 when 'admin' then roles && array['Owner','Administrator']::public.maha_role[]
 when 'finance' then roles && array['Owner','Finance Manager']::public.maha_role[]
 when 'owner' then 'Owner'=any(roles)
 else false end)
$$;
create function public.can_access(o uuid, capability text) returns boolean
 language sql stable security invoker set search_path='' as $$ select maha_private.allowed(o,capability) $$;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.client_scopes enable row level security;
alter table public.project_scopes enable row level security;
alter table public.client_access enable row level security;
alter table public.project_access enable row level security;
alter table public.invitations enable row level security;
revoke all on public.organizations,public.memberships,public.client_scopes,public.project_scopes,public.client_access,public.project_access,public.invitations from public,anon,authenticated;
grant select on public.organizations,public.memberships,public.client_scopes,public.project_scopes,public.client_access,public.project_access,public.invitations to authenticated;
grant insert(org_id,email,role),delete on public.invitations to authenticated;

create policy org_read on public.organizations for select to authenticated using (maha_private.allowed(id,'member'));
create policy members_read on public.memberships for select to authenticated using (
 (active and user_id=(select auth.uid())) or maha_private.allowed(org_id,'admin'));
create policy own_clients on public.client_access for select to authenticated using (
 user_id=(select auth.uid()) and maha_private.allowed(org_id,'member'));
create policy own_projects on public.project_access for select to authenticated using (
 user_id=(select auth.uid()) and maha_private.allowed(org_id,'member'));
create policy clients_read on public.client_scopes for select to authenticated using (
 maha_private.allowed(org_id,'admin') or exists(select from public.client_access a where a.org_id=client_scopes.org_id and a.client_id=client_scopes.id));
create policy projects_read on public.project_scopes for select to authenticated using (
 maha_private.allowed(org_id,'admin') or exists(select from public.project_access a where a.org_id=project_scopes.org_id and a.project_id=project_scopes.id));
create policy invites_read on public.invitations for select to authenticated using (maha_private.allowed(org_id,'admin'));
create policy invites_cancel on public.invitations for delete to authenticated using (maha_private.allowed(org_id,'admin'));
create policy invites_create on public.invitations for insert to authenticated with check (
 maha_private.allowed(org_id,'admin') and (role not in ('Administrator','Finance Manager') or maha_private.allowed(org_id,'owner')));

-- Consume only invitations matching a confirmed address. Never modify existing roles.
create function maha_private.accept_invites() returns void language plpgsql security definer set search_path='' as $$
begin
 with accepted as (
 delete from public.invitations i using auth.users u, public.memberships m
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null and lower(u.email)=i.email
 and i.expires_at>now() and m.org_id=i.org_id and m.user_id=i.invited_by and m.active
 and ('Owner'=any(m.roles) or ('Administrator'=any(m.roles) and i.role not in ('Administrator','Finance Manager')))
 returning i.org_id,i.role)
 insert into public.memberships(org_id,user_id,roles)
 select org_id,auth.uid(),array[role] from accepted on conflict do nothing;
end $$;
create function public.accept_invites() returns void language sql security invoker set search_path='' as $$ select maha_private.accept_invites() $$;
revoke execute on all functions in schema maha_private from public,anon;
grant execute on all functions in schema maha_private to authenticated;
revoke execute on function public.accept_invites(),public.can_access(uuid,text) from public,anon;
grant execute on function public.accept_invites(),public.can_access(uuid,text) to authenticated;
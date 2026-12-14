create table public.partners (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160), kind text not null check(kind in ('commercial','consultant','developer','vendor','studio')),
 contact text, country text, timezone text, capabilities text, portfolio text, availability text,
 support_responsibilities text, performance_notes text,
 primary key(org_id,id)
);
create table public.partner_terms (
 org_id uuid, id uuid default gen_random_uuid(), partner_id uuid not null,
 supplier_id uuid,
 mode text not null check(mode in ('referral','reseller','white_label','revenue_sharing','subcontracting')),
 distribution_terms text, license_terms text, ip_declaration text, rate numeric(14,2) check(rate>=0), currency text check(currency ~ '^[A-Z]{3}$'),
 agreement_reference text, starts_on date, expires_on date, support_responsibilities text, approved boolean not null default false,
 primary key(org_id,id), foreign key(org_id,partner_id) references public.partners,
 foreign key(org_id,supplier_id) references public.fin_suppliers,
 check(expires_on is null or starts_on is null or expires_on>=starts_on), check(not approved or agreement_reference is not null),
 check(mode not in ('referral','revenue_sharing') or rate is null or rate<=100)
);
create function maha_private.freeze_partner_terms() returns trigger language plpgsql set search_path='' as $$
begin
 if old.approved then raise exception 'Approved partner terms are immutable'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger freeze_partner_terms before update or delete on public.partner_terms for each row execute function maha_private.freeze_partner_terms();
revoke all on function maha_private.freeze_partner_terms() from public,anon,authenticated;
create table public.partner_products (
 org_id uuid, id uuid default gen_random_uuid(), partner_id uuid not null, offer_id uuid not null,
 distribution_mode text not null check(distribution_mode in ('referral','reseller','white_label','revenue_sharing')),
 primary key(org_id,id), unique(org_id,partner_id,offer_id),
 foreign key(org_id,partner_id) references public.partners, foreign key(org_id,offer_id) references public.offers
);
create table public.recurring_contracts (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), company_id uuid not null, project_id uuid,
 offer_id uuid, account_owner_id uuid, name text not null check(length(trim(name)) between 1 and 160),
 service_kind text not null check(service_kind in ('transformation','maintenance','data_ai','license','support','hours_bank','other')),
 interval_unit text not null check(interval_unit in ('month','quarter','year')),
 price numeric(18,2) not null check(price>=0), currency text not null check(currency in ('EUR','USD','ARS')),
 included_hours numeric(10,2) not null default 0 check(included_hours>=0), starts_on date not null, renews_on date,
 notice_days integer not null default 30 check(notice_days between 0 and 365), sla text, status text not null default 'active' check(status in ('draft','active','paused','cancelled','expired')),
 primary key(org_id,id), foreign key(org_id,company_id) references public.companies,
 foreign key(org_id,project_id) references public.projects, foreign key(org_id,offer_id) references public.offers,
 foreign key(org_id,account_owner_id) references public.people,
 check(renews_on is null or renews_on>=starts_on)
);
create table public.recurring_usage (
 org_id uuid, id uuid default gen_random_uuid(), contract_id uuid not null, period_start date not null,
 hours_used numeric(10,2) not null default 0 check(hours_used>=0), notes text,
 primary key(org_id,id), unique(org_id,contract_id,period_start), foreign key(org_id,contract_id) references public.recurring_contracts
);
create table public.recurring_forecasts (
 org_id uuid, id uuid default gen_random_uuid(), contract_id uuid not null, period_start date not null,
 amount numeric(18,2) not null check(amount>=0), currency text not null check(currency in ('EUR','USD','ARS')),
 generated_at timestamptz not null default now(), primary key(org_id,id), unique(org_id,contract_id,period_start),
 foreign key(org_id,contract_id) references public.recurring_contracts
);
create table public.support_tickets (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), company_id uuid not null, project_id uuid,
 requester uuid not null default auth.uid(), subject text not null check(length(trim(subject)) between 1 and 160),
 description text not null check(length(trim(description)) between 1 and 4000), priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
 status text not null default 'open' check(status in ('open','in_progress','waiting','resolved','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(org_id,id), foreign key(org_id,company_id) references public.companies, foreign key(org_id,project_id) references public.projects
);
create function maha_private.validate_ticket_project() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.project_id is not null and not exists(select from public.projects p where p.org_id=new.org_id and p.id=new.project_id and p.company_id=new.company_id) then raise exception 'Ticket project must belong to selected client'; end if;
 new.updated_at:=now(); return new;
end $$;
create trigger validate_ticket_project before insert or update on public.support_tickets for each row execute function maha_private.validate_ticket_project();
revoke all on function maha_private.validate_ticket_project() from public,anon,authenticated;

create or replace function maha_private.business_allowed(o uuid, permission text) returns boolean
language sql stable security definer set search_path='' as $$
select exists (select from public.memberships m where m.org_id=o and m.user_id=(select auth.uid()) and m.active and case permission
 when 'directory' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager','Consultant','Project Manager','Team Lead','Collaborator','Finance Manager']::public.maha_role[]
 when 'commercial' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager']::public.maha_role[]
 when 'commercial_read' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager','Finance Manager']::public.maha_role[]
 when 'catalog' then m.roles && array['Owner','Administrator','Account Manager']::public.maha_role[]
 when 'partner' then m.roles && array['Owner','Administrator','Account Manager','Sales Partner','Finance Manager']::public.maha_role[]
 when 'recurring' then m.roles && array['Owner','Administrator','Account Manager','Project Manager','Finance Manager']::public.maha_role[]
 else false end)
$$;
create or replace function public.business_allowed(o uuid, permission text) returns boolean
language sql stable security invoker set search_path='' as $$ select maha_private.business_allowed(o,permission) $$;

do $acl$
declare t text; gate text; cols text;
begin
 foreach t in array array['partners','partner_terms','partner_products','recurring_contracts','recurring_usage','recurring_forecasts','support_tickets'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  gate:=case when t='partner_terms' then 'maha_private.allowed(org_id,''finance'')' when t like 'partner_%' or t='partners' then 'maha_private.business_allowed(org_id,''partner'')' else 'maha_private.business_allowed(org_id,''recurring'')' end;
  execute format('create policy read on public.%I for select to authenticated using (%s)',t,gate);
  if t in ('partners','partner_terms','partner_products','recurring_contracts','recurring_usage') then
   select string_agg(quote_ident(column_name),',') into cols from information_schema.columns where table_schema='public' and table_name=t and column_name not in ('org_id','id') and not (t='partner_terms' and column_name='approved');
   execute format('grant insert(org_id,%s) on public.%I to authenticated',cols,t);
   execute format('create policy add_record on public.%I for insert to authenticated with check (%s)',t,gate);
   select string_agg(quote_ident(column_name),',') into cols from information_schema.columns where table_schema='public' and table_name=t and column_name not in ('org_id','id') and not (t='partner_terms' and column_name='approved');
   execute format('grant update(%s) on public.%I to authenticated',cols,t);
   execute format('create policy edit_record on public.%I for update to authenticated using (%s) with check (%s)',t,gate,gate);
   execute format('grant delete on public.%I to authenticated',t);
   execute format('create policy remove_record on public.%I for delete to authenticated using (%s)',t,gate);
  end if;
 end loop;
 grant insert(org_id,company_id,project_id,subject,description,priority) on public.support_tickets to authenticated;
 grant update(status,updated_at) on public.support_tickets to authenticated;
 create policy ticket_create on public.support_tickets for insert to authenticated with check (
  requester=(select auth.uid()) and exists(select from public.client_access a where a.org_id=support_tickets.org_id and a.client_id=support_tickets.company_id and a.user_id=(select auth.uid()))
 );
 create policy ticket_read on public.support_tickets for select to authenticated using (
  maha_private.business_allowed(org_id,'recurring') or (requester=(select auth.uid()) and exists(select from public.client_access a where a.org_id=support_tickets.org_id and a.client_id=support_tickets.company_id and a.user_id=(select auth.uid())))
 );
 create policy ticket_update on public.support_tickets for update to authenticated using(maha_private.business_allowed(org_id,'recurring')) with check(maha_private.business_allowed(org_id,'recurring'));
end $acl$;

create function maha_private.recurring_forecast(o uuid, through_date date) returns integer
language plpgsql security definer set search_path='' as $$
declare c record; cursor date; created integer:=0;
begin
 if not maha_private.business_allowed(o,'recurring') then raise exception 'Not authorized'; end if;
 if through_date<current_date or through_date>current_date+interval '24 months' then raise exception 'Forecast horizon must be within 24 months'; end if;
 for c in select * from public.recurring_contracts where org_id=o and status='active' and starts_on<=through_date and (renews_on is null or renews_on>=current_date) loop
  cursor:=date_trunc(c.interval_unit, greatest(c.starts_on,current_date)::timestamp)::date;
  if cursor<c.starts_on then cursor:=c.starts_on; end if;
  while cursor<=through_date and (c.renews_on is null or cursor<=c.renews_on) loop
   insert into public.recurring_forecasts(org_id,contract_id,period_start,amount,currency) values(o,c.id,cursor,c.price,c.currency) on conflict(org_id,contract_id,period_start) do nothing;
   if found then created:=created+1; end if;
   cursor:=case c.interval_unit when 'month' then (cursor+interval '1 month')::date when 'quarter' then (cursor+interval '3 months')::date else (cursor+interval '1 year')::date end;
  end loop;
 end loop;
 return created;
end $$;
create function public.recurring_forecast(o uuid, through_date date) returns integer language sql security invoker set search_path='' as $$ select maha_private.recurring_forecast(o,through_date) $$;
revoke all on function maha_private.recurring_forecast(uuid,date) from public,anon;
grant execute on function maha_private.recurring_forecast(uuid,date) to authenticated;
revoke all on function public.recurring_forecast(uuid,date) from public,anon;
grant execute on function public.recurring_forecast(uuid,date) to authenticated;

-- Narrow projections for external users. These functions never return internal budgets, cost, margin or other clients.
create function public.portal_summary(o uuid, portal text) returns jsonb language plpgsql security definer set search_path='' as $$
declare client_ids uuid[]; project_ids uuid[]; person_ids uuid[]; result jsonb;
begin
 if not exists(select from public.memberships where org_id=o and user_id=(select auth.uid()) and active) then raise exception 'No organization membership'; end if;
 if portal='client' then
  if not exists(select from public.memberships where org_id=o and user_id=(select auth.uid()) and active and ('Client'=any(roles) or roles && array['Owner','Administrator']::public.maha_role[])) then raise exception 'Client portal role required'; end if;
  select coalesce(array_agg(client_id),'{}') into client_ids from public.client_access where org_id=o and user_id=(select auth.uid());
  if cardinality(client_ids)=0 then raise exception 'No client access'; end if;
  select coalesce(array_agg(id),'{}') into project_ids from public.projects where org_id=o and company_id=any(client_ids);
  select jsonb_build_object(
   'clients',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name)) from public.companies c where c.org_id=o and c.id=any(client_ids)),'[]'),
   'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'company_id',p.company_id,'name',p.name,'status',p.status,'starts_on',p.starts_on,'ends_on',p.ends_on,'progress',case when (select count(*) from public.tasks t where t.org_id=o and t.project_id=p.id)>0 and (select count(*) from public.project_milestones m where m.org_id=o and m.project_id=p.id)>0 then round(((select count(*) filter(where t.status='done')*100.0/nullif(count(*),0) from public.tasks t where t.org_id=o and t.project_id=p.id)+(select count(*) filter(where m.completed)*100.0/nullif(count(*),0) from public.project_milestones m where m.org_id=o and m.project_id=p.id))/2)::int when (select count(*) from public.tasks t where t.org_id=o and t.project_id=p.id)>0 then round((select count(*) filter(where t.status='done')*100.0/nullif(count(*),0) from public.tasks t where t.org_id=o and t.project_id=p.id))::int when (select count(*) from public.project_milestones m where m.org_id=o and m.project_id=p.id)>0 then round((select count(*) filter(where m.completed)*100.0/nullif(count(*),0) from public.project_milestones m where m.org_id=o and m.project_id=p.id))::int else 0 end)) from public.projects p where p.org_id=o and p.id=any(project_ids)),'[]'),
   'milestones',coalesce((select jsonb_agg(jsonb_build_object('project',m.project_id,'name',m.name,'due_date',m.due_date,'completed',m.completed)) from public.project_milestones m where m.org_id=o and m.project_id=any(project_ids)),'[]'),
   'deliverables',coalesce((select jsonb_agg(jsonb_build_object('project',v.project_id,'name',v.name,'status',v.status,'version',v.version,'evidence',v.evidence)) from public.delivery_versions v where v.org_id=o and v.project_id=any(project_ids) and v.status in ('ready','accepted')),'[]'),
   'invoices',coalesce((select jsonb_agg(jsonb_build_object('reference',i.reference,'currency',i.currency,'issued_on',i.issued_on,'due_on',i.due_on,'total',(s.net+s.tax)::text)) from public.fin_invoices i join public.fin_invoice_snapshots s using(org_id,id) where i.org_id=o and i.company_id=any(client_ids) and i.status='issued'),'[]'),
   'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'subject',t.subject,'status',t.status,'priority',t.priority,'created_at',t.created_at)) from public.support_tickets t where t.org_id=o and t.company_id=any(client_ids) and (t.requester=(select auth.uid()) or maha_private.business_allowed(o,'recurring'))),'[]')) into result;
  return result;
 elsif portal='collaborator' then
  if not exists(select from public.memberships where org_id=o and user_id=(select auth.uid()) and active and roles && array['Consultant','Project Manager','Team Lead','Collaborator']::public.maha_role[]) then raise exception 'Collaborator portal role required'; end if;
  select coalesce(array_agg(id),'{}') into person_ids from public.people where org_id=o and maha_private.person_is_me(o,id);
  if cardinality(person_ids)=0 then raise exception 'No collaborator profile'; end if;
  select coalesce(array_agg(project_id),'{}') into project_ids from public.project_participants where org_id=o and (user_id=(select auth.uid()) or person_id=any(person_ids));
  return jsonb_build_object(
   'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'status',p.status)) from public.projects p where p.org_id=o and p.id=any(project_ids)),'[]'),
   'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'project_id',t.project_id,'name',t.name,'status',t.status,'due_date',t.due_date)) from public.tasks t where t.org_id=o and t.assignee_id=any(person_ids) and t.project_id=any(project_ids)),'[]'),
   'hours',coalesce((select jsonb_agg(jsonb_build_object('started_at',e.started_at,'ended_at',e.ended_at,'classification',e.classification,'description',e.description)) from public.time_entries e where e.org_id=o and e.person_id=any(person_ids) and e.project_id=any(project_ids)),'[]'),
   'availability',coalesce((select jsonb_agg(jsonb_build_object('weekly_hours',p.weekly_hours,'availability',p.availability,'timezone',p.timezone)) from public.people p where p.org_id=o and p.id=any(person_ids)),'[]'),
   'deliverables',coalesce((select jsonb_agg(jsonb_build_object('project',v.project_id,'name',v.name,'status',v.status,'version',v.version,'evidence',v.evidence)) from public.delivery_versions v where v.org_id=o and v.project_id=any(project_ids)),'[]'),
   'remuneration',coalesce((select jsonb_agg(jsonb_build_object('name',b.name,'amount',b.amount::text,'currency',b.currency,'due_on',b.due_on,'status',b.status)) from public.fin_obligations b where b.org_id=o and b.person_id=any(person_ids) and b.status<>'reversed'),'[]'));
 elsif portal='sales' then
  if not exists(select from public.memberships where org_id=o and user_id=(select auth.uid()) and active and roles && array['Sales Partner','Account Manager']::public.maha_role[]) then raise exception 'Sales portal role required'; end if;
  select coalesce(array_agg(id),'{}') into person_ids from public.people where org_id=o and maha_private.person_is_me(o,id);
  if cardinality(person_ids)=0 then raise exception 'No sales profile'; end if;
  return jsonb_build_object(
   'opportunities',coalesce((select jsonb_agg(jsonb_build_object('name',x.name,'stage',x.stage,'estimated_value',x.estimated_value::text,'currency',x.currency,'close_date',x.close_date)) from public.opportunities x where x.org_id=o and (x.owner_id=any(person_ids) or exists(select from public.sales_participants s where s.org_id=o and s.opportunity_id=x.id and s.person_id=any(person_ids)))),'[]'),
   'followups',coalesce((select jsonb_agg(jsonb_build_object('subject',r.subject,'due_at',r.due_at,'status',r.status)) from public.reminders r where r.org_id=o and r.owner_id=any(person_ids)),'[]'),
   'catalog',coalesce((select jsonb_agg(jsonb_build_object('name',f.name,'category',f.category,'indicative_price',f.indicative_price::text,'currency',f.currency,'billing_model',f.billing_model)) from public.offers f where f.org_id=o),'[]'),
   'commissions',coalesce((select jsonb_agg(jsonb_build_object('name',b.name,'amount',b.amount::text,'currency',b.currency,'due_on',b.due_on,'status',b.status)) from public.fin_obligations b where b.org_id=o and b.person_id=any(person_ids) and b.category='commission' and b.status<>'reversed'),'[]'));
 else raise exception 'Unknown portal'; end if;
end $$;
revoke all on function public.portal_summary(uuid,text) from public,anon;
grant execute on function public.portal_summary(uuid,text) to authenticated;

create function maha_private.approve_partner_terms(o uuid, term uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not maha_private.allowed(o,'finance') then raise exception 'Finance permission required'; end if;
 update public.partner_terms set approved=true where org_id=o and id=term and not approved and agreement_reference is not null;
 if not found then raise exception 'Terms are incomplete or already approved'; end if;
end $$;
create function public.approve_partner_terms(o uuid, term uuid) returns void language sql security invoker set search_path='' as $$ select maha_private.approve_partner_terms(o,term) $$;
revoke all on function maha_private.approve_partner_terms(uuid,uuid) from public,anon;
grant execute on function maha_private.approve_partner_terms(uuid,uuid) to authenticated;
revoke all on function public.approve_partner_terms(uuid,uuid) from public,anon;
grant execute on function public.approve_partner_terms(uuid,uuid) to authenticated;


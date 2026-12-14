-- Authorization uses live organization membership and the role matrix from Foundation.
create function maha_private.business_allowed(o uuid, permission text) returns boolean
language sql stable security definer set search_path='' as $$
select exists (
 select from public.memberships m
 where m.org_id=o and m.user_id=(select auth.uid()) and m.active
 and case permission
 when 'directory' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager','Consultant','Project Manager','Team Lead','Collaborator','Finance Manager']::public.maha_role[]
 when 'commercial' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager']::public.maha_role[]
 when 'commercial_read' then m.roles && array['Owner','Administrator','Sales Partner','Account Manager','Finance Manager']::public.maha_role[]
 when 'catalog' then m.roles && array['Owner','Administrator','Account Manager']::public.maha_role[]
 else false end
)
$$;
revoke all on function maha_private.business_allowed(uuid,text) from public,anon;
grant execute on function maha_private.business_allowed(uuid,text) to authenticated;
create function public.business_allowed(o uuid, permission text) returns boolean
language sql stable security invoker set search_path='' as $$
select maha_private.business_allowed(o,permission)
$$;
revoke all on function public.business_allowed(uuid,text) from public,anon;
grant execute on function public.business_allowed(uuid,text) to authenticated;

create table public.people (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160),
 kind text not null check(kind in ('employee','consultant','sales','freelancer','technology')),
 email text check(email=lower(trim(email)) and length(email)<=254), phone text, profile text,
 professional_roles text, skills text, specialties text,
 weekly_hours numeric(5,2) check(weekly_hours between 0 and 168), availability text,
 country text, timezone text, manager_id uuid,
 primary key(org_id,id), unique(org_id,email),
 foreign key(org_id,manager_id) references public.people,
 check(manager_id<>id)
);
create table public.person_compensation (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null,
 rate numeric(14,2) not null check(rate>=0), currency text not null check(currency ~ '^[A-Z]{3}$'),
 basis text not null check(basis in ('hour','project','deliverable','month')), terms text,
 primary key(org_id,id), foreign key(org_id,person_id) references public.people
);
create table public.teams (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160), purpose text,
 lead_id uuid, primary key(org_id,id), foreign key(org_id,lead_id) references public.people
);
create table public.team_members (
 org_id uuid, id uuid default gen_random_uuid(), team_id uuid not null, person_id uuid not null, function text,
 primary key(org_id,id), unique(org_id,team_id,person_id),
 foreign key(org_id,team_id) references public.teams on delete cascade,
 foreign key(org_id,person_id) references public.people
);
create table public.companies (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160),
 sector text, size text, needs text, website text, sales_owner_id uuid, account_owner_id uuid,
 primary key(org_id,id), foreign key(org_id,sales_owner_id) references public.people,
 foreign key(org_id,account_owner_id) references public.people
);
create table public.contacts (
 org_id uuid, id uuid default gen_random_uuid(), company_id uuid not null,
 name text not null check(length(trim(name)) between 1 and 160), email text, phone text, title text, notes text,
 primary key(org_id,id), unique(org_id,company_id,id),
 foreign key(org_id,company_id) references public.companies
);
create table public.offers (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160),
 category text not null check(category in ('consulting','automation','data','bi','ai','industry4','custom','own','third_party','support')),
 indicative_price numeric(14,2) check(indicative_price>=0), currency text not null check(currency ~ '^[A-Z]{3}$'),
 owner_id uuid, supplier text, billing_model text not null check(billing_model in ('fixed','hourly','license','subscription','commission')),
 documentation text, pitch text, discovery_questions text,
 primary key(org_id,id), foreign key(org_id,owner_id) references public.people
);
create table public.offer_economics (
 org_id uuid, id uuid default gen_random_uuid(), offer_id uuid not null,
 estimated_cost numeric(14,2) check(estimated_cost>=0), target_margin numeric(5,2) check(target_margin between 0 and 100),
 primary key(org_id,id), unique(org_id,offer_id), foreign key(org_id,offer_id) references public.offers
);
create table public.opportunities (
 org_id uuid, id uuid default gen_random_uuid(), company_id uuid not null, contact_id uuid,
 name text not null check(length(trim(name)) between 1 and 160),
 stage text not null default 'lead' check(stage in ('lead','qualified','discovery','proposal','negotiation','won','lost')),
 estimated_value numeric(14,2) check(estimated_value>=0), currency text not null check(currency ~ '^[A-Z]{3}$'),
 probability integer not null check(probability between 0 and 100), offer_id uuid, owner_id uuid,
 source text, next_action text, close_date date, expected_impact text,
 created_at timestamptz not null default now(),
 primary key(org_id,id), unique(org_id,company_id,id),
 foreign key(org_id,company_id) references public.companies,
 foreign key(org_id,company_id,contact_id) references public.contacts(org_id,company_id,id),
 foreign key(org_id,offer_id) references public.offers, foreign key(org_id,owner_id) references public.people
);
create table public.interactions (
 org_id uuid, id uuid default gen_random_uuid(), company_id uuid not null, opportunity_id uuid, contact_id uuid,
 subject text not null check(length(trim(subject)) between 1 and 160),
 kind text not null check(kind in ('call','email','meeting','note')),
 occurred_at timestamptz not null, notes text,
 primary key(org_id,id), foreign key(org_id,company_id) references public.companies,
 foreign key(org_id,company_id,contact_id) references public.contacts(org_id,company_id,id),
 foreign key(org_id,company_id,opportunity_id) references public.opportunities(org_id,company_id,id)
);
create table public.reminders (
 org_id uuid, id uuid default gen_random_uuid(), company_id uuid not null, opportunity_id uuid, owner_id uuid,
 subject text not null check(length(trim(subject)) between 1 and 160), due_at timestamptz not null,
 status text not null check(status in ('open','done')),
 primary key(org_id,id), foreign key(org_id,company_id) references public.companies,
 foreign key(org_id,company_id,opportunity_id) references public.opportunities(org_id,company_id,id),
 foreign key(org_id,owner_id) references public.people
);
create index reminders_due on public.reminders(org_id,status,due_at);
create table public.opportunity_history (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), opportunity_id uuid not null,
 company_id uuid not null, opportunity_name text not null, event text not null,
 changed_at timestamptz not null default now(), actor uuid, before_stage text, after_stage text, changed_fields text[],
 primary key(org_id,id)
);
create index opportunity_history_company on public.opportunity_history(org_id,company_id,changed_at desc);
create function maha_private.record_opportunity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 snapshot public.opportunities;
 fields text[];
begin
 if tg_op='UPDATE' and old is not distinct from new then return null; end if;
 snapshot := case when tg_op='DELETE' then old else new end;
 if tg_op='UPDATE' then
   select array_agg(n.key order by n.key) into fields from jsonb_each(to_jsonb(new)) n
   where n.value is distinct from to_jsonb(old)->n.key;
 end if;
 insert into public.opportunity_history(org_id,opportunity_id,company_id,opportunity_name,event,actor,before_stage,after_stage,changed_fields)
 values(snapshot.org_id,snapshot.id,snapshot.company_id,snapshot.name,tg_op,auth.uid(),old.stage,new.stage,fields);
 return null;
end
$$;
revoke all on function maha_private.record_opportunity() from public,anon,authenticated;
create trigger opportunity_history after insert or update or delete on public.opportunities
for each row execute function maha_private.record_opportunity();

create table public.sales_participants (
 org_id uuid, id uuid default gen_random_uuid(), opportunity_id uuid not null, person_id uuid not null,
 collaboration text not null check(collaboration in ('referrer','prospector','closer','account_partner')),
 notes text, primary key(org_id,id), unique(org_id,opportunity_id,person_id,collaboration),
 foreign key(org_id,opportunity_id) references public.opportunities,
 foreign key(org_id,person_id) references public.people
);
create table public.sales_agreements (
 org_id uuid, id uuid default gen_random_uuid(), participant_id uuid not null,
 percentage numeric(5,2) not null check(percentage between 0 and 100),
 agreement_reference text not null check(length(trim(agreement_reference)) between 1 and 300),
 status text not null check(status in ('draft','approved')),
 approved_by uuid, approved_at timestamptz,
 primary key(org_id,id), unique(org_id,participant_id),
 foreign key(org_id,participant_id) references public.sales_participants
);
create function maha_private.stamp_agreement() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.status='approved' then
   new.approved_by:=auth.uid();
   new.approved_at:=now();
 else
   new.approved_by:=null;
   new.approved_at:=null;
 end if;
 return new;
end
$$;
create trigger stamp_agreement before insert or update on public.sales_agreements
for each row execute function maha_private.stamp_agreement();
revoke all on function maha_private.stamp_agreement() from public,anon,authenticated;
create table public.sales_goals (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null, name text not null check(length(trim(name)) between 1 and 160),
 period_start date not null, period_end date not null check(period_end>=period_start),
 target_wins integer not null check(target_wins>0),
 primary key(org_id,id), foreign key(org_id,person_id) references public.people
);

do $policies$
declare
 rule record;
 read_rule text;
 write_rule text;
begin
 for rule in select * from (values
 ('people','directory','admin'),('teams','directory','admin'),('team_members','directory','admin'),
 ('person_compensation','finance','finance'),
 ('companies','commercial_read','commercial'),('contacts','commercial_read','commercial'),
 ('opportunities','commercial_read','commercial'),('interactions','commercial_read','commercial'),
 ('reminders','commercial_read','commercial'),('opportunity_history','commercial_read',null),
 ('sales_participants','commercial_read','commercial'),('sales_goals','commercial_read','commercial'),
 ('sales_agreements','finance','finance'),
 ('offers','directory','catalog'),('offer_economics','finance','finance')
 ) as rules(name,reader,writer)
 loop
   read_rule:=case when rule.reader='finance' then 'maha_private.allowed' else 'maha_private.business_allowed' end;
   write_rule:=case when rule.writer in ('admin','finance') then 'maha_private.allowed' else 'maha_private.business_allowed' end;
   execute format('alter table public.%I enable row level security',rule.name);
   execute format('revoke all on public.%I from public,anon,authenticated',rule.name);
   execute format('grant select on public.%I to authenticated',rule.name);
   execute format('create policy read on public.%I for select to authenticated using (%s(org_id,%L))',
      rule.name,read_rule,rule.reader);
   if rule.writer is not null then
     execute format('grant insert,delete on public.%I to authenticated',rule.name);
     -- Primary and tenant keys stay immutable, even for a user who belongs to both tenants.

     execute format('grant update(%s) on public.%I to authenticated',
        (select string_agg(quote_ident(column_name),',') from information_schema.columns
         where table_schema='public' and table_name=rule.name and column_name not in
         ('org_id','id','created_at','approved_by','approved_at')
         and not (rule.name='sales_participants' and column_name in ('opportunity_id','person_id','collaboration'))
         and not (rule.name='sales_agreements' and column_name='participant_id')),rule.name);
     execute format('create policy write on public.%I for all to authenticated using (%s(org_id,%L)) with check (%s(org_id,%L))',
        rule.name,write_rule,rule.writer,write_rule,rule.writer);
   end if;
 end loop;
end
$policies$;
create table public.discoveries (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), opportunity_id uuid not null,
 name text not null, diagnosis text, requirements text, scope text, exclusions text,
 hours numeric check(hours>=0), resources text, estimated_cost numeric check(estimated_cost>=0),
 primary key(org_id,id), unique(org_id,opportunity_id,id),
 foreign key(org_id,opportunity_id) references public.opportunities
);
create table public.proposals (
 org_id uuid, id uuid default gen_random_uuid(), opportunity_id uuid not null, discovery_id uuid,
 name text not null, version integer not null check(version>0), modality text not null check(modality in ('fixed','tm','retainer')),
 currency text not null check(currency ~ '^[A-Z]{3}$'), scope text, exclusions text, valid_until date,
 status text not null default 'draft' check(status in ('draft','review','sent','accepted','rejected','expired')),
 primary key(org_id,id), unique(org_id,opportunity_id,version),
 foreign key(org_id,opportunity_id) references public.opportunities,
 foreign key(org_id,opportunity_id,discovery_id) references public.discoveries(org_id,opportunity_id,id)
);
create table public.proposal_lines (
 org_id uuid, id uuid default gen_random_uuid(), proposal_id uuid not null, name text not null,
 quantity numeric(12,2) not null check(quantity>0), unit_price numeric(14,2) not null check(unit_price>=0),
 hours numeric check(hours>=0), resources text, estimated_cost numeric check(estimated_cost>=0),
 primary key(org_id,id), foreign key(org_id,proposal_id) references public.proposals
);
create table public.billing_milestones (
 org_id uuid, id uuid default gen_random_uuid(), proposal_id uuid not null,
 name text not null, percentage numeric(5,2) not null check(percentage>0 and percentage<=100), due_date date,
 primary key(org_id,id), foreign key(org_id,proposal_id) references public.proposals
);
create table public.proposal_documents (
 org_id uuid, id uuid default gen_random_uuid(), proposal_id uuid not null, name text not null,
 kind text not null check(kind in ('contract','attachment')), file_name text not null check(length(file_name) between 1 and 255),
 payload text not null check(length(payload) between 4 and 2796204 and octet_length(decode(payload,'base64')) between 1 and 2097152),
 primary key(org_id,id), foreign key(org_id,proposal_id) references public.proposals
);
create table public.scope_changes (
 org_id uuid, id uuid default gen_random_uuid(), proposal_id uuid not null,
 name text not null, description text, impact text,
 status text not null check(status in ('requested','review','approved','rejected')),
 primary key(org_id,id), foreign key(org_id,proposal_id) references public.proposals
);
create table public.proposal_snapshots (
 org_id uuid, id uuid, accepted_at timestamptz not null default now(), accepted_by uuid not null,
 snapshot jsonb not null, primary key(org_id,id), foreign key(org_id,id) references public.proposals
);

-- Every CRM company has a corresponding Foundation client scope.
insert into public.client_scopes(org_id,id) select org_id,id from public.companies on conflict do nothing;
create function maha_private.company_scope() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.client_scopes(org_id,id) values(new.org_id,new.id) on conflict do nothing;
 return new;
end
$$;
revoke all on function maha_private.company_scope() from public,anon,authenticated;
create trigger company_scope after insert on public.companies for each row execute function maha_private.company_scope();

create table public.projects (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(),
 name text not null, kind text not null check(kind in ('client','internal','product','recurring')),
 company_id uuid, source_proposal_id uuid, offer_id uuid, manager_id uuid, technical_id uuid, team_id uuid,
 objectives text, starts_on date, ends_on date, created_by uuid default auth.uid(),
 status text not null check(status in ('planned','active','on_hold','completed','cancelled')),
 priority text not null check(priority in ('low','normal','high','urgent')),
 primary key(org_id,id), unique(org_id,source_proposal_id),
 foreign key(org_id,company_id) references public.companies,
 foreign key(org_id,source_proposal_id) references public.proposal_snapshots,
 foreign key(org_id,offer_id) references public.offers,
 foreign key(org_id,manager_id) references public.people,
 foreign key(org_id,technical_id) references public.people,
 foreign key(org_id,team_id) references public.teams,
 check(kind not in ('client','recurring') or company_id is not null),
 check(starts_on is null or ends_on is null or starts_on<=ends_on)
);
create function maha_private.register_project_scope() returns trigger
language plpgsql security definer set search_path='' as $scope$
begin
  if new.company_id is not null then
    insert into public.project_scopes(org_id,id,client_id) values(new.org_id,new.id,new.company_id);
  end if;
  return new;
end
$scope$;
revoke all on function maha_private.register_project_scope() from public,anon,authenticated;
create trigger register_project_scope after insert on public.projects
  for each row execute function maha_private.register_project_scope();

create table public.project_budgets (
 org_id uuid, id uuid, amount numeric(24,2) not null check(amount>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 primary key(org_id,id), foreign key(org_id,id) references public.projects on delete cascade
);
create table public.project_participants (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null,
 person_id uuid not null, user_id uuid, function text,
 primary key(org_id,id), unique(org_id,project_id,person_id),
 foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,person_id) references public.people,
 foreign key(org_id,user_id) references public.memberships
);
create index project_participant_user on public.project_participants(org_id,user_id,project_id);

create table public.project_phases (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null,
 name text not null, starts_on date, ends_on date, position integer not null default 0,
 primary key(org_id,id), unique(org_id,project_id,id), foreign key(org_id,project_id) references public.projects,
 check(starts_on is null or ends_on is null or starts_on<=ends_on)
);
create table public.project_milestones (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, phase_id uuid,
 name text not null, due_date date, completed boolean not null default false,
 primary key(org_id,id), foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,project_id,phase_id) references public.project_phases(org_id,project_id,id)
);
create table public.deliverables (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, phase_id uuid,
 name text not null, description text, due_date date, completed boolean not null default false,
 primary key(org_id,id), foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,project_id,phase_id) references public.project_phases(org_id,project_id,id)
);
create table public.project_risks (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null,
 name text not null, description text, mitigation text, owner_id uuid,
 kind text not null check(kind in ('risk','blocker')), severity text not null check(severity in ('low','normal','high','urgent')),
 status text not null check(status in ('open','resolved')),
 primary key(org_id,id), foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,owner_id) references public.people
);
create table public.tasks (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, phase_id uuid, parent_id uuid,
 name text not null, description text, assignee_id uuid, priority text not null check(priority in ('low','normal','high','urgent')),
 due_date date, effort numeric(10,2) check(effort>=0), tags text,
 status text not null check(status in ('backlog','todo','doing','review','blocked','done')),
 primary key(org_id,id), unique(org_id,project_id,id),
 foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,project_id,phase_id) references public.project_phases(org_id,project_id,id),
 foreign key(org_id,project_id,parent_id) references public.tasks(org_id,project_id,id),
 foreign key(org_id,assignee_id) references public.people, check(id<>parent_id)
);
create table public.task_dependencies (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, task_id uuid not null, depends_on_id uuid not null,
 primary key(org_id,id), unique(org_id,project_id,task_id,depends_on_id),
 foreign key(org_id,project_id,task_id) references public.tasks(org_id,project_id,id),
 foreign key(org_id,project_id,depends_on_id) references public.tasks(org_id,project_id,id),
 check(task_id<>depends_on_id)
);
create table public.task_comments (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, task_id uuid not null,
 author_id uuid not null default auth.uid(), body text not null check(length(trim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 primary key(org_id,id), foreign key(org_id,project_id,task_id) references public.tasks(org_id,project_id,id)
);
create table public.task_checklist (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, task_id uuid not null,
 name text not null, completed boolean not null default false,
 primary key(org_id,id), foreign key(org_id,project_id,task_id) references public.tasks(org_id,project_id,id)
);
create table public.task_participants (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, task_id uuid not null, person_id uuid not null,
 primary key(org_id,id), unique(org_id,task_id,person_id),
 foreign key(org_id,project_id,task_id) references public.tasks(org_id,project_id,id),
 foreign key(org_id,person_id) references public.people
);
create table public.project_activity (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), project_id uuid not null,
 task_id uuid, subject text, entity text not null, event text not null,
 before_status text, after_status text, changed_fields text[],
 actor_id uuid, happened_at timestamptz not null default clock_timestamp(),
 primary key(org_id,id)
);
create index activity_recent on public.project_activity(org_id,project_id,happened_at desc);
create index tasks_by_due on public.tasks(org_id,project_id,due_date);

create function maha_private.pm_role(o uuid, roles public.maha_role[]) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.memberships m where m.org_id=o and m.user_id=(select auth.uid()) and m.active and m.roles && $2)
$$;
create function maha_private.person_is_me(o uuid, person uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select maha_private.allowed(o,'member') and exists(
 select from public.people p join auth.users u on lower(u.email)=p.email
 where p.org_id=o and p.id=person and u.id=(select auth.uid()) and u.email_confirmed_at is not null)
$$;
create function maha_private.pm_allowed(o uuid, p uuid, capability text) returns boolean
language sql stable security definer set search_path='' as $$
 select maha_private.allowed(o,'member') and case capability
 when 'proposal' then maha_private.business_allowed(o,'commercial')
 when 'create' then maha_private.pm_role(o,array['Owner','Administrator','Project Manager']::public.maha_role[])
 else exists (
  select from public.projects x where x.org_id=o and x.id=p
  and (
    maha_private.allowed(o,'admin')
    or (x.created_by=(select auth.uid()) and maha_private.pm_role(o,array['Project Manager']::public.maha_role[]))
    or (
      maha_private.business_allowed(o,'directory')
      and (
        (maha_private.pm_role(o,array['Project Manager','Team Lead']::public.maha_role[])
         and (maha_private.person_is_me(o,x.manager_id) or maha_private.person_is_me(o,x.technical_id)))
        or (capability in ('read','work') and (
          maha_private.person_is_me(o,x.manager_id) or maha_private.person_is_me(o,x.technical_id)
          or exists(select from public.project_participants a where a.org_id=o and a.project_id=p and (a.user_id=(select auth.uid()) or maha_private.person_is_me(o,a.person_id)))
          or exists(select from public.team_members a where a.org_id=o and a.team_id=x.team_id and maha_private.person_is_me(o,a.person_id))
        ))
      )
    )
    or (capability='read' and (
      (x.company_id is not null and exists(select from public.project_access a join public.project_scopes s on (s.org_id,s.id)=(a.org_id,a.project_id) where a.org_id=o and a.project_id=p and s.client_id=x.company_id and a.user_id=(select auth.uid())))
      or exists(select from public.client_access a where a.org_id=o and a.client_id=x.company_id and a.user_id=(select auth.uid()))
      or exists(select from public.project_participants a where a.org_id=o and a.project_id=p and a.user_id=(select auth.uid()))
    ))
  )
 ) end
$$;
create function public.project_permission(o uuid,p uuid,capability text) returns boolean
language sql stable security invoker set search_path='' as $$
 select maha_private.pm_allowed(o,p,capability)
$$;
create function public.my_project_people(o uuid) returns setof uuid
language sql stable security invoker set search_path='' as $$
 select id from public.people where org_id=o and maha_private.person_is_me(o,id)
$$;

-- Proposal status transitions and the accepted snapshot are a single transaction.
create function maha_private.guard_proposal() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.status<>'draft' then raise exception 'Proposals start in Draft'; end if;
   return new;
 end if;
 if old.status='accepted' or (tg_op='DELETE' and old.status not in ('draft','review')) then
   raise exception 'Proposal is immutable';
 end if;
 if tg_op='DELETE' then return old; end if;
 if old.status in ('rejected','expired') then raise exception 'Create a new version'; end if;
 if old.status='sent' and to_jsonb(new)-'status' is distinct from to_jsonb(old)-'status' then
   raise exception 'Sent content is immutable';
 end if;
 if new.status<>old.status and not (
   (old.status='draft' and new.status='review')
   or (old.status='review' and new.status in ('draft','sent'))
   or (old.status='sent' and new.status in ('accepted','rejected','expired'))
 ) then raise exception 'Invalid proposal transition'; end if;
 if new.status in ('sent','accepted') and (
   (new.valid_until is not null and new.valid_until<current_date)
   or not exists(select from public.proposal_lines l where l.org_id=new.org_id and l.proposal_id=new.id)
   or (select coalesce(sum(percentage),0) from public.billing_milestones m where m.org_id=new.org_id and m.proposal_id=new.id)<>100
 ) then raise exception 'A valid proposal needs lines and exactly 100 percent in milestones'; end if;
 return new;
end
$$;
create function maha_private.guard_proposal_detail() returns trigger
language plpgsql set search_path='' as $$
declare parent_state text;
begin
 select status into parent_state from public.proposals
 where org_id=coalesce(new.org_id,old.org_id) and id=coalesce(new.proposal_id,old.proposal_id) for update;
 if parent_state is null or parent_state not in ('draft','review') then raise exception 'Proposal content is frozen'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end
$$;
create function maha_private.take_proposal_snapshot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.proposal_snapshots(org_id,id,accepted_by,snapshot)
 values(new.org_id,new.id,auth.uid(),jsonb_build_object(
  'proposal',to_jsonb(new),
  'opportunity',(select jsonb_build_object('id',o.id,'name',o.name,'company_id',o.company_id,'offer_id',o.offer_id) from public.opportunities o where o.org_id=new.org_id and o.id=new.opportunity_id),
  'discovery',(select to_jsonb(d) from public.discoveries d where d.org_id=new.org_id and d.id=new.discovery_id),
  'lines',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id),'[]') from public.proposal_lines l where l.org_id=new.org_id and l.proposal_id=new.id),
  'milestones',(select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]') from public.billing_milestones m where m.org_id=new.org_id and m.proposal_id=new.id),
  'documents',(select coalesce(jsonb_agg(to_jsonb(d)-'payload' order by d.id),'[]') from public.proposal_documents d where d.org_id=new.org_id and d.proposal_id=new.id)
 ));
 return null;
end
$$;
create trigger guard_proposal before insert or update or delete on public.proposals
 for each row execute function maha_private.guard_proposal();
create trigger snapshot_proposal after update on public.proposals for each row
 when(new.status='accepted' and old.status<>'accepted') execute function maha_private.take_proposal_snapshot();
do $ddl$
declare t text;
begin
 foreach t in array array['proposal_lines','billing_milestones','proposal_documents'] loop
 execute format('create trigger freeze_detail before insert or update or delete on public.%I for each row execute function maha_private.guard_proposal_detail()',t);
 end loop;
end
$ddl$;

create function maha_private.proposal_command(o uuid,p uuid,command text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 source public.proposals;
 next_id uuid;
 accepted jsonb;
begin
 if not maha_private.pm_allowed(o,null,'proposal') then raise insufficient_privilege; end if;
 select * into strict source from public.proposals where org_id=o and id=p for update;
 if command='template' then
   if source.status not in ('draft','review') then raise exception 'Proposal content is frozen'; end if;
   if exists(select from public.billing_milestones where org_id=o and proposal_id=p) then
     raise exception 'The template requires an empty schedule';
   end if;
   insert into public.billing_milestones(org_id,proposal_id,name,percentage)
   values(o,p,'Inicio',40),(o,p,'Entrega intermedia',30),(o,p,'Entrega final',30);
   return p;
 elsif command='version' then
   -- Serialize version allocation even when two different revisions are copied.
   update public.opportunities set name=name where org_id=o and id=source.opportunity_id;
   insert into public.proposals(org_id,opportunity_id,discovery_id,name,version,modality,currency,scope,exclusions)
   values(o,source.opportunity_id,source.discovery_id,source.name,
    (select max(version)+1 from public.proposals where org_id=o and opportunity_id=source.opportunity_id),
    source.modality,source.currency,source.scope,source.exclusions) returning id into next_id;
   insert into public.proposal_lines(org_id,proposal_id,name,quantity,unit_price,hours,resources,estimated_cost)
     select o,next_id,name,quantity,unit_price,hours,resources,estimated_cost from public.proposal_lines where org_id=o and proposal_id=p;
   insert into public.billing_milestones(org_id,proposal_id,name,percentage,due_date)
     select o,next_id,name,percentage,due_date from public.billing_milestones where org_id=o and proposal_id=p;
   insert into public.proposal_documents(org_id,proposal_id,name,kind,file_name,payload)
     select o,next_id,name,kind,file_name,payload from public.proposal_documents where org_id=o and proposal_id=p;
   return next_id;
 elsif command='convert' then
   if not maha_private.pm_allowed(o,null,'create') then raise insufficient_privilege; end if;
   select snapshot into strict accepted from public.proposal_snapshots where org_id=o and id=p;
   select id into next_id from public.projects where org_id=o and source_proposal_id=p;
   if next_id is not null then return next_id; end if;
   insert into public.projects(org_id,name,kind,company_id,source_proposal_id,offer_id,objectives,status,priority)
   values(o,source.name,'client',(accepted#>>'{opportunity,company_id}')::uuid,p,
      (accepted#>>'{opportunity,offer_id}')::uuid,accepted#>>'{proposal,scope}','planned','normal')
   returning id into next_id;
   insert into public.project_budgets(org_id,id,amount,currency)
   select o,next_id,coalesce(sum((l->>'quantity')::numeric*(l->>'unit_price')::numeric),0),source.currency
   from jsonb_array_elements(accepted->'lines') l;
   return next_id;
 end if;
 raise exception 'Invalid proposal command';
end
$$;
create function public.proposal_command(o uuid,p uuid,command text) returns uuid
language sql security invoker set search_path='' as $$
 select maha_private.proposal_command(o,p,command)
$$;

-- Serialize graph writes by touching their project row. Both parents and blockers form a directed graph.
create function maha_private.reject_task_cycles() returns trigger
language plpgsql security definer set search_path='' as $$
declare dependent uuid; prerequisite uuid; ignored uuid;
begin
 if tg_table_name='tasks' then
   dependent:=new.id; prerequisite:=new.parent_id;
   if tg_op='UPDATE' and new.parent_id is not distinct from old.parent_id then return new; end if;
 else
   dependent:=new.task_id; prerequisite:=new.depends_on_id;
   if tg_op='UPDATE' then ignored:=old.id; end if;
 end if;
 if prerequisite is null then return new; end if;
 update public.projects set name=name where org_id=new.org_id and id=new.project_id;
 if exists(
   with recursive edges(a,b) as (
    select id,parent_id from public.tasks where org_id=new.org_id and project_id=new.project_id and parent_id is not null
      and (tg_table_name<>'tasks' or id<>dependent)
    union all
    select task_id,depends_on_id from public.task_dependencies where org_id=new.org_id and project_id=new.project_id and id is distinct from ignored
   ), reachable(id) as (
    select prerequisite union select b from edges join reachable on a=id
   ) select from reachable where id=dependent
 ) then raise exception using errcode='PM001',message='Cyclic task relationship'; end if;
 return new;
end
$$;
create trigger task_parent_cycle before insert or update of parent_id on public.tasks
 for each row execute function maha_private.reject_task_cycles();
create trigger task_dependency_cycle before insert or update of task_id,depends_on_id on public.task_dependencies
 for each row execute function maha_private.reject_task_cycles();
create function maha_private.record_project_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare item jsonb; fields text[];
begin
 if tg_op='UPDATE' and old is not distinct from new then return null; end if;
 item:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if tg_op='UPDATE' then
   select array_agg(n.key order by n.key) into fields from jsonb_each(to_jsonb(new)) n
   where n.value is distinct from to_jsonb(old)->n.key;
 end if;
 insert into public.project_activity(org_id,project_id,task_id,subject,entity,event,before_status,after_status,changed_fields,actor_id)
 values((item->>'org_id')::uuid,(case when tg_table_name='projects' then item->>'id' else item->>'project_id' end)::uuid,
  (case when tg_table_name='tasks' then item->>'id' else item->>'task_id' end)::uuid,
  item->>'name',tg_table_name,tg_op,to_jsonb(old)->>'status',to_jsonb(new)->>'status',fields,auth.uid());
 return null;
end
$$;

do $acl$
declare
 t text; spec record; read_gate text; write_gate text; columns text;
begin
 for spec in select * from (values
 ('discoveries','proposal','proposal','id'),('proposals','proposal','proposal','id'),
 ('proposal_lines','proposal','proposal','id'),('billing_milestones','proposal','proposal','id'),
 ('proposal_documents','proposal','proposal','id'),('scope_changes','proposal','proposal','id'),
 ('proposal_snapshots','proposal',null,'id'),
 ('projects','read','manage','id'),('project_participants','read','manage','project_id'),
 ('project_phases','read','manage','project_id'),('project_milestones','read','manage','project_id'),
 ('deliverables','read','manage','project_id'),('project_risks','work','manage','project_id'),
 ('tasks','read','work','project_id'),('task_dependencies','read','work','project_id'),
 ('task_comments','read','work','project_id'),('task_checklist','read','work','project_id'),
 ('task_participants','read','work','project_id'),('project_activity','work',null,'project_id'),
 ('project_budgets','budget','budget','id')
 ) as specs(table_name,reader,writer,scope_column)
 loop
   t:=spec.table_name;
   read_gate:=case spec.reader when 'budget' then
     '(maha_private.pm_allowed(org_id,id,''manage'') or maha_private.allowed(org_id,''finance''))'
     else format('maha_private.pm_allowed(org_id,%I,%L)',spec.scope_column,spec.reader) end;
   write_gate:=case spec.writer when 'budget' then read_gate
     when 'proposal' then 'maha_private.pm_allowed(org_id,null,''proposal'')'
     else format('maha_private.pm_allowed(org_id,%I,%L)',spec.scope_column,spec.writer) end;
   if t='task_comments' then write_gate:=write_gate||' and author_id=(select auth.uid())'; end if;
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated',t);
   execute format('grant select on public.%I to authenticated',t);
   execute format('create policy read on public.%I for select to authenticated using (%s)',t,read_gate);
   if spec.writer is not null then
     select string_agg(quote_ident(column_name),',') into columns from information_schema.columns
       where table_schema='public' and table_name=t and column_name not in ('author_id','created_at','source_proposal_id','created_by');
     execute format('grant insert(%s) on public.%I to authenticated',columns,t);
     execute format('create policy add_record on public.%I for insert to authenticated with check (%s)',t,
       case when t='projects' then 'maha_private.pm_allowed(org_id,null,''create'')' else write_gate end);
     select string_agg(quote_ident(column_name),',') into columns from information_schema.columns
       where table_schema='public' and table_name=t and column_name not in
        ('org_id','id','project_id','task_id','proposal_id','opportunity_id','version','company_id','source_proposal_id','author_id','created_at','file_name','payload');
     execute format('grant update(%s),delete on public.%I to authenticated',columns,t);
     execute format('create policy edit_record on public.%I for update to authenticated using (%s) with check (%s)',t,write_gate,write_gate);
     execute format('create policy remove_record on public.%I for delete to authenticated using (%s)',t,write_gate);
   end if;
 end loop;
 foreach t in array array['projects','project_phases','project_milestones','deliverables','project_risks','project_participants','tasks','task_comments','task_checklist','task_dependencies','task_participants'] loop
   execute format('create trigger audit_project after insert or update or delete on public.%I for each row execute function maha_private.record_project_activity()',t);
 end loop;
end
$acl$;
revoke all on function maha_private.pm_role(uuid,public.maha_role[]),maha_private.pm_allowed(uuid,uuid,text),maha_private.person_is_me(uuid,uuid),maha_private.proposal_command(uuid,uuid,text) from public,anon;
grant execute on function maha_private.pm_allowed(uuid,uuid,text),maha_private.person_is_me(uuid,uuid),maha_private.proposal_command(uuid,uuid,text) to authenticated;
revoke all on function maha_private.guard_proposal(),maha_private.guard_proposal_detail(),maha_private.take_proposal_snapshot(),maha_private.reject_task_cycles(),maha_private.record_project_activity() from public,anon,authenticated;
revoke all on function public.project_permission(uuid,uuid,text),public.my_project_people(uuid),public.proposal_command(uuid,uuid,text) from public,anon;
grant execute on function public.project_permission(uuid,uuid,text),public.my_project_people(uuid),public.proposal_command(uuid,uuid,text) to authenticated;

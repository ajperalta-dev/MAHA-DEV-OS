create table public.resource_allocations (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null, project_id uuid not null,
 starts_on date not null, ends_on date not null check(ends_on>=starts_on),
 weekly_hours numeric(6,2) not null check(weekly_hours between 0 and 168),
 primary key(org_id,id), foreign key(org_id,person_id) references public.people,
 foreign key(org_id,project_id) references public.projects
);
create table public.resource_absences (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null,
 starts_on date not null, ends_on date not null check(ends_on>=starts_on),
 daily_hours numeric(5,2) not null check(daily_hours between 0 and 24),
 kind text not null check(kind in ('vacation','absence')), notes text,
 primary key(org_id,id), foreign key(org_id,person_id) references public.people
);
create table public.resource_needs (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, name text not null,
 starts_on date not null, ends_on date not null check(ends_on>=starts_on), weekly_hours numeric(6,2) check(weekly_hours between 0 and 168),
 skills text, status text not null check(status in ('open','filled','cancelled')),
 primary key(org_id,id), foreign key(org_id,project_id) references public.projects
);
create table public.operations_rates (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null, valid_from date not null, valid_until date,
 hourly_cost numeric(14,4) not null check(hourly_cost>=0), currency text not null check(currency ~ '^[A-Z]{3}$'),
 primary key(org_id,id), foreign key(org_id,person_id) references public.people,
 check(valid_until is null or valid_until>=valid_from)
);
create table public.time_entries (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null, project_id uuid not null, task_id uuid,
 started_at timestamptz not null, ended_at timestamptz,
 classification text not null check(classification in ('billable','non_billable','internal','support')),
 description text, submitted boolean not null default false,
 primary key(org_id,id), foreign key(org_id,person_id) references public.people,
 foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,project_id,task_id) references public.tasks(org_id,project_id,id),
 check(ended_at is null or (ended_at>started_at and ended_at-started_at<=interval '24 hours'))
);
create table public.time_cost_snapshots (
 org_id uuid, id uuid, hourly_cost numeric(14,4), currency text, source_rate_id uuid,
 primary key(org_id,id), foreign key(org_id,id) references public.time_entries on delete cascade
);
create table public.timesheet_audit (
 org_id uuid, id uuid default gen_random_uuid(), person_id uuid not null, week_start date not null, project_id uuid not null,
 action text not null, reason text, actor uuid not null default auth.uid(), happened_at timestamptz not null default clock_timestamp(),
 primary key(org_id,id)
);
create table public.approved_time (
 org_id uuid, id uuid, approved_by uuid not null default auth.uid(), approved_at timestamptz not null default now(),
 primary key(org_id,id), foreign key(org_id,id) references public.time_entries
);
create table public.delivery_versions (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, deliverable_id uuid not null,
 version integer not null check(version>0), name text not null, notes text, evidence text,
 status text not null default 'draft' check(status in ('draft','review','corrections','ready','accepted')),
 contractual_milestone_id uuid, billing_milestone_id uuid,
 primary key(org_id,id), unique(org_id,deliverable_id,version),
 foreign key(org_id,project_id) references public.projects,
 foreign key(org_id,deliverable_id) references public.deliverables,
 foreign key(org_id,contractual_milestone_id) references public.project_milestones,
 foreign key(org_id,billing_milestone_id) references public.billing_milestones
);
create table public.delivery_qa (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, version_id uuid not null,
 name text not null, passed boolean not null default false,
 primary key(org_id,id), foreign key(org_id,version_id) references public.delivery_versions
);
create table public.delivery_issues (
 org_id uuid, id uuid default gen_random_uuid(), project_id uuid not null, version_id uuid not null,
 name text not null, correction text, status text not null check(status in ('open','resolved')),
 primary key(org_id,id), foreign key(org_id,version_id) references public.delivery_versions
);
create table public.delivery_acceptances (
 org_id uuid, id uuid, accepted_by uuid not null default auth.uid(), accepted_at timestamptz not null default now(), snapshot jsonb not null,
 primary key(org_id,id), foreign key(org_id,id) references public.delivery_versions
);

create function maha_private.ops_write(o uuid,p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select maha_private.allowed(o,'member') and (
 maha_private.allowed(o,'admin') or maha_private.pm_allowed(o,p,'manage'))
$$;
-- The snapshot is generated after the entry exists, within the same statement.
create function maha_private.time_before() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.people where org_id=new.org_id and id=new.person_id for update;
 if tg_op='UPDATE' and old.submitted and not new.submitted and (to_jsonb(new)-'submitted')=(to_jsonb(old)-'submitted') and not exists(select from public.approved_time where org_id=old.org_id and id=old.id) then return new; end if;
 if tg_op='UPDATE' and (exists(select from public.approved_time where org_id=old.org_id and id=old.id) or old.submitted) then
   raise exception 'Submitted or approved time is locked'; end if;
 if exists(select from public.time_entries t where t.org_id=new.org_id and t.person_id=new.person_id and t.id<>new.id
  and tstzrange(t.started_at,coalesce(t.ended_at,'infinity'),'[)') &&
      tstzrange(new.started_at,coalesce(new.ended_at,'infinity'),'[)')) then raise exception 'Overlapping time'; end if;
 if new.started_at>now() or new.ended_at>now() then raise exception 'Future time is invalid'; end if;
 if new.ended_at is not null and
  date_trunc('week',new.started_at at time zone 'UTC')<>date_trunc('week',(new.ended_at-interval '1 microsecond') at time zone 'UTC') then raise exception 'Split entries at the weekly boundary'; end if;
 return new;
end $$;
create function maha_private.capture_time_rate() returns trigger language plpgsql security definer set search_path='' as $$
declare rate public.operations_rates;
begin
 select * into rate from public.operations_rates r where r.org_id=new.org_id and r.person_id=new.person_id
 and (new.started_at at time zone 'UTC')::date>=r.valid_from and (r.valid_until is null or (new.started_at at time zone 'UTC')::date<=r.valid_until)
 order by r.valid_from desc,r.id limit 1;
 insert into public.time_cost_snapshots(org_id,id,hourly_cost,currency,source_rate_id) values(new.org_id,new.id,rate.hourly_cost,rate.currency,rate.id);
 return null;
end $$;
create trigger time_before before insert or update on public.time_entries for each row execute function maha_private.time_before();
create trigger time_rate after insert on public.time_entries for each row execute function maha_private.capture_time_rate();

create function maha_private.timesheet_command(o uuid,person uuid,week date,p uuid,command text,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare ids uuid[];
begin
 if week<>date_trunc('week',week)::date then raise exception 'Use a Monday'; end if;
 perform 1 from public.people where org_id=o and id=person for update;
 if command='submit' then
  if not maha_private.person_is_me(o,person) and not maha_private.ops_write(o,p) then raise insufficient_privilege; end if;
 else
  if not maha_private.ops_write(o,p) then raise insufficient_privilege; end if;
  if maha_private.person_is_me(o,person) then raise exception 'A reviewer cannot approve or reopen their own timesheet'; end if;
 end if;
 select array_agg(id) into ids from public.time_entries where org_id=o and person_id=person and project_id=p
 and started_at>=week::timestamp at time zone 'UTC' and started_at<(week+7)::timestamp at time zone 'UTC';
 if ids is null then raise exception 'No entries'; end if;
 if command='submit' then
   if exists(select from public.time_entries where org_id=o and id=any(ids) and ended_at is null) then raise exception 'Stop all timers first'; end if;
   update public.time_entries set submitted=true where org_id=o and id=any(ids) and not submitted;
 elsif command='approve' then
   if exists(select from public.time_entries where org_id=o and id=any(ids) and (not submitted or ended_at is null)) then raise exception 'Submit completed entries first'; end if;
   insert into public.approved_time(org_id,id) select o,unnest(ids) on conflict do nothing;
 elsif command='reopen' then
   if length(trim(coalesce(reason,'')))<5 then raise exception 'A correction reason is required'; end if;
   delete from public.approved_time where org_id=o and id=any(ids);
   -- Only this privileged operation can unlock submitted time.
   update public.time_entries set submitted=false where org_id=o and id=any(ids);
 else raise exception 'Invalid timesheet command'; end if;
 insert into public.timesheet_audit(org_id,person_id,week_start,project_id,action,reason) values(o,person,week,p,command,reason);
end $$;
create function public.timesheet_command(o uuid,person uuid,week date,p uuid,command text,reason text) returns void language sql security invoker set search_path='' as $$
 select maha_private.timesheet_command(o,person,week,p,command,reason)
$$;

create function maha_private.delivery_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare current_status text; v uuid;
begin
 if tg_table_name='delivery_versions' then
  if not exists(select from public.deliverables d where d.org_id=new.org_id and d.id=new.deliverable_id and d.project_id=new.project_id) then raise exception 'Invalid deliverable'; end if;
  if new.contractual_milestone_id is not null and not exists(select from public.project_milestones m where m.org_id=new.org_id and m.id=new.contractual_milestone_id and m.project_id=new.project_id) then raise exception 'Invalid milestone'; end if;
  if new.billing_milestone_id is not null and not exists(select from public.projects p join public.billing_milestones b on b.org_id=p.org_id and b.proposal_id=p.source_proposal_id where p.org_id=new.org_id and p.id=new.project_id and b.id=new.billing_milestone_id) then raise exception 'Invalid contractual billing milestone'; end if;
  if tg_op='UPDATE' and old.status='accepted' then raise exception 'Accepted delivery is immutable'; end if;
  if new.status='accepted' and not exists(select from public.delivery_acceptances where org_id=new.org_id and id=new.id) then raise exception 'Use client acceptance'; end if;
 else
  v:=coalesce(new.version_id,old.version_id);
  select status into current_status from public.delivery_versions where org_id=coalesce(new.org_id,old.org_id) and id=v for update;
  if current_status='accepted' then raise exception 'Accepted delivery is immutable'; end if;
  if not exists(select from public.delivery_versions where org_id=coalesce(new.org_id,old.org_id) and id=v and project_id=coalesce(new.project_id,old.project_id)) then raise exception 'Invalid delivery scope'; end if;
 end if;
 return new;
end $$;
create trigger delivery_guard before insert or update on public.delivery_versions for each row execute function maha_private.delivery_guard();
create trigger delivery_qa_guard before insert or update on public.delivery_qa for each row execute function maha_private.delivery_guard();
create trigger delivery_issue_guard before insert or update on public.delivery_issues for each row execute function maha_private.delivery_guard();
create function maha_private.accept_delivery(o uuid,v uuid) returns void language plpgsql security definer set search_path='' as $$
declare item public.delivery_versions;
begin
 select * into strict item from public.delivery_versions where org_id=o and id=v for update;
 if not maha_private.pm_role(o,array['Client']::public.maha_role[]) or not maha_private.pm_allowed(o,item.project_id,'read') then raise insufficient_privilege; end if;
 if item.status='accepted' then return; end if;
 if item.status<>'ready' or not exists(select from public.delivery_qa where org_id=o and version_id=v)
 or exists(select from public.delivery_qa where org_id=o and version_id=v and not passed)
 or exists(select from public.delivery_issues where org_id=o and version_id=v and status='open') then raise exception 'Complete QA and corrections first'; end if;
 insert into public.delivery_acceptances(org_id,id,snapshot) values(o,v,to_jsonb(item)||jsonb_build_object(
 'qa',(select jsonb_agg(to_jsonb(q)) from public.delivery_qa q where q.org_id=o and q.version_id=v),
 'issues',(select jsonb_agg(to_jsonb(i)) from public.delivery_issues i where i.org_id=o and i.version_id=v)));
 update public.delivery_versions set status='accepted' where org_id=o and id=v;
end $$;
create function public.accept_delivery(o uuid,v uuid) returns void language sql security invoker set search_path='' as $$ select maha_private.accept_delivery(o,v) $$;

do $acl$
declare t text; read_gate text; write_gate text; cols text;
begin
 foreach t in array array['resource_allocations','resource_absences','resource_needs','operations_rates','time_entries','time_cost_snapshots','timesheet_audit','approved_time','delivery_versions','delivery_qa','delivery_issues','delivery_acceptances'] loop
  read_gate:=case
   when t in ('operations_rates','time_cost_snapshots') then 'maha_private.allowed(org_id,''finance'')'
   when t in ('resource_allocations','resource_absences','resource_needs') then 'maha_private.business_allowed(org_id,''directory'')'
   when t='time_entries' then '(maha_private.person_is_me(org_id,person_id) or maha_private.ops_write(org_id,project_id))'
   when t='timesheet_audit' then '(maha_private.person_is_me(org_id,person_id) or maha_private.ops_write(org_id,project_id))'
   when t='approved_time' then 'exists(select from public.time_entries e where e.org_id=approved_time.org_id and e.id=approved_time.id)'
   when t='delivery_acceptances' then 'exists(select from public.delivery_versions v where v.org_id=delivery_acceptances.org_id and v.id=delivery_acceptances.id)'
   else 'maha_private.pm_allowed(org_id,project_id,''read'')' end;
  write_gate:=case
   when t='operations_rates' then 'maha_private.allowed(org_id,''finance'')'
   when t='resource_absences' then 'maha_private.allowed(org_id,''admin'')'
   when t in ('resource_allocations','resource_needs') then 'maha_private.ops_write(org_id,project_id)'
   when t='time_entries' then '(maha_private.person_is_me(org_id,person_id) and maha_private.pm_allowed(org_id,project_id,''work''))'
   else 'maha_private.pm_allowed(org_id,project_id,''work'')' end;
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy read on public.%I for select to authenticated using (%s)',t,read_gate);
  if t not in ('time_cost_snapshots','timesheet_audit','approved_time','delivery_acceptances') then
   select string_agg(quote_ident(column_name),',') into cols from information_schema.columns
    where table_schema='public' and table_name=t and column_name<>'submitted';
   execute format('grant insert(%s) on public.%I to authenticated',cols,t);
   execute format('create policy add_record on public.%I for insert to authenticated with check (%s)',t,write_gate);
   select string_agg(quote_ident(column_name),',') into cols from information_schema.columns
    where table_schema='public' and table_name=t and column_name not in ('org_id','id','person_id','project_id','deliverable_id','version_id','version','submitted','started_at');
   execute format('grant update(%s) on public.%I to authenticated',cols,t);
   execute format('create policy edit_record on public.%I for update to authenticated using (%s) with check (%s)',t,write_gate,write_gate);
  end if;
 end loop;
end $acl$;
revoke all on function maha_private.ops_write(uuid,uuid),maha_private.timesheet_command(uuid,uuid,date,uuid,text,text),maha_private.accept_delivery(uuid,uuid) from public,anon;
grant execute on function maha_private.ops_write(uuid,uuid),maha_private.timesheet_command(uuid,uuid,date,uuid,text,text),maha_private.accept_delivery(uuid,uuid) to authenticated;
revoke all on function public.timesheet_command(uuid,uuid,date,uuid,text,text),public.accept_delivery(uuid,uuid) from public,anon;
grant execute on function public.timesheet_command(uuid,uuid,date,uuid,text,text),public.accept_delivery(uuid,uuid) to authenticated;
revoke all on function maha_private.time_before(),maha_private.capture_time_rate(),maha_private.delivery_guard() from public,anon,authenticated;
create function maha_private.no_approved_week_append() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.people where org_id=new.org_id and id=new.person_id for update;
 if exists(select from public.time_entries t join public.approved_time a on a.org_id=t.org_id and a.id=t.id
 where t.org_id=new.org_id and t.person_id=new.person_id and t.project_id=new.project_id
 and date_trunc('week',t.started_at at time zone 'UTC')=date_trunc('week',new.started_at at time zone 'UTC'))
 then raise exception 'Reopen approved timesheet before adding time'; end if;
 return new;
end $$;
create trigger no_approved_week before insert on public.time_entries for each row execute function maha_private.no_approved_week_append();
revoke all on function maha_private.no_approved_week_append() from public,anon,authenticated;


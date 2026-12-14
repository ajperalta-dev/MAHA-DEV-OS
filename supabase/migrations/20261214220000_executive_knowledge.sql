create index if not exists opportunities_exec_period on public.opportunities(org_id,created_at,stage,currency);
create index if not exists tasks_exec_due on public.tasks(org_id,project_id,due_date,status);
create index if not exists project_milestones_exec_due on public.project_milestones(org_id,due_date) where not completed;
create index if not exists recurring_exec_renewal on public.recurring_contracts(org_id,renews_on) where status='active';

create or replace function maha_private.executive_allowed(o uuid) returns boolean
language sql stable security definer set search_path='' as $$ select maha_private.allowed(o,'admin') $$;
revoke all on function maha_private.executive_allowed(uuid) from public,anon;
grant execute on function maha_private.executive_allowed(uuid) to authenticated;

create function public.executive_report(o uuid,from_date date,to_date date,company_filter uuid default null,currency_filter text default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; financial jsonb:='{}';
begin
 if not maha_private.executive_allowed(o) then raise insufficient_privilege; end if;
 if from_date>to_date or to_date>current_date+interval '1 day' or to_date-from_date>366 then raise exception 'Invalid report period'; end if;
 if currency_filter is not null and currency_filter not in ('EUR','USD','ARS') then raise exception 'Invalid currency'; end if;
 if company_filter is not null and not exists(select 1 from public.companies where org_id=o and id=company_filter) then raise exception 'Invalid client'; end if;
 if maha_private.allowed(o,'finance') then financial:=public.fin_report(o); end if;
 with opp as (
  select x.* from public.opportunities x where x.org_id=o and x.created_at::date between from_date and to_date
   and (company_filter is null or x.company_id=company_filter) and (currency_filter is null or x.currency=currency_filter)
 ), projects as (
  select p.*,coalesce(t.total,0) task_total,coalesce(t.done,0) task_done,coalesce(m.total,0) milestone_total,coalesce(m.done,0) milestone_done,
   coalesce(t.blocked,0) blocked,coalesce(t.overdue,0) overdue
  from public.projects p
  left join lateral (select count(*) total,count(*) filter(where status='done') done,count(*) filter(where status='blocked') blocked,count(*) filter(where status<>'done' and due_date<current_date) overdue from public.tasks where org_id=o and project_id=p.id) t on true
  left join lateral (select count(*) total,count(*) filter(where completed) done from public.project_milestones where org_id=o and project_id=p.id) m on true
  where p.org_id=o and (company_filter is null or p.company_id=company_filter)
 ), proj as (
  select *,case when task_total>0 and milestone_total>0 then round(((task_done*100.0/task_total)+(milestone_done*100.0/milestone_total))/2)::int
   when task_total>0 then round(task_done*100.0/task_total)::int when milestone_total>0 then round(milestone_done*100.0/milestone_total)::int else 0 end completion from projects
 ), people_metrics as (
  select count(*) people,coalesce(sum(weekly_hours),0) weekly_capacity,
   greatest(0,coalesce(sum(weekly_hours),0)*(to_date-from_date+1)/7.0-coalesce(sum(absence_hours),0)) available_hours,
   coalesce(sum(assigned_hours),0) assigned_hours,coalesce(sum(actual_hours),0) actual_hours
  from (select p.id,p.weekly_hours,
   coalesce((select sum(a.daily_hours*(select count(*) from generate_series(greatest(a.starts_on,from_date)::timestamp,least(a.ends_on,to_date)::timestamp,interval '1 day') d where extract(isodow from d)<=5)) from public.resource_absences a where a.org_id=o and a.person_id=p.id and a.starts_on<=to_date and a.ends_on>=from_date),0) absence_hours,
   coalesce((select sum(a.weekly_hours*(least(a.ends_on,to_date)-greatest(a.starts_on,from_date)+1)/7.0) from public.resource_allocations a where a.org_id=o and a.person_id=p.id and a.starts_on<=to_date and a.ends_on>=from_date and exists(select 1 from proj where proj.id=a.project_id)),0) assigned_hours,
   coalesce((select sum(extract(epoch from(least(coalesce(e.ended_at,now()),(to_date+1)::timestamp at time zone 'UTC')-greatest(e.started_at,from_date::timestamp at time zone 'UTC')))/3600) from public.time_entries e where e.org_id=o and e.person_id=p.id and e.started_at<(to_date+1)::timestamp at time zone 'UTC' and coalesce(e.ended_at,now())>=from_date::timestamp at time zone 'UTC' and exists(select 1 from proj where proj.id=e.project_id)),0) actual_hours
   from public.people p where p.org_id=o) pm
 ), monthly_cash as (
  select to_char(c.occurred_on,'YYYY-MM') period_month,c.currency,
   sum(case when c.kind='receipt' then c.amount when c.kind='refund' then -c.amount else 0 end) collected,
   sum(case when c.kind='payment' then c.amount when c.kind='reversal' then -c.amount else 0 end) paid
  from public.fin_cash c where c.org_id=o and c.occurred_on between from_date and to_date
   and (company_filter is null or c.company_id=company_filter) and (currency_filter is null or c.currency=currency_filter)
  group by 1,2
 )
 select jsonb_build_object(
  'pipeline',(select coalesce(jsonb_agg(jsonb_build_object('stage',stage,'currency',currency,'count',n,'value',value::text,'weighted',weighted::text)),'[]') from (select stage,currency,count(*) n,sum(coalesce(estimated_value,0)) value,sum(coalesce(estimated_value,0)*probability/100.0) weighted from opp group by stage,currency) s),
  'sales',(select coalesce(jsonb_agg(jsonb_build_object('person_id',p.id,'name',p.name,'wins',x.wins,'value',x.value::text)),'[]') from (select owner_id,count(*) filter(where stage='won') wins,sum(coalesce(estimated_value,0)) filter(where stage='won') value from opp where owner_id is not null group by owner_id) x join public.people p on p.org_id=o and p.id=x.owner_id),
  'conversion',(select jsonb_build_object('won',count(*) filter(where stage='won'),'lost',count(*) filter(where stage='lost'),'closed',count(*) filter(where stage in ('won','lost')),'rate',case when count(*) filter(where stage in ('won','lost'))=0 then 0 else round(count(*) filter(where stage='won')*100.0/count(*) filter(where stage in ('won','lost')),1) end) from opp),
  'operations',(select jsonb_build_object('total',count(*),'active',count(*) filter(where status='active'),'on_hold',count(*) filter(where status='on_hold'),'completed',count(*) filter(where status='completed'),'blocked_tasks',coalesce(sum(blocked),0),'overdue_tasks',coalesce(sum(overdue),0),'portfolio',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'company_id',company_id,'status',status,'priority',priority,'progress',completion,'blocked',blocked,'overdue',overdue)) from (select * from proj order by case when blocked+overdue>0 then 0 else 1 end,ends_on nulls last limit 12) top),'[]'),'milestones',coalesce((select jsonb_agg(jsonb_build_object('project',project_id,'name',name,'due_date',due_date)) from public.project_milestones where org_id=o and not completed and due_date between current_date and current_date+30 and exists(select 1 from proj where proj.id=project_milestones.project_id)),'[]')) from proj),
  'people',(select jsonb_build_object('people',people,'teams',(select count(*) from public.teams where org_id=o),'weekly_capacity',round(weekly_capacity,2)::text,'available_hours',round(available_hours,2)::text,'assigned_hours',round(assigned_hours,2)::text,'actual_hours',round(actual_hours,2)::text,'utilization',case when available_hours=0 then 0 else round(actual_hours*100/available_hours,1) end) from people_metrics),
  'finance',case when not maha_private.allowed(o,'finance') then null else jsonb_build_object(
   'revenue',(with flows as (select b.currency,'contracted'::text kind,b.amount from public.fin_approved_budgets b join public.projects p on p.org_id=b.org_id and p.id=b.id where b.org_id=o and b.approved_at::date between from_date and to_date and (company_filter is null or p.company_id=company_filter) and (currency_filter is null or b.currency=currency_filter) union all select i.currency,'invoiced',s.net from public.fin_invoices i join public.fin_invoice_snapshots s using(org_id,id) where i.org_id=o and i.status='issued' and i.issued_on between from_date and to_date and (company_filter is null or i.company_id=company_filter) and (currency_filter is null or i.currency=currency_filter) union all select c.currency,'collected',case c.kind when 'receipt' then c.amount when 'refund' then -c.amount else 0 end from public.fin_cash c where c.org_id=o and c.kind in ('receipt','refund') and c.occurred_on between from_date and to_date and (company_filter is null or c.company_id=company_filter) and (currency_filter is null or c.currency=currency_filter)) select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'contracted',contracted::text,'invoiced',invoiced::text,'collected',collected::text)),'[]') from (select currency,coalesce(sum(amount) filter(where kind='contracted'),0) contracted,coalesce(sum(amount) filter(where kind='invoiced'),0) invoiced,coalesce(sum(amount) filter(where kind='collected'),0) collected from flows group by currency) f),
   'profitability',(select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'contracted',contracted::text,'invoiced',net::text,'direct_cost',direct_cost::text,'overhead',overhead::text,'contribution',contribution::text,'operating',operating::text)),'[]') from (select (x->>'currency') currency,sum((x->>'contracted')::numeric) contracted,sum((x->>'net')::numeric) net,sum((x->>'direct_cost')::numeric) direct_cost,sum((x->>'overhead')::numeric) overhead,sum((x->>'contribution')::numeric) contribution,sum((x->>'operating')::numeric) operating from jsonb_array_elements(financial->'projects') x where (company_filter is null or exists(select 1 from public.projects p where p.org_id=o and p.id=(x->>'id')::uuid and p.company_id=company_filter)) and (currency_filter is null or x->>'currency'=currency_filter) group by x->>'currency') f),
   'cashflow',(select coalesce(jsonb_agg(jsonb_build_object('month',period_month,'currency',currency,'collected',collected::text,'paid',paid::text)),'[]') from monthly_cash),
   'obligations',(select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'balance',balance::text)),'[]') from (select b.currency,sum(b.amount-coalesce((select sum(c.amount) from public.fin_cash c where c.org_id=o and c.obligation_id=b.id and c.kind='payment' and not exists(select 1 from public.fin_cash r where r.org_id=o and r.reverses_id=c.id)),0)) balance from public.fin_obligations b where b.org_id=o and b.status not in ('estimated','reversed') and (currency_filter is null or b.currency=currency_filter) and (company_filter is null or exists(select 1 from public.projects p where p.org_id=o and p.id=b.project_id and p.company_id=company_filter)) group by b.currency) p),
   'overdue_invoices',(select count(*) from public.fin_invoices i join public.fin_invoice_snapshots s using(org_id,id) where i.org_id=o and i.status='issued' and i.due_on<current_date and (company_filter is null or i.company_id=company_filter) and (currency_filter is null or i.currency=currency_filter) and s.net+s.tax>coalesce((select sum(a.amount) from public.fin_allocations a where a.org_id=o and a.invoice_id=i.id and not exists(select 1 from public.fin_cash r where r.org_id=o and r.reverses_id=a.receipt_id)),0))) end,
  'recurring',(select jsonb_build_object('mrr',coalesce((select jsonb_agg(jsonb_build_object('currency',currency,'amount',amount::text,'arr',(amount*12)::text)) from (select currency,sum(round(price/case interval_unit when 'year' then 12 when 'quarter' then 3 else 1 end,2)) amount from public.recurring_contracts where org_id=o and status='active' and (company_filter is null or company_id=company_filter) and (currency_filter is null or currency=currency_filter) group by currency) s),'[]'),'active',count(*),'clients',(select count(distinct company_id) from public.recurring_contracts where org_id=o and status='active' and (company_filter is null or company_id=company_filter)),'renewals',count(*) filter(where renews_on between current_date and current_date+90)) from public.recurring_contracts where org_id=o and status='active' and (company_filter is null or company_id=company_filter)),
  'partners',(select jsonb_build_object('count',count(*),'attributed_wins',coalesce((select count(distinct x.id) from public.partner_products pp join public.opportunities x on x.org_id=pp.org_id and x.offer_id=pp.offer_id where pp.org_id=o and x.stage='won' and x.created_at::date between from_date and to_date and (company_filter is null or x.company_id=company_filter)),0),'quality_notes',coalesce((select jsonb_agg(jsonb_build_object('name',name,'evaluation',performance_notes)) from public.partners where org_id=o and nullif(trim(performance_notes),'') is not null),'[]'),'pending_payments',case when maha_private.allowed(o,'finance') then coalesce((select count(distinct b.id) from public.fin_obligations b join public.partner_terms t on t.org_id=b.org_id and t.supplier_id=b.supplier_id where b.org_id=o and b.status not in ('paid','reversed','estimated')) ,0) else null end) from public.partners where org_id=o),
  'decisions',jsonb_build_object('proposals_review',(select count(*) from public.proposals where org_id=o and status='review' and (company_filter is null or exists(select 1 from public.opportunities x where x.org_id=o and x.id=proposals.opportunity_id and x.company_id=company_filter))),'urgent_tickets',(select count(*) from public.support_tickets where org_id=o and priority='urgent' and status in ('open','in_progress','waiting') and (company_filter is null or company_id=company_filter)),'renewals',(select count(*) from public.recurring_contracts where org_id=o and status='active' and renews_on between current_date and current_date+30 and (company_filter is null or company_id=company_filter)))
 ) into result;
 return result;
end $$;
revoke all on function public.executive_report(uuid,date,date,uuid,text) from public,anon;
grant execute on function public.executive_report(uuid,date,date,uuid,text) to authenticated;

create table public.knowledge_documents (
 org_id uuid references public.organizations, id uuid default gen_random_uuid(), current_version integer not null default 0,
 created_by uuid not null default auth.uid(), updated_at timestamptz not null default now(),
 primary key(org_id,id)
);
create table public.knowledge_versions (
 org_id uuid not null, id uuid default gen_random_uuid(), document_id uuid not null, version integer not null check(version>0),
 title text not null check(length(trim(title)) between 1 and 180),
 category text not null check(category in ('methodology','sales_playbook','procedure','technical_standard','lesson','proposal_template','project_template','task_template','other')),
 tags text[] not null default '{}', content text not null check(length(content) between 1 and 250000), summary text,
 author_id uuid not null default auth.uid(), created_at timestamptz not null default now(), search_vector tsvector not null default ''::tsvector,
 primary key(org_id,id), unique(org_id,document_id,version), foreign key(org_id,document_id) references public.knowledge_documents on delete cascade
);
create index knowledge_search on public.knowledge_versions using gin(search_vector);
create index knowledge_org_category on public.knowledge_versions(org_id,category,created_at desc);

create function maha_private.knowledge_allowed(o uuid,write_access boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m where m.org_id=o and m.user_id=(select auth.uid()) and m.active and
  case when write_access then m.roles && array['Owner','Administrator','Account Manager','Sales Partner','Project Manager','Team Lead']::public.maha_role[]
  else m.roles && array['Owner','Administrator','Sales Partner','Account Manager','Consultant','Project Manager','Team Lead','Collaborator','Finance Manager']::public.maha_role[] end)
$$;
revoke all on function maha_private.knowledge_allowed(uuid,boolean) from public,anon;
grant execute on function maha_private.knowledge_allowed(uuid,boolean) to authenticated;

alter table public.knowledge_documents enable row level security;
alter table public.knowledge_versions enable row level security;
revoke all on public.knowledge_documents,public.knowledge_versions from public,anon,authenticated;
grant select on public.knowledge_documents,public.knowledge_versions to authenticated;
create policy knowledge_doc_read on public.knowledge_documents for select to authenticated using(maha_private.knowledge_allowed(org_id,false));
create policy knowledge_version_read on public.knowledge_versions for select to authenticated using(maha_private.knowledge_allowed(org_id,false));

create function maha_private.knowledge_save(o uuid,doc uuid,expected integer,p_title text,p_category text,p_tags text[],p_content text,p_summary text) returns integer
language plpgsql security definer set search_path='' as $$
declare current integer; next_version integer;
begin
 if not maha_private.knowledge_allowed(o,true) then raise insufficient_privilege; end if;
 if length(trim(p_title)) not between 1 and 180 or length(p_content) not between 1 and 250000 or p_category not in ('methodology','sales_playbook','procedure','technical_standard','lesson','proposal_template','project_template','task_template','other') then raise exception 'Invalid knowledge document'; end if;
 select current_version into current from public.knowledge_documents where org_id=o and id=doc for update;
 if not found then
  if expected<>0 then raise exception 'Stale knowledge document'; end if;
  insert into public.knowledge_documents(org_id,id) values(o,doc); current:=0;
 elsif current<>expected then
  if exists(select 1 from public.knowledge_versions v where v.org_id=o and v.document_id=doc and v.version=current and v.title=trim(p_title) and v.category=p_category and v.tags=coalesce(p_tags,'{}') and v.content=p_content and v.summary is not distinct from p_summary) then return current; end if;
  raise exception 'Stale knowledge document';
 end if;
 if current>0 and exists(select 1 from public.knowledge_versions v where v.org_id=o and v.document_id=doc and v.version=current and v.title=trim(p_title) and v.category=p_category and v.tags=coalesce(p_tags,'{}') and v.content=p_content and v.summary is not distinct from p_summary) then return current; end if;
 next_version:=current+1;
 insert into public.knowledge_versions(org_id,document_id,version,title,category,tags,content,summary,search_vector)
 values(o,doc,next_version,trim(p_title),p_category,coalesce(p_tags,'{}'),p_content,nullif(trim(p_summary),''),to_tsvector('simple',trim(p_title)||' '||coalesce(p_summary,'')||' '||p_content||' '||array_to_string(coalesce(p_tags,'{}'),' ')));
 update public.knowledge_documents set current_version=next_version,updated_at=now() where org_id=o and id=doc;
 return next_version;
end $$;

create function public.knowledge_save(o uuid,doc uuid,expected integer,p_title text,p_category text,p_tags text[],p_content text,p_summary text) returns integer language sql security invoker set search_path='' as $$ select maha_private.knowledge_save(o,doc,expected,p_title,p_category,p_tags,p_content,p_summary) $$;
revoke all on function maha_private.knowledge_save(uuid,uuid,integer,text,text,text[],text,text) from public,anon;
grant execute on function maha_private.knowledge_save(uuid,uuid,integer,text,text,text[],text,text) to authenticated;
revoke all on function public.knowledge_save(uuid,uuid,integer,text,text,text[],text,text) from public,anon;
grant execute on function public.knowledge_save(uuid,uuid,integer,text,text,text[],text,text) to authenticated;

create function public.knowledge_search(o uuid,query text default '',category_filter text default null,templates boolean default false) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare found jsonb;
begin
 if not maha_private.knowledge_allowed(o,false) then raise insufficient_privilege; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'version',s.version,'title',s.title,'category',s.category,'tags',s.tags,'summary',s.summary,'author_id',s.author_id,'created_at',s.created_at) order by s.updated_at desc),'[]') into found
 from (select d.id,d.updated_at,v.version,v.title,v.category,v.tags,v.summary,v.author_id,v.created_at
  from public.knowledge_documents d join public.knowledge_versions v on v.org_id=d.org_id and v.document_id=d.id and v.version=d.current_version
  where d.org_id=o and (nullif(trim(query),'') is null or v.search_vector @@ plainto_tsquery('simple',left(query,200)))
   and (category_filter is null or v.category=category_filter)
   and (not templates or v.category in ('proposal_template','project_template','task_template'))
  order by d.updated_at desc limit 50) s;
 return found;
end $$;
revoke all on function public.knowledge_search(uuid,text,text,boolean) from public,anon;
grant execute on function public.knowledge_search(uuid,text,text,boolean) to authenticated;

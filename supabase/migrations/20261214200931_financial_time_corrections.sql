create or replace function maha_private.fin_event(o uuid,command text,payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 result_id uuid; original public.fin_cash; invoice public.fin_invoices; agreement public.fin_agreements;
 obligation public.fin_obligations; receipt public.fin_cash; frozen public.fin_invoice_snapshots;
 net numeric; tax numeric; basis numeric; total numeric; value numeric; prior numeric; target uuid;
 currency text; terms public.sales_agreements; recipient public.sales_participants; entry record;
begin
 if not maha_private.allowed(o,'finance') then raise insufficient_privilege; end if;
 -- Serializes all financial writes in a tenant, including retries and allocations.
 update public.organizations set name=name where id=o;
 if payload ? 'amount' and (payload->>'amount') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' then raise exception 'Use exact monetary precision'; end if;
 target:=nullif(payload->>'id','')::uuid;
 if command='approve_budget' then
  insert into public.fin_approved_budgets(org_id,id,amount,currency,snapshot)
  select o,b.id,b.amount,b.currency,to_jsonb(b) from public.project_budgets b where b.org_id=o and b.id=target
  on conflict(org_id,id) do update set id=excluded.id returning id into result_id;
 elsif command='invoice' then
  insert into public.fin_invoices(org_id,company_id,project_id,reference,currency,issued_on,due_on)
  values(o,(payload->>'company_id')::uuid,nullif(payload->>'project_id','')::uuid,payload->>'reference',payload->>'currency',(payload->>'issued_on')::date,(payload->>'due_on')::date) returning id into result_id;
  if nullif(payload->>'project_id','') is not null and not exists(select from public.projects where org_id=o and id=(payload->>'project_id')::uuid and company_id=(payload->>'company_id')::uuid) then raise exception 'Invoice project must match client'; end if;
 elsif command='line' then
  select * into strict invoice from public.fin_invoices where org_id=o and id=(payload->>'invoice_id')::uuid for update;
  if invoice.status<>'draft' then raise exception 'Issued invoice is immutable'; end if;
  if nullif(payload->>'billing_milestone_id','') is not null and not exists(
   select from public.projects p join public.billing_milestones m on m.org_id=p.org_id and m.proposal_id=p.source_proposal_id
   where p.org_id=o and p.id=invoice.project_id and m.id=(payload->>'billing_milestone_id')::uuid) then raise exception 'Invalid billing milestone'; end if;
  insert into public.fin_invoice_lines(org_id,invoice_id,name,quantity,unit_price,discount,tax_percent,pass_through,billing_milestone_id)
  values(o,invoice.id,payload->>'name',(payload->>'quantity')::numeric,(payload->>'unit_price')::numeric,
  coalesce((payload->>'discount')::numeric,0),coalesce((payload->>'tax_percent')::numeric,0),coalesce((payload->>'pass_through')::boolean,false),nullif(payload->>'billing_milestone_id','')::uuid) returning id into result_id;
 elsif command='issue' then
  select * into strict invoice from public.fin_invoices where org_id=o and id=target for update;
  if invoice.status='issued' then return invoice.id; end if;
  if invoice.status<>'draft' then raise exception 'Invalid invoice state'; end if;
  select sum(round(quantity*unit_price,2)-discount),
   sum(round((round(quantity*unit_price,2)-discount)*tax_percent/100,2)),
   sum(case when pass_through then 0 else round(quantity*unit_price,2)-discount end)
   into net,tax,basis from public.fin_invoice_lines where org_id=o and invoice_id=invoice.id;
  if net is null or net+tax<=0 then raise exception 'Invoice needs positive lines'; end if;
  insert into public.fin_invoice_snapshots values(o,invoice.id,net,tax,basis,
    jsonb_build_object('invoice',to_jsonb(invoice),'lines',(select jsonb_agg(to_jsonb(l)) from public.fin_invoice_lines l where l.org_id=o and l.invoice_id=invoice.id)));
  update public.fin_invoices set status='issued' where org_id=o and id=invoice.id;result_id:=invoice.id;
 elsif command='reverse_invoice' then
  if exists(select from public.fin_allocations where org_id=o and invoice_id=target) then raise exception 'Allocated invoice cannot be voided'; end if;
  update public.fin_invoices set status='reversed' where org_id=o and id=target and status='issued' returning id into result_id;
 elsif command='cash' then
  select id into result_id from public.fin_cash where org_id=o and source_key=payload->>'source_key';
  if result_id is not null then return result_id; end if;
  if payload->>'kind' not in ('receipt','payment') then raise exception 'Use reversal for refunds'; end if;
  if payload->>'kind'='payment' then
   select * into strict obligation from public.fin_obligations where org_id=o and id=(payload->>'obligation_id')::uuid for update;
   if obligation.status not in ('payable','paid') or obligation.currency<>payload->>'currency' then raise exception 'Obligation not payable or currency mismatch'; end if;
   select coalesce(sum(c.amount),0) into prior from public.fin_cash c where c.org_id=o and c.obligation_id=obligation.id and c.kind='payment' and not exists(select from public.fin_cash r where r.org_id=o and r.reverses_id=c.id);
   if prior+(payload->>'amount')::numeric>obligation.amount then raise exception 'Overpayment'; end if;
  end if;
  insert into public.fin_cash(org_id,kind,company_id,project_id,person_id,supplier_id,obligation_id,currency,amount,occurred_on,reference,source_key)
  values(o,payload->>'kind',nullif(payload->>'company_id','')::uuid,coalesce(obligation.project_id,nullif(payload->>'project_id','')::uuid),
   obligation.person_id,obligation.supplier_id,obligation.id,payload->>'currency',(payload->>'amount')::numeric,(payload->>'occurred_on')::date,payload->>'reference',payload->>'source_key') returning id into result_id;
  if payload->>'kind'='receipt' and nullif(payload->>'company_id','') is null then raise exception 'Receipt client required'; end if;
  if payload->>'kind'='receipt' and nullif(payload->>'project_id','') is not null and not exists(select from public.projects where org_id=o and id=(payload->>'project_id')::uuid and company_id=(payload->>'company_id')::uuid) then raise exception 'Receipt project must match client'; end if;
  if obligation.id is not null and prior+(payload->>'amount')::numeric=obligation.amount then update public.fin_obligations set status='paid' where org_id=o and id=obligation.id; end if;
 elsif command='allocate' then
  select * into strict receipt from public.fin_cash where org_id=o and id=(payload->>'receipt_id')::uuid for update;
  select * into strict invoice from public.fin_invoices where org_id=o and id=(payload->>'invoice_id')::uuid for update;
  select * into strict frozen from public.fin_invoice_snapshots where org_id=o and id=invoice.id;
  if exists(select from public.fin_allocations where org_id=o and receipt_id=receipt.id and invoice_id=invoice.id) then
   return (select id from public.fin_allocations where org_id=o and receipt_id=receipt.id and invoice_id=invoice.id);
  end if;
  value:=(payload->>'amount')::numeric;
  if receipt.kind<>'receipt' or invoice.status<>'issued' or receipt.currency<>invoice.currency or receipt.company_id<>invoice.company_id
   or exists(select from public.fin_cash where org_id=o and reverses_id=receipt.id) then raise exception 'Invalid allocation'; end if;
  select coalesce(sum(amount),0) into prior from public.fin_allocations where org_id=o and receipt_id=receipt.id;
  if prior+value>receipt.amount then raise exception 'Receipt overallocated'; end if;
  select coalesce(sum(a.amount),0) into prior from public.fin_allocations a where a.org_id=o and a.invoice_id=invoice.id
   and not exists(select from public.fin_cash r where r.org_id=o and r.reverses_id=a.receipt_id);
  if prior+value>frozen.net+frozen.tax then raise exception 'Invoice overallocated'; end if;
  -- Cumulative rounding makes the final partial receipt close the exact commission basis.
  basis:=round((prior+value)*frozen.commission_base/(frozen.net+frozen.tax),2)-round(prior*frozen.commission_base/(frozen.net+frozen.tax),2);
  insert into public.fin_allocations(org_id,receipt_id,invoice_id,amount,commission_base) values(o,receipt.id,invoice.id,value,basis) returning id into result_id;
  for agreement in select * from public.fin_agreements where org_id=o and project_id=invoice.project_id and status='approved' and model in ('sales','revenue_share') loop
   if agreement.currency<>invoice.currency then raise exception 'Agreement currency requires explicit conversion'; end if;
   insert into public.fin_obligations(org_id,project_id,person_id,agreement_id,name,category,currency,amount,due_on,source_key,snapshot,status)
   values(o,agreement.project_id,agreement.person_id,agreement.id,'Comisión por cobro confirmado','commission',invoice.currency,
    round((prior+value)*frozen.commission_base/(frozen.net+frozen.tax)*agreement.percentage/100,2)-coalesce((select sum(b.amount) from public.fin_obligations b where b.org_id=o and b.agreement_id=agreement.id and b.status<>'reversed' and b.snapshot->>'invoice'=invoice.id::text),0),(payload->>'due_on')::date,'allocation:'||result_id||':'||agreement.id,
    jsonb_build_object('agreement',to_jsonb(agreement),'allocation',result_id,'invoice',invoice.id,'receipt',receipt.id,'net_base',basis),'accrued');
  end loop;
 elsif command='reverse_cash' then
  select * into strict original from public.fin_cash where org_id=o and id=target for update;
  if original.kind not in ('receipt','payment') then raise exception 'Cannot reverse a reversal'; end if;
  select id into result_id from public.fin_cash where org_id=o and reverses_id=original.id;
  if result_id is not null then return result_id; end if;
  if exists(select from public.fin_obligations b join public.fin_allocations a on b.snapshot->>'allocation'=a.id::text
   where a.org_id=o and b.org_id=o and a.receipt_id=original.id and exists(select from public.fin_cash c where c.org_id=o and c.obligation_id=b.id and c.kind='payment'
    and not exists(select from public.fin_cash r where r.org_id=o and r.reverses_id=c.id))) then raise exception 'Reverse related compensation payments first'; end if;
  insert into public.fin_cash(org_id,kind,company_id,project_id,person_id,supplier_id,obligation_id,currency,amount,occurred_on,reference,source_key,reverses_id)
  values(o,case when original.kind='receipt' then 'refund' else 'reversal' end,original.company_id,original.project_id,original.person_id,original.supplier_id,original.obligation_id,original.currency,original.amount,(payload->>'occurred_on')::date,payload->>'reference','reversal:'||original.id,original.id) returning id into result_id;
  update public.fin_obligations b set status='reversed' where b.org_id=o and b.snapshot->>'receipt'=original.id::text;
  if original.obligation_id is not null then update public.fin_obligations set status='payable' where org_id=o and id=original.obligation_id; end if;
 elsif command='agreement' then
  insert into public.fin_agreements(org_id,project_id,person_id,sales_agreement_id,model,category,currency,fixed_amount,percentage,delivery_id,contract_reference)
  values(o,(payload->>'project_id')::uuid,(payload->>'person_id')::uuid,nullif(payload->>'sales_agreement_id','')::uuid,payload->>'model',payload->>'category',payload->>'currency',
   nullif(payload->>'fixed_amount','')::numeric,nullif(payload->>'percentage','')::numeric,nullif(payload->>'delivery_id','')::uuid,payload->>'contract_reference') returning id into result_id;
 elsif command='approve_agreement' then
  select * into strict agreement from public.fin_agreements where org_id=o and id=target for update;
  if agreement.status='approved' then return target; end if;
  if agreement.model='hourly' and exists(select from public.fin_agreements where org_id=o and project_id=agreement.project_id and person_id=agreement.person_id and model='hourly' and status='approved') then raise exception 'An approved hourly agreement already exists'; end if;
  if agreement.model='sales' then
   select * into strict terms from public.sales_agreements where org_id=o and id=agreement.sales_agreement_id and status='approved';
   select * into strict recipient from public.sales_participants where org_id=o and id=terms.participant_id;
   if recipient.person_id<>agreement.person_id or terms.percentage<>agreement.percentage or not exists(
    select from public.projects p join public.proposals v on v.org_id=p.org_id and v.id=p.source_proposal_id where p.org_id=o and p.id=agreement.project_id and v.opportunity_id=recipient.opportunity_id)
   then raise exception 'Sales agreement does not match project attribution'; end if;
  end if;
  if agreement.model in ('sales','revenue_share') and coalesce((select sum(percentage) from public.fin_agreements where org_id=o and project_id=agreement.project_id and status='approved' and model in ('sales','revenue_share')),0)+agreement.percentage>100 then raise exception 'Unauthorized distribution exceeds 100 percent'; end if;
  update public.fin_agreements set status='approved',approved_by=auth.uid(),approved_at=now() where org_id=o and id=target;result_id:=target;
 elsif command='generate' then
  select * into strict agreement from public.fin_agreements where org_id=o and id=target and status='approved';
  if agreement.model in ('sales','revenue_share') then raise exception 'Generated only by receipt allocation'; end if;
  if agreement.model='deliverable' and not exists(select from public.delivery_acceptances a join public.delivery_versions v on v.org_id=a.org_id and v.id=a.id where a.org_id=o and a.id=agreement.delivery_id and v.project_id=agreement.project_id) then raise exception 'Accepted delivery required'; end if;
  if agreement.model='hourly' then
   for entry in select e.*,s.hourly_cost,s.currency as cost_currency from public.time_entries e join public.approved_time a on (a.org_id,a.id)=(e.org_id,e.id)
     join public.time_cost_snapshots s on (s.org_id,s.id)=(e.org_id,e.id) where e.org_id=o and e.project_id=agreement.project_id and e.person_id=agreement.person_id loop
    if entry.cost_currency is distinct from agreement.currency or entry.hourly_cost is null then raise exception 'Historical hourly cost required in agreement currency'; end if;
    insert into public.fin_obligations(org_id,project_id,person_id,agreement_id,name,category,currency,amount,due_on,source_key,snapshot,status)
    values(o,agreement.project_id,agreement.person_id,agreement.id,'Horas aprobadas',agreement.category,agreement.currency,
      round(extract(epoch from (entry.ended_at-entry.started_at))/3600*entry.hourly_cost,2),(payload->>'due_on')::date,'time:'||entry.id||':'||md5(entry.started_at::text||entry.ended_at::text||entry.hourly_cost::text),
      jsonb_build_object('agreement',to_jsonb(agreement),'time_entry',entry.id,'hourly_cost',entry.hourly_cost),'accrued') on conflict do nothing;
   end loop;
   result_id:=agreement.id;
  else
   if agreement.model='retainer' and coalesce(payload->>'period','') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'Retainer month required'; end if;
   insert into public.fin_obligations(org_id,project_id,person_id,agreement_id,name,category,currency,amount,due_on,source_key,snapshot,status)
   values(o,agreement.project_id,agreement.person_id,agreement.id,'Compensación contractual',agreement.category,agreement.currency,agreement.fixed_amount,
    (payload->>'due_on')::date,'agreement:'||agreement.id||':'||case when agreement.model='retainer' then payload->>'period' else 'once' end,to_jsonb(agreement),'accrued')
   on conflict(org_id,source_key) do update set source_key=excluded.source_key returning id into result_id;
  end if;
 elsif command='obligation' then
  insert into public.fin_obligations(org_id,project_id,person_id,supplier_id,name,category,currency,amount,due_on,source_key)
  values(o,nullif(payload->>'project_id','')::uuid,nullif(payload->>'person_id','')::uuid,nullif(payload->>'supplier_id','')::uuid,payload->>'name',payload->>'category',payload->>'currency',(payload->>'amount')::numeric,(payload->>'due_on')::date,payload->>'source_key') returning id into result_id;
 elsif command='obligation_state' then
  select * into strict obligation from public.fin_obligations where org_id=o and id=target for update;
  if (obligation.status,payload->>'status') not in (('estimated','accrued'),('accrued','approved'),('approved','payable'),('estimated','reversed'),('accrued','reversed'),('approved','reversed'),('payable','reversed')) then raise exception 'Invalid obligation transition'; end if;
  if payload->>'status'='reversed' and exists(select from public.fin_cash c where c.org_id=o and c.obligation_id=target and c.kind='payment' and not exists(select from public.fin_cash r where r.org_id=o and r.reverses_id=c.id)) then raise exception 'Reverse recorded payments first'; end if;
  update public.fin_obligations set status=payload->>'status' where org_id=o and id=target;result_id:=target;
 elsif command='supplier' then
  insert into public.fin_suppliers(org_id,name,contact) values(o,payload->>'name',payload->>'contact') returning id into result_id;
 elsif command='fx' then
  insert into public.fin_fx(org_id,from_currency,to_currency,rate,effective_on,reference) values(o,payload->>'from_currency',payload->>'to_currency',(payload->>'rate')::numeric,(payload->>'effective_on')::date,payload->>'reference') returning id into result_id;
 elsif command='reconcile' then
  insert into public.fin_reconciliations(org_id,cash_id,reference,notes) values(o,(payload->>'cash_id')::uuid,payload->>'reference',payload->>'notes') on conflict(org_id,cash_id) do update set cash_id=excluded.cash_id returning id into result_id;
 else raise exception 'Unknown financial operation'; end if;
 if result_id is null then raise exception 'Record not available'; end if;
 insert into public.fin_audit(org_id,entity_id,action,details) values(o,result_id,command,payload);
 return result_id;
end $$;
create or replace function maha_private.lock_compensated_hours() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.fin_obligations b where b.org_id=old.org_id and b.snapshot->>'time_entry'=old.id::text and b.status<>'reversed') then
 raise exception 'Reverse the time compensation obligation before correcting hours'; end if;
 return new;
end $$;
create or replace function public.fin_report(o uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare report jsonb;
begin
 if not maha_private.allowed(o,'finance') then raise insufficient_privilege; end if;
 with paid as (
 select a.invoice_id,sum(a.amount) amount from public.fin_allocations a where a.org_id=o and not exists(
 select from public.fin_cash r where r.org_id=o and r.reverses_id=a.receipt_id) group by a.invoice_id
 ), receivables as (
 select i.*,s.net,s.tax,coalesce(p.amount,0) collected,s.net+s.tax-coalesce(p.amount,0) balance
 from public.fin_invoices i join public.fin_invoice_snapshots s using(org_id,id) left join paid p on p.invoice_id=i.id
 where i.org_id=o and i.status='issued'
 ), costs as (
 select e.project_id,s.currency,
 sum(round(extract(epoch from(e.ended_at-e.started_at))/3600*s.hourly_cost,2)) as amount,coalesce((select g.category from public.fin_agreements g where g.org_id=e.org_id and g.project_id=e.project_id and g.person_id=e.person_id and g.model='hourly' and g.status='approved' order by g.approved_at,g.id limit 1),'execution') as category
 from public.time_entries e join public.approved_time a using(org_id,id) join public.time_cost_snapshots s using(org_id,id)
 where e.org_id=o and s.currency is not null group by e.org_id,e.project_id,e.person_id,s.currency
 union all
 select project_id,currency,sum(amount),category from public.fin_obligations
 where org_id=o and status not in ('estimated','reversed') and source_key not like 'time:%' group by project_id,currency,category
 ), project_currency as (
 select project_id,currency from receivables union select project_id,currency from costs
 union select id,currency from public.fin_approved_budgets where org_id=o
 ), project_metrics as (
 select p.id,p.name,p.company_id,p.offer_id,p.kind,k.currency,
 coalesce((select amount from public.fin_approved_budgets b where b.org_id=o and b.id=p.id and b.currency=k.currency),0) budget,
 coalesce((select sum(r.net) from receivables r where r.project_id=p.id and r.currency=k.currency),0) net,
 coalesce((select sum(round((a.amount/(s.net+s.tax))*s.net,2)) from public.fin_allocations a
 join public.fin_invoices i on i.org_id=a.org_id and i.id=a.invoice_id join public.fin_invoice_snapshots s on s.org_id=i.org_id and s.id=i.id
 join public.fin_cash c on c.org_id=a.org_id and c.reverses_id=a.receipt_id
 where a.org_id=o and i.project_id=p.id and i.currency=k.currency),0) returned_net,
 coalesce((select sum(c.amount) from costs c where c.project_id=p.id and c.currency=k.currency and c.category<>'overhead'),0) direct_cost,
 coalesce((select sum(c.amount) from costs c where c.project_id=p.id and c.currency=k.currency and c.category='overhead'),0) overhead,
 coalesce((select jsonb_object_agg(category,amount::text) from (select category,sum(amount) amount from costs where project_id=p.id and currency=k.currency group by category) c),'{}') breakdown
 from public.projects p join project_currency k on k.project_id=p.id where p.org_id=o
 ), cashflow as (
 select to_char(occurred_on,'YYYY-MM') as period_month,currency,
 sum(case kind when 'receipt' then amount when 'refund' then -amount else 0 end) incoming,
 sum(case kind when 'payment' then amount when 'reversal' then -amount else 0 end) outgoing
 from public.fin_cash where org_id=o group by 1,2
 )
 select jsonb_build_object(
 'receivables',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',reference,'currency',currency,
 'billed',(net+tax)::text,'collected',collected::text,'balance',balance::text,'due_on',due_on,
 'aging',case when due_on>=current_date then 'current' when current_date-due_on<=30 then '1–30' when current_date-due_on<=60 then '31–60' when current_date-due_on<=90 then '61–90' else '90+' end)),'[]') from receivables),
 'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'company_id',company_id,'offer_id',offer_id,'kind',kind,'currency',currency,
 'contracted',budget::text,'net',(net-returned_net)::text,'direct_cost',direct_cost::text,'overhead',overhead::text,
 'contribution',(net-returned_net-direct_cost)::text,'operating',(net-returned_net-direct_cost-overhead)::text,'budget_variance',(net-returned_net-budget)::text,'breakdown',breakdown)),'[]') from project_metrics),
 'cashflow',(select coalesce(jsonb_agg(jsonb_build_object('month',period_month,'currency',currency,'incoming',incoming::text,'outgoing',outgoing::text,'net',(incoming-outgoing)::text)),'[]') from cashflow),
 'payables',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'person_id',b.person_id,'supplier_id',b.supplier_id,'currency',b.currency,'status',b.status,'due_on',b.due_on,
 'amount',b.amount::text,'balance',(b.amount-coalesce((select sum(c.amount) from public.fin_cash c where c.org_id=o and c.obligation_id=b.id and c.kind='payment' and not exists(select from public.fin_cash r where r.org_id=o and r.reverses_id=c.id)),0))::text)),'[]') from public.fin_obligations b where b.org_id=o and b.status not in ('estimated','reversed')),
 'unpriced_hours',(select count(*) from public.time_entries e join public.approved_time a using(org_id,id) join public.time_cost_snapshots s using(org_id,id) where e.org_id=o and s.currency is null)
 ) into report;
 return report;
end $$;
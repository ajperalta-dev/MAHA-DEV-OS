-- The read policy handles SELECT alone; each write operation keeps its own gate.
do $policies$
declare policy record;
begin
  for policy in
    select tablename, qual, with_check from pg_policies
    where schemaname='public' and cmd='ALL' and policyname='write'
      and tablename in (
        'people','teams','team_members','person_compensation','companies','contacts','opportunities',
        'interactions','reminders','sales_participants','sales_goals','sales_agreements','offers','offer_economics'
      )
  loop
    execute format('drop policy write on public.%I', policy.tablename);
    execute format('create policy add_record on public.%I for insert to authenticated with check (%s)',policy.tablename,policy.with_check);
    execute format('create policy edit_record on public.%I for update to authenticated using (%s) with check (%s)',policy.tablename,policy.qual,policy.with_check);
    execute format('create policy remove_record on public.%I for delete to authenticated using (%s)',policy.tablename,policy.qual);
  end loop;
end
$policies$;

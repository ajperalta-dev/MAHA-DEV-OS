-- Keep the functional chart acyclic, including concurrent changes to a reporting line.
create function maha_private.validate_manager() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.manager_id is null then return new; end if;
  if tg_op='UPDATE' and new.manager_id is not distinct from old.manager_id then return new; end if;

  -- Serialize reporting line assignments in the same organization.
  update public.organizations set name=name where id=new.org_id;
  if exists (
    with recursive chain(id) as (
      select new.manager_id
      union
      select p.manager_id from public.people p join chain c on p.id=c.id
      where p.org_id=new.org_id and p.manager_id is not null
    )
    select from chain where id=new.id
  ) then
    raise exception using errcode='BD001', message='Reporting lines must be acyclic';
  end if;
  return new;
end
$$;
revoke all on function maha_private.validate_manager() from public,anon,authenticated;
create trigger validate_manager before insert or update of manager_id on public.people
for each row execute function maha_private.validate_manager();

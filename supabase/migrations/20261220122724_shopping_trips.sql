-- A store belongs to one household. Only section ranks are retained for learning.
create table public.shopping_stores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  chain text not null check(length(chain) between 1 and 50),
  branch text not null default '' check(length(branch)<=60),
  sections text[] not null check(cardinality(sections) between 1 and 100),
  locked text[] not null default '{}',
  learning boolean not null default true,
  samples jsonb not null default '[]',
  revision int not null default 0,
  unique(household_id,id)
);
create unique index shopping_store_label on public.shopping_stores(household_id,lower(chain),lower(branch));
create table public.shopping_store_items (
  household_id uuid not null,
  store_id uuid not null,
  item_key text not null check(length(item_key) between 1 and 500),
  label text not null check(length(label) between 1 and 500),
  section text not null,
  primary key(household_id,store_id,item_key),
  foreign key(household_id,store_id) references public.shopping_stores(household_id,id) on delete cascade
);
create table public.shopping_sessions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  store_id uuid not null,
  started_by uuid not null,
  starter text not null,
  participants uuid[] not null,
  shared boolean not null default false,
  store_revision int not null,
  range_start date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  foreign key(household_id,store_id) references public.shopping_stores(household_id,id) on delete cascade
);
create unique index one_active_trip on public.shopping_sessions(household_id) where ended_at is null;
create index shopping_session_store on public.shopping_sessions(household_id,store_id);

do $$
declare t text;
begin
  foreach t in array array['shopping_stores','shopping_store_items','shopping_sessions'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy household_read on public.%I for select to authenticated using (public.is_household_member(household_id))',t);
  end loop;
end $$;
-- Assignment changes also bump the parent revision. No item DELETE broadcasts.
alter publication supabase_realtime add table public.shopping_stores, public.shopping_sessions;

create function wochentisch_sync.trip_command(h uuid, op text, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  s public.shopping_stores;
  trip public.shopping_sessions;
  route text[];
  ranks jsonb := p->'ranks';
begin
  if actor is null or public.is_household_member(h) is not true then
    raise exception 'household access denied' using errcode='42501';
  end if;
  if op in ('join','finish') then
    select * into strict trip from public.shopping_sessions
      where household_id=h and id=(p->>'trip')::uuid and ended_at is null for update;
    if op='join' then
      if not actor=any(trip.participants) then
        update public.shopping_sessions set participants=array_append(participants,actor),shared=true where id=trip.id;
      end if;
    else
      if not actor=any(trip.participants) then raise exception 'join first'; end if;
      if actor=trip.started_by and not trip.shared and jsonb_typeof(ranks)='object'
         and pg_column_size(ranks)<12000 and trip.started_at>now()-interval '8 hours' then
        update public.shopping_stores set samples=
          (case when jsonb_array_length(samples)>=12 then samples-0 else samples end) || jsonb_build_array(ranks),
          revision=revision+1
        where id=trip.store_id and learning and revision=trip.store_revision;
      end if;
      update public.shopping_sessions set ended_at=now() where id=trip.id;
    end if;
    return trip.id;
  end if;

  if op in ('create','route','reset') then
    route:=array(select jsonb_array_elements_text(p->'sections'));
    if cardinality(route)<>(select count(distinct x) from unnest(route) x where length(trim(x)) between 1 and 60)
       then raise exception 'invalid route'; end if;
  end if;
  if op='create' then
    insert into public.shopping_stores(household_id,chain,branch,sections)
      values(h,trim(p->>'chain'),trim(coalesce(p->>'branch','')),route) returning * into s;
    return s.id;
  end if;
  select * into strict s from public.shopping_stores where id=(p->>'store')::uuid and household_id=h for update;
  if op='start' then
    insert into public.shopping_sessions(household_id,store_id,started_by,starter,participants,range_start,store_revision)
      values(h,s.id,actor,left(coalesce(auth.jwt()->'user_metadata'->>'display_name',''),60),
        array[actor],(p->>'date')::date,s.revision) returning * into trip;
    return trip.id;
  end if;
  if s.revision is distinct from (p->>'revision')::int then raise exception 'stale store'; end if;
  if op='assign' then
    if p->>'section' is null then
      delete from public.shopping_store_items where household_id=h and store_id=s.id and item_key=p->>'key';
    else
      if not (p->>'section')=any(s.sections) then raise exception 'unknown section'; end if;
      insert into public.shopping_store_items values(h,s.id,p->>'key',p->>'label',p->>'section')
        on conflict(household_id,store_id,item_key) do update set section=excluded.section,label=excluded.label;
    end if;
  elsif op in ('route','reset') then
    if not route @> s.sections then raise exception 'missing section'; end if;
    update public.shopping_stores set sections=route,
      locked=case when op='reset' then '{}'::text[] else array(select jsonb_array_elements_text(p->'locked')) end,
      samples=case when op='reset' then '[]'::jsonb else samples end where id=s.id;
  elsif op='settings' then
    update public.shopping_stores set branch=trim(p->>'branch'),learning=(p->>'learning')::boolean where id=s.id;
  else raise exception 'invalid operation';
  end if;
  update public.shopping_stores set revision=revision+1 where id=s.id;
  return s.id;
end $$;

create function public.shopping_trip_v1(h uuid, op text, p jsonb)
returns uuid language sql security invoker set search_path=''
return wochentisch_sync.trip_command(h,op,p);
revoke all on function public.shopping_trip_v1(uuid,text,jsonb),wochentisch_sync.trip_command(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.shopping_trip_v1(uuid,text,jsonb),wochentisch_sync.trip_command(uuid,text,jsonb) to authenticated;

-- Includes checks made outside the trip screen. Adding groceries does not count.
create function wochentisch_sync.trip_other_checker() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.shopping_sessions t set shared=true from public.weekly_plans w
    where w.id=new.weekly_plan_id and w.household_id=t.household_id and t.ended_at is null
      and not t.shared and t.started_by<>auth.uid()
      and w.week_start between t.range_start-6 and t.range_start+6;
  return null;
end $$;
revoke all on function wochentisch_sync.trip_other_checker() from public,anon,authenticated;
create trigger trip_other_checker after insert on public.shopping_item_checks
  for each row execute function wochentisch_sync.trip_other_checker();

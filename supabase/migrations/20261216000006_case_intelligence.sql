-- Similarity checks and search estimates run inside PostgreSQL.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create function public.normalized_case_name(p_name text)
returns text
language sql immutable strict
set search_path = ''
as $$
  select coalesce(string_agg(word, ' ' order by word collate "C"), '')
  from regexp_split_to_table(
    regexp_replace(replace(lower(p_name), 'ё', 'е'), '[^[:alnum:]]+', ' ', 'g'),
    ' '
  ) as words(word)
  where word <> '';
$$;

create index cases_birth_year_idx on public.cases (birth_year);

-- Security-definer callers pass the owner for applicant-visible results.
-- A null owner is reserved for a coordinator or the internal trigger.
create function public.case_match_candidates(
  p_case public.cases, p_owner uuid, p_owned_only boolean
)
returns table (id uuid, code text, status public.case_status, missing_date date, can_reopen boolean)
language sql stable
set search_path = ''
as $$
  select c.id, c.code, c.status, c.missing_date,
    c.applicant_id is not distinct from p_case.applicant_id
      and c.applicant_id is not null
      and c.status = 'closed'
      and c.missing_date < p_case.missing_date
      and p_case.status in ('new', 'in_review', 'needs_info')
  from public.cases c
  cross join lateral (select public.normalized_case_name(c.full_name) as candidate,
                            public.normalized_case_name(p_case.full_name) as requested) n
  cross join lateral (select extensions.similarity(n.candidate, n.requested) as score) s
  where c.id <> p_case.id
    and c.created_at <= p_case.created_at
    and c.status <> 'rejected'
    and c.is_demo = p_case.is_demo
    and c.birth_year between p_case.birth_year - 1 and p_case.birth_year + 1
    and (c.birth_year = p_case.birth_year or c.kind = 'quick' or p_case.kind = 'quick')
    and n.requested <> ''
    and (n.candidate = n.requested or
          (n.candidate like '% %' and n.requested like '% %' and s.score >= 0.72))
    and (not p_owned_only or (p_owner is not null and c.applicant_id = p_owner))
    and (p_owner is null or c.applicant_id = p_owner or exists (
          select 1 from public.published_cases p where p.case_id = c.id))
  order by (n.candidate = n.requested) desc, s.score desc,
           abs(c.birth_year - p_case.birth_year), c.created_at desc, c.id;
$$;

revoke execute on function public.normalized_case_name(text) from public, anon, authenticated;
revoke execute on function public.case_match_candidates(public.cases, uuid, boolean) from public, anon, authenticated;

-- The legacy field is readable by the applicant. Keep it scoped to their own
-- reports. Coordinators can find matches across accounts through a checked RPC.
create or replace function public.cases_detect_repeat()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.possible_match := (
    select m.id from public.case_match_candidates(new, new.applicant_id, true) m limit 1
  );
  return new;
end;
$$;

update public.cases c set possible_match = null
from public.cases matched
where matched.id = c.possible_match
  and (c.applicant_id is null or matched.applicant_id is distinct from c.applicant_id);

create function public.case_match(p_case uuid)
returns table (id uuid, code text, status public.case_status, missing_date date, can_reopen boolean)
language sql stable security definer
set search_path = ''
as $$
  select m.*
  from public.cases c
  cross join lateral (
    select * from public.case_match_candidates(
      c, case when public.is_coordinator() then null else auth.uid() end, false
    ) limit 1
  ) m
  where auth.uid() is not null
    and c.id = p_case
    and (c.applicant_id = auth.uid() or public.is_coordinator());
$$;

create function public.coordinator_repeat_cases(p_cases uuid[])
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select c.id
  from public.cases c
  where public.is_coordinator() and c.id = any(p_cases)
    and exists (select 1 from public.case_match_candidates(c, null, false));
$$;

create table public.case_reopen_requests (
  source_case_id uuid primary key references public.cases(id) on delete cascade,
  target_case_id uuid not null references public.cases(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending', 'approved', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  check (source_case_id <> target_case_id)
);
create index case_reopen_pending_idx on public.case_reopen_requests (created_at) where state = 'pending';
alter table public.case_reopen_requests enable row level security;
revoke all on public.case_reopen_requests from public, anon, authenticated;
grant select on public.case_reopen_requests to authenticated;
create policy "read own reopen requests or all as coordinator"
  on public.case_reopen_requests for select to authenticated
  using ((select public.is_coordinator()) or exists (
    select 1 from public.cases c where c.id = source_case_id and c.applicant_id = (select auth.uid())
  ));

create function public.request_case_reopen(p_case uuid, p_target uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  source public.cases;
begin
  select * into source from public.cases
  where id = p_case and applicant_id = auth.uid() for update;
  if not found then
    raise exception 'Заявка недоступна' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.case_reopen_requests
    where source_case_id = p_case and target_case_id = p_target
  ) then
    return;
  end if;
  if not exists (
    select 1 from public.case_match_candidates(source, auth.uid(), true) m
    where m.id = p_target and m.can_reopen
  ) then
    raise exception 'Эту заявку нельзя возобновить';
  end if;
  insert into public.case_reopen_requests (source_case_id, target_case_id)
  values (p_case, p_target) on conflict (source_case_id) do nothing;
end;
$$;

create function public.review_case_reopen(p_case uuid, p_approve boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  request public.case_reopen_requests;
  source public.cases;
  target public.cases;
begin
  if not public.is_coordinator() then
    raise exception 'Действие доступно координатору' using errcode = 'insufficient_privilege';
  end if;
  if p_approve is null then
    raise exception 'Укажите решение';
  end if;

  -- Match the lock order of request_case_reopen.
  select * into source from public.cases where id = p_case for update;
  select * into request from public.case_reopen_requests where source_case_id = p_case for update;
  if not found or request.state <> 'pending' then
    raise exception 'Запрос уже обработан или недоступен';
  end if;

  if p_approve then
    select * into target from public.cases where id = request.target_case_id for update;
    if not exists (
      select 1 from public.case_match_candidates(source, source.applicant_id, true) m
      where m.id = target.id and m.can_reopen
    ) then
      raise exception 'Заявки изменились. Проверьте данные или отклоните запрос.';
    end if;

    update public.cases
    set status = 'in_review', verified = false, published_at = null, poster_path = null,
        consent_publication = false, erpp_number = source.erpp_number,
        investigator_name = source.investigator_name, investigator_phone = source.investigator_phone,
        investigator_district = source.investigator_district, clothes = source.clothes,
        missing_date = source.missing_date, missing_time = source.missing_time,
        place = source.place, district = source.district, destination = source.destination
    where id = target.id;
  end if;

  update public.case_reopen_requests
  set state = case when p_approve then 'approved' else 'dismissed' end,
      reviewed_at = now(), reviewed_by = auth.uid()
  where source_case_id = p_case;
end;
$$;

-- A closure may have many reasons. Only confirmed recoveries with explicitly
-- recorded locations enter the historical estimates.
create table public.case_recoveries (
  case_id uuid not null references public.cases(id) on delete cascade,
  missing_date date not null,
  found_date date not null check (found_date >= missing_date),
  missing_district text not null,
  age_at_disappearance int not null,
  is_demo boolean not null,
  last_seen_lat double precision not null check (last_seen_lat between -90 and 90),
  last_seen_lon double precision not null check (last_seen_lon between -180 and 180),
  found_lat double precision not null check (found_lat between -90 and 90),
  found_lon double precision not null check (found_lon between -180 and 180),
  landmark text not null check (char_length(landmark) between 1 and 120),
  primary key (case_id, missing_date)
);
create index case_recoveries_cohort_idx
  on public.case_recoveries (is_demo, missing_district, age_at_disappearance, found_date);
alter table public.case_recoveries enable row level security;
revoke all on public.case_recoveries from public, anon, authenticated;
grant select on public.case_recoveries to authenticated;
create policy "coordinators read confirmed recoveries"
  on public.case_recoveries for select to authenticated using ((select public.is_coordinator()));

create function public.record_case_recovery(
  p_case uuid, p_missing_date date, p_found_date date,
  p_last_lat double precision, p_last_lon double precision,
  p_found_lat double precision, p_found_lon double precision, p_landmark text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.cases;
begin
  if not public.is_coordinator() then
    raise exception 'Действие доступно координатору' using errcode = 'insufficient_privilege';
  end if;
  select * into c from public.cases where id = p_case for update;
  if not found or c.status <> 'closed' or c.missing_date is distinct from p_missing_date then
    raise exception 'Поиск должен быть завершён. Проверьте актуальность заявки.';
  end if;
  if p_found_date > current_date then
    raise exception 'Дата обнаружения не может быть в будущем';
  end if;
  insert into public.case_recoveries (
    case_id, missing_date, found_date, missing_district, age_at_disappearance, is_demo,
    last_seen_lat, last_seen_lon, found_lat, found_lon, landmark
  ) values (
    c.id, c.missing_date, p_found_date, c.district, extract(year from c.missing_date)::int - c.birth_year,
    c.is_demo, p_last_lat, p_last_lon, p_found_lat, p_found_lon,
    btrim(regexp_replace(p_landmark, '[[:space:]]+', ' ', 'g'))
  )
  on conflict (case_id, missing_date) do update set
    found_date = excluded.found_date, missing_district = excluded.missing_district,
    age_at_disappearance = excluded.age_at_disappearance,
    last_seen_lat = excluded.last_seen_lat, last_seen_lon = excluded.last_seen_lon,
    found_lat = excluded.found_lat, found_lon = excluded.found_lon, landmark = excluded.landmark;
end;
$$;

create function public.case_search_suggestion(p_case uuid)
returns table (sample_size bigint, radius_km int, landmarks text[])
language sql stable security definer
set search_path = ''
as $$
  with cohort as (
    select r.landmark,
      6371 * 2 * asin(sqrt(least(1,
        power(sin(radians(r.found_lat - r.last_seen_lat) / 2), 2) +
        cos(radians(r.last_seen_lat)) * cos(radians(r.found_lat)) *
          power(sin(radians(r.found_lon - r.last_seen_lon) / 2), 2)
      ))) as km
    from public.cases c
    join public.case_recoveries r
      on r.is_demo = c.is_demo and r.missing_district = c.district
      and r.case_id <> c.id and r.found_date < c.missing_date
      and r.age_at_disappearance between extract(year from c.missing_date)::int - c.birth_year - 10
                                     and extract(year from c.missing_date)::int - c.birth_year + 10
    where public.is_coordinator() and c.id = p_case
      and c.status in ('new', 'in_review', 'needs_info', 'published')
      and c.district not in ('', 'Другой / неизвестно')
  ), places as (
    select min(landmark) as landmark, count(*) as frequency
    from cohort where btrim(landmark) <> ''
    group by lower(landmark)
    having count(*) >= 2
    order by frequency desc, min(landmark)
    limit 3
  )
  select count(*),
         case when count(*) >= 5 then greatest(1, ceil(percentile_cont(0.8) within group (order by km)))::int end,
         case when count(*) >= 5 then array(select landmark from places order by frequency desc, landmark) end
  from cohort
  having public.is_coordinator();
$$;

create function public.coordinator_case_statistics(p_demo boolean)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with scoped as (
    select status, district, created_at from public.cases where is_demo = p_demo
  ), months as (
    select month, count(s.created_at) as total
    from generate_series(date_trunc('month', current_date) - interval '5 months',
                         date_trunc('month', current_date), interval '1 month') month
    left join scoped s on s.created_at >= month and s.created_at < month + interval '1 month'
    group by month
  ), districts as (
    select district, count(*) as total from scoped group by district
  ), status_counts as (
    select status, count(*) as total from scoped group by status
  ), recoveries as (
    select found_date - missing_date as days from public.case_recoveries where is_demo = p_demo
  )
  select jsonb_build_object(
    'total', (select count(*) from scoped),
    'statuses', coalesce((select jsonb_object_agg(status, total) from status_counts), '{}'::jsonb),
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'total', total) order by month) from months),
    'districts', coalesce((select jsonb_agg(jsonb_build_object('district', district, 'total', total) order by total desc, district) from districts), '[]'::jsonb),
    'recoveries', (select count(*) from recoveries),
    'median_days', (select percentile_cont(0.5) within group (order by days) from recoveries)
  )
  where public.is_coordinator();
$$;

revoke execute on function public.case_match(uuid),
  public.coordinator_repeat_cases(uuid[]), public.request_case_reopen(uuid, uuid),
  public.review_case_reopen(uuid, boolean),
  public.record_case_recovery(uuid, date, date, double precision, double precision, double precision, double precision, text),
  public.case_search_suggestion(uuid), public.coordinator_case_statistics(boolean)
  from public, anon, authenticated;
grant execute on function public.case_match(uuid),
  public.coordinator_repeat_cases(uuid[]), public.request_case_reopen(uuid, uuid),
  public.review_case_reopen(uuid, boolean),
  public.record_case_recovery(uuid, date, date, double precision, double precision, double precision, double precision, text),
  public.case_search_suggestion(uuid), public.coordinator_case_statistics(boolean)
  to authenticated;

-- Gemini sees derived evidence. Reuse the same visibility and candidate rules
-- as the existing match notice before comparing any case data.
create function public.case_gemini_duplicate_signals(p_case uuid, p_target uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name_similarity', round(extensions.similarity(
      public.normalized_case_name(source.full_name),
      public.normalized_case_name(target.full_name)
    )::numeric, 2),
    'birth_year_difference', abs(source.birth_year - target.birth_year),
    'approximate_birth_year', source.kind = 'quick' or target.kind = 'quick',
    'same_disappearance_day', source.missing_date = target.missing_date,
    'same_last_seen_district', case
      when source.district not in ('', 'Другой / неизвестно')
       and target.district not in ('', 'Другой / неизвестно')
      then source.district = target.district
    end
  )
  from public.case_match(p_case) candidate
  join public.cases source on source.id = p_case
  join public.cases target on target.id = candidate.id
  where candidate.id = p_target;
$$;

create table public.case_gemini_quota (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  calls int not null check (calls between 1 and 20)
);

alter table public.case_gemini_quota enable row level security;
revoke all on public.case_gemini_quota from public, anon, authenticated;

-- One fixed window per account. The upsert serializes concurrent requests and
-- never increments the count above the limit.
create function public.consume_case_gemini_quota()
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  current_window timestamptz := date_trunc('hour', statement_timestamp());
begin
  if auth.uid() is null then
    return false;
  end if;

  insert into public.case_gemini_quota as quota (user_id, window_start, calls)
  values (auth.uid(), current_window, 1)
  on conflict (user_id) do update set
    window_start = excluded.window_start,
    calls = case when quota.window_start < excluded.window_start then 1 else quota.calls + 1 end
  where quota.window_start < excluded.window_start
     or (quota.window_start = excluded.window_start and quota.calls < 20);
  return found;
end;
$$;

revoke execute on function public.case_gemini_duplicate_signals(uuid, uuid),
  public.consume_case_gemini_quota() from public, anon, authenticated;
grant execute on function public.case_gemini_duplicate_signals(uuid, uuid),
  public.consume_case_gemini_quota() to authenticated;

-- Extend the existing historical cohort with anonymous landmark frequencies.
create function public.case_search_evidence(p_case uuid)
returns table (sample_size bigint, radius_km int, landmarks text[], landmark_counts bigint[])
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
         case when count(*) >= 5 then array(select landmark from places order by frequency desc, landmark) end,
         case when count(*) >= 5 then array(select frequency from places order by frequency desc, landmark) end
  from cohort
  having public.is_coordinator();
$$;

create or replace function public.case_search_suggestion(p_case uuid)
returns table (sample_size bigint, radius_km int, landmarks text[])
language sql stable security definer
set search_path = ''
as $$
  select e.sample_size, e.radius_km, e.landmarks
  from public.case_search_evidence(p_case) e;
$$;

revoke execute on function public.case_search_evidence(uuid) from public, anon, authenticated;
grant execute on function public.case_search_evidence(uuid) to authenticated;

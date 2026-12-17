-- Only aggregates leave the database. The function runs under caller RLS.
create or replace function public.coordinator_analytics()
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Bishkek')::date;
  result jsonb;
begin
  if public.is_coordinator() is not true then
    raise exception 'Coordinator access required' using errcode = '42501';
  end if;

  with records as (
    select id, status, close_reason, created_at,
      (created_at at time zone 'Asia/Bishkek')::date as received
    from public.cases
    where not is_demo and created_at <= now()
  ), arrivals as (
    select received as day, count(*) as n
    from records where received >= today - 730
    group by received
  ), endings as (
    -- Count each currently closed case once, even after reopening or editing.
    select r.close_reason, r.created_at, max(e.created_at) as ended
    from records r join public.case_events e on e.case_id = r.id
    where r.status = 'closed' and e.to_status = 'closed'
      and e.created_at >= ((today - 730)::timestamp at time zone 'Asia/Bishkek')
      and e.created_at between r.created_at and now()
    group by r.id, r.close_reason, r.created_at
  ), outcomes as (
    select (ended at time zone 'Asia/Bishkek')::date as day, count(*) as closed,
      count(*) filter (where close_reason = 'found') as found,
      round(sum(extract(epoch from ended - created_at)) / 3600, 2) as hours
    from endings group by 1
  ), timeline as (
    select today - i as day from generate_series(1, 730) as t(i)
  )
  select jsonb_build_object(
    'today', today,
    'receivedToday', count(*) filter (where received = today),
    'active', count(*) filter (where status = 'published'),
    'pending', count(*) filter (where status in ('new','in_review','needs_info')),
    'waiting', count(*) filter (where status = 'new' and created_at <= now() - interval '24 hours'),
    'historyDays', least(730, coalesce(today - min(received), 0)),
    'days', (select jsonb_agg(jsonb_build_array(
      coalesce(a.n, 0), coalesce(o.closed, 0), coalesce(o.found, 0), coalesce(o.hours, 0)
    ) order by t.day)
      from timeline t left join arrivals a using(day) left join outcomes o using(day))
  ) into result from records;
  return result;
end;
$$;

revoke all on function public.coordinator_analytics() from public, anon, authenticated;
grant execute on function public.coordinator_analytics() to authenticated;

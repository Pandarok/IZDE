-- Вымышленные подтверждённые обнаружения, чтобы в демо работала зона поиска для IZ-0041.
-- Выполнять после seed.sql и только в учебном проекте.
with demo as (
  insert into public.cases (
    code, is_demo, status, created_at, erpp_number, investigator_name, investigator_phone,
    investigator_district, full_name, birth_year, gender, missing_date, place, clothes,
    applicant_name, applicant_phone, district)
  select 'IZ-D' || n, true, 'closed', make_date(2026, n, 1), 'DEMO', 'Учебный следователь',
    '+996 000 000 000', 'Ленинский', 'Учебное обнаружение ' || n, 1950 + n, 'Не указано',
    make_date(2026, n, 1), 'Учебный адрес', 'Учебная одежда', 'Учебный заявитель',
    '+996 000 000 000', 'Ленинский'
  from generate_series(1, 6) n
  returning id, missing_date, birth_year, code
)
insert into public.case_recoveries (
  case_id, missing_date, found_date, missing_district, age_at_disappearance, is_demo,
  last_seen_lat, last_seen_lon, found_lat, found_lon, landmark)
select id, missing_date, missing_date + 1, 'Ленинский', 2026 - birth_year, true,
  42.870, 74.560,
  42.870 + 0.004 * right(code, 1)::int, 74.560,
  case when right(code, 1)::int <= 4 then 'Учебный рынок' else 'Учебный парк' end
from demo;

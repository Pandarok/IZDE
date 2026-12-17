-- IZDE 006: поле «При себе имел(а)» — как в шаблоне ориентировки «Обычный розыск».
-- Необязательное. Попадает и в публичную ориентировку (это примета для поиска).

alter table public.cases
  add column belongings text not null default ''
    constraint cases_belongings_length check (length(belongings) <= 1000);
alter table public.published_cases add column belongings text not null default '';

comment on column public.cases.belongings is 'При себе имел(а): сумка, телефон, документы и т. п.';

-- Публичная копия ориентировки: как в 005, плюс belongings.
create or replace function public.sync_published_case()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' then
    insert into public.published_cases (
      case_id, code, full_name, birth_year, gender, missing_date, missing_time,
      place, destination, height, weight, build, marks, clothes, photo_paths,
      is_demo, published_at, poster_path, district, belongings)
    values (
      new.id, new.code, new.full_name, new.birth_year, new.gender, new.missing_date,
      new.missing_time, new.place, new.destination, new.height, new.weight, new.build,
      new.marks, new.clothes, new.photo_paths, new.is_demo, new.published_at,
      new.poster_path, new.district, new.belongings)
    on conflict (case_id) do update set
      code = excluded.code, full_name = excluded.full_name,
      birth_year = excluded.birth_year, gender = excluded.gender,
      missing_date = excluded.missing_date, missing_time = excluded.missing_time,
      place = excluded.place, destination = excluded.destination,
      height = excluded.height, weight = excluded.weight, build = excluded.build,
      marks = excluded.marks, clothes = excluded.clothes,
      photo_paths = excluded.photo_paths, is_demo = excluded.is_demo,
      published_at = excluded.published_at,
      poster_path = coalesce(excluded.poster_path, published_cases.poster_path),
      district = excluded.district, belongings = excluded.belongings;
  else
    delete from public.published_cases where case_id = new.id;
  end if;
  return null;
end;
$$;

-- Дополнение быстрой заявки: как в 005, плюс belongings.
create or replace function public.complete_case(p_case uuid, p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cases%rowtype;
  v jsonb := coalesce(p_values, '{}'::jsonb);
  photos text[];
  required text[] := array[
    'erpp_number', 'investigator_name', 'investigator_phone', 'investigator_district',
    'full_name', 'birth_year', 'gender', 'missing_date', 'place', 'clothes',
    'applicant_name', 'applicant_phone'];
begin
  select * into c from public.cases where id = p_case for update;
  if not found or c.applicant_id is distinct from auth.uid() then
    raise exception 'Заявка не найдена' using errcode = 'insufficient_privilege';
  end if;
  if c.kind <> 'quick' then
    raise exception 'Анкета уже заполнена' using errcode = 'check_violation';
  end if;
  if c.status not in ('new', 'in_review', 'needs_info') then
    raise exception 'Эту заявку уже нельзя дополнить' using errcode = 'check_violation';
  end if;

  if jsonb_typeof(v -> 'photo_paths') is distinct from 'array' then
    raise exception 'Нужно 2–3 фотографии' using errcode = 'check_violation';
  end if;
  photos := array(select jsonb_array_elements_text(v -> 'photo_paths'));
  if cardinality(photos) not between 2 and 3 then
    raise exception 'Нужно 2–3 фотографии' using errcode = 'check_violation';
  end if;
  if exists (select 1 from unnest(photos) p where split_part(p, '/', 1) <> auth.uid()::text) then
    raise exception 'Фото должны быть загружены из вашего аккаунта'
      using errcode = 'insufficient_privilege';
  end if;
  if (v ->> 'consent_publication') is distinct from 'true' then
    raise exception 'Нужно согласие на публикацию' using errcode = 'check_violation';
  end if;
  if exists (select 1 from unnest(required) k where btrim(coalesce(v ->> k, '')) = '') then
    raise exception 'Заполните все обязательные поля анкеты' using errcode = 'check_violation';
  end if;

  update public.cases set
    erpp_number           = btrim(v ->> 'erpp_number'),
    investigator_name     = btrim(v ->> 'investigator_name'),
    investigator_phone    = btrim(v ->> 'investigator_phone'),
    investigator_district = btrim(v ->> 'investigator_district'),
    full_name             = btrim(v ->> 'full_name'),
    birth_year            = (v ->> 'birth_year')::int,
    gender                = btrim(v ->> 'gender'),
    missing_date          = (v ->> 'missing_date')::date,
    missing_time          = nullif(v ->> 'missing_time', '')::time,
    place                 = btrim(v ->> 'place'),
    district              = coalesce(v ->> 'district', c.district),
    destination           = coalesce(nullif(btrim(v ->> 'destination'), ''), c.destination),
    height                = coalesce(nullif(btrim(v ->> 'height'), ''), c.height),
    weight                = coalesce(nullif(btrim(v ->> 'weight'), ''), c.weight),
    build                 = coalesce(nullif(btrim(v ->> 'build'), ''), c.build),
    marks                 = coalesce(nullif(btrim(v ->> 'marks'), ''), c.marks),
    clothes               = btrim(v ->> 'clothes'),
    belongings            = coalesce(btrim(v ->> 'belongings'), c.belongings),
    health                = coalesce(nullif(btrim(v ->> 'health'), ''), c.health),
    health_note           = coalesce(v ->> 'health_note', c.health_note),
    legal_capacity        = coalesce(nullif(btrim(v ->> 'legal_capacity'), ''), c.legal_capacity),
    disability_group      = coalesce(nullif(btrim(v ->> 'disability_group'), ''), c.disability_group),
    missing_phones        = coalesce(nullif(btrim(v ->> 'missing_phones'), ''), c.missing_phones),
    social_links          = coalesce(nullif(btrim(v ->> 'social_links'), ''), c.social_links),
    applicant_name        = btrim(v ->> 'applicant_name'),
    applicant_phone       = btrim(v ->> 'applicant_phone'),
    photo_paths           = photos,
    consent_publication   = true,
    kind                  = 'full',
    -- Координатор просил уточнить — после дополнения заявка снова на проверке.
    status = case when c.status = 'needs_info' then 'in_review'::public.case_status else c.status end
  where id = p_case;
end;
$$;

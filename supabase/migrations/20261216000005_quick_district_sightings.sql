-- IZDE 005: быстрая заявка, район и сообщения «Я видел(а)».
-- Идеи из прототипа POLARIS KG, перенесённые на схему IZDE.
--
--   * Быстрая заявка (kind = 'quick'): кого ищем, где видели в последний раз и
--     телефон для связи; фото по желанию. Подробную анкету заявитель дополняет
--     позже функцией complete_case. Публиковать можно только полную анкету.
--   * Район Бишкека (district) в заявке и в публичной ориентировке — для карты.
--   * sightings: «Я видел(а) этого человека». Пишет вошедший пользователь по
--     опубликованной ориентировке, читают автор сообщения и координаторы.

-- ---------------------------------------------------------------------------
-- Вид заявки и район
-- ---------------------------------------------------------------------------

alter table public.cases
  add column kind text not null default 'full'
    constraint cases_kind check (kind in ('quick', 'full')),
  add column district text not null default ''
    constraint cases_district check (district in (
      '', 'Ленинский', 'Октябрьский', 'Первомайский', 'Свердловский', 'Другой / неизвестно'));

comment on column public.cases.kind is
  'quick — быстрая заявка, ждёт подробной анкеты; full — полная анкета из 7 шагов.';
comment on column public.cases.district is
  'Район Бишкека, где человека видели в последний раз; пусто — не указан.';

alter table public.published_cases add column district text not null default '';

-- ---------------------------------------------------------------------------
-- Проверки заявки: как в 003, плюс правила быстрой заявки
-- ---------------------------------------------------------------------------

create or replace function public.cases_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Запрос пришёл от пользователя через API (а не от администратора/сервиса).
  from_api boolean := current_user in ('anon', 'authenticated');
  coordinator boolean := public.is_coordinator();
  -- Поля, изменение которых не считается правкой содержания ориентировки.
  meta text[] := array['status', 'verified', 'verified_by', 'updated_at',
                       'published_at', 'possible_match'];
begin
  -- Общие проверки данных
  if new.birth_year > extract(year from current_date) then
    raise exception 'Год рождения не может быть в будущем' using errcode = 'check_violation';
  end if;
  if new.missing_date > current_date then
    raise exception 'Дата исчезновения не может быть в будущем' using errcode = 'check_violation';
  end if;
  if extract(year from new.missing_date) < new.birth_year then
    raise exception 'Дата исчезновения раньше года рождения' using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' then
    if from_api and not coordinator then
      -- Заявитель не может сам выставить статус, проверку или чужого владельца.
      new.applicant_id   := auth.uid();
      new.status         := 'new';
      new.verified       := false;
      new.verified_by    := null;
      new.published_at   := null;
      new.is_demo        := false;
      new.code           := null;  -- номер всегда назначает база

      if new.kind = 'quick' then
        if not (new.police_report_confirmed and new.rules_accepted) then
          raise exception 'Нужно подтвердить заявление в милицию и правила'
            using errcode = 'check_violation';
        end if;
        if btrim(new.full_name) = '' or btrim(new.place) = '' or btrim(new.applicant_phone) = '' then
          raise exception 'Укажите, кого ищем, где видели в последний раз и телефон для связи'
            using errcode = 'check_violation';
        end if;
        if cardinality(new.photo_paths) > 3 then
          raise exception 'Не больше 3 фотографий' using errcode = 'check_violation';
        end if;
      else
        if not (new.police_report_confirmed and new.rules_accepted and new.consent_publication) then
          raise exception 'Нужно подтвердить заявление в милицию, правила и согласие на публикацию'
            using errcode = 'check_violation';
        end if;
        if cardinality(new.photo_paths) not between 2 and 3 then
          raise exception 'Нужно 2–3 фотографии' using errcode = 'check_violation';
        end if;
      end if;
      -- Можно прикладывать только свои загруженные фото.
      if exists (select 1 from unnest(new.photo_paths) p
                 where split_part(p, '/', 1) <> auth.uid()::text) then
        raise exception 'Фото должны быть загружены из вашего аккаунта'
          using errcode = 'insufficient_privilege';
      end if;
    end if;
    if new.code is null then
      new.code := 'IZ-' || lpad(nextval('public.case_code_seq')::text, 4, '0');
    end if;
    new.possible_match := null;  -- заполняет триггер cases_detect_repeat
  end if;

  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.code <> old.code
       or new.applicant_id is distinct from old.applicant_id
       or new.created_at <> old.created_at then
      raise exception 'Номер, владелец и дата создания заявки не меняются'
        using errcode = 'insufficient_privilege';
    end if;

    -- Правка содержания опубликованной ориентировки возвращает её на проверку.
    if old.status = 'published' and new.status = 'published'
       and (to_jsonb(new) - meta) <> (to_jsonb(old) - meta) then
      new.status   := 'in_review';
      new.verified := false;
    end if;

    -- Снятие отметки о проверке снимает публикацию.
    if old.verified and not new.verified and new.status = 'published' then
      new.status := 'in_review';
    end if;

    if new.verified and not old.verified then
      new.verified_by := auth.uid();
    elsif not new.verified then
      new.verified_by := null;
    end if;

    new.updated_at := now();
  end if;

  -- Правило публикации: его нельзя обойти ни из браузера, ни из приложения.
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    if new.kind <> 'full' then
      raise exception 'Публикация невозможна: быстрая заявка ещё не дополнена до полной анкеты'
        using errcode = 'check_violation';
    end if;
    if not new.verified
       or not new.consent_publication
       or btrim(new.erpp_number) = ''
       or btrim(new.investigator_name) = ''
       or btrim(new.investigator_phone) = ''
       or cardinality(new.photo_paths) < 2 then
      raise exception 'Публикация невозможна: нужна проверка координатора, согласие, данные ЕРПП и следователя, 2 фото'
        using errcode = 'check_violation';
    end if;
    new.published_at := now();
  end if;

  return new;
end;
$$;

-- Повторный случай ищем и тогда, когда имя или год рождения уточнили позже
-- (например, при дополнении быстрой заявки).
drop trigger cases_detect_repeat on public.cases;
create trigger cases_detect_repeat
  before insert or update of full_name, birth_year on public.cases
  for each row execute function public.cases_detect_repeat();

-- ---------------------------------------------------------------------------
-- Дополнение быстрой заявки до полной анкеты
-- ---------------------------------------------------------------------------

-- Менять заявку заявителю по-прежнему нельзя (политика UPDATE только для
-- координатора). Исключение — один раз дополнить свою быструю заявку.
create function public.complete_case(p_case uuid, p_values jsonb)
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

comment on function public.complete_case(uuid, jsonb) is
  'Заявитель дополняет свою быструю заявку до полной анкеты (один раз).';

-- ---------------------------------------------------------------------------
-- Район в публичной ориентировке (с сохранением картинки из миграции 004)
-- ---------------------------------------------------------------------------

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
      is_demo, published_at, poster_path, district)
    values (
      new.id, new.code, new.full_name, new.birth_year, new.gender, new.missing_date,
      new.missing_time, new.place, new.destination, new.height, new.weight, new.build,
      new.marks, new.clothes, new.photo_paths, new.is_demo, new.published_at,
      new.poster_path, new.district)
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
      district = excluded.district;
  else
    delete from public.published_cases where case_id = new.id;
  end if;
  return null;
end;
$$;

update public.published_cases p set district = c.district
from public.cases c where c.id = p.case_id;

-- ---------------------------------------------------------------------------
-- «Я видел(а) этого человека»
-- ---------------------------------------------------------------------------

create table public.sightings (
  id            bigint generated always as identity primary key,
  case_id       uuid not null references public.cases (id) on delete cascade,
  reporter_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  seen_date     date not null,
  seen_time     time,
  place         text not null check (length(btrim(place)) between 1 and 300),
  note          text not null default '' check (length(note) <= 1000),
  contact_phone text not null check (contact_phone ~ '^[0-9+() -]{7,20}$'),
  created_at    timestamptz not null default now(),
  handled_at    timestamptz,
  handled_by    uuid references auth.users (id) on delete set null
);

create index sightings_case_idx on public.sightings (case_id, created_at desc);

comment on table public.sightings is
  'Сообщения «Я видел(а) этого человека» по опубликованным ориентировкам. Видят автор и координаторы.';

create function public.sightings_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Отметку «обработано» ставит координатор; кто именно — записывает база.
  new.handled_by := case when new.handled_at is null then null else auth.uid() end;
  return new;
end;
$$;

create trigger sightings_before_update
  before update on public.sightings
  for each row execute function public.sightings_before_update();

alter table public.sightings enable row level security;

create policy "sightings: свои или координатор"
  on public.sightings for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_coordinator()));

create policy "sightings: по опубликованной ориентировке"
  on public.sightings for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and handled_at is null
    and seen_date <= current_date
    and exists (select 1 from public.published_cases p where p.case_id = sightings.case_id)
  );

create policy "sightings: координатор отмечает обработку"
  on public.sightings for update to authenticated
  using ((select public.is_coordinator())) with check ((select public.is_coordinator()));

-- ---------------------------------------------------------------------------
-- Права
-- ---------------------------------------------------------------------------

revoke all on public.sightings from public, anon, authenticated;
grant select on public.sightings to authenticated;
grant insert (case_id, seen_date, seen_time, place, note, contact_phone)
  on public.sightings to authenticated;
grant update (handled_at) on public.sightings to authenticated;

revoke execute on function public.complete_case(uuid, jsonb) from public, anon;
grant execute on function public.complete_case(uuid, jsonb) to authenticated;
revoke execute on function public.sightings_before_update() from public, anon, authenticated;

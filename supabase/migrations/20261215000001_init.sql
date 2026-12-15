-- IZDE: схема базы данных и права доступа (Row Level Security).
--
-- Роли:
--   * anon        — любой посетитель без входа: видит только опубликованные
--                   ориентировки (таблица published_cases), без здоровья,
--                   контактов и данных следователя;
--   * applicant   — вошедший заявитель: создаёт заявки и видит только свои;
--   * coordinator — координатор: видит и меняет все заявки, публикует.
--
-- Роль хранится в public.profiles.role. Новый пользователь всегда applicant;
-- сделать координатором может только администратор (SQL Editor / service_role):
--   update public.profiles set role = 'coordinator' where id = '<uuid>';

-- ---------------------------------------------------------------------------
-- Типы
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('applicant', 'coordinator');

-- Статусы. В интерфейсе показываются по-русски:
--   new → «Новая», in_review → «На проверке», needs_info → «Требуется уточнение»,
--   published → «Опубликована», closed → «Поиск завершён», rejected → «Отклонена».
create type public.case_status as enum
  ('new', 'in_review', 'needs_info', 'published', 'closed', 'rejected');

-- ---------------------------------------------------------------------------
-- Профили пользователей
-- ---------------------------------------------------------------------------

create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  role             public.user_role not null default 'applicant',
  full_name        text,
  phone            text,
  telegram_chat_id bigint,
  created_at       timestamptz not null default now()
);

comment on table public.profiles is
  'Один профиль на пользователя auth.users. Роль меняет только администратор.';

-- Профиль создаётся автоматически при регистрации.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Является ли текущий пользователь координатором.
-- security definer: читает profiles в обход RLS, иначе политики зациклятся.
create function public.is_coordinator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'coordinator'
  );
$$;

-- ---------------------------------------------------------------------------
-- Заявки
-- ---------------------------------------------------------------------------

create sequence public.case_code_seq start 1;

create table public.cases (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,  -- IZ-0001, назначается триггером
  applicant_id          uuid references auth.users (id) on delete set null default auth.uid(),

  -- Шаг 1. Заявление в милиции
  erpp_number           text not null,
  investigator_name     text not null,
  investigator_phone    text not null,
  investigator_district text not null,

  -- Шаг 2. Данные пропавшего
  full_name             text not null,
  birth_year            int  not null check (birth_year >= 1900),
  gender                text not null,

  -- Шаг 3. Обстоятельства
  missing_date          date not null,
  missing_time          time,
  place                 text not null,
  destination           text not null default 'Неизвестно',

  -- Шаг 4. Внешность
  height                text not null default 'Неизвестно',
  weight                text not null default 'Неизвестно',
  build                 text not null default 'Неизвестно',
  marks                 text not null default 'Нет сведений',
  clothes               text not null,

  -- Шаг 5. Здоровье (видят только заявитель этой заявки и координаторы)
  health                text not null default 'Неизвестно',
  health_note           text not null default '',
  legal_capacity        text not null default 'Неизвестно',
  disability_group      text not null default 'Нет',

  -- Шаг 6. Фото и контакты. Фото лежат в Storage (бакет case-photos),
  -- здесь только пути вида '<uid заявителя>/<файл>'.
  photo_paths           text[] not null default '{}',
  missing_phones        text not null default 'Нет сведений',
  social_links          text not null default 'Нет сведений',

  -- Шаг 7. Заявитель и согласия
  applicant_name        text not null,
  applicant_phone       text not null,
  police_report_confirmed boolean not null default false,
  rules_accepted        boolean not null default false,
  consent_publication   boolean not null default false,

  -- Работа координатора
  status                public.case_status not null default 'new',
  verified              boolean not null default false,
  verified_by           uuid references auth.users (id) on delete set null,
  possible_match        uuid references public.cases (id) on delete set null,
  is_demo               boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  published_at          timestamptz
);

create index cases_applicant_idx on public.cases (applicant_id);
create index cases_status_idx    on public.cases (status);
create index cases_match_idx     on public.cases (lower(full_name), birth_year);

comment on column public.cases.possible_match is
  'Более ранняя заявка с тем же Ф.И.О. и годом рождения (повторный случай).';

-- Поиск более ранней заявки на того же человека. security definer: заявитель
-- не видит чужие заявки, но совпадение должно находиться среди всех.
create function public.find_possible_match(p_full_name text, p_birth_year int)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.cases
  where lower(btrim(full_name)) = lower(btrim(p_full_name))
    and birth_year = p_birth_year
  order by created_at desc
  limit 1;
$$;

-- Проверки и правила, которые нельзя обойти из браузера.
create function public.cases_before_write()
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

      if not (new.police_report_confirmed and new.rules_accepted and new.consent_publication) then
        raise exception 'Нужно подтвердить заявление в милицию, правила и согласие на публикацию'
          using errcode = 'check_violation';
      end if;
      if cardinality(new.photo_paths) not between 2 and 3 then
        raise exception 'Нужно 2–3 фотографии' using errcode = 'check_violation';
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
    new.possible_match := public.find_possible_match(new.full_name, new.birth_year);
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

  -- Правило публикации: как в прототипе, но теперь его нельзя обойти.
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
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

create trigger cases_before_write
  before insert or update on public.cases
  for each row execute function public.cases_before_write();

-- ---------------------------------------------------------------------------
-- Публичные ориентировки: копия только безопасных полей опубликованных заявок.
-- Обновляется триггером; напрямую писать в неё нельзя никому, кроме сервиса.
-- ---------------------------------------------------------------------------

create table public.published_cases (
  case_id      uuid primary key references public.cases (id) on delete cascade,
  code         text not null,
  full_name    text not null,
  birth_year   int  not null,
  gender       text not null,
  missing_date date not null,
  missing_time time,
  place        text not null,
  destination  text not null,
  height       text not null,
  weight       text not null,
  build        text not null,
  marks        text not null,
  clothes      text not null,
  photo_paths  text[] not null,
  is_demo      boolean not null,
  published_at timestamptz not null
);

create function public.sync_published_case()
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
      is_demo, published_at)
    values (
      new.id, new.code, new.full_name, new.birth_year, new.gender, new.missing_date,
      new.missing_time, new.place, new.destination, new.height, new.weight, new.build,
      new.marks, new.clothes, new.photo_paths, new.is_demo, new.published_at)
    on conflict (case_id) do update set
      code = excluded.code, full_name = excluded.full_name,
      birth_year = excluded.birth_year, gender = excluded.gender,
      missing_date = excluded.missing_date, missing_time = excluded.missing_time,
      place = excluded.place, destination = excluded.destination,
      height = excluded.height, weight = excluded.weight, build = excluded.build,
      marks = excluded.marks, clothes = excluded.clothes,
      photo_paths = excluded.photo_paths, is_demo = excluded.is_demo,
      published_at = excluded.published_at;
  else
    delete from public.published_cases where case_id = new.id;
  end if;
  return null;
end;
$$;

create trigger cases_sync_published
  after insert or update on public.cases
  for each row execute function public.sync_published_case();

-- ---------------------------------------------------------------------------
-- История заявки (лента статусов для заявителя и аудит для координатора)
-- ---------------------------------------------------------------------------

create table public.case_events (
  id          bigint generated always as identity primary key,
  case_id     uuid not null references public.cases (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  from_status public.case_status,
  to_status   public.case_status not null,
  created_at  timestamptz not null default now()
);

create index case_events_case_idx on public.case_events (case_id, created_at);

create function public.log_case_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status <> old.status then
    insert into public.case_events (case_id, actor_id, from_status, to_status)
    values (new.id, auth.uid(),
            case when tg_op = 'UPDATE' then old.status end, new.status);
  end if;
  return null;
end;
$$;

create trigger cases_log_status
  after insert or update on public.cases
  for each row execute function public.log_case_status();

-- ---------------------------------------------------------------------------
-- Запросы на уточнение от заявителя.
-- Заявитель больше не меняет статус заявки сам (в прототипе он мог снять
-- опубликованную ориентировку) — он оставляет запрос, координатор решает.
-- ---------------------------------------------------------------------------

create table public.clarification_requests (
  id          bigint generated always as identity primary key,
  case_id     uuid not null references public.cases (id) on delete cascade,
  author_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message     text not null check (length(btrim(message)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);

create index clarification_requests_case_idx on public.clarification_requests (case_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles               enable row level security;
alter table public.cases                  enable row level security;
alter table public.published_cases        enable row level security;
alter table public.case_events            enable row level security;
alter table public.clarification_requests enable row level security;

-- profiles
create policy "profiles: свой профиль или координатор"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_coordinator()));

create policy "profiles: правка своего профиля"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Роль менять нельзя: разрешаем обновлять только безопасные столбцы.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, telegram_chat_id) on public.profiles to authenticated;

-- cases
create policy "cases: свои заявки или координатор"
  on public.cases for select to authenticated
  using (applicant_id = (select auth.uid()) or (select public.is_coordinator()));

create policy "cases: подать заявку"
  on public.cases for insert to authenticated
  with check (applicant_id = (select auth.uid()) or (select public.is_coordinator()));

create policy "cases: изменяет только координатор"
  on public.cases for update to authenticated
  using ((select public.is_coordinator())) with check ((select public.is_coordinator()));

grant usage on sequence public.case_code_seq to authenticated;

-- Удалять заявки нельзя никому через API (только администратор).
revoke delete, truncate on public.cases from anon, authenticated;

-- published_cases: читают все, пишет только триггер.
create policy "published_cases: читают все"
  on public.published_cases for select to anon, authenticated
  using (true);

revoke insert, update, delete, truncate on public.published_cases from anon, authenticated;

-- case_events: читают владелец заявки и координаторы, пишет только триггер.
create policy "case_events: владелец заявки или координатор"
  on public.case_events for select to authenticated
  using (
    (select public.is_coordinator())
    or exists (select 1 from public.cases c
               where c.id = case_id and c.applicant_id = (select auth.uid()))
  );

revoke insert, update, delete, truncate on public.case_events from anon, authenticated;

-- clarification_requests
create policy "clarification_requests: свои или координатор"
  on public.clarification_requests for select to authenticated
  using (author_id = (select auth.uid()) or (select public.is_coordinator()));

create policy "clarification_requests: по своей заявке"
  on public.clarification_requests for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and resolved_at is null
    and resolved_by is null
    and exists (select 1 from public.cases c
                where c.id = case_id and c.applicant_id = (select auth.uid()))
  );

create policy "clarification_requests: координатор закрывает"
  on public.clarification_requests for update to authenticated
  using ((select public.is_coordinator())) with check ((select public.is_coordinator()));

revoke delete, truncate on public.clarification_requests from anon, authenticated;

-- Анонимам в базе нужно только читать опубликованные ориентировки.
revoke all on public.profiles, public.cases, public.case_events,
              public.clarification_requests from anon;

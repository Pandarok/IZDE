-- IZDE: явные права для Data API и закрытие утечки через find_possible_match.
--
-- Новые проекты Supabase не выдают ролям anon/authenticated права на новые таблицы
-- автоматически, поэтому без этой миграции API отвечает «permission denied».
-- Права ниже — ровно то, что нужно приложению; остальное по-прежнему решает RLS.
-- Миграция безопасна и для старых проектов, где права выдавались автоматически.

-- ---------------------------------------------------------------------------
-- Повторные случаи: поиск совпадения переносится в отдельный триггер.
-- Раньше функцию find_possible_match мог вызвать любой вошедший пользователь
-- и узнать, подана ли заявка на человека с таким Ф.И.О. и годом рождения.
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

create function public.cases_detect_repeat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.possible_match := (
    select c.id from public.cases c
    where lower(btrim(c.full_name)) = lower(btrim(new.full_name))
      and c.birth_year = new.birth_year
      and c.id <> new.id
    order by c.created_at desc
    limit 1
  );
  return new;
end;
$$;

-- BEFORE-триггеры срабатывают по алфавиту: cases_before_write, затем этот.
create trigger cases_detect_repeat
  before insert on public.cases
  for each row execute function public.cases_detect_repeat();

drop function public.find_possible_match(text, int);

-- ---------------------------------------------------------------------------
-- Права
-- ---------------------------------------------------------------------------

-- Сначала забираем всё, что могло быть выдано автоматически…
revoke all on public.profiles, public.cases, public.published_cases,
              public.case_events, public.clarification_requests
  from anon, authenticated;

-- …и выдаём только нужное.
grant usage on schema public to anon, authenticated;

grant select on public.published_cases to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone, telegram_chat_id) on public.profiles to authenticated;

grant select, insert, update on public.cases to authenticated;
grant usage on sequence public.case_code_seq to authenticated;

grant select on public.case_events to authenticated;

grant select, insert, update on public.clarification_requests to authenticated;

-- Функции, которые вызываются из политик доступа.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_coordinator() to anon, authenticated;
grant execute on function public.photo_is_published(text) to anon, authenticated;
grant execute on function public.photo_in_submitted_case(text) to authenticated;

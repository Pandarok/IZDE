-- 010: редактор ориентировки и уведомление координаторам в Telegram (этап 2).
--
-- poster_text — текст ориентировки, который координатор поправил перед публикацией
--   (ключи: title, name, circumstances, health, clothes, look, belongings, marks, extra,
--   photos — выбранные фото по порядку). Пустой объект — текст собирается из анкеты.
--   В published_cases не копируется: публикуется готовая картинка (poster_path).
--
-- Уведомление: после новой заявки база отправляет сообщение через Telegram-бота
-- (расширение pg_net). Токен бота и чат хранятся в Supabase Vault, не в коде:
--   select vault.create_secret('<токен от BotFather>', 'telegram_bot_token');
--   select vault.create_secret('<id чата или группы>', 'telegram_chat_id');
--   select vault.create_secret('https://izde-pilot.netlify.app', 'polaris_site_url');  -- по желанию
-- Сообщение уходит также координаторам, у которых в профиле заполнен telegram_chat_id.
-- Пока токена нет, уведомление просто не отправляется; ошибка отправки никогда не
-- мешает сохранить заявку. В сообщении нет имени и данных семьи — только номер и район.

alter table public.cases
  add column poster_text jsonb not null default '{}'::jsonb
    constraint cases_poster_text check (jsonb_typeof(poster_text) = 'object' and length(poster_text::text) <= 20000);

comment on column public.cases.poster_text is
  'Текст ориентировки, исправленный координатором. Пусто — текст собирается из анкеты.';

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end
$$;

create function public.notify_new_case()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  site text;
  group_chat text;
  chats text[];
  chat text;
  msg text;
begin
  -- Vault и pg_net есть в Supabase; в других базах (тесты) уведомление не отправляется.
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then
    return new;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
    into token using 'telegram_bot_token';
  if coalesce(btrim(token), '') = '' then
    return new;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
    into group_chat using 'telegram_chat_id';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
    into site using 'polaris_site_url';

  select coalesce(array_agg(distinct x), '{}') into chats from (
    select telegram_chat_id::text as x from public.profiles
    where role = 'coordinator' and telegram_chat_id is not null
    union
    select btrim(group_chat) where coalesce(btrim(group_chat), '') <> ''
  ) s;

  msg := 'Новая заявка ' || new.code
    || case when new.kind = 'quick' then ' (быстрая)' else '' end
    || case when new.district <> '' then E'\nРайон: ' || new.district else '' end
    || case when cardinality(new.health_flags) > 0 then E'\nОтмечено: нужна срочная помощь' else '' end
    || case when coalesce(btrim(site), '') <> ''
            then E'\nОткрыть: ' || rtrim(btrim(site), '/') || '/review/' || new.id
            else '' end;

  foreach chat in array chats loop
    execute 'select net.http_post(url := $1, body := $2)'
      using 'https://api.telegram.org/bot' || btrim(token) || '/sendMessage',
            jsonb_build_object('chat_id', chat, 'text', msg, 'disable_web_page_preview', true);
  end loop;
  return new;
exception when others then
  raise warning 'Polaris: уведомление в Telegram не отправлено: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.notify_new_case() from public, anon, authenticated;

create trigger cases_notify_new
  after insert on public.cases
  for each row execute function public.notify_new_case();

-- 009: анкета «по одному вопросу» без регистрации (пожелания организации-заказчика).
--
-- Заявитель больше не создаёт аккаунт: приложение входит анонимно (Supabase Anonymous
-- Sign-Ins). Такой пользователь — обычная роль authenticated со своим id, поэтому
-- все прежние правила доступа (свои заявки, свои фото) работают без изменений.
-- В облаке нужно включить: Authentication → Sign In / Providers → Allow anonymous sign-ins.
--
-- Новые поля видит только координатор: в published_cases они не копируются.
--   missing_address — адрес, откуда ушёл человек (домашний адрес не публикуется);
--   peculiarities   — особенности (хромота, заикание, походка, речь). Не публикуются:
--                     по ним координатор понимает, что очевидец видел именно пропавшего;
--   extra_info      — дополнительные сведения (настроение, забывчивость, терялся ли раньше);
--   health_flags    — отметки, которые в ориентировке выделяются красным:
--                     mental — психическое заболевание, medical — нужна медицинская помощь,
--                     disoriented — дезориентирован(а).

alter table public.cases
  add column missing_address text not null default ''
    constraint cases_missing_address_length check (length(missing_address) <= 300),
  add column peculiarities text not null default ''
    constraint cases_peculiarities_length check (length(peculiarities) <= 2000),
  add column extra_info text not null default ''
    constraint cases_extra_info_length check (length(extra_info) <= 2000),
  add column health_flags text[] not null default '{}'
    constraint cases_health_flags check (health_flags <@ array['mental', 'medical', 'disoriented']::text[]);

comment on column public.cases.peculiarities is
  'Особенности (походка, речь). Только для координатора, в ориентировку не попадают.';
comment on column public.cases.health_flags is
  'mental / medical / disoriented — в ориентировке выделяются красным.';

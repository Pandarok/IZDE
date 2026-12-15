-- Режим старых проектов Supabase («auto expose new tables»): anon и authenticated
-- получают все права на новые таблицы в public, защищает только RLS.
-- Тесты прогоняются и в этом режиме, и без него (явные GRANT, как в новых проектах).


grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

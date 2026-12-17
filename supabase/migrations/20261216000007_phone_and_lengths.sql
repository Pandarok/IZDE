-- 007: телефон в профиле в формате +996 и ограничение длины имён (баг-репорт: П-02, А-01).
--
-- NOT VALID: уже сохранённые записи не перепроверяются (в пилоте есть тестовые номера
-- любой длины), но любая новая или изменённая запись должна соответствовать правилам.
-- Телефоны внутри заявок проверяет интерфейс: правило в базе сломало бы подачу заявок
-- из уже установленных старых версий приложения.

alter table public.profiles
  add constraint profiles_phone_format
    check (phone is null or phone ~ '^\+996 [0-9]{3} [0-9]{3} [0-9]{3}$') not valid,
  add constraint profiles_full_name_length
    check (full_name is null or length(full_name) <= 100) not valid;

alter table public.cases
  add constraint cases_full_name_length check (length(full_name) <= 150) not valid,
  add constraint cases_applicant_name_length check (length(applicant_name) <= 150) not valid;

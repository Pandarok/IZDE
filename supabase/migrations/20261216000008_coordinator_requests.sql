-- 008: запрос уточнения от координатора и причина завершения поиска (макет Polaris, разделы 04–05).
--
-- info_request — что координатор просит уточнить у заявителя (пункты и комментарий).
--   Видит заявитель в своей заявке, пока она в статусе «Нужны данные».
-- close_reason, close_note — почему поиск завершён. Комментарий только для внутренней
--   истории: в публичную ориентировку не попадает (published_cases эти поля не копирует).
-- Менять их может только координатор: заявителю обновление заявок запрещено политикой.

alter table public.cases
  add column info_request text not null default ''
    constraint cases_info_request_length check (length(info_request) <= 2000),
  add column close_reason text not null default ''
    constraint cases_close_reason check (close_reason in ('', 'found', 'stopped', 'other')),
  add column close_note text not null default ''
    constraint cases_close_note_length check (length(close_note) <= 2000);

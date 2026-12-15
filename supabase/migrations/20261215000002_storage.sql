-- IZDE: хранилище файлов (Supabase Storage).
--
--   case-photos — закрытый бакет с фотографиями из заявок.
--                 Путь файла: '<uid заявителя>/<любое имя>.jpg'.
--                 Читают: автор, координаторы; все — если фото в опубликованной ориентировке.
--   posters     — публичный бакет с готовыми ориентировками (PNG), пишут координаторы.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('case-photos', 'case-photos', false, 5 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('posters', 'posters', true, 5 * 1024 * 1024,
   array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- Входит ли файл в опубликованную ориентировку.
create function public.photo_is_published(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.published_cases
    where p_path = any (photo_paths)
  );
$$;

-- Использован ли файл в заявке, которая уже отправлена.
-- Такие фото заявитель удалить не может: это часть поданной заявки.
create function public.photo_in_submitted_case(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cases
    where p_path = any (photo_paths)
  );
$$;

-- case-photos
create policy "case-photos: загрузка в свою папку"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'case-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_coordinator())
    )
  );

create policy "case-photos: просмотр"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'case-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_coordinator())
      or public.photo_is_published(name)
    )
  );

create policy "case-photos: удаление неотправленных своих"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'case-photos'
    and (
      (select public.is_coordinator())
      or (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and not public.photo_in_submitted_case(name)
      )
    )
  );

-- posters. Бакет публичный: файл открывается по прямой ссылке без политики.
-- Политика на чтение нужна координаторам для списка файлов и перезаписи (upsert).
create policy "posters: список видят координаторы"
  on storage.objects for select to authenticated
  using (bucket_id = 'posters' and (select public.is_coordinator()));

create policy "posters: загружают координаторы"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'posters' and (select public.is_coordinator()));

create policy "posters: обновляют координаторы"
  on storage.objects for update to authenticated
  using (bucket_id = 'posters' and (select public.is_coordinator()))
  with check (bucket_id = 'posters' and (select public.is_coordinator()));

create policy "posters: удаляют координаторы"
  on storage.objects for delete to authenticated
  using (bucket_id = 'posters' and (select public.is_coordinator()));

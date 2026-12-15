-- An uploaded poster becomes readable only once it belongs to a published case.
alter table public.cases add column poster_path text;
alter table public.published_cases add column poster_path text;

alter table public.cases add constraint case_poster_path check (
  poster_path is null or (
    split_part(poster_path, '/', 1) = code
    and poster_path ~ '^IZ-[0-9]+/[0-9a-f-]{36}\.png$'
  )
);

-- Preserve old PNGs for cases that are still published at migration time.
update public.published_cases
set poster_path = code || '.png';

update storage.buckets set public = false where id = 'posters';

create index published_cases_poster_path_idx on public.published_cases (poster_path);

create function public.cases_keep_published_poster()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status <> 'published' then
    new.poster_path := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.cases_keep_published_poster() from public, anon, authenticated;

-- Runs after cases_before_write has validated and normalized the status.
create trigger cases_keep_published_poster
  before insert or update on public.cases
  for each row execute function public.cases_keep_published_poster();

create policy "posters: published cases"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'posters'
    and exists (
      select 1 from public.published_cases
      where poster_path = storage.objects.name
    )
  );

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
      is_demo, published_at, poster_path)
    values (
      new.id, new.code, new.full_name, new.birth_year, new.gender, new.missing_date,
      new.missing_time, new.place, new.destination, new.height, new.weight, new.build,
      new.marks, new.clothes, new.photo_paths, new.is_demo, new.published_at, new.poster_path)
    on conflict (case_id) do update set
      code = excluded.code, full_name = excluded.full_name,
      birth_year = excluded.birth_year, gender = excluded.gender,
      missing_date = excluded.missing_date, missing_time = excluded.missing_time,
      place = excluded.place, destination = excluded.destination,
      height = excluded.height, weight = excluded.weight, build = excluded.build,
      marks = excluded.marks, clothes = excluded.clothes,
      photo_paths = excluded.photo_paths, is_demo = excluded.is_demo,
      published_at = excluded.published_at,
      poster_path = coalesce(excluded.poster_path, published_cases.poster_path);
  else
    delete from public.published_cases where case_id = new.id;
  end if;
  return null;
end;
$$;

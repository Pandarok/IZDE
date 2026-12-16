-- Одно имя, написанное по-разному: латиницей, без кыргызских букв, с ё/е.
-- Функция только приводит имя к общему виду для сравнения; данные заявок не меняются.
create or replace function public.normalized_case_name(p_name text)
returns text
language plpgsql immutable strict
set search_path = ''
as $$
declare
  s text := lower(p_name);
  pair text[];
begin
  -- Кириллица → латиница (кыргызские буквы как их набирают на русской клавиатуре).
  s := translate(s, 'ЁӨҮҢ', 'ёөүң');
  foreach pair slice 1 in array array[
    ['щ','sh'], ['ш','sh'], ['ч','ch'], ['ц','ts'], ['ю','iu'], ['я','ia'], ['ж','j'], ['х','h']
  ] loop
    s := replace(s, pair[1], pair[2]);
  end loop;
  s := translate(s, 'абвгдезийклмнопрстуфыэёөүңъь', 'abvgdeziiklmnoprstufieeoun');
  -- Разные латинские написания одного звука.
  foreach pair slice 1 in array array[
    ['shch','sh'], ['dzh','j'], ['zh','j'], ['dj','j'], ['kh','h'], ['y','i'], ['ii','i']
  ] loop
    s := replace(s, pair[1], pair[2]);
  end loop;
  return (
    select coalesce(string_agg(word, ' ' order by word collate "C"), '')
    from regexp_split_to_table(regexp_replace(s, '[^[:alnum:]]+', ' ', 'g'), ' ') as words(word)
    where word <> ''
  );
end;
$$;

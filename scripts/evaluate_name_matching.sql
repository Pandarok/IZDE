-- Качество сравнения имён на вымышленных парах. same = это один и тот же человек.
with pairs(a, b, same) as (values
  ('Асанов Айбек','Asanov Aibek',true),
  ('Асанов Айбек','Айбек Асанов',true),
  ('Өмүрбеков Үсөн','Омурбеков Усон',true),
  ('Жылдыз Токтогулова','Zhyldyz Toktogulova',true),
  ('Юлия Семёнова','Yuliya Semenova',true),
  ('Чынара Шаршеева','Chynara Sharsheeva',true),
  ('Нурлан Жумабаев','Nurlan Djumabaev',true),
  ('Хасанов Эрмек','Khasanov Ermek',true),
  ('Гүлзат Мамытова','Гулзат Мамытова',true),
  ('Мирлан Садыков','Мирлан Садыкоф',true),
  ('Асанов Айбек','Асанов Айбол',false),
  ('Асанов Айбек','Усенов Айбек',false),
  ('Нурлан Жумабаев','Нурлан Джумалиев',false),
  ('Айдана Токтосунова','Айдай Токтосунова',false),
  ('Гүлзат Мамытова','Гүлназ Мамытова',false),
  ('Бакыт Исаков','Бакыт Искаков',false),
  ('Эрмек Садыков','Эрлан Садыков',false),
  ('Юлия Семёнова','Юлиан Семенов',false)
), scored as (
  select a, b, same,
    public.normalized_case_name(a) = public.normalized_case_name(b)
      or extensions.similarity(public.normalized_case_name(a), public.normalized_case_name(b)) >= 0.72 as hit
  from pairs
)
select count(*) filter (where same and hit) as found, count(*) filter (where same) as true_pairs,
  count(*) filter (where not same and hit) as false_alarms, count(*) filter (where not same) as different_pairs,
  string_agg(a || ' / ' || b, '; ') filter (where same <> hit) as mistakes
from scored;

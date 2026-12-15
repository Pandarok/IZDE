# IZDE

Помощь в поиске пропавших людей в Бишкеке. Заявитель подаёт заявку, координатор
проверяет её и готовит ориентировку. Учебный проект хакатона: только вымышленные данные.

## Что где лежит

```
web/                     интерфейс (HTML/CSS/JS). Пока хранит данные в браузере
supabase/migrations/     схема базы и права доступа (SQL)
supabase/seed.sql        учебные заявки для демо
tests/db/                тесты прав доступа (Python, pytest)
```

## Кто что видит

| | Посетитель | Заявитель | Координатор |
|---|---|---|---|
| Опубликованные ориентировки (`published_cases`) | ✅ без здоровья, контактов и данных следователя | ✅ | ✅ |
| Заявки (`cases`) | ❌ | только свои | все |
| Подать заявку | ❌ | ✅ статус всегда «Новая» | ✅ |
| Изменить заявку, статус | ❌ | ❌ (только запрос уточнения) | ✅ |
| Опубликовать | ❌ | ❌ | ✅ после проверки, согласия и 2 фото |
| Фото заявки | после публикации | свои | все |

Эти правила заданы в самой базе (Row Level Security), а не в коде страницы,
поэтому их нельзя обойти запросом к API в обход интерфейса.

Ещё база сама:
- нумерует заявки (`IZ-0042`);
- находит повторные случаи с тем же Ф.И.О. и годом рождения;
- возвращает ориентировку на проверку, если её отредактировали после публикации;
- записывает историю статусов (`case_events`);
- не даёт указать дату исчезновения в будущем или раньше года рождения.

## Как подключить Supabase

1. Зарегистрироваться на [supabase.com](https://supabase.com) и создать проект
   (регион — Frankfurt, он ближе всего к Бишкеку). Пароль базы сохранить.
2. Открыть **SQL Editor** и по очереди выполнить:
   - `supabase/migrations/20261215000001_init.sql`
   - `supabase/migrations/20261215000002_storage.sql`
   - `supabase/seed.sql` — учебные заявки (по желанию)
3. **Authentication → Providers → Email**: включить вход по e-mail.
4. Зарегистрировать координатора (через приложение или **Authentication → Users → Add user**),
   затем в SQL Editor:
   ```sql
   update public.profiles set role = 'coordinator'
   where id = (select id from auth.users where email = 'coordinator@example.com');
   ```
5. **Project Settings → API**: скопировать `Project URL` и ключ `anon public` —
   они понадобятся интерфейсу. Ключ `service_role` никуда не вставлять и не коммитить.

Вместо шагов 2 можно использовать [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref <id проекта>
```

```bash
supabase db push
```

## Тесты прав доступа

Нужен PostgreSQL 15+ (локально или в Docker) и Python 3.10+.

```bash
docker run -d --name izde-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:15
```

```bash
pip install -r requirements-dev.txt
```

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pytest tests/db -v
```

Тесты создают временную базу, применяют миграции поверх упрощённой копии
схем Supabase (`tests/db/supabase_stub.sql`) и проверяют, кто что видит и может.
На GitHub они запускаются автоматически при изменении `supabase/` или `tests/`.

## Дальше

- [ ] Подключить `web/` к Supabase: вход, заявки и фото вместо `localStorage`
- [ ] Выложить `web/` на Cloudflare Pages / Netlify
- [ ] Telegram-бот на Python: уведомления координаторам и заявителям
- [ ] PWA: установка на телефон

# IZDE

Помощь в поиске пропавших людей в Бишкеке. Заявитель подаёт заявку, координатор
проверяет её и готовит ориентировку. Учебный проект хакатона: только вымышленные данные.

## Что где лежит

```
mobile/                  приложение для телефона (React Native + Expo), см. mobile/README.md
web/                     сайт (HTML/CSS/JS), сейчас в нём панель координатора
web/config.js            адрес проекта Supabase и публичный ключ
supabase/migrations/     схема базы и права доступа (SQL)
supabase/seed.sql        учебные заявки для демо
supabase/config.jsonc    настройки локальной копии Supabase (Supabase CLI)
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
   - `supabase/migrations/20261215000003_api_grants.sql` — права для API (без неё сайт получает «permission denied»)
   - `supabase/seed.sql` — учебные заявки (по желанию)
3. **Authentication → Sign In / Providers → Email**: вход по e-mail включён по умолчанию.
   На время хакатона выключите **Confirm email**: встроенная почта Supabase отправляет
   очень мало писем и не всем адресам, поэтому подтверждение может не дойти.
   Для настоящего запуска подключите свой SMTP (Authentication → Emails → SMTP Settings)
   и включите подтверждение обратно.
4. Зарегистрировать координатора (через приложение или **Authentication → Users → Add user**),
   затем в SQL Editor:
   ```sql
   update public.profiles set role = 'coordinator'
   where id = (select id from auth.users where email = 'coordinator@example.com');
   ```
5. **Project Settings → API**: `Project URL` и публичный ключ (`publishable` / `anon`)
   записать в `web/config.js`. Ключ `secret` / `service_role` никуда не вставлять и не коммитить.

Вместо шага 2 можно использовать [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref <id проекта>
```

```bash
supabase db push
```

## Приложение для телефона

```bash
cd mobile
npm install
npx expo start
```

Отсканируйте QR-код в Expo Go. Приложение подключается к тому же облачному проекту
Supabase, что и сайт. Подробности, сборка APK и подключение к другому проекту —
в [mobile/README.md](mobile/README.md).

## Сайт

`web/` — статический сайт без сборки: его можно открыть через любой веб-сервер.

```bash
python3 -m http.server 8080 --directory web
```

Чтобы выложить в интернет, подойдёт любой бесплатный хостинг статических сайтов
(Cloudflare Pages, Netlify, Vercel): папка для публикации — `web`, команда сборки не нужна.

В `web/config.js`:
- `demoMode: true` — учебный режим: плашка «только вымышленные данные», водяной знак
  на ориентировке, кнопки «Заполнить учебным примером». Перед настоящим запуском — `false`.
- `hotline` — номер, который печатается на ориентировке («Видели этого человека? Звоните …»).

## Локальная копия Supabase

Для разработки без риска для облачного проекта (нужен Docker):

```bash
npx supabase start
```

Команда поднимет базу, вход и хранилище на `http://127.0.0.1:54321`, применит миграции
и учебные данные и покажет локальный публичный ключ. Подставьте их в `web/config.js`
(не коммитьте эту правку). Сбросить данные к начальным:

```bash
npx supabase db reset
```

Сделать пользователя координатором локально:

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "update public.profiles set role='coordinator' where id=(select id from auth.users where email='coord@example.com')"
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
Каждый тест выполняется дважды: для новых проектов Supabase (права только явные)
и для старых (права на новые таблицы выдаются автоматически).
На GitHub они запускаются автоматически при изменении `supabase/` или `tests/`.

## Дальше

- [x] Подключить `web/` к Supabase: вход, заявки и фото вместо `localStorage`
- [ ] Выложить `web/` на Cloudflare Pages / Netlify
- [ ] Telegram-бот на Python: уведомления координаторам и заявителям
- [x] Приложение для заявителей на Expo (`mobile/`)
- [ ] Панель координатора в приложении
- [ ] Push-уведомления о смене статуса заявки

# IZDE — мобильное приложение (Expo)

Приложение для заявителей на React Native + Expo. Работает с тем же проектом
Supabase, что и веб-версия в `web/`: те же таблицы, правила доступа и фото.

Что есть в приложении:

- главная, поиск по опубликованным ориентировкам, страница ориентировки
  (звонок на 102, «Поделиться»);
- вход и регистрация по e-mail;
- заявка в 7 шагов: черновик сохраняется на телефоне, фото с камеры или из галереи
  (сжимаются до 1200 px перед загрузкой);
- «Мои заявки»: статус, история, запрос на уточнение координатору;
- профиль.

Проверка заявок и публикация ориентировок пока остаются в веб-версии
(вход координатора на сайте).

## Запуск на телефоне (Expo Go)

Нужны Node.js 20+ и приложение **Expo Go** на телефоне (App Store / Google Play).

```bash
cd mobile
npm install
npx expo start
```

Отсканируйте QR-код: на Android — из Expo Go, на iPhone — камерой.
Телефон и компьютер должны быть в одной Wi-Fi сети; если не подключается,
запустите `npx expo start --tunnel`.

По умолчанию приложение подключается к облачному проекту Supabase
(адрес и publishable key — в `src/config.ts`). Чтобы подключить другой проект,
создайте `mobile/.env.local`:

```
EXPO_PUBLIC_SUPABASE_URL=https://ваш-проект.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...
EXPO_PUBLIC_WEBSITE_URL=https://ваш-сайт.example/
EXPO_PUBLIC_DEMO_MODE=true
EXPO_PUBLIC_HOTLINE=102
```

В приложение кладётся только publishable key. Ключ `service_role` / secret key
в приложение не добавлять никогда: его можно достать из любой сборки.
Адрес сайта используется в письмах для подтверждения регистрации и в ссылках на
опубликованные ориентировки. Разрешите этот адрес в настройках Supabase Auth.

## Проверки

```bash
npm run typecheck
npx expo lint
```

Веб-сборка приложения (удобно для проверки в браузере): `npx expo export -p web`,
результат — в `dist/`.

## Сборка APK / для App Store

Через EAS (облачная сборка, Android Studio и Xcode не нужны):

```bash
npx eas-cli@latest build -p android --profile preview
```

Понадобится бесплатный аккаунт expo.dev. Адрес сайта для ссылок «Поделиться» в APK
задан в `eas.json` (`EXPO_PUBLIC_WEBSITE_URL`): он должен совпадать с адресом сайта на Netlify. Папки `ios/` и `android/` генерируются
автоматически — настройки меняются в `app.json`.

## Данные карты

Контуры районов Бишкека в `src/data/bishkek-districts.json` — © участники
[OpenStreetMap](https://www.openstreetmap.org/copyright), лицензия
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (выгрузка
[Geofabrik](https://download.geofabrik.de/asia/kyrgyzstan.html), упрощено для показа;
файл взят из прототипа POLARIS KG). Лицензия данных отдельная от кода; подпись об
авторстве показывается под схемой. Границы на схеме могут отличаться от муниципальных.


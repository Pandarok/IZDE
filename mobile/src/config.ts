// Настройки приложения. Значения по умолчанию — облачный проект Polaris (бывш. IZDE).
// Ключ publishable/anon публичный: он и так попадает в приложение.
// Ключ secret/service_role сюда НЕ вставлять никогда.
//
// Переопределить можно переменными окружения (файл .env.local в папке mobile, в git не попадает):
//   EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.10:54321
//   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...
//   EXPO_PUBLIC_DEMO_MODE=false
export const config = {
  websiteUrl: process.env.EXPO_PUBLIC_WEBSITE_URL || '',
  // Сайт координатора с редактором ориентировки. По умолчанию — /coordinator/ на том же сайте.
  coordinatorUrl: process.env.EXPO_PUBLIC_COORDINATOR_URL || '',
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL || '',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://ezuxljunkhkbfkgfoafn.supabase.co',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_R5YXNMkfBbPvBjVhxnC6kw_yvmh2pIo',
  // true — учебный режим: плашка «только вымышленные данные», кнопки учебного заполнения.
  demoMode: (process.env.EXPO_PUBLIC_DEMO_MODE || 'true') !== 'false',
  // Номер на странице розыска: «Видели этого человека? Звоните …»
  hotline: process.env.EXPO_PUBLIC_HOTLINE || '102',
};

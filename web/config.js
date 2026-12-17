// Настройки подключения. Оба значения публичные: они и так видны в коде сайта.
// Ключ service_role / secret сюда НЕ вставлять никогда.
window.IZDE_CONFIG = {
  supabaseUrl: "https://ezuxljunkhkbfkgfoafn.supabase.co",
  supabaseKey: "sb_publishable_R5YXNMkfBbPvBjVhxnC6kw_yvmh2pIo",
  // Включите только после развёртывания hyper-processor и согласования облачной обработки.
  aiTextCorrection: true,
  // true — учебный режим: плашка «только вымышленные данные», водяной знак на ориентировке.
  demoMode: true,
  // Номер, который показывается в ориентировке: «Видели этого человека? Звоните …»
  hotline: "102",
};

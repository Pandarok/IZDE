// Настройки подключения. Оба значения публичные: они и так видны в коде сайта.
// Ключ service_role / secret сюда НЕ вставлять никогда.
window.IZDE_CONFIG = {
  // FastAPI: set to your HTTPS backend for deployed web, or localhost for demo.
  aiApiUrl: "http://localhost:8000",
  supabaseUrl:  "https://qtmsilgobxsrrqbwhhqw.supabase.co",
  supabaseKey: "sb_publishable_0qY5H8U8EmiRYoM6Lnc-EA_XuT72KWQ",
  // true — учебный режим: плашка «только вымышленные данные», водяной знак на ориентировке.
  demoMode: true,
  // Номер, который показывается в ориентировке: «Видели этого человека? Звоните …»
  hotline: "102",
};

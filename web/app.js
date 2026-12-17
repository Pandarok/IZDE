"use strict";
// Polaris (бывш. IZDE) — сайт и панель координатора. Данные, вход и фото хранятся в Supabase (см. supabase/ и README.md).

// ---------------------------------------------------------------------------
// Утилиты
// ---------------------------------------------------------------------------

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = { home: '<path d="m3 10 9-7 9 7v10H4V10"/><path d="M9 20v-7h6v7"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>', list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 15h6"/>', user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>', arrow: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>', shield: '<path d="M12 2 3 6v6c0 5 5 9 9 10 4-1 9-5 9-10V6z"/><path d="m8 12 3 3 5-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', check: '<path d="m5 12 4 4L19 6"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>', db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>', image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>', phone: '<path d="M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/>', edit: '<path d="m15 4 5 5-11 11H4v-5zM12 7l5 5"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>', logout: '<path d="M10 3H4v18h6M10 12h11m-4-4 4 4-4 4"/>', inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6H3v-6z"/>', pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' };
const ico = n => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (icons[n] || icons.info) + "</svg>";
const btn = (t, action, cls = "", attrs = "") => '<button class="btn ' + cls + '" onclick="' + action + '" ' + attrs + ">" + t + "</button>";
// Логотип POLARIS: вместо буквы «O» — компас (как в макете).
const COMPASS = '<svg class="compass" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.8 14.1 12h-4.2z" fill="#921F32"/><path d="M12 21.2 9.9 12h4.2z" fill="#921F32"/><path d="M2.8 12 12 9.9v4.2z" fill="currentColor"/><path d="M21.2 12 12 14.1V9.9z" fill="currentColor"/></svg>';
const logo = (cls = "") => '<span class="logo ' + cls + '" aria-label="POLARIS">P' + COMPASS + "LARIS</span>";

// Телефон в формате +996 000 000 000: код подставляется сам, дальше ровно 9 цифр.
const PHONE_RE = /^\+996 \d{3} \d{3} \d{3}$/;
function formatPhone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.startsWith("996")) d = d.slice(3);
  if (d.startsWith("0") && d.length > 9) d = d.slice(1); // местный формат 0555 123 456
  d = d.slice(0, 9);
  return ("+996 " + [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(" ")).trimEnd() + (d.length ? "" : " ");
}
/** Пустое поле (только «+996») — телефона нет; иначе нужен полный номер. */
const phoneValue = v => (String(v || "").replace(/\D/g, "").replace(/^996/, "") ? String(v).trim() : "");
const phoneOk = v => !phoneValue(v) || PHONE_RE.test(phoneValue(v));
const PHONE_HINT = "Введите 9 цифр после +996";
const phoneAttrs = 'type="tel" inputmode="tel" maxlength="16" oninput="this.value=formatPhone(this.value)" pattern="\\+996 [0-9]{3} [0-9]{3} [0-9]{3}" title="' + PHONE_HINT + '"';

const quote = v => "'" + String(v).replace(/[^a-zA-Z0-9-]/g, "") + "'"; // для id в onclick

function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const thisYear = () => new Date().getFullYear();
function yearsWord(n) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return "год";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "года";
  return "лет";
}
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
function fmtDate(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return Number(d) + " " + MONTHS[Number(m) - 1] + " " + y;
}
const fmtTime = t => (t ? String(t).slice(0, 5) : "");
const fmtDateTime = ts => { const d = new Date(ts); return fmtDate(todayISOFrom(d)) + ", " + d.toTimeString().slice(0, 5); };
function todayISOFrom(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

const age = c => Math.max(0, Number(String(c.missing_date || todayISO()).slice(0, 4)) - Number(c.birth_year));
const cat = c => { const a = age(c); return a <= 12 ? "Дети" : a <= 17 ? "Подростки" : a <= 59 ? "Взрослые" : "Пожилые"; };
const ageText = c => age(c) + " " + yearsWord(age(c));

function toast(s) {
  const a = $("#toast");
  a.textContent = s;
  a.className = "toast";
  clearTimeout(window.tt);
  window.tt = setTimeout(() => (a.className = ""), 4000);
}

// Понятные сообщения вместо технических ошибок Supabase.
function errText(e) {
  const m = String(e?.message || e || "");
  const known = [
    [/Invalid login credentials/i, "Неверный e-mail или пароль."],
    [/User already registered/i, "Этот e-mail уже зарегистрирован. Войдите."],
    [/Email not confirmed/i, "Подтвердите e-mail по ссылке из письма."],
    [/Password should be at least/i, "Пароль должен быть не короче 6 символов."],
    [/rate limit|too many/i, "Слишком много попыток. Подождите немного."],
    [/Failed to fetch|NetworkError|Load failed/i, "Нет связи с сервером. Проверьте интернет."],
    [/JWT expired|invalid JWT/i, "Сессия истекла. Войдите снова."],
    [/row-level security|permission denied/i, "Недостаточно прав для этого действия."],
  ];
  for (const [re, text] of known) if (re.test(m)) return text;
  return m || "Что-то пошло не так.";
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

const cfg = window.IZDE_CONFIG || {};
const sb = cfg.supabaseUrl && cfg.supabaseKey && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
const DEMO = cfg.demoMode !== false;
const HOTLINE = cfg.hotline || "102";

// ---------------------------------------------------------------------------
// Справочники
// ---------------------------------------------------------------------------

const districts = ["Ленинский", "Октябрьский", "Первомайский", "Свердловский", "Другой / неизвестно"];
const categories = ["Дети", "Подростки", "Взрослые", "Пожилые"];
const STATUS = { new: "Новая заявка", in_review: "На проверке", needs_info: "Нужны данные", published: "В поиске", closed: "Поиск завершён", rejected: "Отклонена" };
const healthOptions = ["Нет", "Неизвестно", "Деменция / нарушения памяти", "Особенности развития", "Психическое заболевание", "Другое"];

const steps = [
  { title: "Заявление в милиции", sub: "Данные из зарегистрированного заявления.", fields: [["erpp_number", "Регистрационный номер ЕРПП", "text", "Номер из талона-уведомления"], ["investigator_name", "Ф.И.О. следователя", "text", "Фамилия Имя Отчество"], ["investigator_phone", "Телефон следователя", "tel", "+996 555 000 000"], ["investigator_district", "Район следователя", "select", districts]] },
  { title: "Данные пропавшего", sub: "Введите информацию о человеке.", fields: [["full_name", "Ф.И.О. пропавшего", "text", "Фамилия Имя Отчество"], ["birth_year", "Год рождения", "number", "1980"], ["gender", "Пол", "select", ["Женский", "Мужской", "Не указано"]]] },
  { title: "Обстоятельства исчезновения", sub: "Когда и где человека видели в последний раз?", fields: [["missing_date", "Дата исчезновения", "date"], ["missing_time", "Время исчезновения", "time"], ["place", "Место исчезновения", "text", "Город, улица, ориентир"], ["district", "Район, где видели в последний раз", "select", districts], ["destination", "Куда направлялся человек?", "textarea", "Если неизвестно, укажите это"]] },
  { title: "Внешность и одежда", sub: "Укажите известные приметы.", fields: [["height", "Рост (см)", "text", "165 или неизвестно"], ["weight", "Вес (кг)", "text", "65 или неизвестно"], ["build", "Телосложение", "select", ["Худощавое", "Среднее", "Плотное", "Неизвестно"]], ["marks", "Особые приметы", "textarea", "Шрамы, татуировки или нет сведений"], ["clothes", "Во что был одет(а)", "textarea", "Одежда, обувь, аксессуары"], ["belongings", "При себе имел(а)", "textarea", "Сумка, телефон, документы — если известно"]] },
  { title: "Особенности здоровья", sub: "Видят только вы и координатор. В ориентировку не попадает.", fields: [["health", "Особенности здоровья", "select", healthOptions], ["health_note", "Уточнение", "textarea", "Нет / неизвестно / описание"], ["legal_capacity", "Признан(а) недееспособным(ой)", "select", ["Да", "Нет", "Неизвестно"]], ["disability_group", "Группа инвалидности", "select", ["Нет", "I", "II", "III", "Неизвестно"]]] },
  { title: "Фото и контакты", sub: "Добавьте 2–3 фотографии: портрет и в полный рост.", fields: [["missing_phones", "Номера телефонов пропавшего", "text", "Нет сведений"], ["social_links", "Ссылки на соцсети", "textarea", "Нет сведений"]] },
  { title: "Заявитель и согласие", sub: "Проверьте контактную информацию.", fields: [["applicant_name", "Ф.И.О. заявителя", "text", "Фамилия Имя Отчество"], ["applicant_phone", "Телефон заявителя", "tel", "+996 555 000 000"]] },
];
const allFields = steps.flatMap(s => s.fields);
const publicFields = ["missing_date", "missing_time", "place", "district", "destination", "height", "weight", "build", "marks", "clothes", "belongings"];
const OPTIONAL_FIELDS = new Set(["belongings"]); // необязательные поля анкеты
// Поля новой анкеты приложения (миграция 009): видит только координатор.
const HEALTH_FLAGS = { mental: "Страдает психическим заболеванием", medical: "Нуждается в медицинской помощи", disoriented: "Дезориентирован(а)" };
const healthFlagsText = flags => (flags || []).map(f => HEALTH_FLAGS[f] || f).join(", ");
const internalFields = [["missing_address", "Адрес пропажи"], ["peculiarities", "Особенности (в ориентировку не попадают)"], ["extra_info", "Дополнительные сведения"]];

// ---------------------------------------------------------------------------
// Состояние
// ---------------------------------------------------------------------------

let session = null, profile = null;
let page = "home", param = null, routeToken = 0;
let published = [], cases = [], current = null, currentKind = null, currentEvents = [], currentRequests = [], currentMatch = null;
let currentSightings = [], openSightings = []; // сообщения «Я видел(а)» (видят координаторы)
let requested = "home", profileEditing = false; // какая вкладка выбрана (П-01); профиль в режиме правки (Д-02)
let inboxTab = "new", baseTab = "all";
let step = 0, draft = null, editCopy = null, authMode = "signin", afterLogin = null, busy = false;
let filters = { q: "" };
let catalogQuery = "";

const isCoord = () => profile?.role === "coordinator";
const uid = () => session?.user?.id || null;

function saveDraft() {
  try { draft ? sessionStorage.setItem("izde-draft", JSON.stringify({ draft, step })) : sessionStorage.removeItem("izde-draft"); } catch { /* приватный режим */ }
}
function restoreDraft() {
  try { const d = JSON.parse(sessionStorage.getItem("izde-draft")); if (d?.draft) { draft = d.draft; step = d.step || 0; } } catch { /* нет черновика */ }
}

// ---------------------------------------------------------------------------
// Фото
// ---------------------------------------------------------------------------

const photoCache = new Map(); // путь в Storage → { url, exp }

// Учебные иллюстрации вместо фото (пути 'demo/a-portrait.svg' и т.п.).
const demoPhoto = (variant = 0, full = false) => { const colors = ["#d5c7ae", "#c2d4d1", "#d9b7a7"]; return "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 280"><rect width="220" height="280" fill="' + colors[variant % 3] + '"/><circle cx="110" cy="' + (full ? 70 : 91) + '" r="' + (full ? 29 : 46) + '" fill="#edc3a0"/><path d="M64 89Q60 29 110 35Q161 30 157 92Q136 55 110 60Q88 75 64 89" fill="#5e5147"/><path d="M' + (full ? "83 115 Q110 102 137 115 L150 199 L134 199 L132 265 H112 L110 202 L105 265 H87 L83 199 H70 Z" : "22 280V230Q24 154 110 154Q196 154 198 230V280Z") + '" fill="' + ["#485861", "#758b7a", "#b76d48"][variant % 3] + '"/><circle cx="94" cy="91" r="3" fill="#263440"/><circle cx="126" cy="91" r="3" fill="#263440"/><path d="M100 112q10 6 20 0" stroke="#935b4b" stroke-width="2" fill="none"/><text x="110" y="272" text-anchor="middle" font-family="Arial" font-size="12" font-weight="bold" fill="#fff">ДЕМО</text></svg>'); };

function photoSrc(path) {
  if (!path) return demoPhoto(0);
  if (path.startsWith("demo/")) return demoPhoto(Math.max(0, "abc".indexOf(path[5])), path.includes("full"));
  return photoCache.get(path)?.url || "";
}

async function resolvePhotos(paths) {
  const now = Date.now();
  const need = [...new Set(paths.filter(p => p && !p.startsWith("demo/") && !(photoCache.get(p)?.exp > now)))];
  if (!need.length) return;
  const { data } = await sb.storage.from("case-photos").createSignedUrls(need, 3600);
  for (const d of data || []) if (d.signedUrl) photoCache.set(d.path, { url: d.signedUrl, exp: now + 50 * 60 * 1000 });
}

// Сжимаем до 1200 px по длинной стороне и сохраняем как JPEG.
async function toJpeg(source) {
  const img = source instanceof Blob ? await createImageBitmap(source) : source;
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return new Promise((ok, fail) => c.toBlob(b => (b ? ok(b) : fail(new Error("Не удалось обработать изображение"))), "image/jpeg", 0.82));
}

async function uploadBlob(blob) {
  const path = uid() + "/" + crypto.randomUUID() + ".jpg";
  const { error } = await sb.storage.from("case-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  photoCache.set(path, { url: URL.createObjectURL(blob), exp: Infinity });
  return path;
}

function photoTarget() { return page === "edit" ? editCopy : draft; }

async function uploadPhotos(files) {
  if (page === "form") collect(); else collectEdit();
  const target = photoTarget();
  setBusy(true, "Загружаем фото…");
  try {
    for (const file of Array.from(files).slice(0, 3 - target.photo_paths.length)) {
      if (!file.type.startsWith("image/")) continue;
      target.photo_paths.push(await uploadBlob(await toJpeg(file)));
    }
  } catch (e) { toast(errText(e)); }
  setBusy(false);
  saveDraft();
  render();
}

async function addDemoPhotos() {
  if (page === "form") collect(); else collectEdit();
  const target = photoTarget();
  setBusy(true, "Загружаем учебные фото…");
  try {
    for (const full of [false, true]) {
      if (target.photo_paths.length >= 3) break;
      const img = new Image();
      img.src = demoPhoto(0, full);
      await img.decode();
      target.photo_paths.push(await uploadBlob(await toJpeg(img)));
    }
  } catch (e) { toast(errText(e)); }
  setBusy(false);
  saveDraft();
  render();
}

async function removePhoto(i) {
  if (page === "form") collect(); else collectEdit();
  const target = photoTarget();
  const [path] = target.photo_paths.splice(i, 1);
  // Файл черновика удаляем сразу; в редактировании — нет: он ещё в сохранённой заявке.
  if (page === "form" && path && !path.startsWith("demo/")) sb.storage.from("case-photos").remove([path]);
  saveDraft();
  render();
}

// ---------------------------------------------------------------------------
// Загрузка данных
// ---------------------------------------------------------------------------

const asPublished = r => ({ ...r, id: r.case_id, status: "published" });

async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

async function load(p) {
  if (p === "home" || p === "catalog") {
    published = (await q(sb.from("published_cases").select("*").order("published_at", { ascending: false }))).map(asPublished);
    await resolvePhotos(published.map(c => c.photo_paths[0]));
  }
  if (p === "mine") {
    cases = await q(sb.from("cases").select("*").eq("applicant_id", uid()).order("created_at", { ascending: false }));
    await resolvePhotos(cases.map(c => c.photo_paths[0]));
  }
  if (p === "dashboard" || p === "applications" || p === "database") {
    cases = await q(sb.from("cases").select("*").order("created_at", { ascending: false }));
    await resolvePhotos(cases.map(c => c.photo_paths[0]));
  }
  if (p === "dashboard") {
    openSightings = await q(sb.from("sightings").select("id,case_id,created_at").is("handled_at", null).order("created_at", { ascending: false }));
  }
  if (p === "case" || p === "edit" || p === "poster" || p === "success") await loadCase(param);
  if (p === "edit" && current) editCopy = structuredClone(current);
}

async function loadCase(id) {
  current = null; currentKind = null; currentEvents = []; currentRequests = []; currentMatch = null; currentSightings = [];
  if (!id) return;
  if (session) {
    current = await q(sb.from("cases").select("*").eq("id", id).maybeSingle());
    if (current) currentKind = isCoord() ? "coordinator" : "own";
  }
  if (!current) {
    const row = await q(sb.from("published_cases").select("*").eq("case_id", id).maybeSingle());
    if (row) { current = asPublished(row); currentKind = "public"; }
  }
  if (!current) return;
  await resolvePhotos(current.photo_paths);
  if (currentKind !== "public") {
    currentEvents = await q(sb.from("case_events").select("*").eq("case_id", id).order("created_at"));
    currentRequests = await q(sb.from("clarification_requests").select("*").eq("case_id", id).order("created_at", { ascending: false }));
  }
  if (currentKind === "coordinator") {
    currentSightings = await q(sb.from("sightings").select("*").eq("case_id", id).order("created_at", { ascending: false }));
  }
  if (currentKind === "coordinator" && current.possible_match) {
    currentMatch = await q(sb.from("cases").select("id,code,status,created_at,missing_date").eq("id", current.possible_match).maybeSingle());
  }
}

async function loadProfile() {
  profile = null;
  if (!session) return;
  profile = await q(sb.from("profiles").select("id,role,full_name,phone").eq("id", uid()).maybeSingle());
}

// ---------------------------------------------------------------------------
// Навигация: адрес в строке браузера (#/catalog, #/case/<id>) — работают «Назад» и обновление
// ---------------------------------------------------------------------------

const LOGIN_PAGES = ["mine", "form", "success", "edit", "poster", "dashboard", "applications", "database"];
const COORD_PAGES = ["edit", "poster", "dashboard", "applications", "database"];

function go(p, id) {
  const hash = "#/" + p + (id ? "/" + encodeURIComponent(id) : "");
  if (location.hash === hash) route(); else location.hash = hash;
}

async function route() {
  cancelPosterAi();
  const token = ++routeToken;
  const [, p, id] = location.hash.split("/");
  page = p || (isCoord() ? "dashboard" : "home");
  requested = page;
  param = id ? decodeURIComponent(id) : null;
  if (!sb) { page = "setup"; render(); return; }
  if (LOGIN_PAGES.includes(page) && !session) { afterLogin = location.hash; page = "login"; }
  else if (COORD_PAGES.includes(page) && !isCoord()) page = "home";
  if (page === "form" && !draft) page = "rules";
  if (page === "rules" && !draft) start(false);
  renderLoading();
  try { await load(page); } catch (e) { if (token === routeToken) toast(errText(e)); }
  if (token !== routeToken) return; // пользователь уже ушёл на другую страницу
  render();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---------------------------------------------------------------------------
// Отрисовка
// ---------------------------------------------------------------------------

function header() {
  return '<header><div class="brand">' + logo() + "<small>" + (isCoord() ? "КООРДИНАТОР" : "ПОИСК И ПОМОЩЬ") + '</small></div><button class="iconbtn" aria-label="Профиль" onclick="go(\'profile\')">' + ico("user") + "</button></header>" + (DEMO ? '<div class="demo">' + ico("info") + " Учебный прототип · Только вымышленные данные</div>" : "");
}
/** Какой пункт нижней панели подсвечен: по выбранному разделу, даже если вместо него показан вход (П-01). */
function activeTab() {
  if (isCoord()) return { dashboard: "dashboard", applications: "applications", case: "applications", edit: "applications", poster: "applications", database: "database", profile: "profile", login: "profile" }[requested] || "dashboard";
  return { home: "home", catalog: "catalog", case: currentKind === "own" ? "mine" : "catalog", mine: "mine", rules: "mine", form: "mine", success: "mine", profile: "profile", login: "profile" }[requested] || "home";
}
function nav() {
  const items = isCoord()
    ? [["dashboard", "home", "Главная"], ["applications", "inbox", "Входящие"], ["database", "pin", "Поиски"], ["profile", "user", "Профиль"]]
    : [["home", "home", "Главная"], ["catalog", "search", "Поиск"], ["mine", "list", "Заявки"], ["profile", "user", "Профиль"]];
  const active = activeTab();
  return '<nav class="nav">' + items.map(([p, i, l]) => '<button class="' + (active === p ? "active" : "") + '"' + (active === p ? ' aria-current="page"' : "") + ' onclick="go(\'' + p + "')\">" + ico(i) + l + "</button>").join("") + "</nav>";
}
const pages = () => ({ home, profile: profilePage, login, rules, form, mine, catalog, dashboard, applications, database, case: detail, edit, poster, success, setup });
function render() {
  const content = (pages()[page] || home)();
  $("#app").innerHTML = header() + '<main class="screen">' + content + "</main>" + nav();
  if (page === "poster" && current) drawPoster(current, $("#poster"), posterDraftId === current.id ? posterDraft : null).catch(e => toast(errText(e)));
}
function renderLoading() {
  $("#app").innerHTML = header() + '<main class="screen"><div class="empty loading">Загрузка…</div></main>' + nav();
}
function setBusy(on, text) {
  busy = on;
  let el = $("#busy");
  if (on) {
    if (!el) { el = document.createElement("div"); el.id = "busy"; el.className = "busy"; document.body.appendChild(el); }
    el.textContent = text || "Сохраняем…";
  } else el?.remove();
}

function badge(s) {
  const cls = s === "published" || s === "new" || s === "needs_info" ? "live" : s === "in_review" ? "steel" : "gray";
  return '<span class="badge ' + cls + '">' + esc(STATUS[s] || s) + "</span>";
}
function caseCard(c) {
  const src = photoSrc(c.photo_paths?.[0]);
  return '<button class="case" onclick="go(\'case\',' + quote(c.id) + ')"><div class="avatar">' + (src ? '<img alt="" src="' + esc(src) + '">' : ico("user")) + '</div><div class="copy"><h3>' + esc(c.full_name) + "</h3><small>" + esc(c.code) + " · " + cat(c) + " · " + ageText(c) + "</small>" + badge(c.status) + (c.kind === "quick" ? ' <span class="badge">Быстрая заявка</span>' : "") + "</div>" + ico("next") + "</button>";
}

function setup() {
  return '<div class="notice warning"><strong>Приложение не настроено</strong>Укажите адрес проекта Supabase и публичный ключ в файле config.js.</div>';
}

function home() {
  return '<h1>Найти человека</h1><p class="sub">Подайте заявку или помогите в текущих поисках.</p><div class="hero"><h2>' + ico("plus") + ' Пропал человек?</h2><p>Соберите важные сведения — координатор проверит заявку перед публикацией.</p>' + btn("Подать заявку", "start()") + '</div><button class="rowlink" onclick="go(\'catalog\')">' + ico("pin") + ' Активные поиски <span>' + ico("next") + '</span></button><button class="rowlink" onclick="go(\'mine\')">' + ico("list") + ' Мои заявки <span>' + ico("next") + '</span></button><div class="section-title"><h2>Недавние ориентировки</h2><button onclick="go(\'catalog\')">Все</button></div>' + (published.length ? published.slice(0, 5).map(caseCard).join("") : '<div class="empty">Сейчас нет опубликованных ориентировок</div>') + '<div class="notice"><strong>' + ico("shield") + " Сначала — заявление в милицию</strong>Без зарегистрированного заявления SOB.KG не принимает обращение на розыск. Экстренный номер милиции — " + esc(HOTLINE) + ".</div>";
}

// --- Вход и профиль ---------------------------------------------------------

function login() {
  const signup = authMode === "signup";
  const lead = signup ? "Создайте аккаунт, чтобы подать заявку." : afterLogin ? "Войдите, чтобы отправлять заявки и следить за поисками." : "Войдите, чтобы отправлять заявки и следить за поисками.";
  return '<div class="authhead">' + logo("big") + "<h1>" + (signup ? "Регистрация" : "С возвращением") + '</h1><p class="sub">' + lead + '</p></div><form id="authForm" onsubmit="doAuth(event)">'
    + (signup ? '<label class="field" for="su-name">Имя и фамилия</label><input id="su-name" maxlength="100" autocomplete="name" placeholder="Введите имя и фамилию" required><label class="field" for="su-phone">Номер телефона</label><input id="su-phone" ' + phoneAttrs + ' value="+996 " required>' : "")
    + '<label class="field" for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="email" placeholder="name@example.com" required><label class="field" for="password">Пароль</label><input id="password" name="password" type="password" minlength="6" autocomplete="' + (signup ? "new-password" : "current-password") + '" placeholder="' + (signup ? "Не менее 6 символов" : "Введите пароль") + '" required>'
    + (signup ? '<label class="check"><input type="checkbox" required> Согласен(на) с условиями использования и обработкой данных</label>' : "")
    + '<div id="formError" class="error"></div><div class="actions"><button class="btn ' + (signup ? "" : "secondary") + '" type="submit">' + (signup ? "Зарегистрироваться" : "Войти") + '</button></div></form><button class="link center" onclick="authMode=\'' + (signup ? "signin" : "signup") + '\';render()">' + (signup ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться") + "</button>"
    + (signup ? "" : '<div class="hint">' + ico("lock") + " Координаторы входят в выданный им аккаунт.</div>");
}

async function doAuth(e) {
  e.preventDefault();
  if (busy) return;
  const email = $("#email").value.trim(), password = $("#password").value;
  const signupName = $("#su-name")?.value.trim() || "", signupPhone = phoneValue($("#su-phone")?.value);
  if (authMode === "signup" && !PHONE_RE.test(signupPhone)) { $("#formError").textContent = PHONE_HINT + "."; return; }
  setBusy(true, authMode === "signup" ? "Регистрируем…" : "Входим…");
  try {
    const res = authMode === "signup" ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
    if (res.error) throw res.error;
    if (!res.data.session) {
      setBusy(false);
      $("#formError").textContent = "";
      $("#app main").innerHTML = '<div class="rolebox"><h1>Проверьте почту</h1><p>Мы отправили письмо на ' + esc(email) + ". Откройте ссылку из письма, затем войдите.</p></div>" + btn("Войти", "authMode='signin';render()");
      return;
    }
    session = res.data.session;
    const wasSignup = authMode === "signup";
    authMode = "signin"; // после выхода снова откроется форма входа, а не регистрации
    if (wasSignup) await q(sb.from("profiles").update({ full_name: signupName || null, phone: signupPhone || null }).eq("id", uid())).catch(() => {});
    await loadProfile();
    setBusy(false);
    const target = afterLogin || (isCoord() ? "#/dashboard" : "#/home");
    afterLogin = null;
    if (location.hash === target) route(); else location.hash = target;
  } catch (err) {
    setBusy(false);
    $("#formError").textContent = errText(err);
  }
}

async function logout() {
  setBusy(true, "Выходим…");
  await sb.auth.signOut().catch(() => {});
  setBusy(false);
  session = null; profile = null; cases = []; draft = null; profileEditing = false; authMode = "signin"; saveDraft();
  go("home");
}

function profilePage() {
  if (!session) return login();
  const coord = isCoord();
  const card = '<div class="card profilecard"><div class="avatar round">' + ico("user") + '</div><div class="copy"><h2>' + esc(profile?.full_name || (coord ? "Координатор" : "Без имени")) + '</h2><p class="muted">' + esc(profile?.phone || session.user.email) + "</p>" + (coord ? '<span class="badge navy">Координатор · рабочий доступ</span>' : '<span class="badge gray">Пользователь</span>') + "</div></div>";
  // Д-02, Д-04: сначала просмотр; «Редактировать» открывает поля, после сохранения снова просмотр.
  const data = profileEditing
    ? '<form class="card" onsubmit="saveProfile(event)" novalidate><label class="field" for="p-name">Имя и фамилия</label><input id="p-name" maxlength="100" value="' + esc(profile?.full_name) + '" placeholder="Фамилия Имя"><label class="field" for="p-phone">Телефон</label><input id="p-phone" ' + phoneAttrs + ' value="' + esc(profile?.phone || "+996 ") + '"><div id="phoneError" class="error"></div><div class="actions"><button type="button" class="btn outline" onclick="profileEditing=false;render()">Отмена</button><button class="btn secondary">Сохранить</button></div></form>'
    : '<div class="card"><div class="summary"><div><dt>Имя и фамилия</dt><dd>' + esc(profile?.full_name || "Не указано") + "</dd></div><div><dt>Телефон</dt><dd>" + esc(profile?.phone || "Не указан") + "</dd></div><div><dt>E-mail</dt><dd>" + esc(session.user.email) + '</dd></div></div><div class="actions">' + btn(ico("edit") + " Редактировать", "profileEditing=true;render()", "outline") + "</div></div>";
  return "<h1>Профиль</h1>" + card + "<h2>Личные данные</h2>" + data + (coord ? '<div class="hint">' + ico("lock") + " Координатор · рабочий доступ. Заявки и сообщения очевидцев — во вкладках «Входящие» и «Поиски».</div>" : "") + '<div class="spacer"></div>' + btn(ico("logout") + " Выйти из аккаунта", "logout()", "outline") + (DEMO ? '<p class="muted" style="margin-top:18px">Это учебный прототип. Не вводите настоящие сведения о людях, номера телефонов или фотографии.</p>' : "");
}

async function saveProfile(e) {
  e.preventDefault();
  if (busy) return;
  const phone = phoneValue($("#p-phone").value);
  if (!phoneOk(phone)) { $("#phoneError").textContent = PHONE_HINT; $("#p-phone").focus(); return; }
  setBusy(true);
  try {
    await q(sb.from("profiles").update({ full_name: $("#p-name").value.trim() || null, phone: phone || null }).eq("id", uid()));
    await loadProfile();
    profileEditing = false;
    toast("Профиль сохранён");
  } catch (err) { toast(errText(err)); }
  setBusy(false);
  render();
}

// --- Подача заявки ------------------------------------------------------------

function start(navigate = true) {
  draft = { photo_paths: [], police_report_confirmed: false, rules_accepted: false, consent_publication: false };
  step = 0;
  saveDraft();
  if (navigate) go("rules");
}

function rules() {
  const privacy = cfg.privacyUrl ? '<p><a href="' + esc(cfg.privacyUrl) + '" target="_blank" rel="noopener noreferrer">Как обрабатываются персональные данные</a></p>' : "";
  return '<button class="link" onclick="go(\'home\')">' + ico("arrow") + ' Назад</button><h1 style="margin-top:17px">Перед подачей заявки</h1><div class="notice warning"><strong>' + ico("shield") + " Обязательное условие</strong>Заявление о розыске должно быть зарегистрировано в милиции. Без номера ЕРПП и данных следователя обращение не принимается.</div><h2>Подготовьте</h2><div class=\"card stack\"><div class=\"row\">" + ico("check") + ' Номер регистрации ЕРПП</div><div class="row">' + ico("check") + ' Ф.И.О. и телефон следователя</div><div class="row">' + ico("check") + ' 2–3 фотографии</div></div><h2>Правила SOB.KG</h2><div class="card"><p>Право на публикацию ориентировки остаётся за организацией.</p><p>Запрещено обещать вознаграждение, вносить изменения в ориентировку, накладывать её на сторонние тексты или видео и публиковать без согласования.</p><p>При нарушении условий организация может остановить поиск. После завершения поиска ориентировка снимается с публикации в Polaris.</p></div>' + privacy + '<label class="check"><input type="checkbox" ' + (draft.police_report_confirmed ? "checked" : "") + ' onchange="draft.police_report_confirmed=this.checked;updateRule()">Заявление зарегистрировано в милиции</label><label class="check"><input type="checkbox" ' + (draft.rules_accepted ? "checked" : "") + ' onchange="draft.rules_accepted=this.checked;updateRule()">Я ознакомился(ась) с правилами</label><button id="ruleNext" class="btn" ' + (draft.police_report_confirmed && draft.rules_accepted ? "" : "disabled") + " onclick=\"step=0;saveDraft();go('form')\">Продолжить</button>";
}
function updateRule() { $("#ruleNext").disabled = !(draft.police_report_confirmed && draft.rules_accepted); saveDraft(); }

function field(f, obj) {
  const [k, l, t, h] = f;
  let v = obj[k] ?? "";
  if (t === "time") v = fmtTime(v);
  const optional = OPTIONAL_FIELDS.has(k);
  const attr = 'id="f-' + k + '" name="' + k + '"' + (optional ? "" : " required");
  if (t === "tel" && !v) v = "+996 ";
  const maxlen = /_name$/.test(k) ? 150 : t === "textarea" ? 1000 : 200;
  const extra = k === "birth_year" ? 'min="1900" max="' + thisYear() + '" step="1"' : t === "date" ? 'max="' + todayISO() + '"' : t === "tel" ? phoneAttrs.replace('type="tel" ', "") : 'maxlength="' + maxlen + '"';
  const input = t === "select"
    ? "<select " + attr + '><option value="">Выберите вариант</option>' + h.map(o => "<option " + (v === o ? "selected" : "") + ">" + esc(o) + "</option>").join("") + "</select>"
    : t === "textarea"
      ? "<textarea " + attr + ' maxlength="' + maxlen + '" placeholder="' + esc(h) + '">' + esc(v) + "</textarea>"
      : "<input " + attr + ' type="' + t + '" value="' + esc(v) + '" placeholder="' + esc(h || "") + '" ' + extra + ">";
  return '<label class="field" for="f-' + k + '">' + l + (optional ? "" : " *") + "</label>" + input;
}

function photosUI(obj) {
  const paths = obj.photo_paths || [];
  return '<div class="photo-grid">' + paths.map((p, i) => '<div><img src="' + esc(photoSrc(p)) + '" alt="Фото ' + (i + 1) + '"><button type="button" aria-label="Удалить фото" onclick="removePhoto(' + i + ')">×</button></div>').join("") + Array.from({ length: Math.max(0, 3 - paths.length) }, () => "<div>" + ico("image") + "</div>").join("") + "</div>" + (paths.length < 3 ? (DEMO ? '<button type="button" class="btn outline" onclick="addDemoPhotos()">' + ico("image") + " Добавить учебные фото</button>" : "") + '<label class="field" for="upload">' + (DEMO ? "Или загрузить тестовые изображения (не реальные люди)" : "Загрузить фотографии") + '</label><input id="upload" type="file" accept="image/*" multiple onchange="uploadPhotos(this.files)">' : "") + '<p class="muted">Портрет и фото в полный рост. Фото видят только вы и координатор, пока ориентировка не опубликована.</p>';
}

function form() {
  if (step === 7) return '<button class="link" onclick="step=6;go(\'form\')">' + ico("arrow") + ' Назад</button><h1>Проверьте заявку</h1><p class="sub">После отправки изменить данные сможет только координатор. Если нужно что-то исправить, вы сможете отправить запрос.</p>' + summary(draft, true) + btn("Отправить на проверку", "submitDraft()");
  const s = steps[step];
  return '<div class="row between"><button class="link" onclick="backStep()">' + ico("arrow") + " Назад</button><small>Шаг " + (step + 1) + " из 7</small></div><div class=\"progress\">" + steps.map((_, i) => '<i class="' + (i <= step ? "on" : "") + '"></i>').join("") + "</div><h1>" + s.title + '</h1><p class="sub">' + s.sub + '</p><form id="wizard" onsubmit="nextStep(event)">' + s.fields.map(f => field(f, draft)).join("") + (step === 5 ? photosUI(draft) : "") + (step === 6 ? '<label class="check"><input type="checkbox" name="consent_publication" required ' + (draft.consent_publication ? "checked" : "") + ">Согласен(на) на все виды публикаций ориентировки. Ознакомлен(а) с правилами SOB.KG.</label>" : "") + '<div id="formError" class="error"></div><div class="actions"><button class="btn" type="submit">' + (step === 6 ? "Проверить заявку" : "Продолжить") + "</button></div></form>" + (DEMO ? '<button class="link" style="margin-top:18px" onclick="fillDemo()">Заполнить учебным примером</button>' : "");
}
function collect() {
  const f = $("#wizard");
  if (f) for (const e of f.elements) if (e.name) draft[e.name] = e.type === "checkbox" ? e.checked : e.value;
  saveDraft();
}
function backStep() { collect(); if (step === 0) go("rules"); else { step--; saveDraft(); go("form"); } }
function nextStep(e) {
  e.preventDefault();
  collect();
  if (step === 5 && draft.photo_paths.length < 2) { $("#formError").textContent = "Добавьте не менее двух фотографий."; return; }
  if (step === 2 && Number(String(draft.missing_date).slice(0, 4)) < Number(draft.birth_year)) { $("#formError").textContent = "Дата исчезновения раньше года рождения."; return; }
  step++;
  saveDraft();
  go("form");
}
async function fillDemo() {
  const ex = { erpp_number: "DEMO-0002", investigator_name: "Учебный следователь", investigator_phone: "+996 000 000 000", investigator_district: "Ленинский", full_name: "Учебный случай Д", birth_year: "1952", gender: "Не указано", missing_date: todayISO(), missing_time: "10:30", place: "Учебный адрес, Бишкек", district: "Октябрьский", destination: "Неизвестно", height: "165", weight: "65", build: "Среднее", marks: "Нет сведений", clothes: "Куртка, тёмные брюки, обувь", belongings: "Чёрная сумка, телефон", health: "Нет", health_note: "Нет", legal_capacity: "Неизвестно", disability_group: "Нет", missing_phones: "Нет сведений", social_links: "Нет сведений", applicant_name: "Учебный заявитель", applicant_phone: "+996 000 000 000" };
  // Сначала фото: загрузка перечитывает форму и иначе затёрла бы подставленные значения.
  if (step === 5 && draft.photo_paths.length < 2) await addDemoPhotos();
  for (const f of steps[step].fields) draft[f[0]] = ex[f[0]];
  if (step === 6) draft.consent_publication = true;
  saveDraft();
  render();
}

function rowFrom(obj) {
  const row = {};
  for (const [k] of allFields) row[k] = typeof obj[k] === "string" ? obj[k].trim() : obj[k];
  row.birth_year = Number(row.birth_year);
  row.missing_time = row.missing_time || null;
  row.photo_paths = obj.photo_paths;
  row.consent_publication = !!obj.consent_publication;
  return row;
}

async function submitDraft() {
  if (busy) return;
  const missing = allFields.find(f => !String(draft[f[0]] ?? "").trim());
  if (missing || !draft.consent_publication || draft.photo_paths.length < 2) { toast("Проверьте обязательные поля" + (missing ? ": " + missing[1] : "")); return; }
  setBusy(true, "Отправляем заявку…");
  try {
    const row = { ...rowFrom(draft), police_report_confirmed: draft.police_report_confirmed, rules_accepted: draft.rules_accepted };
    const created = await q(sb.from("cases").insert(row).select("id").single());
    draft = null; saveDraft();
    setBusy(false);
    go("success", created.id);
  } catch (e) { setBusy(false); toast(errText(e)); }
}

function success() {
  return '<div class="rolebox"><div style="color:var(--green);font-size:52px">✓</div><h1>Заявка отправлена</h1><p>Номер ' + esc(current?.code || "") + ". Координатор проверит данные и подготовит ориентировку. Статус можно отслеживать в разделе «Заявки».</p></div>" + btn("Посмотреть статус", "go('case'," + quote(param) + ")") + '<div class="spacer"></div>' + btn("На главную", "go('home')", "outline");
}

// --- Списки -------------------------------------------------------------------

function mine() {
  return "<h1>Мои заявки</h1><p class=\"sub\">Следите за результатами проверки.</p>" + (cases.length ? cases.map(caseCard).join("") : '<div class="empty">У вас пока нет заявок</div>') + btn("Подать заявку", "start()");
}

function catalog() {
  const qy = catalogQuery.toLowerCase();
  const list = published.filter(c => !qy || (c.full_name + " " + c.code + " " + c.place).toLowerCase().includes(qy));
  return '<h1>Ориентировки</h1><p class="sub">Опубликованные объявления о розыске.</p><div class="filters"><input aria-label="Поиск" placeholder="Поиск по имени, номеру или месту" value="' + esc(catalogQuery) + '" oninput="catalogQuery=this.value;refreshCatalog()"></div><div id="results">' + catalogList(list) + "</div>";
}
function catalogList(list) { return list.length ? list.map(caseCard).join("") : '<div class="empty">Ничего не найдено</div>'; }
function refreshCatalog() { const qy = catalogQuery.toLowerCase(); $("#results").innerHTML = catalogList(published.filter(c => !qy || (c.full_name + " " + c.code + " " + c.place).toLowerCase().includes(qy))); }

function dashboard() {
  const name = profile?.full_name ? ", " + esc(profile.full_name.split(" ")[0]) : "";
  const open = cases.filter(c => ["new", "in_review", "needs_info"].includes(c.status)).length;
  return '<div class="hint">' + ico("lock") + ' Координатор · рабочий доступ</div><h1>Рабочая панель' + name + '</h1><p class="sub">Обращения и поиски, требующие внимания · в работе: ' + open + '</p><div class="two">' + [["Новые заявки", "new", "inboxTab='new';go('applications')"], ["На проверке", "in_review", "inboxTab='in_review';go('applications')"], ["Активные поиски", "published", "baseTab='active';go('database')"], ["Нужны уточнения", "needs_info", "inboxTab='needs_info';go('applications')"]].map(([l, s, action]) => '<button class="stat' + (s === "new" || s === "needs_info" ? " hot" : "") + '" onclick="' + action + '"><b>' + cases.filter(c => c.status === s).length + "</b><small>" + l + "</small></button>").join("") + "</div>" + (location.pathname.startsWith("/coordinator/") ? '<a class="btn outline" href="/analytics">Умная аналитика</a>' : "") + sightingsNotice() + '<div class="section-title"><h2>Новые обращения</h2><button onclick="inboxTab=\'new\';go(\'applications\')">Все</button></div>' + (cases.length ? cases.slice(0, 4).map(caseCard).join("") : '<div class="empty">Заявок пока нет</div>');
}
function filterOptions(k, opts, labels = {}) {
  return '<select aria-label="' + k + '" onchange="filters.' + k + '=this.value;refreshList()">' + opts.map(x => '<option value="' + esc(x) + '" ' + (filters[k] === x ? "selected" : "") + ">" + esc(labels[x] || x) + "</option>").join("") + "</select>";
}
const INBOX_TABS = [["new", "Новые"], ["in_review", "Проверка"], ["needs_info", "Уточнить"]];
const BASE_TABS = [["all", "Все"], ["active", "Активные"], ["done", "Завершены"]];
function filtered() {
  const qy = filters.q.toLowerCase();
  const inTab = c => page === "applications" ? c.status === inboxTab
    : baseTab === "active" ? c.status === "published" : baseTab === "done" ? ["closed", "rejected"].includes(c.status) : true;
  return cases.filter(c => inTab(c) && (!qy || (c.full_name + " " + c.code + " " + c.erpp_number).toLowerCase().includes(qy)));
}
function tabs(list, current, setter) {
  return '<div class="tabs" role="tablist">' + list.map(([k, l]) => '<button role="tab" aria-selected="' + (k === current) + '" class="' + (k === current ? "on" : "") + '" onclick="' + setter + "='" + k + "';render()\">" + l + (page === "applications" ? " · " + cases.filter(c => c.status === k).length : "") + "</button>").join("") + "</div>";
}
function listHTML() { const a = filtered(); return '<p class="muted">Найдено: ' + a.length + "</p>" + (a.length ? a.map(caseCard).join("") : '<div class="empty">Ничего не найдено</div>'); }
function refreshList() { $("#results").innerHTML = listHTML(); }
function applications() { return listing("Входящие заявки", "Новые обращения и заявки на проверке.", tabs(INBOX_TABS, inboxTab, "inboxTab")); }
function database() { return listing("База поисковых случаев", "Все проверенные ориентировки и завершённые поиски.", tabs(BASE_TABS, baseTab, "baseTab")); }
function listing(title, sub, tabsHTML) {
  return "<h1>" + title + '</h1><p class="sub">' + sub + '</p><div class="filters"><input aria-label="Поиск" type="search" placeholder="Имя, номер заявки или ЕРПП" value="' + esc(filters.q) + '" oninput="filters.q=this.value;refreshList()">' + tabsHTML + '</div><div id="results">' + listHTML() + "</div>";
}

// --- Карточка заявки ----------------------------------------------------------

function summary(c, internal) {
  const fields = internal ? allFields : allFields.filter(f => publicFields.includes(f[0]));
  const show = (k, v) => k === "missing_date" ? fmtDate(v) : k === "missing_time" ? fmtTime(v) : v;
  return '<div class="card"><div class="summary">' + fields.map(f => "<div><dt>" + esc(f[1]) + "</dt><dd>" + esc(show(f[0], c[f[0]]) || "Не указано") + "</dd></div>").join("") + (internal ? internalFields.map(([k, l]) => "<div><dt>" + esc(l) + "</dt><dd>" + esc(c[k] || "Не указано") + "</dd></div>").join("") + (c.health_flags?.length ? '<div><dt>Отметки о здоровье</dt><dd class="flags">' + esc(healthFlagsText(c.health_flags)) + "</dd></div>" : "") : "") + (internal ? "<div><dt>Согласие на публикацию</dt><dd>" + (c.consent_publication ? "Да" : "Нет") + "</dd></div>" : "") + '</div><div class="photo-grid">' + (c.photo_paths || []).map(p => '<div><img src="' + esc(photoSrc(p)) + '" alt="Фото"></div>').join("") + "</div></div>";
}

function detail() {
  const c = current;
  if (!c) return '<button class="link" onclick="history.back()">' + ico("arrow") + ' Назад</button><div class="empty">Заявка не найдена или у вас нет к ней доступа</div>';
  const back = currentKind === "coordinator" ? "applications" : currentKind === "own" ? "mine" : "catalog";
  const head = '<button class="link" onclick="go(\'' + back + '\')">' + ico("arrow") + ' Назад</button><div class="row" style="margin:18px 0"><div class="avatar" style="width:90px;height:104px"><img src="' + esc(photoSrc(c.photo_paths?.[0])) + '" alt=""></div><div><div class="overline">' + esc(c.code) + '</div><h1 style="font-size:23px">' + esc(c.full_name) + '</h1><p class="muted">' + c.birth_year + " г. р. · " + cat(c) + " · " + ageText(c) + "</p>" + badge(c.status) + "</div></div>";
  if (currentKind === "coordinator") return head + coordinatorDetail(c);
  if (currentKind === "own") return head + ownDetail(c);
  return head + '<div class="notice hotline"><strong>' + ico("phone") + " Видели этого человека?</strong>Сразу звоните в милицию: <a href=\"tel:" + esc(HOTLINE) + '">' + esc(HOTLINE) + "</a></div><h2>Обстоятельства</h2>" + summary(c, false) + (DEMO || c.is_demo ? '<p class="muted">Учебное объявление. Не распространяйте как реальный розыск.</p>' : "");
}

function coordinatorDetail(c) {
  const okData = c.erpp_number && c.investigator_name && c.investigator_phone;
  const open = currentRequests.filter(r => !r.resolved_at);
  const quickNote = c.kind === "quick" ? '<div class="notice warning"><strong>Быстрая заявка</strong>Заявитель ещё не дополнил подробную анкету: нет данных заявления, примет и фото. Свяжитесь с ним по телефону ' + esc(c.applicant_phone) + '. Опубликовать ориентировку можно после дополнения.</div>' : "";
  const flags = c.health_flags?.length ? '<div class="notice warning"><strong>' + ico("info") + " " + esc(healthFlagsText(c.health_flags)) + "</strong>В ориентировке выделить красным.</div>" : "";
  return flags + quickNote + '<div class="notice"><strong>Автоматическая проверка</strong>' + (okData ? "Номер ЕРПП и данные следователя заполнены. Требуется ручная проверка." : "Не хватает данных заявления.") + "<br>Фото: " + c.photo_paths.length + " · Согласие: " + (c.consent_publication ? "есть" : "нет") + "<br>Категория: " + cat(c) + "<br>Район: " + esc(c.district || "не указан") + (currentMatch ? '<br>Возможный повторный случай: <button class="link inline" onclick="go(\'case\',' + quote(currentMatch.id) + ')">' + esc(currentMatch.code) + "</button> (" + esc(STATUS[currentMatch.status]) + ", " + fmtDate(currentMatch.created_at) + ")" : "") + "</div>"
    + (open.length ? '<div class="notice warning"><strong>Запросы заявителя на уточнение</strong>' + open.map(r => "<p>" + esc(r.message) + '<br><small class="muted">' + fmtDateTime(r.created_at) + '</small> <button class="link inline" onclick="resolveRequest(' + r.id + ')">Отметить решённым</button></p>').join("") + "</div>" : "")
    + '<label class="check"><input type="checkbox" ' + (c.verified ? "checked" : "") + ' onchange="verifyCase(this.checked)"> Координатор проверил заявление и данные следователя</label><label class="field" for="caseStatus">Статус заявки</label><select id="caseStatus" onchange="changeStatus(this.value)">' + Object.entries(STATUS).map(([k, l]) => '<option value="' + k + '" ' + (k === c.status ? "selected" : "") + ">" + esc(l) + "</option>").join("") + '</select><div class="actions">' + btn(ico("edit") + " Редактировать", "go('edit'," + quote(c.id) + ")", "outline") + btn("Ориентировка", "go('poster'," + quote(c.id) + ")") + "</div>" + coordinatorActions(c)
    + sightingsHTML() + "<h2>История статусов</h2>" + eventsHTML() + "<h2>Данные анкеты</h2>" + summary(c, true);
}

const CLOSE_REASONS = { found: "Человек найден", stopped: "Поиск прекращён по решению организации", other: "Другая причина" };
const INFO_ITEMS = ["Последнее место / время", "Актуальная фотография", "Приметы и одежда", "Контактные данные"];

// Запрос уточнения у заявителя и завершение поиска с причиной (макет Polaris, разделы 04–05).
function coordinatorActions(c) {
  if (["new", "in_review", "needs_info"].includes(c.status)) {
    return '<form class="card" onsubmit="askInfo(event)"><h2 style="margin-top:0">Запросить уточнение</h2>'
      + (c.status === "needs_info" && c.info_request ? '<div class="notice"><strong>Уже запрошено</strong>' + esc(c.info_request).replace(/\n/g, "<br>") + "</div>" : "")
      + INFO_ITEMS.map((t, i) => '<label class="check"><input type="checkbox" name="info" value="' + esc(t) + '" id="info' + i + '"> ' + esc(t) + "</label>").join("")
      + '<label class="field" for="infoComment">Комментарий заявителю</label><textarea id="infoComment" maxlength="1000"></textarea>'
      + '<div class="actions"><button class="btn outline">Отправить запрос</button></div><p class="muted">Заявитель увидит запрос в своей заявке. Статус сменится на «Нужны данные».</p></form>';
  }
  if (c.status === "published") {
    return '<form class="card" onsubmit="closeSearch(event)"><h2 style="margin-top:0">Завершить поиск</h2>'
      + Object.entries(CLOSE_REASONS).map(([k, l]) => '<label class="check"><input type="radio" name="reason" value="' + k + '" required> ' + esc(l) + "</label>").join("")
      + '<label class="field" for="closeNote">Комментарий (видят только координаторы)</label><textarea id="closeNote" maxlength="1000"></textarea>'
      + '<div class="actions"><button class="btn">Завершить поиск</button></div><p class="muted">Ориентировка исчезнет из общего каталога.</p></form>';
  }
  if (c.status === "closed" && c.close_reason) {
    return '<div class="notice"><strong>Поиск завершён: ' + esc(CLOSE_REASONS[c.close_reason] || "") + "</strong>" + esc(c.close_note || "") + "</div>";
  }
  return "";
}
function askInfo(e) {
  e.preventDefault();
  const items = [...document.querySelectorAll('input[name="info"]:checked')].map(i => "• " + i.value);
  const text = [...items, $("#infoComment").value.trim()].filter(Boolean).join("\n");
  if (!text) { toast("Отметьте, чего не хватает, или напишите комментарий"); return; }
  updateCurrent({ status: "needs_info", info_request: text }, "Запрос отправлен заявителю");
}
function closeSearch(e) {
  e.preventDefault();
  const reason = document.querySelector('input[name="reason"]:checked')?.value;
  if (!reason) return;
  updateCurrent({ status: "closed", close_reason: reason, close_note: $("#closeNote").value.trim() }, "Поиск завершён");
}

// --- «Я видел(а)» -------------------------------------------------------------

function sightingsNotice() {
  if (!openSightings.length) return "";
  const byCase = new Map();
  for (const sgt of openSightings) byCase.set(sgt.case_id, (byCase.get(sgt.case_id) || 0) + 1);
  const code = id => cases.find(c => c.id === id)?.code || "заявка";
  return '<div class="notice warning"><strong>' + ico("info") + " Новые сообщения «Я видел(а)»: " + openSightings.length + "</strong>"
    + [...byCase].map(([id, n]) => '<button class="link inline" onclick="go(\'case\',' + quote(id) + ')">' + esc(code(id)) + "</button> · " + n).join("<br>") + "</div>";
}
function sightingsHTML() {
  if (!currentSightings.length) return "";
  return "<h2>Сообщения «Я видел(а)»</h2>" + currentSightings.map(sgt => '<div class="card' + (sgt.handled_at ? "" : " sighting-new") + '"><p><strong>' + fmtDate(sgt.seen_date) + (sgt.seen_time ? ", " + fmtTime(sgt.seen_time) : "") + " · " + esc(sgt.place) + "</strong></p>"
    + (sgt.note ? "<p>" + esc(sgt.note) + "</p>" : "")
    + '<p>Телефон: <a href="tel:' + esc(sgt.contact_phone.replace(/[^0-9+]/g, "")) + '">' + esc(sgt.contact_phone) + "</a></p>"
    + '<p class="muted">Получено ' + fmtDateTime(sgt.created_at) + " · " + (sgt.handled_at ? "обработано " + fmtDateTime(sgt.handled_at) : '<button class="link inline" onclick="handleSighting(' + Number(sgt.id) + ')">Отметить обработанным</button>') + "</p></div>").join("");
}
async function handleSighting(id) {
  if (busy) return;
  setBusy(true);
  try {
    await q(sb.from("sightings").update({ handled_at: new Date().toISOString() }).eq("id", id));
    toast("Сообщение отмечено обработанным");
  } catch (e) { toast(errText(e)); }
  await loadCase(current.id).catch(e => toast(errText(e)));
  setBusy(false);
  render();
}

function ownDetail(c) {
  const ask = c.status === "needs_info" && c.info_request ? '<div class="notice warning"><strong>' + ico("info") + " Координатор просит уточнить</strong>" + esc(c.info_request).replace(/\n/g, "<br>") + '<br><small>' + (c.kind === "quick" ? "Дополните анкету или ответьте координатору ниже." : "Ответьте координатору ниже, в «Запросе на уточнение».") + "</small></div>" : "";
  return ask + timeline(c) + "<h2>Запрос на уточнение</h2><form onsubmit=\"requestClarify(event)\"><label class=\"field\" for=\"clarification\">Что нужно исправить или добавить?</label><textarea id=\"clarification\" maxlength=\"2000\" required></textarea><div class=\"actions\"><button class=\"btn outline\">Отправить координатору</button></div></form>" + (currentRequests.length ? '<div class="card">' + currentRequests.map(r => "<p>" + esc(r.message) + '<br><small class="muted">' + fmtDateTime(r.created_at) + " · " + (r.resolved_at ? "решено" : "ожидает ответа") + "</small></p>").join("") + "</div>" : "") + "<h2>Ваши данные</h2>" + summary(c, true);
}

function timeline(c) {
  const order = ["new", "in_review", "published", "closed"], idx = order.indexOf(c.status);
  return '<div class="card"><h2 style="margin-top:0">Статус обращения</h2><div class="timeline">' + ["Заявка получена", "Проверка координатором", "Ориентировка опубликована", "Поиск завершён"].map((s, i) => '<div class="' + (i < idx ? "done" : i === idx ? "current" : "") + '">' + s + "</div>").join("") + "</div>" + (idx < 0 ? badge(c.status) : "") + "</div>" + eventsHTML();
}
function eventsHTML() {
  if (!currentEvents.length) return "";
  return '<div class="card">' + currentEvents.map(ev => "<p>" + fmtDateTime(ev.created_at) + " — " + esc(STATUS[ev.to_status]) + "</p>").join("") + "</div>";
}

async function updateCurrent(patch, okText) {
  if (busy) return false;
  setBusy(true);
  let ok = false;
  try {
    await q(sb.from("cases").update(patch).eq("id", current.id));
    if (okText) toast(okText);
    ok = true;
  } catch (e) { toast(errText(e)); }
  try { await loadCase(current.id); } catch (e) { toast(errText(e)); }
  setBusy(false);
  render();
  return ok;
}
function verifyCase(value) {
  updateCurrent({ verified: value }, value ? "Отмечено как проверенное" : (current.status === "published" ? "Отметка снята. Ориентировка снята с публикации." : "Отметка снята"));
}
function changeStatus(s) {
  if (s === "published") { toast("Опубликуйте ориентировку из предпросмотра."); render(); return; }
  if (s === "closed" && current.status === "published") { toast("Укажите причину в блоке «Завершить поиск» ниже."); render(); return; }
  updateCurrent({ status: s }, "Статус обновлён");
}
async function resolveRequest(id) {
  if (busy) return;
  setBusy(true);
  try {
    await q(sb.from("clarification_requests").update({ resolved_at: new Date().toISOString(), resolved_by: uid() }).eq("id", id));
    toast("Запрос отмечен решённым");
  } catch (e) { toast(errText(e)); }
  await loadCase(current.id).catch(e => toast(errText(e)));
  setBusy(false);
  render();
}
async function requestClarify(e) {
  e.preventDefault();
  if (busy) return;
  setBusy(true);
  try {
    await q(sb.from("clarification_requests").insert({ case_id: current.id, message: $("#clarification").value.trim() }));
    toast("Запрос отправлен координатору");
  } catch (err) { toast(errText(err)); }
  await loadCase(current.id).catch(e => toast(errText(e)));
  setBusy(false);
  render();
}

// --- Редактирование (координатор) --------------------------------------------
// Правки идут в копию и попадают в базу только по кнопке «Сохранить».

function edit() {
  const c = editCopy;
  if (!c) return '<div class="empty">Заявка не найдена</div>';
  const reqs = currentRequests.filter(r => !r.resolved_at);
  return '<button class="link" onclick="go(\'case\',' + quote(c.id) + ')">' + ico("arrow") + ' Отмена</button><h1>Редактирование</h1><p class="sub">' + esc(c.code) + (c.status === "published" ? " · после сохранения ориентировка вернётся на проверку" : "") + '</p><form id="editForm" onsubmit="saveEdit(event)">' + (reqs.length ? '<div class="notice">Запросы заявителя:' + reqs.map(r => "<br>— " + esc(r.message)).join("") + "</div>" : "") + steps.map(s => "<h2>" + esc(s.title) + "</h2>" + s.fields.map(f => field(f, c)).join("")).join("") + photosUI(c) + '<label class="check"><input type="checkbox" name="consent_publication" ' + (c.consent_publication ? "checked" : "") + '>Согласие на публикацию получено</label><div class="actions"><button class="btn">Сохранить</button></div></form>';
}
function collectEdit() {
  const f = $("#editForm");
  if (f && editCopy) for (const e of f.elements) if (e.name) editCopy[e.name] = e.type === "checkbox" ? e.checked : e.value;
}
async function saveEdit(e) {
  e.preventDefault();
  collectEdit();
  if (editCopy.photo_paths.length < 2) { toast("Нужно минимум два фото."); return; }
  const wasPublished = current.status === "published";
  const ok = await updateCurrent(rowFrom(editCopy), wasPublished ? "Сохранено. Ориентировка снята с публикации до повторной проверки." : "Изменения сохранены");
  if (ok) go("case", current.id);
}

// --- Ориентировка -------------------------------------------------------------

let posterDraft = null, posterDraftId = null, posterTimer = null;
let posterAiJob = null;
const POSTER_AI_FIELDS = new Set(["clothes", "look", "belongings", "marks"]);
const POSTER_AI_MAX = 1600;

// Консервативный фильтр (не гарантия анонимности).
function riskyText(text) {
  const sensitive = /(?:^|[^\p{L}])(?:фио|фамили\p{L}*|отчеств\p{L}*|зовут|имя|имени|имена|атын|аты|ысым\p{L}*|паспорт\p{L}*|инн|пин|ерпп|адрес\p{L}*|дарек\p{L}*|улиц\p{L}*|ул\.|проспект\p{L}*|переул\p{L}*|микрорайон\p{L}*|мкр\.?|квартир\p{L}*|кв\.|дом\p{L}*|көчө\p{L}*|номер\s+телефон\p{L}*|тел\.|диагноз\p{L}*|заболеван\p{L}*|лекарств\p{L}*|инвалид\p{L}*|медицин\p{L}*)(?=$|[^\p{L}])/iu;
  const proper = /\p{Lu}\p{Ll}{1,}(?:[-–]\p{Lu}?\p{Ll}+)?\s+\p{Lu}\p{Ll}{1,}/u;
  const links = /@|https?:\/\/|www\.|\b(?:t\.me|wa\.me)\b|[\p{L}\p{N}-]+\.(?:com|org|net|kg|ru|io|me)\b/iu;
  const phoneOrId = /(?:\p{N}[ .()\-]*){7,}/u;
  return sensitive.test(text) || proper.test(text) || links.test(text) || phoneOrId.test(text);
}

function tokens(text) {
  return text.match(/⟦IZDE_[A-Z]⟧/g) ?? [];
}

function safeText(text) {
  if (typeof text !== "string" || !text.trim() || text.length > POSTER_AI_MAX) return false;
  const marks = tokens(text);
  if (marks.some((mark, i) => mark !== "⟦IZDE_" + String.fromCharCode(65 + i) + "⟧")) return false;
  const description = text.replace(/⟦IZDE_[A-Z]⟧/g, "");
  return /\p{L}/u.test(description) && !/[⟦⟧\p{N}\p{Cf}\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u.test(description) && !riskyText(description);
}

function sameTokens(a, b) {
  return JSON.stringify(tokens(a)) === JSON.stringify(tokens(b));
}

// Не отправляем значения чисел. Подстановки хранятся только в памяти редактора.
function maskPosterText(value) {
  if (/[⟦⟧]/u.test(value) || riskyText(value)) return null;
  const originals = [];
  const masked = value.replace(/\p{N}+(?:[ .,:/()\-]+\p{N}+)*/gu, number => {
    const token = "⟦IZDE_" + String.fromCharCode(65 + originals.length) + "⟧";
    originals.push(number);
    return token;
  });
  if (originals.length > 26 || !safeText(masked)) return null;
  return { masked, originals };
}
function unmaskPosterText(mask, corrected) {
  if (!safeText(corrected) || !sameTokens(mask.masked, corrected)) return null;
  return corrected.replace(/⟦IZDE_([A-Z])⟧/g, (_, letter) => mask.originals[letter.charCodeAt(0) - 65]);
}
function posterAiAllowed() {
  return cfg.aiTextCorrection === true && page === "poster" && isCoord()
    && current && current.status !== "published" && !!sb;
}
function posterAiCurrent(job) {
  return Boolean(job && posterAiAllowed() && posterAiJob === job
    && routeToken === job.route && uid() === job.user && current.id === job.caseId
    && posterDraft === job.draft && posterDraft[job.field] === job.snapshot);
}
function cancelPosterAi() {
  posterAiJob?.controller?.abort();
  posterAiJob = null;
}
function posterAiControls(field) {
  if (!POSTER_AI_FIELDS.has(field) || !posterAiAllowed()) return "";
  const job = posterAiCurrent(posterAiJob) ? posterAiJob : null;
  if (job?.field === field) {
    if (job.phase === "review") {
      return '<div class="ai-preview"><b>Что будет передано Groq:</b><p class="ai-text">' + esc(job.mask.masked)
        + '</p><p class="muted">Числа заменены метками. Проверьте, что здесь нет имён, адресов, здоровья или других персональных сведений. Если они есть — отмените и выделите безопасный фрагмент.</p>'
        + '<div class="ai-actions">' + btn("Отправить безопасный текст", "sendPosterAi()", "small", 'type="button"')
        + btn("Отмена", "dismissPosterAi()", "small outline", 'type="button"') + '</div></div>';
    }
    if (job.phase === "pending") return '<div class="ai-preview" role="status"><p>AI проверяет текст…</p><button type="button" class="btn small outline" onclick="dismissPosterAi()">Отмена</button></div>';
    if (job.corrected === job.source) {
      return '<div class="ai-preview" role="status"><p>AI не предложил изменений.</p><button type="button" class="btn small outline" onclick="dismissPosterAi()">Закрыть</button></div>';
    }
    return '<div class="ai-preview"><b>Предложение AI — проверьте все факты</b>'
      + '<p class="muted">Было:</p><p class="ai-text">' + esc(job.source) + '</p>'
      + '<p class="muted">Стало:</p><p class="ai-text">' + esc(job.corrected) + '</p>'
      + '<div class="ai-actions">' + btn("Применить", "applyPosterAi()", "small", 'type="button"')
      + btn("Оставить исходный", "dismissPosterAi()", "small outline", 'type="button"') + '</div></div>';
  }
  const disabled = busy || !String(posterDraft[field] || "").trim() || !!job;
  return btn(ico("edit") + " Исправить с AI", "requestPosterAi(" + quote(field) + ")", "small outline", 'type="button"' + (disabled ? " disabled" : ""));
}
function syncPosterAiControls() {
  for (const field of POSTER_AI_FIELDS) {
    const el = $("#ai-" + field);
    if (el) el.innerHTML = posterAiControls(field);
  }
}
function dismissPosterAi() {
  cancelPosterAi();
  syncPosterAiControls();
}
function applyPosterAi() {
  const job = posterAiJob;
  if (busy || !posterAiCurrent(job) || job.phase !== "result" || typeof job.corrected !== "string") { dismissPosterAi(); return; }
  const updated = job.snapshot.slice(0, job.start) + job.corrected + job.snapshot.slice(job.end);
  if (updated.length > 1500) { toast("Текст слишком длинный. Сократите его вручную."); dismissPosterAi(); return; }
  posterDraft[job.field] = updated;
  const input = $("#pt-" + job.field);
  if (input) input.value = updated;
  dismissPosterAi();
  clearTimeout(posterTimer);
  drawPoster(current, $("#poster"), posterDraft).catch(e => toast(errText(e)));
  toast("Исправление применено к черновику. Сохраните после проверки.");
}
function requestPosterAi(field) {
  if (!posterAiAllowed() || busy || !POSTER_AI_FIELDS.has(field) || posterAiCurrent(posterAiJob)) return;
  const snapshot = String(posterDraft[field] || "");
  const input = $("#pt-" + field);
  let start = input?.selectionStart ?? 0, end = input?.selectionEnd ?? 0;
  if (start === end) { start = 0; end = snapshot.length; }
  let source = snapshot.slice(start, end);
  const leading = source.match(/^\s*/)[0].length, trailing = source.match(/\s*$/)[0].length;
  start += leading; end -= trailing; source = snapshot.slice(start, end);
  if (!source.trim() || source.length > 1500) { toast("Введите или выделите текст до 1500 символов."); return; }
  const mask = maskPosterText(source);
  if (!mask) { toast("Возможны персональные сведения или неподходящий текст. Выделите только безопасное описание."); return; }
  cancelPosterAi();
  posterAiJob = { field, snapshot, source, start, end, mask, draft: posterDraft, caseId: current.id,
    route: routeToken, user: uid(), phase: "review" };
  // Первое нажатие только открывает локальное превью. Никакого запроса.
  syncPosterAiControls();
}
async function sendPosterAi() {
  const job = posterAiJob;
  if (busy || !posterAiCurrent(job) || job.phase !== "review") return;
  job.phase = "pending";
  job.controller = new AbortController();
  syncPosterAiControls();
  const timeout = setTimeout(() => job.controller.abort(), 45000);
  try {
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session?.access_token) throw new Error("Войдите заново, чтобы использовать AI.");
    if (!posterAiCurrent(job)) return;
    // Передаём только поле и обезличенный фрагмент. Токен идёт в свой Supabase,
    // не в Groq. Не отправляем id заявки, скрытые значения, анкету или фотографии.
    const response = await fetch(cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/hyper-processor", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.supabaseKey, Authorization: "Bearer " + data.session.access_token },
      body: JSON.stringify({ field: job.field, text: job.mask.masked }),
      signal: job.controller.signal, cache: "no-store", credentials: "omit", redirect: "error",
    });
    if (!response.ok) {
      const messages = {
        401: "Сессия истекла. Войдите снова.", 403: "AI недоступен: проверьте роль координатора и адрес сайта.",
        409: "AI изменил защищённые данные или предложил сомнительный текст. Исходник не изменён.",
        422: "Отправка заблокирована проверкой конфиденциальности.",
        429: "Достигнут лимит AI. Исправьте текст вручную или попробуйте позже.",
        502: "AI вернул некорректный ответ.", 503: "AI выключен или сервис недоступен.",
        504: "AI не успел ответить. Попробуйте ещё раз.",
      };
      throw new Error(messages[response.status] || "AI недоступен. Исходный текст не изменён.");
    }
    const result = await response.json();
    if (!posterAiCurrent(job)) return;
    const corrected = unmaskPosterText(job.mask, result.corrected_text);
    if (corrected === null || !corrected.trim() || corrected.length > 1500) {
      throw new Error("Некорректный ответ AI. Исходный текст не изменён.");
    }
    job.corrected = corrected;
    job.phase = "result";
    syncPosterAiControls();
  } catch (e) {
    if (!posterAiCurrent(job)) return;
    dismissPosterAi();
    toast(e.name === "AbortError" ? "AI не успел ответить. Попробуйте ещё раз." : errText(e));
  } finally { clearTimeout(timeout); }
}


// Поля редактора ориентировки: [ключ, подпись, строк]. Пустое поле — абзац не печатается.
const POSTER_EDIT = [
  ["title", "Заголовок", 1], ["name", "Имя и год рождения", 1],
  ["circumstances", "Обстоятельства (красным)", 3], ["health", "Здоровье (красным, жирным)", 2],
  ["clothes", "Был(а) одет(а): вид одежды и цвет", 3], ["look", "Приметы: рост, вес, телосложение", 2],
  ["belongings", "При себе имел(а)", 2], ["marks", "Особые приметы: шрамы, татуировки, золотые зубы", 2],
  ["extra", "Дополнительно", 3],
];

function poster() {
  if (!current) return '<div class="empty">Заявка не найдена</div>';
  const c = current;
  if (posterDraftId !== c.id) { posterDraft = posterData(c); posterDraftId = c.id; }
  const d = posterDraft, published = c.status === "published";
  const photos = (c.photo_paths || []).map((p, i) => {
    const n = d.photos.indexOf(p);
    return '<button type="button" class="pick' + (n >= 0 ? " on" : "") + '" aria-pressed="' + (n >= 0) + '" onclick="togglePosterPhoto(' + i + ')"><img src="' + esc(photoSrc(p)) + '" alt="Фото"><b>' + (n >= 0 ? n + 1 : "") + "</b></button>";
  }).join("");
  const raw = [["Особенности (не публикуются)", c.peculiarities], ["Дополнительные сведения", c.extra_info], ["Уточнение о здоровье", c.health_note]]
    .filter(([, v]) => String(v || "").trim() && !["Нет", "нет"].includes(String(v).trim()));
  return '<button class="link" onclick="go(\'case\',' + quote(c.id) + ')">' + ico("arrow") + ' Назад</button><h1>Ориентировка</h1><p class="sub">' + esc(c.code) + " · " + esc(STATUS[c.status]) + '</p>'
    + '<canvas class="poster sticky" id="poster" width="2126" height="1616" aria-label="Ориентировка"></canvas>'
    + '<p class="muted">Шаблон «Обычный розыск». Водяной знак и запрет на использование в личных целях печатаются всегда. Здоровье, контакты семьи и данные следователя в ориентировку не попадают.</p>'
    + (published ? '<div class="notice"><strong>Ориентировка опубликована</strong>Чтобы изменить текст, снимите её с публикации (статус «На проверке»), исправьте и опубликуйте снова.</div>' : "")
    + '<h2>Фото (до 3, по порядку нажатия)</h2><div class="picks">' + photos + "</div>"
    + '<h2>Текст</h2>'
    + (!published && posterAiAllowed() ? '<p class="muted">AI исправляет только описания. Вы можете выделить безопасный фрагмент. Перед передачей в облако проверьте текст, после ответа — факты.</p>' : "")
    + '<form id="posterForm" oninput="posterInput(event)">' + POSTER_EDIT.map(([k, l, rows]) =>
      '<label class="field" for="pt-' + k + '">' + esc(l) + "</label>" + (rows > 1 ? '<textarea id="pt-' + k + '" name="' + k + '" rows="' + rows + '" maxlength="1500"' + (published ? " disabled" : "") + ">" + esc(d[k]) + "</textarea>" : '<input id="pt-' + k + '" name="' + k + '" maxlength="200" value="' + esc(d[k]) + '"' + (published ? " disabled" : "") + ">") + (!published && POSTER_AI_FIELDS.has(k) && posterAiAllowed() ? '<div class="ai-controls" id="ai-' + k + '">' + posterAiControls(k) + "</div>" : "")).join("") + "</form>"
    + (raw.length ? '<div class="card"><h2 style="margin-top:0">Сведения от заявителя</h2>' + raw.map(([l, v]) => "<p><b>" + esc(l) + ":</b> " + esc(v) + "</p>").join("") + (published || !String(c.extra_info || "").trim() ? "" : '<button class="link inline" onclick="copyExtra()">Скопировать доп. сведения в «Дополнительно»</button>') + "</div>" : "")
    + '<div class="stack">' + (published ? "" : btn("Сохранить текст", "savePosterText()", "outline") + btn("Вернуть текст из анкеты", "resetPosterText()", "outline"))
    + btn(ico("download") + " Скачать PNG", "downloadPoster()", "outline") + (published ? "" : btn("Утвердить и опубликовать", "approvePoster()")) + "</div>";
}

function posterInput(e) {
  if (!posterDraft || !e.target.name) return;
  posterDraft[e.target.name] = e.target.value;
  if (POSTER_AI_FIELDS.has(e.target.name)) {
    if (posterAiJob?.field === e.target.name) cancelPosterAi();
    syncPosterAiControls();
  }
  clearTimeout(posterTimer);
  posterTimer = setTimeout(() => drawPoster(current, $("#poster"), posterDraft).catch(err => toast(errText(err))), 300);
}
function togglePosterPhoto(index) {
  const path = current.photo_paths[Number(index)];
  const list = posterDraft.photos, n = list.indexOf(path);
  if (!path) return;
  if (n >= 0) list.splice(n, 1);
  else if (list.length < 3) list.push(path);
  else { toast("В ориентировке не больше трёх фото"); return; }
  render();
}
function copyExtra() {
  const add = String(current.extra_info || "").trim();
  if (!add) return;
  posterDraft.extra = [posterDraft.extra, add].filter(Boolean).join(" ");
  render();
}
function resetPosterText() {
  cancelPosterAi();
  posterDraft = posterDefaults(current);
  render();
  toast("Текст собран из анкеты заново. Нажмите «Сохранить текст», чтобы сохранить.");
}
async function savePosterText() {
  if (busy || !current) return;
  if (!posterDraft.photos.length) { toast("Выберите хотя бы одно фото"); return; }
  dismissPosterAi();
  await updateCurrent({ poster_text: posterDraft }, "Текст ориентировки сохранён");
}

// --- Ориентировка по шаблону «Обычный розыск» ---------------------------------
// Фон (рамка, водяной знак, QR-код) — poster/template.png: шаблон организации, из
// которого убран текст-заглушка. Поверх рисуются данные заявки на тех же местах.
// Координаты ниже — в пунктах исходного PDF (1417 × 1077), на холсте умножаются на K.
const POSTER = { width: 2126, height: 1616, k: 1.5 };
const POSTER_PHONES = cfg.posterPhones || "+996 555 230 490, +996 755 074 720";
const POSTER_RED = "#ed1c24", POSTER_INK = "#231f20";
const POSTER_MARK = cfg.posterWatermark || "SOB.KG";
const POSTER_RULE = cfg.posterRule || "Запрещено использовать ориентировку в личных целях, изменять в ней данные, публиковать её с предложением вознаграждения и собирать по ней добровольцев.";
const SANS = "PosterArial, Arial, sans-serif", HEAVY = "PosterHeavy, 'Franklin Gothic Heavy', 'Arial Black', sans-serif";
let posterAssets = null;

function loadPosterAssets() {
  if (!posterAssets) {
    const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
    const CYR = "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116";
    const CYR_EXT = "U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F"; // Ң Ө Ү
    const faces = [];
    for (const [family, file, weight] of [["PosterArial", "arimo", "400"], ["PosterArial", "arimo", "700"], ["PosterHeavy", "fira-sans", "900"]]) {
      for (const [subset, range] of [["latin", LATIN], ["cyrillic", CYR], ["cyrillic-ext", CYR_EXT]]) {
        faces.push(new FontFace(family, "url(poster/fonts/" + file + "-" + subset + "-" + weight + "-normal.woff2)", { weight, unicodeRange: range }));
      }
    }
    const background = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Не удалось загрузить шаблон ориентировки."));
      img.src = "poster/template.png";
    });
    posterAssets = Promise.all([background, ...faces.map(f => f.load().then(() => document.fonts.add(f)))]).then(([img]) => img);
    posterAssets.catch(() => { posterAssets = null; }); // при ошибке сети попробуем снова в следующий раз
  }
  return posterAssets;
}

function posterTitle(c) {
  if (age(c) <= 17) return "ПРОПАЛ РЕБЕНОК!";
  if (c.gender === "Женский") return "ПРОПАЛА ЖЕНЩИНА!";
  if (c.gender === "Мужской") return "ПРОПАЛ МУЖЧИНА!";
  return "ПРОПАЛ ЧЕЛОВЕК!";
}

/** Текст ориентировки, собранный из анкеты. Координатор может его поправить. */
function posterDefaults(c) {
  const [y, m, d] = String(c.missing_date).slice(0, 10).split("-");
  const when = d + "." + m + "." + y.slice(2) + (c.missing_time ? " в " + fmtTime(c.missing_time) : "");
  const buildWord = { "Худощавое": "худощавого", "Спортивное": "спортивного", "Среднее": "среднего", "Плотное": "плотного", "Полное": "полного" }[c.build];
  const ownBuild = !buildWord && !["", "Неизвестно"].includes(String(c.build || "").trim()) ? "телосложение: " + String(c.build).trim().toLowerCase() : "";
  const look = [
    /^\d{2,3}$/.test(String(c.height).trim()) ? "рост " + String(c.height).trim() + " см" : "",
    /^\d{2,3}$/.test(String(c.weight).trim()) ? "вес " + String(c.weight).trim() + " кг" : "",
    buildWord ? buildWord + " телосложения" : ownBuild,
  ].filter(Boolean).join(", ");
  const unknown = ["", "Нет", "нет", "Нет сведений", "Неизвестно"];
  const keep = v => unknown.includes(String(v || "").trim()) ? "" : String(v).trim();
  const flags = (c.health_flags || []).map(f => HEALTH_FLAGS[f] || f);
  return {
    title: posterTitle(c),
    name: String(c.full_name).trim().split(/\s+/).slice(0, 2).join(" ") + ", " + c.birth_year + " г.р.",
    circumstances: when + " в последний раз видели по адресу: " + c.place + ". Дальнейшее местонахождение неизвестно по настоящее время.",
    health: flags.length ? flags.join(". ") + "." : "",
    clothes: String(c.clothes || "").trim(),
    look: look ? look + "." : "",
    belongings: keep(c.belongings),
    marks: keep(c.marks),
    extra: "",
    photos: (c.photo_paths || []).slice(0, 1),
  };
}

/** Текст для печати: сохранённая правка координатора поверх собранного из анкеты. */
function posterData(c) {
  const saved = c.poster_text && typeof c.poster_text === "object" ? c.poster_text : {};
  const d = posterDefaults(c);
  for (const k of Object.keys(d)) if (k in saved) d[k] = k === "photos" ? [...(saved.photos || [])].filter(p => (c.photo_paths || []).includes(p)).slice(0, 3) : String(saved[k] ?? "");
  if (!d.photos.length) d.photos = (c.photo_paths || []).slice(0, 1);
  return d;
}

/** Абзацы ориентировки: [жирное начало, текст, цвет, весь абзац жирный]. Пустые пропускаются. */
function posterParagraphs(c, d) {
  const dressed = c.gender === "Мужской" ? "Был одет:" : c.gender === "Женский" ? "Была одета:" : "Был(а) одет(а):";
  const had = c.gender === "Мужской" ? "При себе имел:" : c.gender === "Женский" ? "При себе имела:" : "При себе имел(а):";
  return [
    ["", d.circumstances, POSTER_RED],
    ["", d.health, POSTER_RED, true],
    [dressed, d.clothes, POSTER_INK],
    ["Приметы:", d.look, POSTER_INK],
    [had, d.belongings, POSTER_INK],
    ["Особые приметы:", d.marks, POSTER_INK],
    ["", d.extra, POSTER_INK],
  ].filter(p => String(p[1] || "").trim());
}

/** Учебные рисунки (SVG без размеров) сначала переводим в обычную картинку, иначе обрезка неверна. */
function rasterPhoto(photo, src) {
  if (!String(src).startsWith("data:image/svg")) return photo;
  const canvas = document.createElement("canvas");
  canvas.width = 660; canvas.height = 840; // пропорции учебных рисунков 220 × 280
  canvas.getContext("2d").drawImage(photo, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function drawPoster(c, p, data) {
  const d = data || posterData(c);
  const srcs = d.photos.map(photoSrc).filter(Boolean);
  if (!srcs.length) throw new Error("Не удалось загрузить фото для ориентировки.");
  const photos = srcs.map(src => { const img = new Image(); img.crossOrigin = "anonymous"; img.src = src; return img; });
  const [background] = await Promise.all([
    loadPosterAssets(),
    ...photos.map(img => img.decode().catch(() => { throw new Error("Не удалось открыть фото для ориентировки."); })),
  ]);

  const { width, height, k } = POSTER;
  p.width = width; p.height = height;
  const ctx = p.getContext("2d");
  ctx.drawImage(background, 0, 0, width, height);

  // Фото заполняет белую рамку шаблона; лишнее обрезается по краям (чуть больше снизу:
  // на портретах лицо обычно в верхней части).
  // До трёх фото: одно — на всю рамку; два — рядом; три — большое сверху и два снизу.
  const [bx, by, bw, bh] = [79, 186, 502, 628].map(v => v * k);
  const gap = 6 * k, half = (bw - gap) / 2, top = 410 * k;
  const boxes = photos.length === 1 ? [[bx, by, bw, bh]]
    : photos.length === 2 ? [[bx, by, half, bh], [bx + half + gap, by, half, bh]]
    : [[bx, by, bw, top], [bx, by + top + gap, half, bh - top - gap], [bx + half + gap, by + top + gap, half, bh - top - gap]];
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(bx, by, bw, bh);
  photos.forEach((photo, i) => {
    const [x, y, w, h] = boxes[i];
    const source = rasterPhoto(photo, srcs[i]);
    const scale = Math.max(w / source.width, h / source.height);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 3, sw, sh, x, y, w, h);
  });
  // Водяной знак поверх фото: ориентировку не получится выдать за свою, просто обрезав рамку.
  ctx.save();
  ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
  ctx.translate(bx + bw / 2, by + bh / 2); ctx.rotate(-Math.PI / 6);
  ctx.font = "700 " + (34 * k).toFixed(1) + "px " + SANS; ctx.textAlign = "center";
  ctx.lineWidth = 1.5 * k; ctx.strokeStyle = "rgba(35, 31, 32, 0.28)"; ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  for (let row = -6; row <= 6; row++) {
    const t = (POSTER_MARK + "      ").repeat(4);
    ctx.fillText(t, (row % 2) * 60 * k, row * 95 * k);
    ctx.strokeText(t, (row % 2) * 60 * k, row * 95 * k);
  }
  ctx.restore();

  const font = (family, weight, size) => weight + " " + (size * k).toFixed(1) + "px " + family;
  // Размер, при котором строка влезает в ширину (в пунктах).
  const fit = (text, family, weight, size, maxW, min) => {
    for (; size > min; size -= 1) { ctx.font = font(family, weight, size); if (ctx.measureText(text).width <= maxW * k) break; }
    ctx.font = font(family, weight, size);
    return size;
  };

  // Заголовок с красным градиентом, как в шаблоне.
  const title = d.title || posterTitle(c);
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  fit(title, SANS, "700", 133.8, 1290, 70);
  const grad = ctx.createLinearGradient(60 * k, 0, 1364 * k, 0);
  grad.addColorStop(0, "#8b1214"); grad.addColorStop(0.45, "#d0161d"); grad.addColorStop(1, POSTER_RED);
  ctx.fillStyle = grad;
  ctx.fillText(title, 708.7 * k, 158 * k);

  ctx.textAlign = "left"; ctx.fillStyle = POSTER_INK;
  const place = "КЫРГЫЗСТАН, г. Бишкек";
  fit(place, HEAVY, "900", 47.6, 740, 28);
  ctx.fillText(place, 614 * k, 234 * k);
  const name = d.name;
  fit(name, HEAVY, "900", 82.4, 740, 26);
  ctx.fillText(name, 614 * k, 312 * k);

  // Основной текст: справа от фото, ниже ~y=600 обтекает QR-код. Не влезает — шрифт меньше.
  const paragraphs = posterParagraphs(c, d);
  const layout = size => {
    const lines = [], lh = size * 1.11;
    let y = 380;
    for (const [lead, text, color, strong] of paragraphs) {
      const words = [...(lead ? lead.split(" ").map(w => ({ w, bold: true, lead: true })) : []), ...String(text).split(/\s+/).filter(Boolean).map(w => ({ w, bold: !!strong }))];
      let line = [], lineW = 0;
      const maxW = () => (y > 610 ? 410 : 725) * k;
      for (const word of words) {
        ctx.font = font(SANS, word.bold ? "700" : "400", size);
        const ww = ctx.measureText((line.length ? " " : "") + word.w).width;
        if (line.length && lineW + ww > maxW()) { lines.push({ y, line, color }); y += lh; line = []; lineW = 0; }
        lineW += ctx.measureText((line.length ? " " : "") + word.w).width;
        line.push(word);
      }
      if (line.length) { lines.push({ y, line, color }); y += lh; }
      y += size * 0.85; // промежуток между абзацами
    }
    return { lines, bottom: y - size * 0.85 - lh };
  };
  let size = 26.3, laid = layout(size);
  while (laid.bottom > 905 && size > 17) { size -= 0.8; laid = layout(size); }
  for (const { y, line, color } of laid.lines) {
    let x = 632 * k;
    line.forEach((word, i) => {
      ctx.font = font(SANS, word.bold ? "700" : "400", size);
      ctx.fillStyle = word.lead ? POSTER_INK : color;
      const t = (i ? " " : "") + word.w;
      ctx.fillText(t, x, y * k);
      x += ctx.measureText(t).width;
    });
  }

  // Низ: призыв и телефоны.
  ctx.textAlign = "center"; ctx.fillStyle = POSTER_INK;
  const ask = "Всех, кто владеет информацией о пропавшем человеке просьба сообщить по телефонам:";
  fit(ask, SANS, "700", 26, 1270, 18);
  ctx.fillText(ask, 718 * k, 938 * k);
  ctx.fillStyle = POSTER_RED;
  fit(POSTER_PHONES, SANS, "700", 64, 1270, 40);
  ctx.fillText(POSTER_PHONES, 718 * k, 998 * k);
  // Запрет организации — на каждой ориентировке.
  ctx.fillStyle = POSTER_INK;
  fit(POSTER_RULE, SANS, "700", 14, 1270, 9);
  ctx.fillText(POSTER_RULE, 718 * k, 1026 * k);

  // Учебная ориентировка: крупная надпись поперёк, чтобы её не приняли за настоящую.
  if (DEMO || c.is_demo) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 9);
    ctx.font = font(SANS, "700", 70);
    ctx.fillStyle = "rgba(35, 31, 32, 0.2)";
    ctx.fillText("УЧЕБНАЯ ОРИЕНТИРОВКА", 0, -20 * k);
    ctx.font = font(SANS, "700", 46);
    ctx.fillText("НЕ РАСПРОСТРАНЯТЬ", 0, 50 * k);
    ctx.restore();
  }
}

async function posterBlob(c, canvas) {
  await drawPoster(c, canvas, posterDraftId === c.id ? posterDraft : null);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Не удалось сохранить ориентировку в PNG."));
    }, "image/png");
  });
}

async function downloadPoster() {
  const c = current;
  try {
    const a = document.createElement("a");
    a.download = c.code + ".png";
    a.href = URL.createObjectURL(await posterBlob(c, $("#poster")));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Ориентировка сохранена");
  } catch (e) { toast(errText(e)); }
}

async function approvePoster() {
  const c = current;
  if (busy || !c) return;
  if (c.kind === "quick") {
    toast("Это быстрая заявка: сначала заявитель должен дополнить анкету.");
    return;
  }
  if (!c.verified || !c.consent_publication || !c.erpp_number || !c.investigator_name || !c.investigator_phone || c.photo_paths.length < 2) {
    toast("Сначала отметьте проверку заявления; нужны согласие и 2 фото.");
    return;
  }
  dismissPosterAi();
  setBusy(true, "Публикуем ориентировку…");
  try {
    const blob = await posterBlob(c, $("#poster"));
    const posterPath = c.code + "/" + crypto.randomUUID() + ".png";
    await q(sb.storage.from("posters").upload(posterPath, blob, { contentType: "image/png", cacheControl: "0" }));
    const text = posterDraftId === c.id ? posterDraft : posterData(c);
    const published = await q(sb.from("cases").update({ status: "published", poster_path: posterPath, poster_text: text })
      .eq("id", c.id).eq("updated_at", c.updated_at).neq("status", "published").select("id").maybeSingle());
    if (!published) {
      await q(sb.storage.from("posters").remove([posterPath]));
      toast("Заявку уже изменили. Откройте её заново и проверьте данные.");
    } else {
      toast("Ориентировка опубликована");
    }
    if (page === "poster" && current?.id === c.id) go("case", c.id);
  } catch (e) { toast(errText(e)); }
  finally { setBusy(false); }
}

// ---------------------------------------------------------------------------
// Запуск
// ---------------------------------------------------------------------------

async function init() {
  if (!sb) { route(); return; }
  restoreDraft();
  renderLoading();
  try {
    const { data } = await sb.auth.getSession();
    session = data.session;
    await loadProfile();
  } catch (e) { toast(errText(e)); }
  sb.auth.onAuthStateChange((event, s) => {
    // Без await внутри: так рекомендует supabase-js.
    if (event === "TOKEN_REFRESHED") session = s;
    if (event === "SIGNED_OUT" && session) setTimeout(() => { session = null; profile = null; route(); });
  });
  route();
}
init();

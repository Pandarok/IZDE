"use strict";
// IZDE — интерфейс. Данные, вход и фото хранятся в Supabase (см. supabase/ и README.md).

// ---------------------------------------------------------------------------
// Утилиты
// ---------------------------------------------------------------------------

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = { home: '<path d="m3 10 9-7 9 7v10H4V10"/><path d="M9 20v-7h6v7"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>', list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 15h6"/>', user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>', arrow: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>', shield: '<path d="M12 2 3 6v6c0 5 5 9 9 10 4-1 9-5 9-10V6z"/><path d="m8 12 3 3 5-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', check: '<path d="m5 12 4 4L19 6"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>', db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>', image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>', phone: '<path d="M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/>', edit: '<path d="m15 4 5 5-11 11H4v-5zM12 7l5 5"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>', logout: '<path d="M10 3H4v18h6M10 12h11m-4-4 4 4-4 4"/>' };
const ico = n => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (icons[n] || icons.info) + "</svg>";
const btn = (t, action, cls = "", attrs = "") => '<button class="btn ' + cls + '" onclick="' + action + '" ' + attrs + ">" + t + "</button>";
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
const STATUS = { new: "Новая", in_review: "На проверке", needs_info: "Требуется уточнение", published: "Опубликована", closed: "Поиск завершён", rejected: "Отклонена" };
const healthOptions = ["Нет", "Неизвестно", "Деменция / нарушения памяти", "Особенности развития", "Психическое заболевание", "Другое"];

const steps = [
  { title: "Заявление в милиции", sub: "Данные из зарегистрированного заявления.", fields: [["erpp_number", "Регистрационный номер ЕРПП", "text", "Номер из талона-уведомления"], ["investigator_name", "Ф.И.О. следователя", "text", "Фамилия Имя Отчество"], ["investigator_phone", "Телефон следователя", "tel", "+996 555 000 000"], ["investigator_district", "Район следователя", "select", districts]] },
  { title: "Данные пропавшего", sub: "Введите информацию о человеке.", fields: [["full_name", "Ф.И.О. пропавшего", "text", "Фамилия Имя Отчество"], ["birth_year", "Год рождения", "number", "1980"], ["gender", "Пол", "select", ["Женский", "Мужской", "Не указано"]]] },
  { title: "Обстоятельства исчезновения", sub: "Когда и где человека видели в последний раз?", fields: [["missing_date", "Дата исчезновения", "date"], ["missing_time", "Время исчезновения", "time"], ["place", "Место исчезновения", "text", "Город, улица, ориентир"], ["district", "Район, где видели в последний раз", "select", districts], ["destination", "Куда направлялся человек?", "textarea", "Если неизвестно, укажите это"]] },
  { title: "Внешность и одежда", sub: "Укажите известные приметы.", fields: [["height", "Рост (см)", "text", "165 или неизвестно"], ["weight", "Вес (кг)", "text", "65 или неизвестно"], ["build", "Телосложение", "select", ["Худощавое", "Среднее", "Плотное", "Неизвестно"]], ["marks", "Особые приметы", "textarea", "Шрамы, татуировки или нет сведений"], ["clothes", "Во что был одет(а)", "textarea", "Одежда, обувь, аксессуары"]] },
  { title: "Особенности здоровья", sub: "Видят только вы и координатор. В ориентировку не попадает.", fields: [["health", "Особенности здоровья", "select", healthOptions], ["health_note", "Уточнение", "textarea", "Нет / неизвестно / описание"], ["legal_capacity", "Признан(а) недееспособным(ой)", "select", ["Да", "Нет", "Неизвестно"]], ["disability_group", "Группа инвалидности", "select", ["Нет", "I", "II", "III", "Неизвестно"]]] },
  { title: "Фото и контакты", sub: "Добавьте 2–3 фотографии: портрет и в полный рост.", fields: [["missing_phones", "Номера телефонов пропавшего", "text", "Нет сведений"], ["social_links", "Ссылки на соцсети", "textarea", "Нет сведений"]] },
  { title: "Заявитель и согласие", sub: "Проверьте контактную информацию.", fields: [["applicant_name", "Ф.И.О. заявителя", "text", "Фамилия Имя Отчество"], ["applicant_phone", "Телефон заявителя", "tel", "+996 555 000 000"]] },
];
const allFields = steps.flatMap(s => s.fields);
const publicFields = ["missing_date", "missing_time", "place", "district", "destination", "height", "weight", "build", "marks", "clothes"];

// ---------------------------------------------------------------------------
// Состояние
// ---------------------------------------------------------------------------

let session = null, profile = null;
let page = "home", param = null, routeToken = 0;
let published = [], cases = [], current = null, currentKind = null, currentEvents = [], currentRequests = [], currentMatch = null;
let currentSightings = [], openSightings = []; // сообщения «Я видел(а)» (видят координаторы)
let currentReopen = null, currentSuggestion = null, currentRecovery = null;
let pendingReopens = [], repeatCases = new Set(), caseStats = null;
let statsDemo = false, lastAutomaticAssessment = null;
let step = 0, draft = null, editCopy = null, authMode = "signin", afterLogin = null, busy = false;
let filters = { q: "", cat: "Все", status: "Все", health: "Все", repeat: false, quick: false };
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
  if (p === "applications" || p === "database") {
    const groups = [];
    for (let i = 0; i < cases.length; i += 50) groups.push(cases.slice(i, i + 50).map(c => c.id));
    const repeats = await Promise.all(groups.map(ids => q(sb.rpc("coordinator_repeat_cases", { p_cases: ids }))));
    repeatCases = new Set(repeats.flat());
  }
  if (p === "dashboard") {
    [openSightings, pendingReopens, caseStats] = await Promise.all([
      q(sb.from("sightings").select("id,case_id,created_at").is("handled_at", null).order("created_at", { ascending: false })),
      q(sb.from("case_reopen_requests").select("source_case_id,source:cases!case_reopen_requests_source_case_id_fkey(code)").eq("state", "pending").order("created_at")),
      q(sb.rpc("coordinator_case_statistics", { p_demo: statsDemo })),
    ]);
  }
  if (p === "case" || p === "edit" || p === "poster" || p === "success") await loadCase(param);
  if (p === "edit" && current) editCopy = structuredClone(current);
}

async function loadCase(id) {
  current = null; currentKind = null; currentEvents = []; currentRequests = []; currentMatch = null; currentSightings = [];
  currentReopen = null; currentSuggestion = null; currentRecovery = null;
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
  if (currentKind !== "public") {
    [currentMatch, currentReopen] = await Promise.all([
      q(sb.rpc("case_match", { p_case: id }).maybeSingle()),
      q(sb.from("case_reopen_requests")
        .select("state,target_case_id,target:cases!case_reopen_requests_target_case_id_fkey(code,status,missing_date)")
        .eq("source_case_id", id).maybeSingle()),
    ]);
  }
  if (currentKind === "coordinator") {
    [currentSightings, currentSuggestion, currentRecovery] = await Promise.all([
      q(sb.from("sightings").select("*").eq("case_id", id).order("created_at", { ascending: false })),
      current.status !== "closed" ? q(sb.rpc("case_search_suggestion", { p_case: id }).maybeSingle()) : null,
      current.status === "closed"
        ? q(sb.from("case_recoveries").select("*").eq("case_id", id).eq("missing_date", current.missing_date).maybeSingle())
        : null,
    ]);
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
  const token = ++routeToken;
  const [, p, id] = location.hash.split("/");
  page = p || (isCoord() ? "dashboard" : "home");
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
  return '<header><div class="brand">izde<span>.</span><small>' + (isCoord() ? "КООРДИНАТОР" : "ПОИСК И ПОМОЩЬ") + '</small></div><button class="iconbtn" aria-label="Профиль" onclick="go(\'profile\')">' + ico("user") + "</button></header>" + (DEMO ? '<div class="demo">' + ico("info") + " Учебный прототип · Только вымышленные данные</div>" : "");
}
function nav() {
  const items = isCoord()
    ? [["dashboard", "grid", "Обзор"], ["applications", "list", "Заявки"], ["database", "db", "База"], ["profile", "user", "Профиль"]]
    : [["home", "home", "Главная"], ["catalog", "search", "Поиск"], ["mine", "list", "Заявки"], ["profile", "user", "Профиль"]];
  return '<nav class="nav">' + items.map(([p, i, l]) => '<button class="' + (page === p ? "active" : "") + '" onclick="go(\'' + p + "')\">" + ico(i) + l + "</button>").join("") + "</nav>";
}
const pages = () => ({ home, profile: profilePage, login, rules, form, mine, catalog, dashboard, applications, database, case: detail, edit, poster, success, setup });
function render() {
  const content = (pages()[page] || home)();
  $("#app").innerHTML = header() + '<main class="screen">' + content + "</main>" + nav();
  if (page === "poster" && current) drawPoster(current, $("#poster")).catch(e => toast(errText(e)));
  if (page === "success" && currentMatch && !currentReopen) {
    const key = current.id + "/" + currentMatch.id;
    if (lastAutomaticAssessment !== key) {
      lastAutomaticAssessment = key;
      askAI("duplicate");
    }
  }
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
  const cls = s === "published" || s === "closed" ? "green" : s === "needs_info" || s === "rejected" ? "red" : s === "new" ? "" : "gray";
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
  return '<div class="hero"><div class="overline" style="color:#f2b78b">Бишкек · Помощь близким</div><h1 style="margin-top:10px">Вместе найдём близких</h1><p>Подайте заявку и помогите координаторам быстрее подготовить ориентировку.</p>' + btn(ico("plus") + " Подать заявку", "start()") + '</div><div class="two"><button class="quick" onclick="go(\'catalog\')">' + ico("search") + '<b>Ориентировки</b><small>Активные поиски</small></button><button class="quick" onclick="go(\'mine\')">' + ico("list") + '<b>Мои заявки</b><small>Проверка статуса</small></button></div><div class="section-title"><h2>Активные поиски</h2><button onclick="go(\'catalog\')">Все</button></div>' + (published.length ? published.slice(0, 5).map(caseCard).join("") : '<div class="empty">Сейчас нет опубликованных ориентировок</div>') + '<div class="notice"><strong>' + ico("shield") + " Сначала — заявление в милицию</strong>Без зарегистрированного заявления SOB.KG не принимает обращение на розыск. Экстренный номер милиции — " + esc(HOTLINE) + ".</div>";
}

// --- Вход и профиль ---------------------------------------------------------

function login() {
  const signup = authMode === "signup";
  return '<div class="rolebox"><div class="brand">izde<span>.</span></div><h1>' + (signup ? "Регистрация" : "Вход") + '</h1><p class="muted">' + (afterLogin ? "Чтобы подать заявку и следить за её статусом, войдите в аккаунт." : "Войдите, чтобы подавать заявки и следить за их статусом.") + '</p></div><form id="authForm" onsubmit="doAuth(event)"><label class="field" for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="email" required><label class="field" for="password">Пароль</label><input id="password" name="password" type="password" minlength="6" autocomplete="' + (signup ? "new-password" : "current-password") + '" required>' + (signup ? '<p class="muted">Не меньше 6 символов.</p>' : "") + '<div id="formError" class="error"></div><div class="actions"><button class="btn" type="submit">' + (signup ? "Зарегистрироваться" : "Войти") + '</button></div></form><button class="link" style="margin-top:18px" onclick="authMode=\'' + (signup ? "signin" : "signup") + '\';render()">' + (signup ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться") + "</button>";
}

async function doAuth(e) {
  e.preventDefault();
  if (busy) return;
  const email = $("#email").value.trim(), password = $("#password").value;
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
  session = null; profile = null; cases = []; draft = null; saveDraft();
  go("home");
}

function profilePage() {
  if (!session) return login();
  return '<div class="rolebox"><div class="brand">izde<span>.</span></div><h1>Профиль</h1><p class="muted">' + esc(session.user.email) + "</p>" + (isCoord() ? '<span class="badge green">Координатор</span>' : '<span class="badge gray">Заявитель</span>') + '</div><form onsubmit="saveProfile(event)"><label class="field" for="p-name">Ваше имя</label><input id="p-name" value="' + esc(profile?.full_name) + '" placeholder="Фамилия Имя"><label class="field" for="p-phone">Телефон</label><input id="p-phone" type="tel" value="' + esc(profile?.phone) + '" placeholder="+996 555 000 000"><div class="actions"><button class="btn outline">Сохранить</button></div></form><hr class="divider">' + btn(ico("logout") + " Выйти", "logout()", "outline") + (DEMO ? '<p class="muted" style="margin-top:18px">Это учебный прототип. Не вводите настоящие сведения о людях, номера телефонов или фотографии.</p>' : "");
}

async function saveProfile(e) {
  e.preventDefault();
  try {
    await q(sb.from("profiles").update({ full_name: $("#p-name").value.trim() || null, phone: $("#p-phone").value.trim() || null }).eq("id", uid()));
    await loadProfile();
    toast("Профиль сохранён");
  } catch (err) { toast(errText(err)); }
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
  return '<button class="link" onclick="go(\'home\')">' + ico("arrow") + ' Назад</button><h1 style="margin-top:17px">Перед подачей заявки</h1><div class="notice warning"><strong>' + ico("shield") + " Обязательное условие</strong>Заявление о розыске должно быть зарегистрировано в милиции. Без номера ЕРПП и данных следователя обращение не принимается.</div><h2>Подготовьте</h2><div class=\"card stack\"><div class=\"row\">" + ico("check") + ' Номер регистрации ЕРПП</div><div class="row">' + ico("check") + ' Ф.И.О. и телефон следователя</div><div class="row">' + ico("check") + ' 2–3 фотографии</div></div><h2>Правила SOB.KG</h2><div class="card"><p>Право на публикацию ориентировки остаётся за организацией.</p><p>Запрещено обещать вознаграждение, вносить изменения в ориентировку, накладывать её на сторонние тексты или видео и публиковать без согласования.</p><p>При нарушении условий организация может остановить поиск. После завершения поиска ориентировка снимается с публикации в IZDE.</p></div>' + privacy + '<label class="check"><input type="checkbox" ' + (draft.police_report_confirmed ? "checked" : "") + ' onchange="draft.police_report_confirmed=this.checked;updateRule()">Заявление зарегистрировано в милиции</label><label class="check"><input type="checkbox" ' + (draft.rules_accepted ? "checked" : "") + ' onchange="draft.rules_accepted=this.checked;updateRule()">Я ознакомился(ась) с правилами</label><button id="ruleNext" class="btn" ' + (draft.police_report_confirmed && draft.rules_accepted ? "" : "disabled") + " onclick=\"step=0;saveDraft();go('form')\">Продолжить</button>";
}
function updateRule() { $("#ruleNext").disabled = !(draft.police_report_confirmed && draft.rules_accepted); saveDraft(); }

function field(f, obj) {
  const [k, l, t, h] = f;
  let v = obj[k] ?? "";
  if (t === "time") v = fmtTime(v);
  const attr = 'id="f-' + k + '" name="' + k + '" required';
  const extra = k === "birth_year" ? 'min="1900" max="' + thisYear() + '" step="1"' : t === "date" ? 'max="' + todayISO() + '"' : t === "tel" ? 'pattern="[0-9+\\(\\) \\-]{7,20}" title="Номер телефона, например +996 555 000 000"' : "";
  const input = t === "select"
    ? "<select " + attr + '><option value="">Выберите вариант</option>' + h.map(o => "<option " + (v === o ? "selected" : "") + ">" + esc(o) + "</option>").join("") + "</select>"
    : t === "textarea"
      ? "<textarea " + attr + ' placeholder="' + esc(h) + '">' + esc(v) + "</textarea>"
      : "<input " + attr + ' type="' + t + '" value="' + esc(v) + '" placeholder="' + esc(h || "") + '" ' + extra + ">";
  return '<label class="field" for="f-' + k + '">' + l + " *</label>" + input;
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
  const ex = { erpp_number: "DEMO-0002", investigator_name: "Учебный следователь", investigator_phone: "+996 000 000 000", investigator_district: "Ленинский", full_name: "Учебный случай Д", birth_year: "1952", gender: "Не указано", missing_date: todayISO(), missing_time: "10:30", place: "Учебный адрес, Бишкек", district: "Октябрьский", destination: "Неизвестно", height: "165", weight: "65", build: "Среднее", marks: "Нет сведений", clothes: "Куртка, тёмные брюки, обувь", health: "Нет", health_note: "Нет", legal_capacity: "Неизвестно", disability_group: "Нет", missing_phones: "Нет сведений", social_links: "Нет сведений", applicant_name: "Учебный заявитель", applicant_phone: "+996 000 000 000" };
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
  return '<div class="rolebox"><div style="color:var(--green);font-size:52px">✓</div><h1>Заявка отправлена</h1><p>Номер ' + esc(current?.code || "") + ". Координатор проверит данные и подготовит ориентировку. Статус можно отслеживать в разделе «Заявки».</p></div>" + applicantMatchHTML() + btn("Посмотреть статус", "go('case'," + quote(param) + ")") + '<div class="spacer"></div>' + btn("На главную", "go('home')", "outline");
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
  return "<h1>Добрый день" + name + '!</h1><p class="sub">Панель координатора · в работе: ' + open + '</p><div class="two">' + [["Новые заявки", "new", "list"], ["На проверке", "in_review", "clock"], ["Опубликованные", "published", "search"], ["Завершены", "closed", "check"]].map(([l, s, i]) => '<button class="stat" style="text-align:left" onclick="filters.status=\'' + s + "';go('applications')\">" + ico(i) + "<b>" + cases.filter(c => c.status === s).length + "</b><small>" + l + "</small></button>").join("") + "</div>" + reopenQueueHTML() + sightingsNotice() + statisticsHTML() + '<div class="section-title"><h2>Последние заявки</h2><button onclick="filters.status=\'Все\';go(\'applications\')">Все</button></div>' + (cases.length ? cases.slice(0, 4).map(caseCard).join("") : '<div class="empty">Заявок пока нет</div>');
}
function filterOptions(k, opts, labels = {}) {
  return '<select aria-label="' + k + '" onchange="filters.' + k + '=this.value;refreshList()">' + opts.map(x => '<option value="' + esc(x) + '" ' + (filters[k] === x ? "selected" : "") + ">" + esc(labels[x] || x) + "</option>").join("") + "</select>";
}
function filtered() {
  const qy = filters.q.toLowerCase();
  return cases.filter(c => (!qy || (c.full_name + " " + c.code + " " + c.erpp_number).toLowerCase().includes(qy)) && (filters.cat === "Все" || cat(c) === filters.cat) && (filters.status === "Все" || c.status === filters.status) && (filters.health === "Все" || c.health === filters.health) && (!filters.repeat || repeatCases.has(c.id)) && (!filters.quick || c.kind === "quick"));
}
function listHTML() { const a = filtered(); return '<p class="muted">Найдено: ' + a.length + "</p>" + (a.length ? a.map(caseCard).join("") : '<div class="empty">Ничего не найдено</div>'); }
function refreshList() { $("#results").innerHTML = listHTML(); }
function applications() { return listing("Заявки"); }
function database() { return listing("База поисковых случаев"); }
function listing(title) {
  return "<h1>" + title + '</h1><p class="sub">Поиск и фильтрация заявок</p><div class="filters"><input aria-label="Поиск" placeholder="Поиск по имени, номеру или ЕРПП" value="' + esc(filters.q) + '" oninput="filters.q=this.value;refreshList()"><div class="two"><div><label class="field">Возраст</label>' + filterOptions("cat", ["Все", ...categories]) + '</div><div><label class="field">Статус</label>' + filterOptions("status", ["Все", ...Object.keys(STATUS)], STATUS) + '</div></div><label class="field">Особенности здоровья</label>' + filterOptions("health", ["Все", ...healthOptions]) + '<label class="check"><input type="checkbox" ' + (filters.repeat ? "checked" : "") + ' onchange="filters.repeat=this.checked;refreshList()"> Только повторные случаи</label><label class="check"><input type="checkbox" ' + (filters.quick ? "checked" : "") + ' onchange="filters.quick=this.checked;refreshList()"> Только быстрые заявки (анкета не дополнена)</label><button class="btn outline small" onclick="filters={q:\'\',cat:\'Все\',status:\'Все\',health:\'Все\',repeat:false,quick:false};render()">Сбросить фильтры</button></div><div id="results">' + listHTML() + "</div>";
}

// --- Карточка заявки ----------------------------------------------------------

function summary(c, internal) {
  const fields = internal ? allFields : allFields.filter(f => publicFields.includes(f[0]));
  const show = (k, v) => k === "missing_date" ? fmtDate(v) : k === "missing_time" ? fmtTime(v) : v;
  return '<div class="card"><div class="summary">' + fields.map(f => "<div><dt>" + esc(f[1]) + "</dt><dd>" + esc(show(f[0], c[f[0]]) || "Не указано") + "</dd></div>").join("") + (internal ? "<div><dt>Согласие на публикацию</dt><dd>" + (c.consent_publication ? "Да" : "Нет") + "</dd></div>" : "") + '</div><div class="photo-grid">' + (c.photo_paths || []).map(p => '<div><img src="' + esc(photoSrc(p)) + '" alt="Фото"></div>').join("") + "</div></div>";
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
  return quickNote + '<div class="notice"><strong>Автоматическая проверка</strong>' + (okData ? "Номер ЕРПП и данные следователя заполнены. Требуется ручная проверка." : "Не хватает данных заявления.") + "<br>Фото: " + c.photo_paths.length + " · Согласие: " + (c.consent_publication ? "есть" : "нет") + "<br>Категория: " + cat(c) + "<br>Район: " + esc(c.district || "не указан") + (currentMatch ? '<br>Возможный повторный случай: <button class="link inline" onclick="go(\'case\',' + quote(currentMatch.id) + ')">' + esc(currentMatch.code) + "</button> (" + esc(STATUS[currentMatch.status]) + ", " + fmtDate(currentMatch.missing_date) + ")" : "") + "</div>"
    + (currentMatch ? aiPanel("duplicate") : "") + reopenReviewHTML() + searchAreaHTML(c)
    + (open.length ? '<div class="notice warning"><strong>Запросы заявителя на уточнение</strong>' + open.map(r => "<p>" + esc(r.message) + '<br><small class="muted">' + fmtDateTime(r.created_at) + '</small> <button class="link inline" onclick="resolveRequest(' + r.id + ')">Отметить решённым</button></p>').join("") + "</div>" : "")
    + '<label class="check"><input type="checkbox" ' + (c.verified ? "checked" : "") + ' onchange="verifyCase(this.checked)"> Координатор проверил заявление и данные следователя</label><label class="field" for="caseStatus">Статус заявки</label><select id="caseStatus" onchange="changeStatus(this.value)">' + Object.entries(STATUS).map(([k, l]) => '<option value="' + k + '" ' + (k === c.status ? "selected" : "") + ">" + esc(l) + "</option>").join("") + '</select><div class="actions">' + btn(ico("edit") + " Редактировать", "go('edit'," + quote(c.id) + ")", "outline") + btn("Ориентировка", "go('poster'," + quote(c.id) + ")") + "</div>"
    + sightingsHTML() + "<h2>История статусов</h2>" + eventsHTML() + "<h2>Данные анкеты</h2>" + summary(c, true);
}

// --- Совпадения, возобновление поиска и статистика ----------------------------

const REOPEN_STATUS = {
  pending: "Координатор получил запрос на возобновление поиска.",
  approved: "Координатор возобновил поиск по предыдущей заявке.",
  dismissed: "Координатор отклонил запрос на возобновление поиска.",
};

function caseLink(id, label) {
  return '<button type="button" class="link inline" onclick="go(\'case\',' + quote(id) + ')">' + esc(label) + "</button>";
}

function applicantMatchHTML() {
  if (currentReopen) {
    return '<div class="notice"><strong>Запрос на возобновление</strong>' + REOPEN_STATUS[currentReopen.state]
      + "<br>" + caseLink(currentReopen.target_case_id, currentReopen.target?.code || "Предыдущая заявка") + "</div>";
  }
  if (!currentMatch) return "";
  return '<div class="notice warning"><strong>Возможное совпадение</strong>'
    + caseLink(currentMatch.id, currentMatch.code) + " · " + esc(STATUS[currentMatch.status]) + " · " + fmtDate(currentMatch.missing_date)
    + (currentMatch.can_reopen
      ? '<p>Если это тот же человек и он снова пропал, попросите координатора возобновить поиск.</p>'
        + btn("Запросить возобновление", "requestReopen()", "outline")
      : "") + aiPanel("duplicate") + "</div>";
}

function reopenQueueHTML() {
  if (!pendingReopens.length) return "";
  return '<div class="notice warning"><strong>Запросы на возобновление поиска · ' + pendingReopens.length + "</strong>"
    + pendingReopens.map(r => caseLink(r.source_case_id, r.source?.code || "Открыть заявку")).join("<br>") + "</div>";
}

function reopenReviewHTML() {
  if (!currentReopen) return "";
  const target = currentReopen.target;
  const link = caseLink(currentReopen.target_case_id, target?.code || "Предыдущая заявка");
  const targetDetails = target ? " · " + esc(STATUS[target.status]) + " · " + fmtDate(target.missing_date) : "";
  return '<div class="notice warning"><strong>Запрос на возобновление поиска</strong>' + link + targetDetails
    + (currentReopen.state === "pending"
      ? '<p>Сверьте личность и обстоятельства в обеих заявках. После одобрения предыдущая заявка вернётся на проверку с данными о новом исчезновении. Перед публикацией обновите сведения и проверьте согласие.</p><div class="actions">'
        + btn("Возобновить поиск", "reviewReopen(true)") + btn("Отклонить запрос", "reviewReopen(false)", "outline") + "</div>"
      : "<p>" + REOPEN_STATUS[currentReopen.state] + "</p>") + "</div>";
}

async function requestReopen() {
  if (busy || !currentMatch?.can_reopen) return;
  await runCaseAction("request_case_reopen", { p_case: current.id, p_target: currentMatch.id }, "Запрос отправлен координатору");
}

async function reviewReopen(approve) {
  if (busy || currentReopen?.state !== "pending") return;
  if (approve && !window.confirm("Вернуть предыдущую заявку на проверку с данными о новом исчезновении?")) return;
  await runCaseAction("review_case_reopen", { p_case: current.id, p_approve: approve },
    approve ? "Предыдущая заявка возвращена на проверку" : "Запрос отклонён");
}

function statisticsHTML() {
  if (!caseStats) return "";
  const s = caseStats;
  const median = s.median_days == null ? "—" : new Intl.NumberFormat("ru").format(s.median_days);
  const statsList = rows => '<dl class="case-stats">' + rows.map(([label, count]) =>
    "<div><dt>" + esc(label) + "</dt><dd>" + esc(count) + "</dd></div>").join("") + "</dl>";
  return '<h2>Статистика заявок</h2><div class="card">'
    + '<label class="field" for="statsData">Данные для статистики</label><select id="statsData" onchange="changeStatsScope(this.value)">'
    + '<option value="regular"' + (statsDemo ? "" : " selected") + '>Обычные заявки</option>'
    + '<option value="demo"' + (statsDemo ? " selected" : "") + '>Учебные заявки</option></select>'
    + statsList([["Всего заявок", s.total], ...Object.entries(STATUS).map(([key, label]) => [label, s.statuses[key] ?? 0]),
      ["Подтверждённые обнаружения", s.recoveries], ["Медиана до обнаружения, дней", median]])
    + "<h3>Заявки за последние 6 месяцев</h3>"
    + statsList(s.months.map(r => [r.month, r.total]))
    + "<h3>Районы последнего появления</h3>"
    + (s.districts.length ? statsList(s.districts.map(r => [r.district || "Район не указан", r.total])) : '<p class="muted">Заявок пока нет</p>')
    + (s.total ? aiPanel("statistics") : "") + "</div>";
}

async function changeStatsScope(value) {
  if (busy) return;
  setBusy(true);
  const demo = value === "demo";
  try {
    const stats = await q(sb.rpc("coordinator_case_statistics", { p_demo: demo }));
    if (page === "dashboard") {
      caseStats = stats;
      statsDemo = demo;
    }
  } catch (e) { toast(errText(e)); }
  finally { setBusy(false); render(); }
}

function searchAreaHTML(c) {
  if (c.status === "closed") return recoveryFormHTML(c);
  if (!["new", "in_review", "needs_info", "published"].includes(c.status) || !currentSuggestion) return "";
  const { sample_size, radius_km, landmarks } = currentSuggestion;
  const headline = '<div class="notice"><strong>Рекомендуемая зона поиска</strong>';
  if (!c.district || c.district === "Другой / неизвестно") return headline + "Укажите район последнего появления, чтобы сравнить случаи.</div>";
  if (radius_km == null) return headline + "Недостаточно подтверждённых обнаружений для оценки. Подходящих случаев: " + esc(sample_size) + " из 5 необходимых.</div>";
  return headline + "В 80% похожих случаев людей находили в пределах примерно " + esc(radius_km)
    + " км по прямой от места последнего появления."
    + (landmarks?.length ? "<br>Частые ориентиры: " + landmarks.map(esc).join(", ") + "." : "")
    + "<br>Основано на " + esc(sample_size) + " случаях в том же районе с разницей в возрасте до 10 лет. Сверьте оценку с актуальными сведениями."
    + aiPanel("search") + "</div>";
}

const AI_TITLES = {
  duplicate: "Оценить совпадение с AI",
  statistics: "Получить сводку AI",
  search: "Получить историческую сводку",
};

const AI_MATCH = {
  strong_match: "Признаки хорошо совпадают. Личность нужно подтвердить вручную.",
  possible_match: "Совпадение возможно. Сверьте данные обеих заявок.",
  weak_match: "Признаки совпадают слабо. Сверьте данные обеих заявок.",
};

async function requestAI(path, body) {
  if (!cfg.aiApiUrl) throw new Error("FastAPI URL not configured");
  const auth = await q(sb.auth.getSession());
  if (!auth.session) throw new Error("Sign in required");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(cfg.aiApiUrl.replace(/\/+$/, "") + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + auth.session.access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw Object.assign(new Error("AI unavailable"), { status: response.status });
    return await response.json();
  } finally { clearTimeout(timeout); }
}

function aiButton(kind, loading = false) {
  return btn(loading ? "AI анализирует…" : AI_TITLES[kind],
    "askAI(" + quote(kind) + ")", "outline", loading ? "disabled" : "");
}

function aiPanel(kind) {
  return '<div class="gemini-panel" id="gemini-' + kind + '" aria-live="polite">' + aiButton(kind) + "</div>";
}

async function askAI(kind) {
  const panel = $(`#gemini-${kind}`);
  if (!panel || panel.dataset.loading) return;
  const body = kind === "statistics" ? { kind, demo: statsDemo }
    : kind === "search" ? { kind, caseId: current.id }
    : { kind, caseId: current.id, targetId: currentMatch?.id };
  panel.dataset.loading = "true";
  panel.innerHTML = aiButton(kind, true);
  try {
    const result = await requestAI("/ai/analyze", body);
    const text = kind === "statistics" ? result.summary
      : kind === "duplicate" ? AI_MATCH[result.assessment]
      : "В исторической выборке " + result.sample_size + " случаев; 80-й процентиль расстояния — "
        + result.radius_km + " км. Это не прогноз местоположения и не граница поиска.";
    if (!text) throw new Error("Empty AI result");
    panel.innerHTML = '<p><strong>AI</strong> ' + esc(text) + '</p>';
  } catch (error) {
    const text = error?.status === 429
      ? "Достигнут лимит AI-запросов. Повторите позже."
      : "FastAPI сейчас недоступен. Данные и обычная проверка доступны.";
    panel.innerHTML = '<p class="muted">' + text + '</p>' + aiButton(kind);
  } finally {
    delete panel.dataset.loading;
  }
}

function recoveryFormHTML(c) {
  const r = currentRecovery || {};
  const coordinate = (key, label, limit) =>
    '<div><label class="field" for="recovery-' + key + '">' + label + '</label><input required type="number" step="any" min="-' + limit
    + '" max="' + limit + '" name="' + key + '" id="recovery-' + key + '" value="' + esc(r[key]) + '"></div>';
  return '<details class="card"><summary><strong>' + (currentRecovery ? "Подтверждённое обнаружение" : "Записать подтверждённое обнаружение")
    + '</strong></summary><form onsubmit="saveRecovery(event)"><p>Скопируйте координаты с карты в десятичных градусах. Укажите общественный ориентир, например парк или остановку.</p>'
    + '<label class="field" for="recovery-date">Дата обнаружения</label><input required id="recovery-date" name="found_date" type="date" min="'
    + esc(c.missing_date) + '" max="' + todayISO() + '" value="' + esc(r.found_date) + '">'
    + '<div class="two">' + coordinate("last_seen_lat", "Последнее появление · широта", 90)
    + coordinate("last_seen_lon", "Последнее появление · долгота", 180) + "</div>"
    + '<div class="two">' + coordinate("found_lat", "Обнаружение · широта", 90)
    + coordinate("found_lon", "Обнаружение · долгота", 180) + "</div>"
    + '<label class="field" for="recovery-landmark">Общественный ориентир у места обнаружения</label>'
    + '<input required id="recovery-landmark" name="landmark" maxlength="120" value="' + esc(r.landmark)
    + '"><div class="actions"><button class="btn" type="submit">Сохранить обнаружение</button></div></form></details>';
}

async function saveRecovery(event) {
  event.preventDefault();
  if (busy || current?.status !== "closed") return;
  const data = new FormData(event.currentTarget);
  await runCaseAction("record_case_recovery", {
    p_case: current.id, p_missing_date: current.missing_date, p_found_date: data.get("found_date"),
    p_last_lat: Number(data.get("last_seen_lat")), p_last_lon: Number(data.get("last_seen_lon")),
    p_found_lat: Number(data.get("found_lat")), p_found_lon: Number(data.get("found_lon")),
    p_landmark: data.get("landmark").trim(),
  }, "Обнаружение сохранено");
}

async function runCaseAction(rpc, args, successText) {
  const id = current.id;
  setBusy(true);
  try {
    await q(sb.rpc(rpc, args));
    toast(successText);
    if (current?.id === id) await loadCase(id);
  } catch (e) { toast(errText(e)); }
  finally { setBusy(false); render(); }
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
    + '<div class="gemini-panel" id="sighting-ai-' + Number(sgt.id) + '" aria-live="polite">'
    + btn("Сравнить описание с другими заявками", "matchSighting(" + Number(sgt.id) + ")", "outline") + "</div>"
    + '<p>Телефон: <a href="tel:' + esc(sgt.contact_phone.replace(/[^0-9+]/g, "")) + '">' + esc(sgt.contact_phone) + "</a></p>"
    + '<p class="muted">Получено ' + fmtDateTime(sgt.created_at) + " · " + (sgt.handled_at ? "обработано " + fmtDateTime(sgt.handled_at) : '<button class="link inline" onclick="handleSighting(' + Number(sgt.id) + ')">Отметить обработанным</button>') + "</p></div>").join("");
}
async function matchSighting(id) {
  const panel = $("#sighting-ai-" + Number(id));
  if (!panel || panel.dataset.loading) return;
  panel.dataset.loading = "true";
  panel.textContent = "AI сравнивает описание…";
  try {
    const result = await requestAI("/ai/match-sighting", { sighting_id: Number(id) });
    panel.innerHTML = '<p>Возможные совпадения по описанию, не подтверждение личности. Проверьте вручную.</p>'
      + (result.matches.length ? result.matches.map(m => '<p><button class="link inline" onclick="go(\'case\',' + quote(m.id) + ')">'
        + esc(m.code) + "</button> · " + Math.round(m.score * 100) + "% сходства</p>").join("")
        : "<p>Достаточно похожих описаний не найдено.</p>");
  } catch {
    panel.innerHTML = '<p class="muted">AI сейчас недоступен.</p>'
      + btn("Повторить проверку", "matchSighting(" + Number(id) + ")", "outline");
  } finally { delete panel.dataset.loading; }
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
  return applicantMatchHTML() + timeline(c) + "<h2>Запрос на уточнение</h2><form onsubmit=\"requestClarify(event)\"><label class=\"field\" for=\"clarification\">Что нужно исправить или добавить?</label><textarea id=\"clarification\" maxlength=\"2000\" required></textarea><div class=\"actions\"><button class=\"btn outline\">Отправить координатору</button></div></form>" + (currentRequests.length ? '<div class="card">' + currentRequests.map(r => "<p>" + esc(r.message) + '<br><small class="muted">' + fmtDateTime(r.created_at) + " · " + (r.resolved_at ? "решено" : "ожидает ответа") + "</small></p>").join("") + "</div>" : "") + "<h2>Ваши данные</h2>" + summary(c, true);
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

function poster() {
  if (!current) return '<div class="empty">Заявка не найдена</div>';
  return '<button class="link" onclick="go(\'case\',' + quote(current.id) + ')">' + ico("arrow") + ' Назад</button><h1>Ориентировка</h1><p class="sub">Предпросмотр · ' + esc(STATUS[current.status]) + '</p><canvas class="poster" id="poster" width="900" height="1125" aria-label="Ориентировка"></canvas><p class="muted">В ориентировку не попадают здоровье, контакты семьи и данные следователя.</p><div class="stack">' + btn(ico("download") + " Скачать PNG", "downloadPoster()", "outline") + (current.status === "published" ? "" : btn("Утвердить и опубликовать", "approvePoster()")) + "</div>";
}

async function drawPoster(c, p) {
  const src = photoSrc(c.photo_paths?.[0]);
  if (!src) throw new Error("Не удалось загрузить фото для ориентировки.");
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw new Error("Не удалось открыть фото для ориентировки.");
  }
  const demo = DEMO || c.is_demo;
  const ctx = p.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 900, 1125);
  ctx.fillStyle = "#a9302d"; ctx.fillRect(0, 0, 900, 140);
  ctx.fillStyle = "#fff"; ctx.textAlign = "center";
  ctx.font = "bold 64px Arial"; ctx.fillText("ВНИМАНИЕ! РОЗЫСК", 450, demo ? 87 : 95);
  if (demo) { ctx.font = "bold 24px Arial"; ctx.fillText("УЧЕБНАЯ ОРИЕНТИРОВКА · НЕ РАСПРОСТРАНЯТЬ", 450, 121); }
  const scale = Math.min(340 / img.width, 465 / img.height);
  ctx.drawImage(img, 30 + (340 - img.width * scale) / 2, 165, img.width * scale, img.height * scale);
  ctx.textAlign = "left"; ctx.fillStyle = "#263440";
  let y = 200;
  function wrap(text, x, w, size, bold = false, max = 5) {
    ctx.font = (bold ? "bold " : "") + size + "px Arial";
    const words = String(text).split(/\s+/);
    let line = "", lines = [];
    for (const word of words) { if (ctx.measureText(line + " " + word).width > w && line) { lines.push(line); line = word; } else line += (line ? " " : "") + word; }
    if (line) lines.push(line);
    if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = lines[max - 1].slice(0, -2) + "…"; }
    for (const l of lines) { ctx.fillText(l, x, y); y += size * 1.25; }
  }
  wrap(c.full_name, 395, 470, 42, true, 3);
  wrap(c.birth_year + " г. р. · " + ageText(c), 395, 470, 32, true, 1);
  y += 15;
  wrap("Пропал(а) " + fmtDate(c.missing_date) + (c.missing_time ? " около " + fmtTime(c.missing_time) : ""), 395, 470, 28, false, 2);
  wrap(c.place, 395, 470, 27, false, 4);
  y += 18;
  wrap("Приметы: рост " + c.height + " см, телосложение " + String(c.build).toLowerCase() + ". " + c.marks, 395, 470, 26, false, 5);
  y = Math.max(680, y + 30);
  wrap("Одежда: " + c.clothes, 35, 830, 30, true, 4);
  y += 12;
  wrap("Куда направлялся(ась): " + c.destination, 35, 830, 28, false, 3);
  ctx.textAlign = "center"; ctx.fillStyle = "#a9302d";
  ctx.font = "bold 44px Arial"; ctx.fillText("Видели этого человека?", 450, 920);
  ctx.font = "bold 54px Arial"; ctx.fillText("Звоните " + HOTLINE, 450, 980);
  if (demo) { ctx.save(); ctx.translate(450, 520); ctx.rotate(-Math.PI / 7); ctx.font = "bold 115px Arial"; ctx.fillStyle = "rgba(38,52,64,.23)"; ctx.fillText("SOB.KG · ДЕМО", 0, 0); ctx.restore(); }
  ctx.fillStyle = "#a9302d"; ctx.fillRect(0, 1010, 900, 115);
  ctx.fillStyle = "#fff"; ctx.font = "bold 32px Arial";
  ctx.fillText(demo ? "НЕ ЯВЛЯЕТСЯ РЕАЛЬНЫМ РОЗЫСКОМ" : c.code, 450, 1062);
  ctx.font = "25px Arial"; ctx.fillText("IZDE · HACK BISHKEK", 450, 1100);
}

async function posterBlob(c, canvas) {
  await drawPoster(c, canvas);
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
  setBusy(true, "Публикуем ориентировку…");
  try {
    const blob = await posterBlob(c, $("#poster"));
    const posterPath = c.code + "/" + crypto.randomUUID() + ".png";
    await q(sb.storage.from("posters").upload(posterPath, blob, { contentType: "image/png", cacheControl: "0" }));
    const published = await q(sb.from("cases").update({ status: "published", poster_path: posterPath })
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

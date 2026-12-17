import {test} from "node:test";
import assert from "node:assert/strict";
import {createHandler, safeText} from "../../supabase/functions/hyper-processor/index.ts";

const origin = "https://demo.example";
const uid = "11111111-1111-4111-8111-111111111111";
const jwt = "header.payload.signature";
const GOOD = {field: "clothes", text: "чорная куртка размер ⟦IZDE_A⟧"};
function app(overrides = {}) {
  const calls = [];
  const options = {
    role: "coordinator", sessionValid: true, anonymous: false, enabled: true,
    corrected: "Чёрная куртка, размер ⟦IZDE_A⟧.", modelStatus: 200, finish: "stop",
    ...overrides,
  };
  const values = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({default: "sb_publishable_mock"}),
    GROQ_API_KEY: "groq-test-secret",
    AI_ALLOWED_ORIGINS: origin,
    AI_CORRECTION_ENABLED: options.enabled ? "true" : "false",
  };
  async function mocked(url, init) {
    calls.push({url: String(url), init});
    if (String(url).includes("/auth/v1/user")) {
      assert.equal(init.headers.apikey, "sb_publishable_mock");
      assert.equal(init.headers.Authorization, "Bearer " + jwt);
      return options.sessionValid ? Response.json({id: uid, is_anonymous: options.anonymous}) : new Response(null, {status: 401});
    }
    if (String(url).includes("/rest/v1/profiles")) {
      assert.equal(new URL(url).searchParams.get("id"), "eq." + uid);
      assert.equal(init.headers.Authorization, "Bearer " + jwt);
      return Response.json([{role: options.role}]);
    }
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(init.headers.Authorization, "Bearer groq-test-secret");
    assert.equal(init.headers.apikey, undefined);
    if (options.modelStatus !== 200) return new Response(null, {status: options.modelStatus});
    return Response.json({choices: [{finish_reason: options.finish,
      message: {content: options.raw ?? JSON.stringify({corrected_text: options.corrected})}}]});
  }
  const handle = createHandler(k => values[k], mocked);
  const request = (body = GOOD, headers = {}, method = "POST") => handle(new Request("https://edge.test", {
    method,
    headers: {Authorization: "Bearer " + jwt, Origin: origin, "Content-Type": "application/json", ...headers},
    ...(method === "POST" ? {body: JSON.stringify(body)} : {}),
  }));
  return {request, calls, handle, groqCalls: () => calls.filter(c => c.url.includes("api.groq.com"))};
}

test("only selected masked description sent and reply returned", async () => {
  const a = app();
  const r = await a.request();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), {corrected_text: "Чёрная куртка, размер ⟦IZDE_A⟧."});
  const call = a.groqCalls()[0];
  const body = JSON.parse(call.init.body);
  assert.deepEqual(JSON.parse(body.messages[1].content), GOOD);
  assert.equal(body.model, "qwen/qwen3.8-27b");
  assert.equal(body.reasoning_effort, "none");
  assert(!call.init.body.includes(jwt));
  assert(!call.init.body.includes(uid));
  assert(!call.init.body.includes("sb_publishable"));
});

test("missing auth and public key masquerading as token are rejected", async () => {
  const a = app();
  for (const Authorization of ["", "Bearer sb_publishable_mock"]) assert.equal((await a.request(GOOD, {Authorization})).status, 401);
  assert.equal(a.calls.length, 0);
});
test("invalid session is denied before AI", async () => {
  const a = app({sessionValid: false});
  assert.equal((await a.request()).status, 401);
  assert.equal(a.groqCalls().length, 0);
});
test("applicant and anonymous sessions cannot use AI", async () => {
  for (const opts of [{role: "applicant"}, {anonymous:true}]) {
    const a = app(opts);
    assert.equal((await a.request()).status, 403);
    assert.equal(a.groqCalls().length, 0);
  }
});
test("disabled setting prevents any upstream request", async () => {
  const a = app({enabled: false});
  assert.equal((await a.request()).status, 503);
  assert.equal(a.calls.length, 0);
});
test("field whitelist excludes names, address, health, circumstances and extra info", async () => {
  const a = app();
  for (const field of ["name","title","health","circumstances","extra","applicant_phone","missing_date","photos"]) {
    assert.equal((await a.request({field, text: "текст"})).status, 422);
  }
  assert.equal(a.groqCalls().length, 0);
});
test("raw digits, suspicious private text, malformed tokens and extra payload denied", async () => {
  const a = app();
  const inputs = [
    "рост 170 см", "написано Иван Иванов", "ул. Примерная", "mail@example.org",
    "диагноз неизвестен", "текст ⟦IZDE_B⟧", "текст ⟦IZDE_A⟧ ⟦IZDE_A⟧",
    "текст ⟦unknown⟧", "", "а".repeat(1601), "текст １２３", "пример\u200Bы",
  ];
  for (const text of inputs) assert.equal((await a.request({field:"clothes",text})).status, 422, text);
  assert.equal((await a.request({...GOOD,case_id:"private"})).status, 422);
  assert.equal(a.groqCalls().length, 0);
});
test("oversized request blocked", async () => {
  const a = app();
  assert.equal((await a.request({field:"clothes",text:"x".repeat(13000)})).status,400);
  assert.equal(a.groqCalls().length,0);
});
test("numeric invention, modified or missing markers, PII in result fail closed", async () => {
  for (const corrected of ["Куртка, размер 42", "Куртка", "Куртка ⟦IZDE_B⟧", "Куртка ⟦IZDE_A⟧, Иван Иванов"]) {
    const a = app({corrected});
    assert.equal((await a.request()).status,409);
  }
});
test("malformed and truncated provider response rejected", async () => {
  for (const options of [{raw:"not JSON"},{finish:"length"}]) assert.equal((await app(options).request()).status,502);
});
test("provider rate limit and error return without retries", async () => {
  for (const [modelStatus, expected] of [[429,429],[503,503]]) {
    const a = app({modelStatus});
    assert.equal((await a.request()).status,expected);
    assert.equal(a.groqCalls().length,1);
  }
});
test("only allowed website origins can send browser requests", async () => {
  const a = app();
  const ok = await a.request(GOOD,{}, "OPTIONS");
  assert.equal(ok.status,204);
  assert.equal(ok.headers.get("access-control-allow-origin"),origin);
  const bad = await a.request(GOOD,{Origin:"https://untrusted.test"}, "OPTIONS");
  assert.equal(bad.status,403);
  assert.equal(bad.headers.get("access-control-allow-origin"),null);
  assert.equal(a.calls.length,0);
});
test("typical safe text, including Kyrgyz letters, accepted", () => {
  assert(safeText("кара куртка, көк шым"));
  assert(safeText("рост ⟦IZDE_A⟧ см"));
  assert(!safeText("имя Иван"));
});

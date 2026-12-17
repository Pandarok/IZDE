const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../../web/app.js"), "utf8").replace(/\binit\(\);\s*$/, "");

function editor() {
  const calls = [], notices = [], nodes = new Map();
  const config = {aiTextCorrection: true, supabaseUrl: "https://example.supabase.co", supabaseKey: "sb_publishable_test"};
  const context = vm.createContext({
    window: {IZDE_CONFIG: config, addEventListener() {}, supabase: {createClient() {return {
      auth: {getSession: async () => ({data: {session: {access_token: "test-session"}}})},
    }}}},
    document: {querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {innerHTML: "", value: "", selectionStart: 0, selectionEnd: 0});
      return nodes.get(selector);
    }},
    URL, AbortController, clearTimeout, setTimeout, console,
    fetch: async (url, options) => {
      calls.push({url, options});
      return {ok: true, json: async () => ({corrected_text: "Чёрная куртка, размер ⟦IZDE_A⟧."})};
    },
  });
  const run = code => vm.runInContext(code, context);
  run(source);
  context.notices = notices;
  run(`toast = text => notices.push(text); drawPoster = async () => {};
    page = "poster"; profile = {role: "coordinator"}; session = {user: {id: "u"}};
    current = {id: "a", status: "in_review"};
    posterDraftId = "a"; posterDraft = {clothes: "чорная куртка размер 42", health: "private"};`);
  return {run, context, calls, nodes, notices, config};
}

test("first click is local preview; no data sent until explicit confirmation", async () => {
  const e = editor();
  e.run('requestPosterAi("clothes")');
  assert.equal(e.calls.length, 0);
  assert.match(e.nodes.get("#ai-clothes").innerHTML, /⟦IZDE_A⟧/);
  assert.doesNotMatch(e.nodes.get("#ai-clothes").innerHTML, /42/);
  await e.run("sendPosterAi()");
  assert.equal(e.calls.length,1);
  assert.equal(e.calls[0].url,"https://example.supabase.co/functions/v1/hyper-processor");
  assert.equal(e.calls[0].options.headers.Authorization,"Bearer test-session");
  assert.deepEqual(JSON.parse(e.calls[0].options.body),{field:"clothes",text:"чорная куртка размер ⟦IZDE_A⟧"});
  assert.equal(e.run("posterDraft.clothes"),"чорная куртка размер 42");
  assert.match(e.nodes.get("#ai-clothes").innerHTML,/Чёрная куртка, размер 42/);
  e.run("applyPosterAi()");
  assert.equal(e.run("posterDraft.clothes"),"Чёрная куртка, размер 42.");
});

test("only selected safe fragment replaced; private remainder stays on device", async () => {
  const e = editor();
  e.run('posterDraft.clothes = "чорная куртка. Иван Иванов"');
  const input=e.run('$("#pt-clothes")');
  input.selectionStart=0;input.selectionEnd="чорная куртка".length;
  e.context.fetch=async (url, options)=>{
    e.calls.push({url,options});
    return {ok:true,json:async()=>({corrected_text:"Чёрная куртка"})};
  };
  e.run('requestPosterAi("clothes")');
  await e.run("sendPosterAi()");
  assert.deepEqual(JSON.parse(e.calls[0].options.body),{field:"clothes",text:"чорная куртка"});
  e.run("applyPosterAi()");
  assert.equal(e.run("posterDraft.clothes"),"Чёрная куртка. Иван Иванов");
});

test("suspicious field text blocked before network", async () => {
  const e=editor();
  for(const text of ["Иван Иванов", "улица Примерная", "тел. +996 555 000 000", "mail@example.com", "диагноз неизвестен"]){
    e.context.text=text;
    e.run('posterDraft.clothes = text; requestPosterAi("clothes")');
    await e.run("sendPosterAi()");
    assert.equal(e.run("posterAiJob"),null);
  }
  assert.equal(e.calls.length,0);
});

test("protected fields, disabled feature, non-coordinator and published poster are blocked", async () => {
  const e=editor();
  for(const field of ["health","name","title","circumstances","extra"]) {
    e.context.field=field;
    e.run("requestPosterAi(field)");
  }
  e.run('profile.role="applicant"; requestPosterAi("clothes")');
  e.run('profile.role="coordinator"; current.status="published"; requestPosterAi("clothes")');
  e.run('current.status="in_review"');
  e.config.aiTextCorrection=false;
  e.run('requestPosterAi("clothes")');
  await e.run("sendPosterAi()");
  assert.equal(e.run("posterAiJob"),null);
  assert.equal(e.calls.length,0);
});

test("cancel before send preserves text", async () => {
  const e=editor();
  e.run('requestPosterAi("clothes"); dismissPosterAi()');
  await e.run("sendPosterAi()");
  e.run("applyPosterAi()");
  assert.equal(e.calls.length,0);
  assert.equal(e.run("posterDraft.clothes"),"чорная куртка размер 42");
});

test("changed or removed placeholder prevents applying response", async () => {
  const e=editor();
  e.context.fetch=async()=>({ok:true,json:async()=>({corrected_text:"Чёрная куртка, размер 43."})});
  e.run('requestPosterAi("clothes")');
  await e.run("sendPosterAi()");
  assert.equal(e.run("posterAiJob"),null);
  assert.equal(e.run("posterDraft.clothes"),"чорная куртка размер 42");
});

test("editing during preview cancels request", async () => {
  const e=editor();
  e.run('requestPosterAi("clothes"); posterInput({target:{name:"clothes",value:"синяя куртка"}})');
  await e.run("sendPosterAi()");
  assert.equal(e.calls.length,0);
  assert.equal(e.run("posterDraft.clothes"),"синяя куртка");
});

test("stale response from another case cannot overwrite new draft", async () => {
  const e=editor();
  let finish;
  e.context.fetch=()=>new Promise(resolve=>{finish=resolve;});
  e.run('requestPosterAi("clothes")');
  const pending=e.run("sendPosterAi()");
  await new Promise(resolve=>setImmediate(resolve));
  e.run('routeToken++; current.id="b"; posterDraft={clothes:"другая заявка"}; cancelPosterAi()');
  finish({ok:true,json:async()=>({corrected_text:"Чёрная куртка, размер ⟦IZDE_A⟧."})});
  await pending;
  e.run("applyPosterAi()");
  assert.equal(e.run("posterDraft.clothes"),"другая заявка");
});

test("provider rate limit preserves editable draft", async () => {
  const e=editor();
  e.context.fetch=async()=>({ok:false,status:429});
  e.run('requestPosterAi("clothes")');
  await e.run("sendPosterAi()");
  assert.equal(e.run("posterAiJob"),null);
  assert.equal(e.run("posterDraft.clothes"),"чорная куртка размер 42");
  assert.match(e.notices[0],/лимит/);
});

test("output displayed as text, not arbitrary HTML", async () => {
  const e=editor();
  e.context.fetch=async()=>({ok:true,json:async()=>({corrected_text:"<img onerror=alert()> ⟦IZDE_A⟧"})});
  e.run('requestPosterAi("clothes")');
  await e.run("sendPosterAi()");
  assert.doesNotMatch(e.nodes.get("#ai-clothes").innerHTML,/<img/);
  assert.match(e.nodes.get("#ai-clothes").innerHTML,/&lt;img/);
});

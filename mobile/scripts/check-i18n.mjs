// Проверка перевода: каждая фраза из tr('…') и tx('…') есть в src/i18n/ky.ts,
// а в словаре нет фраз, которые больше нигде не используются.
// Запуск: npm run i18n:check  (--list печатает фразы без перевода).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name) && !p.endsWith('i18n/ky.ts')) files.push(p);
  }
})(root);

const unquote = s => s.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const used = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt[rx]\(\s*('(?:[^'\\\n]|\\.)*')/g)) {
    const key = unquote(m[1]);
    if (!used.has(key)) used.set(key, f.slice(root.length));
  }
}

const dict = readFileSync(join(root, 'i18n/ky.ts'), 'utf8');
const have = new Set([...dict.matchAll(/^\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")\s*:/gm)].map(m => unquote(m[1])));

const missing = [...used.keys()].filter(k => !have.has(k));
const unused = [...have].filter(k => !used.has(k));
if (process.argv.includes('--list')) for (const k of missing) console.log(k);
else {
  for (const k of missing) console.log(`Нет перевода: ${JSON.stringify(k)} (${used.get(k)})`);
  for (const k of unused) console.log(`Лишняя фраза в словаре: ${JSON.stringify(k)}`);
  console.log(`Фраз в приложении: ${used.size}, переведено: ${used.size - missing.length}.`);
  if (missing.length || unused.length) process.exit(1);
}

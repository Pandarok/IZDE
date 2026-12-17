import { spawnSync } from 'node:child_process';
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mobile = join(root, 'mobile');
const output = join(mobile, 'dist');

function httpsUrl(name, rootOnly = true) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Укажите ${name}.`);
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || (rootOnly && url.pathname !== '/')) {
    throw new Error(`${name} должен содержать ${rootOnly ? 'корневой ' : ''}HTTPS-адрес.`);
  }
  return url;
}

const supabaseUrl = httpsUrl('EXPO_PUBLIC_SUPABASE_URL').origin;
const websiteUrl = httpsUrl('EXPO_PUBLIC_WEBSITE_URL').href;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();
if (!supabaseKey?.startsWith('sb_publishable_')) {
  throw new Error('Укажите публичный ключ Supabase (sb_publishable_…) в EXPO_PUBLIC_SUPABASE_KEY.');
}
// AI по умолчанию выключен; функция работает в том же Supabase.
const aiTextCorrection = process.env.IZDE_AI_TEXT_CORRECTION === 'true';
const demoMode = process.env.EXPO_PUBLIC_DEMO_MODE !== 'false';
const privacyUrl = !demoMode || process.env.EXPO_PUBLIC_PRIVACY_URL
  ? httpsUrl('EXPO_PUBLIC_PRIVACY_URL', false).href
  : '';

const result = spawnSync(process.execPath, [join(mobile, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web'], {
  cwd: mobile,
  env: {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: supabaseUrl,
    EXPO_PUBLIC_SUPABASE_KEY: supabaseKey,
    EXPO_PUBLIC_WEBSITE_URL: websiteUrl,
    EXPO_PUBLIC_PRIVACY_URL: privacyUrl,
    EXPO_PUBLIC_DEMO_MODE: String(demoMode),
    EXPO_NO_TELEMETRY: '1',
  },
  stdio: 'inherit',
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

cpSync(join(root, 'web'), join(output, 'coordinator'), { recursive: true });
writeFileSync(join(output, 'coordinator', 'config.js'),
  `window.IZDE_CONFIG = ${JSON.stringify({ supabaseUrl, supabaseKey, aiTextCorrection, demoMode, privacyUrl, hotline: '102' }, null, 2)};\n`);

// Static hosts use the existing files first and serve Expo's entry point for client routes.
writeFileSync(join(output, '_redirects'), '/* /index.html 200\n');

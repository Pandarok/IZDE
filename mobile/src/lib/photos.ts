// Фото заявок: выбор с камеры или из галереи, сжатие, загрузка в Supabase Storage
// и получение временных ссылок для показа.

import { Asset } from 'expo-asset';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { ImageSourcePropType } from 'react-native';

import { supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';

const BUCKET = 'case-photos';
const MAX_SIDE = 1200;

// Учебные иллюстрации для записей с путями 'demo/...' (их нет в Storage).
const DEMO: Record<string, ImageSourcePropType> = {
  'a-portrait': require('@/assets/demo/a-portrait.jpg'),
  'a-full': require('@/assets/demo/a-full.jpg'),
  'b-portrait': require('@/assets/demo/b-portrait.jpg'),
  'b-full': require('@/assets/demo/b-full.jpg'),
  'c-portrait': require('@/assets/demo/c-portrait.jpg'),
  'c-full': require('@/assets/demo/c-full.jpg'),
};

const signed = new Map<string, { url: string; exp: number }>();

/** Получает временные ссылки на фото (одним запросом) и запоминает их на 50 минут. */
export async function resolvePhotos(paths: (string | undefined)[]): Promise<void> {
  const now = Date.now();
  const need = [...new Set(paths.filter((p): p is string => !!p && !p.startsWith('demo/') && !((signed.get(p)?.exp ?? 0) > now)))];
  if (!need.length) return;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
  for (const d of data ?? []) if (d.signedUrl && d.path) signed.set(d.path, { url: d.signedUrl, exp: now + 50 * 60 * 1000 });
}

/** Источник картинки для <Image>: учебная иллюстрация или ссылка на Storage. */
export function photoSource(path?: string): ImageSourcePropType | null {
  if (!path) return null;
  if (path.startsWith('demo/')) return DEMO[path.slice(5).replace(/\.\w+$/, '')] ?? DEMO['a-portrait'];
  const url = signed.get(path)?.url;
  return url ? { uri: url } : null;
}

/** Сжимает до 1200 px по длинной стороне, сохраняет в JPEG и загружает в папку пользователя. */
async function uploadUri(uri: string, userId: string, width?: number, height?: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height && Math.max(width, height) > MAX_SIDE) {
    ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const bytes = await (await fetch(saved.uri)).arrayBuffer();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw error;
  signed.set(path, { url: saved.uri, exp: Number.MAX_SAFE_INTEGER }); // показываем локальный файл
  return path;
}

/** Открывает камеру или галерею и загружает выбранные фото. Возвращает пути в Storage. */
export async function pickAndUpload(source: 'camera' | 'library', userId: string, limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error(tr('Нет доступа к камере. Разрешите его в настройках телефона.'));
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: source === 'library' && limit > 1,
    selectionLimit: limit,
  };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];
  const paths: string[] = [];
  for (const a of result.assets.slice(0, limit)) paths.push(await uploadUri(a.uri, userId, a.width, a.height));
  return paths;
}

/** Загружает две учебные иллюстрации как фото заявки (для демо). */
export async function uploadDemoPhotos(userId: string, limit: number): Promise<string[]> {
  const paths: string[] = [];
  for (const key of ['a-portrait', 'a-full'].slice(0, limit)) {
    const asset = Asset.fromModule(DEMO[key] as number);
    await asset.downloadAsync();
    paths.push(await uploadUri(asset.localUri ?? asset.uri, userId, asset.width ?? undefined, asset.height ?? undefined));
  }
  return paths;
}

/** Удаляет фото черновика (пока заявка не отправлена, это разрешено). */
export async function removeDraftPhoto(path: string): Promise<void> {
  signed.delete(path);
  if (!path.startsWith('demo/')) await supabase.storage.from(BUCKET).remove([path]);
}

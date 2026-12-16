// Фото к заявке: до трёх снимков с камеры или из галереи, с удалением.

import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ErrorText } from '@/components/fields';
import { Icon } from '@/components/icon';
import { useToast } from '@/components/toast';
import { Button, Muted, Photo } from '@/components/ui';
import { config } from '@/config';
import { tr } from '@/lib/i18n';
import { pickAndUpload, removeDraftPhoto, uploadDemoPhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { colors } from '@/theme';

export const MAX_PHOTOS = 3;
export type PhotoSource = 'camera' | 'library' | 'demo';

/** Загрузка фото в черновик: возвращает функцию добавления и признак загрузки. */
export function usePhotoUpload(userId: string, paths: string[], onAdded: (paths: string[]) => void) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const add = async (source: PhotoSource, limit = MAX_PHOTOS - paths.length) => {
    if (limit <= 0) return;
    setUploading(true);
    try {
      const added = source === 'demo' ? await uploadDemoPhotos(userId, limit) : await pickAndUpload(source, userId, limit);
      if (added.length) onAdded(added);
    } catch (e) {
      toast(errText(e));
    }
    setUploading(false);
  };
  return { add, uploading };
}

type Props = {
  paths: string[];
  uploading: boolean;
  disabled?: boolean;
  onAdd: (source: PhotoSource) => void;
  onRemove: (path: string) => void;
  error?: string;
  hint: string;
};

export function PhotoPicker({ paths, uploading, disabled, onAdd, onRemove, error, hint }: Props) {
  return (
    <View style={{ marginTop: 16 }}>
      <View style={s.grid}>
        {paths.map((p, i) => (
          <View key={p} style={s.photo}>
            <Photo path={p} style={s.fill} />
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Удалить фото {n}', { n: i + 1 })} onPress={() => onRemove(p)} style={s.remove}>
              <Icon name="close" size={16} />
            </Pressable>
          </View>
        ))}
        {Array.from({ length: MAX_PHOTOS - paths.length }, (_, i) => (
          <View key={'empty' + i} style={[s.photo, s.emptyPhoto]}>
            <Icon name="image" color={colors.muted} />
          </View>
        ))}
      </View>
      {paths.length < MAX_PHOTOS ? (
        <View style={{ gap: 10 }}>
          {Platform.OS !== 'web' ? (
            <Button title={tr('Сделать фото')} icon="camera" variant="outline" disabled={disabled || uploading} onPress={() => onAdd('camera')} />
          ) : null}
          <Button title={tr('Выбрать из галереи')} icon="image" variant="outline" loading={uploading} disabled={disabled || uploading} onPress={() => onAdd('library')} />
        </View>
      ) : null}
      <ErrorText text={error} />
      <Muted style={{ marginTop: 8 }}>
        {hint}
        {config.demoMode ? ' ' + tr('В учебном режиме не загружайте фото реальных людей.') : ''}
      </Muted>
    </View>
  );
}

/** Убрать фото из черновика. Уже отправленные в заявке снимки база удалить не даст. */
export function forgetPhoto(path: string) {
  removeDraftPhoto(path).catch(() => {});
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  photo: { flex: 1, aspectRatio: 3 / 4, width: undefined, height: undefined, borderRadius: 12, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', borderRadius: 12 },
  emptyPhoto: { backgroundColor: colors.photoBg, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', right: 4, top: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});

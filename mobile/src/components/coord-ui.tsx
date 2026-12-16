// Общие элементы раздела координатора: вкладки-сегменты, плитки статистики, загрузка всех заявок.

import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { fetchAllCases, fetchSightings } from '@/lib/coord';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

/** Все заявки и сообщения очевидцев (координатору база отдаёт всё). */
export function useCoordData() {
  const load = useCallback(async () => {
    const [cases, sightings] = await Promise.all([fetchAllCases(), fetchSightings()]);
    await resolvePhotos(cases.map(c => c.photo_paths[0]));
    return { cases, sightings };
  }, []);
  return useLoader(load);
}

/** Переключатель вкладок внутри экрана («Новые / Проверка / Уточнить»). */
export function Segments<T extends string>({ items, value, onChange }: { items: [T, string, number?][]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.segments} accessibilityRole="tablist">
      {items.map(([key, label, count]) => {
        const on = key === value;
        return (
          <Pressable key={key} accessibilityRole="tab" aria-selected={on} onPress={() => onChange(key)} style={[s.segment, on && s.segmentOn]}>
            <Text style={[s.segmentText, on && { color: colors.white }]} numberOfLines={1}>
              {label}
              {count !== undefined ? ' · ' + count : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Плитка «число + подпись» на рабочей панели. hot — бордовая, требует внимания. */
export function StatTile({ value, label, hot, onPress }: { value: number; label: string; hot?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={({ pressed }) => [s.stat, hot && s.statHot, pressed && { opacity: 0.8 }]}>
      <Text style={[s.statValue, hot && { color: colors.burgundy }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </Pressable>
  );
}

/** Строка проверки: зелёная галочка или бордовый восклицательный знак. */
export function CheckLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <View style={s.checkLine}>
      <View style={[s.checkIcon, { backgroundColor: ok ? colors.greenBg : colors.peach }]}>
        <Icon name={ok ? 'check' : 'alert'} size={15} color={ok ? colors.green : colors.burgundy} />
      </View>
      <Text style={[s.checkText, !ok && { color: colors.burgundy }]}>{label}</Text>
    </View>
  );
}

/** Подсказка в рамке (серо-голубая, с иконкой замка). */
export function Hint({ children }: { children: string }) {
  return (
    <View style={s.hint}>
      <Icon name="lock" size={18} color={colors.steel} />
      <Text style={s.hintText}>{children}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  segments: { flexDirection: 'row', gap: 6, backgroundColor: colors.grayBg, borderRadius: 12, padding: 4, marginVertical: 10 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 4, borderRadius: 9 },
  segmentOn: { backgroundColor: colors.navy },
  segmentText: { fontSize: 13, fontWeight: '700', color: colors.steel },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, gap: 4 },
  statHot: { borderColor: colors.peach, backgroundColor: '#FCF5F6' },
  statValue: { fontSize: 28, fontWeight: '800', color: colors.navy },
  statLabel: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  checkLine: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  checkText: { flex: 1, fontSize: 15, color: colors.ink },
  hint: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.demoBg, borderRadius: 10, padding: 12, marginTop: 14 },
  hintText: { flex: 1, color: colors.steel, fontSize: 13, lineHeight: 18 },
});

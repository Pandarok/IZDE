// Общие элементы интерфейса Polaris (дизайн-система: Navy, Steel, Burgundy, Silver, Arctic).

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Logo } from '@/components/logo';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { STATUS, type CaseBase, type CaseStatus } from '@/lib/cases';
import { ageText, fmtDate } from '@/lib/format';
import { tr, useLang } from '@/lib/i18n';
import { photoSource } from '@/lib/photos';
import { colors, radius, webBottomGap } from '@/theme';

// --- Экран ----------------------------------------------------------------------

type ScreenProps = {
  children: ReactNode;
  /** Шапка с логотипом (для вкладок). На вложенных экранах заголовок даёт навигация. */
  brandHeader?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
};

export function Screen({ children, brandHeader, refreshing, onRefresh }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.screenContent, { paddingTop: brandHeader ? insets.top + 12 : 16, paddingBottom: 40 + webBottomGap }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}>
      {brandHeader ? <BrandHeader /> : config.demoMode ? <DemoBanner /> : null}
      {children}
    </ScrollView>
  );
}

function BrandHeader() {
  const { lang, setLang } = useLang();
  const { profile, account } = useAuth();
  return (
    <>
      <View style={styles.header}>
        <View>
          <Logo size={26} />
          <Text style={styles.brandSub}>{tr('ПОИСК И ПОМОЩЬ')}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lang === 'ru' ? 'Кыргызча' : 'По-русски'}
            testID="lang"
            style={styles.langBtn}
            onPress={() => setLang(lang === 'ru' ? 'ky' : 'ru')}>
            <Text style={[styles.langText, lang === 'ru' && styles.langOn]}>RU</Text>
            <Text style={styles.langText}>·</Text>
            <Text style={[styles.langText, lang === 'ky' && styles.langOn]}>KY</Text>
          </Pressable>
          <Pressable accessibilityLabel={tr('Профиль')} style={styles.iconBtn} onPress={() => (profile?.role === 'coordinator' ? router.navigate('/coord/profile') : account ? router.navigate('/profile') : router.push('/login'))}>
            <Icon name="user" />
          </Pressable>
        </View>
      </View>
      {config.demoMode ? <DemoBanner /> : null}
    </>
  );
}

export function DemoBanner() {
  return (
    <View style={styles.demo}>
      <Icon name="info" size={16} color={colors.steel} />
      <Text style={styles.demoText}>{tr('Учебный прототип · Только вымышленные данные')}</Text>
    </View>
  );
}

// --- Текст ------------------------------------------------------------------------

export const H1 = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text accessibilityRole="header" style={[styles.h1, style]}>{children}</Text>
);
export const H2 = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text accessibilityRole="header" style={[styles.h2, style]}>{children}</Text>
);
export const Sub = ({ children }: { children: ReactNode }) => <Text style={styles.sub}>{children}</Text>;
export const Muted = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text style={[styles.muted, style]}>{children}</Text>
);
export const P = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text style={[styles.p, style]}>{children}</Text>
);

// --- Кнопки -----------------------------------------------------------------------

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'dark';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, style }: ButtonProps) {
  const off = disabled || loading;
  const textColor = variant === 'outline' ? colors.navy : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={!!off}
      aria-busy={!!loading}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        variant === 'outline' && styles.btnOutline,
        variant === 'dark' && styles.btnDark,
        off && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={textColor} /> : icon ? <Icon name={icon} color={textColor} /> : null}
      <Text style={[styles.btnText, { color: textColor }]}>{title}</Text>
    </Pressable>
  );
}

export function LinkButton({ title, onPress, style }: { title: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[{ paddingVertical: 8 }, style]}>
      <Text style={styles.link}>{title}</Text>
    </Pressable>
  );
}

// --- Блоки ------------------------------------------------------------------------

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.card, style]}>{children}</View>
);

export function Notice({ title, children, tone = 'peach', icon }: { title?: string; children?: ReactNode; tone?: 'peach' | 'warning'; icon?: IconName }) {
  const color = tone === 'warning' ? colors.warningText : colors.peachText;
  return (
    <View style={[styles.notice, tone === 'warning' && { backgroundColor: colors.warningBg }]}>
      {title ? (
        <View style={styles.noticeTitleRow}>
          {icon ? <Icon name={icon} size={20} color={color} /> : null}
          <Text style={[styles.noticeTitle, { color }]}>{title}</Text>
        </View>
      ) : null}
      {typeof children === 'string' ? <Text style={{ color, fontSize: 15, lineHeight: 21 }}>{children}</Text> : children}
    </View>
  );
}

export function Badge({ status, label }: { status?: CaseStatus; label?: string }) {
  // «В поиске», «Новая заявка», «Нужны данные» — бордовые; «На проверке» — синяя; завершённые — серые.
  const tone = !status ? 'steel' : status === 'published' || status === 'new' || status === 'needs_info' ? 'live' : status === 'in_review' ? 'steel' : 'gray';
  const map = {
    live: [colors.peach, colors.burgundy],
    steel: [colors.grayBg, colors.navy],
    gray: ['#EDF0F3', colors.muted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label ?? (status ? tr(STATUS[status]) : '')}</Text>
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <Text style={styles.empty}>{children}</Text>;
}

export function Loading() {
  return (
    <View style={{ paddingVertical: 40 }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function Photo({ path, style }: { path?: string; style?: StyleProp<ViewStyle> }) {
  const src = photoSource(path);
  return (
    <View style={[styles.avatar, style]}>
      {src ? <Image source={src} style={styles.photoImg} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Icon name="user" color={colors.white} />}
    </View>
  );
}

/** Карточка заявки. review — для координатора: открывает экран проверки, а не публичную страницу. */
export function CaseCard({ c, review, extra }: { c: CaseBase; review?: boolean; extra?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={c.full_name + ', ' + c.code}
      onPress={() => router.push({ pathname: review ? '/review/[id]' : '/case/[id]', params: { id: c.id } })}
      style={({ pressed }) => [styles.caseCard, pressed && { opacity: 0.8 }]}>
      <Photo path={c.photo_paths?.[0]} />
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <Text style={styles.caseName}>
          {c.full_name}, {ageText(c)}
        </Text>
        <Text style={styles.caseMeta}>
          {c.district ? tr(c.district) + ' · ' : ''}
          {fmtDate(c.missing_date)}
        </Text>
        <Text style={styles.caseCode}>{c.code}{extra ? ' · ' + extra : ''}</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Badge status={c.status} />
          {c.kind === 'quick' ? <Badge label={tr('Быстрая заявка')} /> : null}
        </View>
      </View>
      <Icon name="next" color={colors.muted} />
    </Pressable>
  );
}

/** Список «подпись — значение» для данных анкеты. */
export function Summary({ rows }: { rows: [string, string][] }) {
  return (
    <View>
      {rows.map(([label, value], i) => (
        <View key={label} style={[styles.summaryRow, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={styles.summaryLabel}>{tr(label)}</Text>
          {/* Варианты из справочников (пол, «Нет сведений»…) переводятся; свободный текст остаётся как есть. */}
          <Text style={styles.summaryValue}>{value ? tr(value) : tr('Не указано')}</Text>
        </View>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { paddingHorizontal: 20, paddingBottom: 40, width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  brandSub: { fontSize: 10, fontWeight: '700', letterSpacing: 1.1, color: colors.muted, marginTop: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  langBtn: { flexDirection: 'row', gap: 4, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12 },
  langText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  langOn: { color: colors.burgundy },
  iconBtn: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, padding: 10, borderRadius: 12 },
  demo: { flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: colors.demoBg, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, marginBottom: 14 },
  demoText: { color: colors.steel, fontSize: 12, flex: 1 },
  h1: { fontSize: 27, lineHeight: 32, letterSpacing: -0.6, fontWeight: '800', color: colors.ink },
  h2: { fontSize: 19, lineHeight: 24, letterSpacing: -0.3, fontWeight: '700', color: colors.ink, marginTop: 18, marginBottom: 10 },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  p: { color: colors.ink, fontSize: 15, lineHeight: 22, marginVertical: 4 },
  btn: {
    minHeight: 52,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnOutline: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.silver },
  btnDark: { backgroundColor: colors.ink },
  btnText: { fontWeight: '700', fontSize: 16 },
  link: { color: colors.accentDark, fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 16, marginBottom: 12 },
  notice: { backgroundColor: colors.peach, borderRadius: radius.md, padding: 14, marginVertical: 12 },
  noticeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5 },
  noticeTitle: { fontWeight: '700', fontSize: 15 },
  badge: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  empty: { paddingVertical: 30, textAlign: 'center', color: colors.muted, fontSize: 15 },
  photoImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  avatar: { width: 68, height: 80, borderRadius: radius.sm, backgroundColor: colors.steel, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  caseCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: 12,
    marginVertical: 5,
  },
  caseName: { fontSize: 16, fontWeight: '700', color: colors.ink },
  caseMeta: { fontSize: 13, color: colors.muted },
  caseCode: { fontSize: 12, color: colors.muted },
  summaryRow: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingTop: 5, paddingBottom: 10, marginBottom: 6 },
  summaryLabel: { fontSize: 13, color: colors.muted },
  summaryValue: { fontSize: 15, color: colors.ink, marginTop: 3 },
});

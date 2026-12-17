// Общий вид нижней панели (приложение заявителя и раздел координатора).
import { colors, webBottomGap } from '@/theme';

export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.burgundy,
  // Выбранная вкладка — бордовая на светлой подложке (макет Polaris; баг-репорт П-01).
  tabBarActiveBackgroundColor: colors.peach,
  // Без вертикальных отступов у вкладки: иначе подписи обрезаются снизу.
  tabBarItemStyle: { borderRadius: 12, marginHorizontal: 4 },
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, paddingTop: 4, ...(webBottomGap ? { height: 64 + webBottomGap, paddingBottom: webBottomGap + 4 } : {}) },
  tabBarLabelStyle: { fontSize: 11, fontWeight: '600' as const },
};

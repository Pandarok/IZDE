// Дизайн-система Polaris: Navy, Steel, Burgundy, Silver, Arctic (как на сайте, web/style.css).
// Имена ниже прежние (ink, accent…), чтобы все экраны получили новую палитру без правок.
const navy = '#0B192C';
const steel = '#344C65';
const burgundy = '#921F32';
const silver = '#B9C4CF';
const arctic = '#F5F7FA';

export const colors = {
  navy,
  steel,
  burgundy,
  silver,
  arctic,
  ink: navy,
  accent: burgundy, // основная кнопка
  accentDark: burgundy, // ссылки, выбранная вкладка, отметки
  peach: '#F6E3E6', // светлый бордовый: статусы «В поиске», подсказки
  peachText: '#6E1726',
  bg: arctic,
  muted: '#5B6B7E',
  line: '#DDE3EA',
  inputBorder: silver,
  white: '#ffffff',
  green: '#2F6B4F',
  greenBg: '#E2EFE7',
  red: burgundy,
  redBg: '#F6E3E6',
  warningBg: '#F6E3E6',
  warningText: burgundy,
  grayBg: '#E5EBF1',
  demoBg: '#E9EEF3',
  photoBg: steel,
};

export const radius = { sm: 10, md: 12, lg: 14, xl: 16 };

// Бесплатный хостинг Netlify показывает внизу справа плашку «Powered by Netlify»
// высотой около 60 px вместе с отступом от края. В веб-версии оставляем под меню и контентом место для неё,
// чтобы плашка не закрывала вкладки и кнопки. В приложении для телефона отступа нет.
export const webBottomGap = process.env.EXPO_OS === 'web' ? 64 : 0;

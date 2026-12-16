// Цвета и отступы — те же, что в веб-версии (web/style.css).
export const colors = {
  ink: '#263440',
  accent: '#EB873B',
  accentDark: '#a85821',
  peach: '#F6E3D2',
  peachText: '#623e23',
  bg: '#F8F7F4',
  muted: '#657480',
  line: '#e4e4df',
  inputBorder: '#d3d7d7',
  white: '#ffffff',
  green: '#27704b',
  greenBg: '#e0efe4',
  red: '#a93d35',
  redBg: '#f6e1de',
  warningBg: '#fae8e5',
  warningText: '#8e352c',
  grayBg: '#edf0f1',
  demoBg: '#f0ede7',
  photoBg: '#e9e5df',
};

export const radius = { sm: 11, md: 13, lg: 16, xl: 24 };

// Бесплатный хостинг Netlify показывает внизу справа плашку «Powered by Netlify»
// высотой около 60 px вместе с отступом от края. В веб-версии оставляем под меню и контентом место для неё,
// чтобы плашка не закрывала вкладки и кнопки. В приложении для телефона отступа нет.
export const webBottomGap = process.env.EXPO_OS === 'web' ? 64 : 0;

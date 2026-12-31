/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#EAF2FF',
    background: '#060A13',
    backgroundElement: '#0E1626',
    backgroundSelected: '#14203A',
    textSecondary: '#9DB2D4',
    tint: '#2F7DF6',
    accent: '#5BC0FF',
  },
  dark: {
    text: '#EAF2FF',
    background: '#060A13',
    backgroundElement: '#0E1626',
    backgroundSelected: '#14203A',
    textSecondary: '#9DB2D4',
    tint: '#2F7DF6',
    accent: '#5BC0FF',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Showrunner blue/black palette */
export const Cinema = {
  background: '#060A13',
  card: '#0E1626',
  cardAlt: '#14203A',
  border: '#223355',
  blue: '#2F7DF6',
  sky: '#5BC0FF',
  text: '#EAF2FF',
  textSecondary: '#9DB2D4',
  textMuted: '#64779C',
} as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

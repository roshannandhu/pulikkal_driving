import { Platform } from 'react-native';

/**
 * Shared font family map for Android.
 * Falls back to the system font until Barlow Condensed and Inter .ttf files are placed
 * in apps/mobile/assets/fonts/ (node_modules/@fontsource holds .woff/.woff2 only).
 */
export const fontFamily = {
  sans: Platform.select({ android: 'sans-serif', default: 'System' }),
  sansMedium: Platform.select({ android: 'sans-serif-medium', default: 'System' }),
  sansSemiBold: Platform.select({ android: 'sans-serif-medium', default: 'System' }),
  sansBold: Platform.select({ android: 'sans-serif', default: 'System' }),
  display: Platform.select({ android: 'sans-serif-condensed', default: 'System' }),
} as const;

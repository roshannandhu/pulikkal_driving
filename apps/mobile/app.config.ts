import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Pulikkal Motor',
  slug: 'pulikkal-motor',
  version: '0.1.0',
  scheme: 'pulikkal',
  orientation: 'portrait',
  icon: './assets/logo.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'in.pulikkalmotor.erp',
    adaptiveIcon: {
      foregroundImage: './assets/logo.png',
      backgroundColor: '#111318',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    '@react-native-community/datetimepicker',
    'expo-sharing',
    '@react-native-google-signin/google-signin',
  ],
  experiments: {
    typedRoutes: false,
  },
};

export default config;

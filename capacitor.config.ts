import type { CapacitorConfig } from '@capacitor/cli';

const liveServerUrl = (process.env.CAP_SERVER_URL || '').trim();
const useLiveUpdates = liveServerUrl.startsWith('https://');

const config: CapacitorConfig = {
  appId: 'com.titanesdelabismo.game',
  appName: 'Titanes del Abismo',
  webDir: 'dist',
  backgroundColor: '#050d15',
  server: {
    androidScheme: 'https',
    ...(useLiveUpdates
      ? {
          url: liveServerUrl,
          cleartext: false
        }
      : {})
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#050d15',
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1400,
      launchAutoHide: true,
      backgroundColor: '#050d15',
      showSpinner: false
    }
  }
};

export default config;

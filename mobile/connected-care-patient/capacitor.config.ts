import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'health.connectedcare.patient',
  appName: 'Connected Care',
  webDir: '../../frontend/apps/patient-pwa/dist',
  backgroundColor: '#13122A',
  android: {
    allowMixedContent: true,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;

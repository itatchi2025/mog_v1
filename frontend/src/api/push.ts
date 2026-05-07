import { Platform } from 'react-native';
import { api } from './client';

let cachedToken: string | null = null;

/**
 * Cross-platform push notifications setup.
 * - On native (iOS/Android): requests permission, gets Expo push token, registers with backend.
 * - On web: gracefully no-ops.
 *
 * Production-ready scaffolding for FCM (Android) and APNS (iOS) via Expo Push Service / EAS Build.
 * In Expo Go and web, this returns null.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    // Lazy-load to avoid crashing web bundle if anything is unsupported
    const Notifications = await import('expo-notifications');
    const Constants = (await import('expo-constants')).default;

    if (cachedToken) return cachedToken;

    // Configure default behavior when notification arrives in foreground
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    // Android requires a channel for notifications to be displayed
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Default',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#1B3A6B',
        });
      } catch {}
    }

    // Permission flow
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return null;

    // Need EAS projectId for SDK 49+
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      (Constants as any)?.easConfig?.projectId ??
      undefined;

    const tokenResp = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResp.data;
    cachedToken = token;

    // Register with backend
    try {
      await api.post('/auth/push-token', { token, platform: Platform.OS });
    } catch (e) {
      // Non-fatal
      console.warn('push-token register failed', e);
    }
    return token;
  } catch (e) {
    console.warn('push setup failed', e);
    return null;
  }
}

export async function setupNotificationTapHandler(onTap: (data: any) => void) {
  if (Platform.OS === 'web') return () => {};
  try {
    const Notifications = await import('expo-notifications');
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response?.notification?.request?.content?.data;
      onTap(data);
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

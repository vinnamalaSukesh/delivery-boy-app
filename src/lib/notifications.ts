import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { apiRequest } from '@/lib/api';

// Must match OFFERS_CHANNEL_ID in server/core/services/push_service.py.
export const OFFERS_CHANNEL_ID = 'offers';

// While the app is open the offer sheet (Firebase listener) already shows the offer,
// so a push banner on top of it would just be noise. Pushes are for closed/background.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Asks for permission, gets this device's Expo push token and hands it to the backend.
// Returns the token, or null when push isn't possible here (simulator, permission denied,
// or no EAS project id yet) - the app still works through the Firebase offer feed.
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;

  if (Platform.OS === 'android') {
    // Android decides sound/priority per channel, so offers get their own loud one.
    await Notifications.setNotificationChannelAsync(OFFERS_CHANNEL_ID, {
      name: 'Delivery requests',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500],
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('Push notifications need an EAS project id - run `eas init` to add it to app.json.');
    return null;
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await apiRequest('/delivery/push-token', { method: 'PUT', auth: true, body: { token } });
  return token;
}

// Called on logout so this phone stops receiving the previous rider's offers.
export function unregisterPush() {
  return apiRequest('/delivery/push-token', { method: 'DELETE', auth: true });
}

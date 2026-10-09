import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { registerForPush } from '@/lib/notifications';

// Registers this device for offer pushes once the rider is signed in, and sends a
// tapped notification to the home screen, where the offer sheet picks the offer up
// from the Firebase feed. Failures are swallowed on purpose: push is an extra channel.
export function usePushNotifications(enabled: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    registerForPush().catch((err) => console.warn('Push registration failed:', err));

    const subscription = Notifications.addNotificationResponseReceivedListener(() => {
      router.navigate('/');
    });
    return () => subscription.remove();
  }, [enabled, router]);
}

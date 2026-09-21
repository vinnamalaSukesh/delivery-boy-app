import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

/**
 * Foreground-only location watcher: reports a (lat, lng) update roughly every
 * 5s / 10m of movement while `enabled` is true. Stops as soon as `enabled`
 * flips to false (e.g. going offline, or an order moving from "assigned" to
 * "busy" territory where pings should go to Firebase instead - see the two
 * call sites in index.tsx and delivery/active.tsx).
 *
 * This does not track in the background (app killed/minimized) - that needs
 * a custom dev client with expo-task-manager, out of scope for now.
 */
export function useLocationWatcher(enabled: boolean, onLocation: (lat: number, lng: number) => void) {
  const [permissionDenied, setPermissionDenied] = useState(false);
  const onLocationRef = useRef(onLocation);

  useEffect(() => {
    onLocationRef.current = onLocation;
  }, [onLocation]);

  useEffect(() => {
    if (!enabled) return;

    let subscription: Location.LocationSubscription | undefined;
    let cancelled = false;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!cancelled) setPermissionDenied(true);
        return;
      }
      setPermissionDenied(false);

      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
        (position) => {
          onLocationRef.current(position.coords.latitude, position.coords.longitude);
        }
      );
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled]);

  return { permissionDenied };
}

export async function getCurrentPosition(): Promise<{ lat: number; lng: number } | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

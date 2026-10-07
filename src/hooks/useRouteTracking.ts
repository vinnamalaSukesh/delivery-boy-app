import { useEffect, useRef, useState } from 'react';
import { fetchRoute, type RouteResult } from '@/lib/googleRoutes';
import { distanceToRouteMeters, type LatLng } from '@/lib/routeMatching';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
const ALLOW_REROUTING = process.env.EXPO_PUBLIC_ALLOW_REROUTING === 'true';

const OFF_ROUTE_THRESHOLD_METERS = 50;
// A single noisy GPS blip shouldn't trigger a reroute - require it to stay
// off-route for a few consecutive pings first.
const OFF_ROUTE_CONSECUTIVE_PINGS = 3;
// ...and don't hammer the routing API if it keeps bouncing near the threshold.
const MIN_REROUTE_INTERVAL_MS = 15000;

// Fetches a route from the partner's live position to `destination`, then
// keeps it fresh: re-fetches when the destination changes (stage transition),
// and - only when EXPO_PUBLIC_ALLOW_REROUTING=true - re-fetches again if the
// partner drifts more than 50m off the current route for a few pings in a
// row. When the flag is false, deviation is still detected but no reroute
// call is made; the existing route just stays as-is.
// `enabled` lets a caller mount this unconditionally (hooks can't be called
// conditionally) while there's no real destination yet to route to - e.g.
// the home screen before an offer's been accepted, where firing Compute
// Routes calls toward a placeholder destination would be pointless.
// `navigating` turns rerouting on regardless of EXPO_PUBLIC_ALLOW_REROUTING -
// in turn-by-turn mode a driver who misses a turn needs a fresh route.
export function useRouteTracking(
  currentLocation: LatLng | null,
  destination: LatLng,
  enabled: boolean = true,
  navigating: boolean = false
) {
  const [route, setRoute] = useState<RouteResult | null>(null);
  const routePoints = route?.points ?? null;
  const offRouteStreak = useRef(0);
  const lastRerouteAt = useRef(0);
  const fetchingRef = useRef(false);
  const lastDestinationKey = useRef<string | null>(null);
  const destinationKey = `${destination.lat},${destination.lng}`;

  const requestRoute = async (origin: LatLng) => {
    if (!GOOGLE_MAPS_API_KEY || fetchingRef.current) return;
    fetchingRef.current = true;
    lastRerouteAt.current = Date.now();
    try {
      const next = await fetchRoute(origin, destination, GOOGLE_MAPS_API_KEY);
      if (next) {
        setRoute(next);
        offRouteStreak.current = 0;
      }
    } finally {
      fetchingRef.current = false;
    }
  };

  // Initial route (or a fresh one after a stage transition changes the destination).
  useEffect(() => {
    if (!enabled) {
      lastDestinationKey.current = null;
      setRoute(null);
      return;
    }
    if (!currentLocation) return;
    if (lastDestinationKey.current === destinationKey) return;
    lastDestinationKey.current = destinationKey;
    setRoute(null);
    requestRoute(currentLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, destinationKey, Boolean(currentLocation)]);

  // Deviation check on every GPS ping.
  useEffect(() => {
    if (!enabled || !currentLocation || !routePoints || routePoints.length < 2) return;

    const distance = distanceToRouteMeters(currentLocation, routePoints);
    offRouteStreak.current = distance > OFF_ROUTE_THRESHOLD_METERS ? offRouteStreak.current + 1 : 0;

    const debounced = offRouteStreak.current >= OFF_ROUTE_CONSECUTIVE_PINGS;
    const cooledDown = Date.now() - lastRerouteAt.current > MIN_REROUTE_INTERVAL_MS;

    if ((ALLOW_REROUTING || navigating) && debounced && cooledDown) {
      requestRoute(currentLocation);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLocation?.lat, currentLocation?.lng, routePoints]);

  return { routePoints, route };
}

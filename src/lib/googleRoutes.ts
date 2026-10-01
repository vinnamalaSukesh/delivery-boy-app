import { decodePolyline } from './polyline';
import type { LatLng } from './routeMatching';

type ComputeRoutesResponse = {
  routes?: Array<{
    duration?: string;
    distanceMeters?: number;
    polyline?: { encodedPolyline?: string };
  }>;
};

export type RouteResult = {
  points: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
};

// Client-side call to Google's Compute Routes API (same demo key already used
// for Maps JavaScript API display) - used to (re)fetch a route from the
// partner's current position to the current destination.
export async function fetchRoute(origin: LatLng, destination: LatLng, apiKey: string): Promise<RouteResult | null> {
  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
        destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
        travelMode: 'DRIVE',
      }),
    });
    if (!res.ok) return null;

    const data: ComputeRoutesResponse = await res.json();
    const route = data.routes?.[0];
    const encoded = route?.polyline?.encodedPolyline;
    if (!encoded) return null;

    return {
      points: decodePolyline(encoded),
      distanceMeters: route?.distanceMeters ?? 0,
      durationSeconds: route?.duration ? parseInt(route.duration.replace('s', ''), 10) || 0 : 0,
    };
  } catch {
    return null;
  }
}

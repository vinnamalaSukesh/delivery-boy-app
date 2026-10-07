import { decodePolyline } from './polyline';
import type { LatLng } from './routeMatching';

type ComputeRoutesResponse = {
  routes?: Array<{
    duration?: string;
    distanceMeters?: number;
    polyline?: { encodedPolyline?: string };
    legs?: Array<{
      steps?: Array<{
        distanceMeters?: number;
        navigationInstruction?: { maneuver?: string; instructions?: string };
        endLocation?: { latLng?: { latitude: number; longitude: number } };
      }>;
    }>;
  }>;
};

// One turn-by-turn instruction: `end` is where the maneuver for the *next*
// step happens, so the distance left on this step is the distance to `end`.
export type RouteStep = {
  instruction: string;
  maneuver: string;
  distanceMeters: number;
  end: LatLng;
};

export type RouteResult = {
  points: LatLng[];
  steps: RouteStep[];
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
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,' +
          'routes.legs.steps.distanceMeters,routes.legs.steps.navigationInstruction,routes.legs.steps.endLocation',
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

    const steps: RouteStep[] = (route?.legs ?? [])
      .flatMap((leg) => leg.steps ?? [])
      .filter((step) => step.endLocation?.latLng)
      .map((step) => ({
        instruction: step.navigationInstruction?.instructions ?? '',
        maneuver: step.navigationInstruction?.maneuver ?? 'MANEUVER_UNSPECIFIED',
        distanceMeters: step.distanceMeters ?? 0,
        end: { lat: step.endLocation!.latLng!.latitude, lng: step.endLocation!.latLng!.longitude },
      }));

    return {
      points: decodePolyline(encoded),
      steps,
      distanceMeters: route?.distanceMeters ?? 0,
      durationSeconds: route?.duration ? parseInt(route.duration.replace('s', ''), 10) || 0 : 0,
    };
  } catch {
    return null;
  }
}

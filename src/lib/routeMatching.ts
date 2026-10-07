export type LatLng = { lat: number; lng: number };

// Equirectangular approximation, centered on `origin` - accurate enough at the
// city-block scale we compare against a ~50m threshold, without full
// geodesic math for every segment on every GPS tick.
function toLocalMeters(origin: LatLng, point: LatLng): { x: number; y: number } {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (point.lng - origin.lng) * metersPerDegLng,
    y: (point.lat - origin.lat) * metersPerDegLat,
  };
}

function distanceToSegmentMeters(point: LatLng, a: LatLng, b: LatLng): number {
  const P = { x: 0, y: 0 };
  const A = toLocalMeters(point, a);
  const B = toLocalMeters(point, b);

  const abx = B.x - A.x;
  const aby = B.y - A.y;
  const lengthSq = abx * abx + aby * aby;

  if (lengthSq === 0) {
    return Math.hypot(A.x - P.x, A.y - P.y);
  }

  let t = ((P.x - A.x) * abx + (P.y - A.y) * aby) / lengthSq;
  t = Math.max(0, Math.min(1, t));

  const closestX = A.x + t * abx;
  const closestY = A.y + t * aby;
  return Math.hypot(closestX - P.x, closestY - P.y);
}

// Nearest distance (meters) from `point` to any segment of the route polyline -
// the local map-matching step: no network call, just point-to-segment
// projection repeated over each pair of consecutive route points.
export function distanceToRouteMeters(point: LatLng, routePoints: LatLng[]): number {
  let min = Infinity;
  for (let i = 0; i < routePoints.length - 1; i++) {
    const d = distanceToSegmentMeters(point, routePoints[i], routePoints[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const { x, y } = toLocalMeters(a, b);
  return Math.hypot(x, y);
}

// Distance left along the route polyline: from the point's nearest position on
// the path to the end of it.
export function remainingRouteMeters(point: LatLng, routePoints: LatLng[]): number {
  if (routePoints.length < 2) return 0;
  let bestIndex = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < routePoints.length - 1; i++) {
    const d = distanceToSegmentMeters(point, routePoints[i], routePoints[i + 1]);
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = i;
    }
  }
  let total = distanceMeters(point, routePoints[bestIndex + 1]);
  for (let i = bestIndex + 1; i < routePoints.length - 1; i++) {
    total += distanceMeters(routePoints[i], routePoints[i + 1]);
  }
  return total;
}

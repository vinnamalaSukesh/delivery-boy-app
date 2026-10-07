import { useMemo } from 'react';
import type { RouteResult, RouteStep } from '@/lib/googleRoutes';
import { distanceMeters, remainingRouteMeters, type LatLng } from '@/lib/routeMatching';

// A maneuver within this many meters (along the route) counts as done.
const STEP_REACHED_METERS = 15;
const ARRIVED_METERS = 40;

export type NavigationProgress = {
  step: RouteStep | null;
  distanceToStepMeters: number | null;
  remainingMeters: number | null;
  etaMinutes: number | null;
  arrived: boolean;
};

const IDLE: NavigationProgress = {
  step: null,
  distanceToStepMeters: null,
  remainingMeters: null,
  etaMinutes: null,
  arrived: false,
};

// Turns the current route + live position into what a navigation banner needs:
// which instruction is current, how far to it, and distance/ETA left overall.
// Everything is derived from how far along the route polyline the partner is,
// so progress only moves forward - GPS jitter near a corner can't flip the
// banner back to an instruction the driver already completed.
export function useNavigationProgress(
  route: RouteResult | null,
  location: LatLng | null,
  destination: LatLng,
  active: boolean
): NavigationProgress {
  // Distance along the route at which each step ends.
  const stepEnds = useMemo(
    () =>
      (route?.steps ?? []).reduce<number[]>((ends, step) => {
        ends.push((ends[ends.length - 1] ?? 0) + step.distanceMeters);
        return ends;
      }, []),
    [route]
  );

  if (!active || !route || !location) return IDLE;

  const remainingMeters = remainingRouteMeters(location, route.points);
  const traveled = Math.max(0, route.distanceMeters - remainingMeters);

  let index = stepEnds.findIndex((end) => end - traveled > STEP_REACHED_METERS);
  if (index === -1) index = route.steps.length - 1;
  const step = route.steps[index] ?? null;

  const etaMinutes =
    route.distanceMeters > 0
      ? Math.max(1, Math.round((remainingMeters / route.distanceMeters) * (route.durationSeconds / 60)))
      : null;

  return {
    step,
    distanceToStepMeters: step ? Math.max(0, (stepEnds[index] ?? 0) - traveled) : null,
    remainingMeters,
    etaMinutes,
    arrived: distanceMeters(location, destination) < ARRIVED_METERS,
  };
}

import { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

export type MapPoint = { lat: number; lng: number; label: string; title: string };

type Props = {
  partnerLocation: { lat: number; lng: number } | null;
  destination: MapPoint;
  otherPoint?: MapPoint | null;
  // The actual routed path from useRouteTracking, when available - falls
  // back to a straight line to the destination while it's loading or if the
  // routing call fails.
  routePoints?: { lat: number; lng: number }[] | null;
  // Turn-by-turn mode: the camera stays close on the partner and turns to
  // face the direction of travel instead of showing the whole route.
  navigating?: boolean;
};

function buildHtml(destination: MapPoint, otherPoint: MapPoint | null, initialPartner: { lat: number; lng: number } | null): string {
  return `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <style>html, body, #map { height: 100%; margin: 0; padding: 0; }</style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      const destination = ${JSON.stringify(destination)};
      const otherPoint = ${otherPoint ? JSON.stringify(otherPoint) : 'null'};
      let map, partnerMarker, routeLine;
      let navigating = false;
      let lastPos = null;

      function fitAll() {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(destination);
        if (otherPoint) bounds.extend(otherPoint);
        if (partnerMarker) bounds.extend(partnerMarker.getPosition());
        map.fitBounds(bounds, 60);
      }

      // Buffers an update that arrives before initMap() has run - Maps'
      // library loads asynchronously, so a GPS ping or a route fetch can
      // easily arrive first. Without this, window.updatePartner/updateRoute
      // would silently no-op (the map-not-ready guard below) with nothing
      // ever retrying it.
      let pendingPartner = null;
      let pendingRoute = null;

      function applyPartnerUpdate(lat, lng) {
        const pos = { lat, lng };
        if (!partnerMarker) {
          partnerMarker = new google.maps.Marker({
            position: pos,
            map,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: '#2563eb',
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 2,
            },
            title: 'You',
          });
          fitAll();
        } else {
          partnerMarker.setPosition(pos);
          map.panTo(pos);
        }
        if (navigating) followPartner(pos);
        lastPos = pos;
        if (!routeLine.getPath().getLength()) {
          routeLine.setPath([pos, destination]);
        }
      }

      function bearing(a, b) {
        const toRad = Math.PI / 180;
        const dLng = (b.lng - a.lng) * toRad;
        const y = Math.sin(dLng) * Math.cos(b.lat * toRad);
        const x = Math.cos(a.lat * toRad) * Math.sin(b.lat * toRad) -
          Math.sin(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.cos(dLng);
        return (Math.atan2(y, x) / toRad + 360) % 360;
      }

      // Close-up, heading-up camera. setHeading/setTilt only take effect on a
      // vector map (see mapId below); on a raster map they're ignored, which
      // just leaves a north-up follow view.
      function followPartner(pos) {
        if (map.getZoom() < 17) map.setZoom(17);
        if (lastPos && Math.abs(pos.lat - lastPos.lat) + Math.abs(pos.lng - lastPos.lng) > 0.00004) {
          try { map.setHeading(bearing(lastPos, pos)); map.setTilt(45); } catch (e) {}
        }
        map.setCenter(pos);
      }

      function applyRouteUpdate(path) {
        routeLine.setPath(path);
        if (navigating) return;
        const bounds = new google.maps.LatLngBounds();
        path.forEach(function (p) { bounds.extend(p); });
        bounds.extend(destination);
        map.fitBounds(bounds, 60);
      }

      function initMap() {
        const initialPartner = ${initialPartner ? JSON.stringify(initialPartner) : 'null'};

        map = new google.maps.Map(document.getElementById('map'), {
          center: initialPartner || destination,
          zoom: 14,
          mapId: 'DEMO_MAP_ID',
          disableDefaultUI: true,
        });

        new google.maps.Marker({ position: destination, map, label: destination.label, title: destination.title });
        if (otherPoint) {
          new google.maps.Marker({ position: otherPoint, map, label: otherPoint.label, title: otherPoint.title, opacity: 0.5 });
        }

        routeLine = new google.maps.Polyline({
          path: initialPartner ? [initialPartner, destination] : [],
          geodesic: true,
          strokeColor: '#2563eb',
          strokeOpacity: 0.9,
          strokeWeight: 4,
          map,
        });

        if (pendingPartner) {
          applyPartnerUpdate(pendingPartner.lat, pendingPartner.lng);
          pendingPartner = null;
        } else if (initialPartner) {
          partnerMarker = new google.maps.Marker({
            position: initialPartner,
            map,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: '#2563eb',
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 2,
            },
            title: 'You',
          });
        }
        if (pendingRoute) {
          applyRouteUpdate(pendingRoute);
          pendingRoute = null;
        }
        fitAll();
      }

      // Called from React Native (injectJavaScript) on every GPS update -
      // moves the marker and pans the camera, without refitting/rezooming,
      // so it feels like a following driving view rather than a jumpy map.
      // The route line itself is left alone here - it only changes via
      // updateRoute below (initial fetch, stage change, or a reroute).
      window.updatePartner = function(lat, lng) {
        if (!map) {
          pendingPartner = { lat, lng };
          return;
        }
        applyPartnerUpdate(lat, lng);
      };

      // Switches between the overview (fit whole route) and the follow camera.
      window.setNavigating = function(on) {
        navigating = on;
        if (!map) return;
        if (on) {
          if (lastPos) followPartner(lastPos);
        } else {
          try { map.setHeading(0); map.setTilt(0); } catch (e) {}
          fitAll();
        }
      };

      // Called whenever a real route arrives - the first fetch, a stage
      // change, or a reroute after drifting off the current path.
      window.updateRoute = function(path) {
        if (!map) {
          pendingRoute = path;
          return;
        }
        applyRouteUpdate(path);
      };
    </script>
    <script src="https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&callback=initMap"></script>
  </body>
</html>`;
}

export default function ActiveDeliveryMap({ partnerLocation, destination, otherPoint, routePoints, navigating = false }: Props) {
  const webviewRef = useRef<WebView>(null);
  const loadedRef = useRef(false);

  // Rebuilt only when the destination/other point change (i.e. on a stage
  // transition), not on every GPS ping - live position after that goes
  // through injectJavaScript so the WebView never reloads mid-delivery.
  const html = useMemo(
    () => buildHtml(destination, otherPoint ?? null, partnerLocation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [destination.lat, destination.lng, otherPoint?.lat, otherPoint?.lng]
  );

  // Latest values, read from onLoadEnd below in case a route/location update
  // arrives before the WebView finishes loading initMap. Written only inside
  // effects (post-render), never during render.
  const partnerLocationRef = useRef(partnerLocation);
  const routePointsRef = useRef(routePoints);

  useEffect(() => {
    loadedRef.current = false;
  }, [html]);

  useEffect(() => {
    partnerLocationRef.current = partnerLocation;
    if (!partnerLocation || !loadedRef.current) return;
    webviewRef.current?.injectJavaScript(
      `window.updatePartner && window.updatePartner(${partnerLocation.lat}, ${partnerLocation.lng}); true;`
    );
  }, [partnerLocation]);

  useEffect(() => {
    routePointsRef.current = routePoints;
    if (!routePoints || routePoints.length < 2 || !loadedRef.current) return;
    webviewRef.current?.injectJavaScript(
      `window.updateRoute && window.updateRoute(${JSON.stringify(routePoints)}); true;`
    );
  }, [routePoints]);

  useEffect(() => {
    if (!loadedRef.current) return;
    webviewRef.current?.injectJavaScript(`window.setNavigating && window.setNavigating(${navigating}); true;`);
  }, [navigating]);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-100">
        <Text className="text-sm text-gray-500">Map unavailable - EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set</Text>
      </View>
    );
  }

  return (
    <WebView
      ref={webviewRef}
      originWhitelist={['*']}
      source={{ html }}
      scrollEnabled={false}
      style={{ flex: 1 }}
      onLoadEnd={() => {
        loadedRef.current = true;
        webviewRef.current?.injectJavaScript(`window.setNavigating && window.setNavigating(${navigating}); true;`);
        const route = routePointsRef.current;
        if (route && route.length >= 2) {
          webviewRef.current?.injectJavaScript(`window.updateRoute && window.updateRoute(${JSON.stringify(route)}); true;`);
        }
        const partner = partnerLocationRef.current;
        if (partner) {
          webviewRef.current?.injectJavaScript(
            `window.updatePartner && window.updatePartner(${partner.lat}, ${partner.lng}); true;`
          );
        }
      }}
    />
  );
}

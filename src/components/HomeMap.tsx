import { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

type LatLng = { lat: number; lng: number };

type Props = {
  location: LatLng | null;
  trail: LatLng[];
};

// Top-down delivery rider glyph - front/rear wheels, a frame, a rider
// silhouette (helmet + shoulders) and an orange delivery box mounted behind
// them, "up" being the front - the same visual language ride-hailing/food
// delivery apps use for a moving courier marker. Encoded as an inline SVG
// data URI - no icon asset/font needed, works the same way inside the
// WebView-embedded Maps JS API as any other marker icon URL.
const BIKE_ICON_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="48" height="48">
  <ellipse cx="32" cy="52" rx="6" ry="9" fill="%231f2937"/>
  <ellipse cx="32" cy="14" rx="6" ry="9" fill="%231f2937"/>
  <rect x="29" y="20" width="6" height="30" rx="3" fill="%23374151"/>
  <rect x="22" y="34" width="20" height="16" rx="4" fill="%23f97316" stroke="%23c2410c" stroke-width="1.5"/>
  <rect x="23" y="20" width="18" height="12" rx="6" fill="%23111827"/>
  <circle cx="32" cy="17" r="7" fill="%23111827" stroke="%23ffffff" stroke-width="1.5"/>
</svg>`.replace(/\n\s*/g, '');

// Shows the partner's current position (real GPS, or a manually-set test
// coordinate - see index.tsx's test-mode toggle) as a bike icon, plus a
// breadcrumb trail of recent points. Purely for display - independent of
// whatever coordinates actually get submitted when going online.
function buildHtml(initialLocation: LatLng | null): string {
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
      // NOTE: google.maps.* must never be referenced at top-level script
      // scope - the external Maps script (loaded below) hasn't run yet at
      // that point, so it would throw ReferenceError and silently abort the
      // rest of this script, including the window.updateLocation assignment
      // below it. Everything that touches google.maps lives inside a
      // function instead, called only after initMap() has run.
      function bikeIcon() {
        return {
          url: 'data:image/svg+xml,${BIKE_ICON_SVG}',
          scaledSize: new google.maps.Size(48, 48),
          anchor: new google.maps.Point(24, 24),
        };
      }

      let map, marker, trailLine;
      // Buffers the latest update if it arrives before initMap() has run -
      // Maps' own library loads asynchronously, so a GPS ping can easily
      // arrive first, especially the very first one.
      let pendingUpdate = null;

      function applyUpdate(lat, lng, trail) {
        const pos = { lat, lng };
        if (!marker) {
          marker = new google.maps.Marker({ position: pos, map, icon: bikeIcon(), title: 'You' });
          map.setZoom(16);
        } else {
          marker.setPosition(pos);
        }
        map.panTo(pos);
        trailLine.setPath(trail || []);
      }

      function initMap() {
        const initial = ${initialLocation ? JSON.stringify(initialLocation) : 'null'};
        map = new google.maps.Map(document.getElementById('map'), {
          center: initial || { lat: 20.5937, lng: 78.9629 },
          zoom: initial ? 16 : 5,
          disableDefaultUI: true,
        });

        trailLine = new google.maps.Polyline({
          path: [],
          geodesic: true,
          strokeColor: '#2563eb',
          strokeOpacity: 0.7,
          strokeWeight: 3,
          map,
        });

        if (pendingUpdate) {
          applyUpdate(pendingUpdate.lat, pendingUpdate.lng, pendingUpdate.trail);
          pendingUpdate = null;
        } else if (initial) {
          marker = new google.maps.Marker({ position: initial, map, icon: bikeIcon(), title: 'You' });
        }
      }

      // Called from React Native on every GPS/test-coordinate update.
      window.updateLocation = function(lat, lng, trail) {
        if (!map) {
          pendingUpdate = { lat, lng, trail };
          return;
        }
        applyUpdate(lat, lng, trail);
      };
    </script>
    <script src="https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&callback=initMap"></script>
  </body>
</html>`;
}

export default function HomeMap({ location, trail }: Props) {
  const webviewRef = useRef<WebView>(null);
  const loadedRef = useRef(false);
  const locationRef = useRef(location);
  const trailRef = useRef(trail);

  // Built once - live updates after that go through injectJavaScript so the
  // WebView never reloads on every GPS tick.
  const html = useMemo(() => buildHtml(location), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Refs are only ever written here (post-render), never during render.
    locationRef.current = location;
    trailRef.current = trail;
    if (!location || !loadedRef.current) return;
    webviewRef.current?.injectJavaScript(
      `window.updateLocation && window.updateLocation(${location.lat}, ${location.lng}, ${JSON.stringify(trail)}); true;`
    );
  }, [location, trail]);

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
        const loc = locationRef.current;
        if (loc) {
          webviewRef.current?.injectJavaScript(
            `window.updateLocation && window.updateLocation(${loc.lat}, ${loc.lng}, ${JSON.stringify(trailRef.current)}); true;`
          );
        }
      }}
    />
  );
}

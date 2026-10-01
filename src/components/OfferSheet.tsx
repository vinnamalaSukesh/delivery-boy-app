import { useMemo } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { decodePolyline } from '@/lib/polyline';
import type { DeliveryOffer } from '@/types/delivery';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

type Props = {
  offer: DeliveryOffer | null;
  onAccept: () => void;
  onReject: () => void;
  busy: boolean;
};

// Renders the Google Maps JavaScript API inside a WebView (rather than a
// native map SDK) so this keeps working in plain Expo Go - no custom dev
// build needed. See the plan notes for why.
function buildMapHtml(offer: DeliveryOffer): string {
  const path = offer.route_polyline
    ? decodePolyline(offer.route_polyline)
    : offer.drop.lat !== null && offer.drop.lng !== null
      ? [{ lat: offer.pickup.lat, lng: offer.pickup.lng }, { lat: offer.drop.lat, lng: offer.drop.lng }]
      : [];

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
      function initMap() {
        const path = ${JSON.stringify(path)};
        const pickup = { lat: ${offer.pickup.lat}, lng: ${offer.pickup.lng} };
        const drop = ${offer.drop.lat !== null && offer.drop.lng !== null ? JSON.stringify({ lat: offer.drop.lat, lng: offer.drop.lng }) : 'null'};

        const map = new google.maps.Map(document.getElementById('map'), {
          center: pickup,
          zoom: 13,
          disableDefaultUI: true,
        });

        new google.maps.Marker({ position: pickup, map, label: 'P', title: 'Pickup' });
        if (drop) {
          new google.maps.Marker({ position: drop, map, label: 'D', title: 'Drop' });
        }

        if (path.length > 1) {
          new google.maps.Polyline({
            path,
            geodesic: true,
            strokeColor: '#111827',
            strokeOpacity: 0.9,
            strokeWeight: 4,
            map,
          });
          const bounds = new google.maps.LatLngBounds();
          path.forEach((p) => bounds.extend(p));
          map.fitBounds(bounds, 60);
        }
      }
    </script>
    <script src="https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&callback=initMap"></script>
  </body>
</html>`;
}

export default function OfferSheet({ offer, onAccept, onReject, busy }: Props) {
  const mapHtml = useMemo(() => (offer ? buildMapHtml(offer) : ''), [offer]);

  // Plain React Native Modal rather than @gorhom/bottom-sheet - the gesture-
  // handler/reanimated-driven sheet was presenting silently unreliably on
  // some devices (state updated, nothing visible, no error surfaced). This
  // has no such native-animation dependency, so it just works everywhere
  // Expo Go does. transparent + a bottom-docked card gives the same look;
  // no gesture-based dismiss is needed since this was already non-dismissable.
  return (
    <Modal visible={!!offer} transparent animationType="slide" onRequestClose={() => {}}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
        {offer && (
          <View className="bg-white rounded-t-3xl overflow-hidden" style={{ maxHeight: '80%' }}>
            <View className="h-64 w-full overflow-hidden">
              {GOOGLE_MAPS_API_KEY ? (
                <WebView
                  key={offer.restaurant_order_id}
                  originWhitelist={['*']}
                  source={{ html: mapHtml }}
                  scrollEnabled={false}
                />
              ) : (
                <View className="flex-1 items-center justify-center bg-gray-100">
                  <Text className="text-sm text-gray-500">Map unavailable - EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set</Text>
                </View>
              )}
            </View>

            <View className="gap-3 p-4">
              <Text className="text-lg font-semibold">{offer.restaurant_name}</Text>

              <View className="gap-1">
                <Text className="text-sm text-gray-600">Pickup: {offer.pickup.address}</Text>
                <Text className="text-sm text-gray-600">Drop: {offer.drop.address}</Text>
              </View>

              <View className="flex-row justify-between rounded-xl bg-gray-50 p-3">
                <View className="items-center">
                  <Text className="text-xs text-gray-500">Distance</Text>
                  <Text className="text-base font-semibold">
                    {(offer.route_distance_km ?? offer.distance_km).toFixed(1)} km
                  </Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs text-gray-500">ETA</Text>
                  <Text className="text-base font-semibold">
                    {offer.eta_minutes !== null ? `${offer.eta_minutes} min` : '—'}
                  </Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs text-gray-500">You earn</Text>
                  <Text className="text-base font-semibold text-green-700">₹{offer.payout_amount.toFixed(0)}</Text>
                </View>
              </View>

              <View className="flex-row gap-3">
                <Pressable className="flex-1 rounded-lg bg-black py-3" disabled={busy} onPress={onAccept}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Accept</Text>}
                </Pressable>
                <Pressable
                  className="flex-1 rounded-lg border border-gray-400 py-3"
                  disabled={busy}
                  onPress={onReject}
                >
                  <Text className="text-center font-semibold text-gray-700">Reject</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

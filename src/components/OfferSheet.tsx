import { useEffect, useMemo, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { Button, Stat } from '@/components/ui';
import { colors } from '@/theme';
import { decodePolyline } from '@/lib/polyline';
import { DEFAULT_OFFER_TIMEOUT_SECONDS, type DeliveryOffer } from '@/types/delivery';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

type Props = {
  offer: DeliveryOffer | null;
  onAccept: () => void;
  onReject: () => void;
  // Called when the countdown reaches zero. The backend moves on to the next
  // partner by itself, so this only needs to close the sheet locally.
  onExpire: () => void;
  busy: boolean;
};

// Counts down from the moment the offer reaches this device rather than from the
// server's offered_at, so a phone clock that is off can't shorten or stretch it.
// Rendered with key={order_id}, so every new offer starts a fresh countdown.
function OfferCountdown({ totalSeconds, onExpire }: { totalSeconds: number; onExpire: () => void }) {
  const [deadline] = useState(() => Date.now() + totalSeconds * 1000);
  const [remainingMs, setRemainingMs] = useState(totalSeconds * 1000);

  useEffect(() => {
    const id = setInterval(() => {
      const left = deadline - Date.now();
      if (left <= 0) {
        clearInterval(id);
        setRemainingMs(0);
        onExpire();
      } else {
        setRemainingMs(left);
      }
    }, 250);
    return () => clearInterval(id);
  }, [deadline, onExpire]);

  const seconds = Math.ceil(remainingMs / 1000);
  const urgent = seconds <= 5;

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-muted">Respond within</Text>
        <Text className={`text-sm font-extrabold ${urgent ? 'text-danger' : 'text-ink'}`}>{seconds}s</Text>
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-border">
        <View
          className={`h-2 rounded-full ${urgent ? 'bg-danger' : 'bg-primary'}`}
          style={{ width: `${Math.min(100, (remainingMs / (totalSeconds * 1000)) * 100)}%` }}
        />
      </View>
    </View>
  );
}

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
            strokeColor: '${colors.ink}',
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

export default function OfferSheet({ offer, onAccept, onReject, onExpire, busy }: Props) {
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
          <View className="bg-surface rounded-t-3xl overflow-hidden" style={{ maxHeight: '85%' }}>
            <View className="h-64 w-full overflow-hidden">
              {GOOGLE_MAPS_API_KEY ? (
                <WebView
                  key={offer.order_id}
                  originWhitelist={['*']}
                  source={{ html: mapHtml }}
                  scrollEnabled={false}
                />
              ) : (
                <View className="flex-1 items-center justify-center bg-background">
                  <Text className="text-sm text-muted">Map unavailable - EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set</Text>
                </View>
              )}
            </View>

            <View className="gap-4 p-5">
              <OfferCountdown
                key={offer.order_id}
                totalSeconds={offer.timeout_seconds ?? DEFAULT_OFFER_TIMEOUT_SECONDS}
                onExpire={onExpire}
              />

              <View className="flex-row items-center justify-between">
                <Text className="flex-1 text-xl font-extrabold text-ink">{offer.restaurant_name}</Text>
                <View className="rounded-full bg-primary-soft px-3 py-1">
                  <Text className="text-xs font-bold text-primary-dark">NEW ORDER</Text>
                </View>
              </View>

              <View className="gap-2">
                <View className="flex-row items-start gap-2">
                  <Ionicons name="storefront" size={16} color={colors.primary.DEFAULT} />
                  <Text className="flex-1 text-sm text-muted">{offer.pickup.address}</Text>
                </View>
                <View className="flex-row items-start gap-2">
                  <Ionicons name="location" size={16} color={colors.success} />
                  <Text className="flex-1 text-sm text-muted">{offer.drop.address}</Text>
                </View>
              </View>

              <View className="flex-row rounded-2xl bg-background p-4">
                <Stat label="Distance" value={`${(offer.route_distance_km ?? offer.distance_km).toFixed(1)} km`} />
                <Stat label="ETA" value={offer.eta_minutes !== null ? `${offer.eta_minutes} min` : '—'} />
                <Stat label="You earn" value={`₹${offer.payout_amount.toFixed(0)}`} tone="good" />
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Button label="Reject" variant="outline" disabled={busy} onPress={onReject} />
                </View>
                <View className="flex-[2]">
                  <Button label="Accept order" loading={busy} onPress={onAccept} />
                </View>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

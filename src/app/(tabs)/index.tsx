import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSessionStore } from '@/store/session';
import { useDeliveryStore } from '@/store/delivery';
import { useLocationTestStore } from '@/store/locationTest';
import {
  getFirebaseToken,
  getActiveOrder,
  acceptOffer,
  rejectOffer,
  updatePartnerStatus,
  cancelAcceptedDelivery,
  markDelivered,
  markPickedUp,
} from '@/lib/deliveryApi';
import { isFirebaseConfigured, signInToFirebase, watchOffers, writeTrackingLocation } from '@/lib/firebase';
import { useLocationWatcher } from '@/hooks/useLocationWatcher';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useRouteTracking } from '@/hooks/useRouteTracking';
import { useNavigationProgress } from '@/hooks/useNavigationProgress';
import { ApiError } from '@/lib/api';
import OfferSheet from '@/components/OfferSheet';
import HomeMap from '@/components/HomeMap';
import ActiveDeliveryMap, { MapPoint } from '@/components/ActiveDeliveryMap';
import NavigationBanner from '@/components/NavigationBanner';
import { Button, Field } from '@/components/ui';
import { colors } from '@/theme';
import type { DeliveryOffer } from '@/types/delivery';

const TRAIL_MAX_POINTS = 50;

type LatLng = { lat: number; lng: number };

export default function HomeScreen() {
  const { userId } = useSessionStore();
  const { activeOrder, acceptOrder, setActiveOrder, setStage, clearActiveOrder } = useDeliveryStore();
  const { testMode, testLocation, setTestMode, setTestLocation } = useLocationTestStore();

  // Offers also arrive as push notifications, so they reach a closed or locked phone.
  usePushNotifications(Boolean(userId));

  // Source of truth for "do I have an active delivery" is the server, not
  // any locally-persisted state (see store/delivery.ts) - fetched fresh on
  // every app launch.
  useEffect(() => {
    getActiveOrder()
      .then(({ active_order }) => setActiveOrder(active_order ?? undefined))
      .catch(() => {});
  }, [setActiveOrder]);

  const [isOnline, setIsOnline] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<DeliveryOffer | null>(null);
  const [offerBusy, setOfferBusy] = useState(false);
  const [firebaseDebug, setFirebaseDebug] = useState<string | null>(null);

  // Real GPS, used for the map/trail and for going online whenever test
  // mode is off.
  const [myLocation, setMyLocation] = useState<LatLng | null>(null);
  const [trail, setTrail] = useState<LatLng[]>([]);
  const [testModalVisible, setTestModalVisible] = useState(false);
  const [testLatInput, setTestLatInput] = useState('');
  const [testLngInput, setTestLngInput] = useState('');

  // Active-delivery action state - only relevant once an offer's accepted,
  // but no screen navigation happens for that anymore: this same screen
  // just switches what the map/bottom panel show, so accepting never
  // disrupts whichever location source (real GPS or test) you were using.
  const [actionLoading, setActionLoading] = useState(false);
  const [otp, setOtp] = useState('');
  // Navigation belongs to one leg of one delivery: it's keyed by order + stage,
  // so it switches itself off when the order ends or the destination changes
  // (pickup -> drop) and the driver explicitly starts the next leg.
  const [navigatingLeg, setNavigatingLeg] = useState<string | null>(null);
  const legKey = activeOrder ? `${activeOrder.order_id}:${activeOrder.stage}` : null;
  const navigating = legKey !== null && navigatingLeg === legKey;

  const currentLocation = testMode ? testLocation : myLocation;

  useLocationWatcher(!testMode, (lat, lng) => {
    setMyLocation({ lat, lng });
    setTrail((prev) => [...prev.slice(-(TRAIL_MAX_POINTS - 1)), { lat, lng }]);
    if (activeOrder?.stage === 'out_for_delivery') {
      writeTrackingLocation(activeOrder.order_id, lat, lng).catch(() => {});
    }
  });

  // Test mode has no live movement, so mirror a single position update to
  // Firebase once (real GPS keeps pushing continuously via the watcher above).
  useEffect(() => {
    if (!testMode || !testLocation || !activeOrder || activeOrder.stage !== 'out_for_delivery') return;
    writeTrackingLocation(activeOrder.order_id, testLocation.lat, testLocation.lng).catch(() => {});
  }, [testMode, testLocation, activeOrder?.stage, activeOrder?.order_id]);

  // Sign into Firebase once per session, so the RTDB offer feed can be read.
  useEffect(() => {
    if (!userId) return;
    if (!isFirebaseConfigured) {
      setFirebaseDebug('isFirebaseConfigured is false - EXPO_PUBLIC_FIREBASE_API_KEY or _DATABASE_URL is missing from the bundled .env');
      return;
    }
    let unsubscribe: (() => void) | undefined;
    setFirebaseDebug('Requesting firebase token...');

    getFirebaseToken()
      .then(async ({ firebase_token }) => {
        if (!firebase_token) {
          setFirebaseDebug('GET /auth/firebase-token returned no firebase_token (backend Firebase not configured?)');
          return;
        }
        setFirebaseDebug('Got token, signing into Firebase...');
        await signInToFirebase(firebase_token);
        setFirebaseDebug(`Signed in, watching /delivery_offers/${userId}`);
        unsubscribe = watchOffers(
          userId,
          (offers) => {
            setFirebaseDebug(`watchOffers fired: ${offers ? Object.keys(offers).length + ' offer(s)' : 'no offers'}`);
            if (!offers) {
              setOffer(null);
              return;
            }
            // Normally at most one offer sits here at a time, but Firebase
            // orders non-numeric keys lexicographically rather than by
            // insertion - if more than one is ever present (e.g. a stale one
            // that slipped through cleanup), pick the most recently written
            // one by offered_at rather than an arbitrary key.
            const entries = Object.entries(offers) as [string, DeliveryOffer][];
            const [orderId, latestOffer] = entries.reduce((latest, entry) =>
              entry[1].offered_at > latest[1].offered_at ? entry : latest
            );
            setOffer({ ...latestOffer, order_id: orderId });
          },
          (err) => {
            setFirebaseDebug(`RTDB read denied/failed: ${err.name}: ${err.message}`);
          },
        );
      })
      .catch((err) => {
        setFirebaseDebug(`Failed before watching offers: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
      });

    return () => unsubscribe?.();
  }, [userId]);

  // Heartbeat while idle-online: the backend treats a partner as stale (and
  // excludes them from matching) if it hasn't heard from them in ~90s, since
  // the app being force-closed never gets a chance to call status=offline.
  // Stops once an offer's accepted - the partner is "busy" then, not
  // online-idle, so there's nothing to heartbeat.
  useEffect(() => {
    if (!isOnline || !currentLocation || activeOrder) return;
    const { lat, lng } = currentLocation;
    const id = setInterval(() => {
      updatePartnerStatus({ status: 'online', lat, lng }).catch(() => {});
    }, 45000);
    return () => clearInterval(id);
  }, [isOnline, currentLocation, activeOrder]);

  // Route from the partner's current location to wherever they're currently
  // headed (restaurant while assigned, customer while out for delivery) -
  // only meaningful once there's an actual active order.
  const pickupPoint: MapPoint = activeOrder
    ? { lat: activeOrder.pickup.lat, lng: activeOrder.pickup.lng, label: 'P', title: 'Restaurant' }
    : { lat: 0, lng: 0, label: 'P', title: 'Restaurant' };
  const dropPoint: MapPoint | null =
    activeOrder && activeOrder.drop.lat !== null && activeOrder.drop.lng !== null
      ? { lat: activeOrder.drop.lat, lng: activeOrder.drop.lng, label: 'D', title: 'Customer' }
      : null;
  const destination = activeOrder?.stage === 'assigned' ? pickupPoint : dropPoint ?? pickupPoint;
  const otherPoint = activeOrder?.stage === 'assigned' ? dropPoint : pickupPoint;
  const { routePoints, route } = useRouteTracking(currentLocation, destination, Boolean(activeOrder), navigating);
  const progress = useNavigationProgress(route, currentLocation, destination, navigating);


  const toggleOnline = async (next: boolean) => {
    setError(null);
    setStatusLoading(true);
    try {
      if (next) {
        if (!currentLocation) {
          setError(testMode ? 'Set a test location first' : 'Waiting for device location...');
          return;
        }
        await updatePartnerStatus({ status: 'online', lat: currentLocation.lat, lng: currentLocation.lng });
      } else {
        await updatePartnerStatus({ status: 'offline' });
      }
      setIsOnline(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status');
    } finally {
      setStatusLoading(false);
    }
  };

  const openTestModal = () => {
    setTestLatInput(testLocation ? String(testLocation.lat) : '');
    setTestLngInput(testLocation ? String(testLocation.lng) : '');
    setTestModalVisible(true);
  };

  const handleToggleTestMode = (next: boolean) => {
    setTestMode(next);
    if (next) openTestModal();
  };

  const handleSetTestLocation = () => {
    const lat = parseFloat(testLatInput);
    const lng = parseFloat(testLngInput);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;
    setTestLocation({ lat, lng });
    setTestModalVisible(false);
  };

  const handleAccept = async () => {
    if (!offer) return;
    setOfferBusy(true);
    try {
      await acceptOffer(offer.order_id);
      acceptOrder(offer);
      setOffer(null);
      // The offer doesn't carry the customer's contact; pick it up from the server now that it's ours.
      getActiveOrder()
        .then(({ active_order }) => { if (active_order) setActiveOrder(active_order); })
        .catch(() => {});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to accept order');
    } finally {
      setOfferBusy(false);
    }
  };

  const handleReject = async () => {
    if (!offer) return;
    setOfferBusy(true);
    const rejected = offer;
    setOffer(null);
    try {
      await rejectOffer(rejected.order_id);
    } catch {
      // Best-effort - the offer will simply expire on the backend side if this fails.
    } finally {
      setOfferBusy(false);
    }
  };

  // The backend has already offered this order to the next partner by now, so
  // there is nothing to call - just close the sheet. Stable (no deps) because
  // the countdown's effect re-subscribes whenever this changes.
  const handleOfferExpired = useCallback(() => setOffer(null), []);

  // A 401 here (after api.ts already tried refreshing the access token and
  // retried once) isn't a token problem - it's the backend's "this order
  // isn't assigned to you" check failing, meaning our locally-persisted
  // activeOrder no longer matches server truth (e.g. it was reassigned,
  // cancelled, or manually reset elsewhere). Self-heal instead of leaving
  // the user stuck on a panel where every action just repeats the error.
  const handleServerError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof ApiError && err.status === 401) {
      clearActiveOrder();
      return;
    }
    setError(err instanceof ApiError ? err.message : fallbackMessage);
  };

  const handlePickedUp = async () => {
    if (!activeOrder) return;
    setError(null);
    setActionLoading(true);
    try {
      await markPickedUp(activeOrder.order_id);
      setStage('out_for_delivery');
    } catch (err) {
      handleServerError(err, 'Failed to update pickup status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!activeOrder) return;
    setError(null);
    setActionLoading(true);
    try {
      await cancelAcceptedDelivery(activeOrder.order_id);
      clearActiveOrder();
    } catch (err) {
      handleServerError(err, 'Failed to cancel this delivery');
    } finally {
      setActionLoading(false);
    }
  };

  const openNavigation = () => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=driving`;
    Linking.openURL(url).catch(() => {});
  };

  const handleDelivered = async () => {
    if (!activeOrder) return;
    setError(null);
    setActionLoading(true);
    try {
      await markDelivered(activeOrder.order_id, otp);
      clearActiveOrder();
      setOtp('');
    } catch (err) {
      handleServerError(err, 'Failed to confirm delivery');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-white">
      {activeOrder ? (
        <ActiveDeliveryMap
          partnerLocation={currentLocation}
          destination={destination}
          otherPoint={otherPoint}
          routePoints={routePoints}
          navigating={navigating}
        />
      ) : (
        <HomeMap location={currentLocation} trail={testMode ? [] : trail} />
      )}

      {activeOrder && navigating ? (
        <NavigationBanner
          progress={progress}
          destinationTitle={destination.title}
          loading={!route}
          onStop={() => setNavigatingLeg(null)}
        />
      ) : (
      /* Top-right test-mode toggle */
      <SafeAreaView className="absolute right-0 top-0 px-4 pt-2">
        <View className="flex-row items-center gap-2 rounded-full bg-surface/95 px-3 py-2 shadow-md shadow-ink/20">
          <Text className="text-sm font-semibold text-muted">Test</Text>
          <Switch
            value={testMode}
            onValueChange={handleToggleTestMode}
            trackColor={{ true: colors.primary.DEFAULT, false: colors.border }}
          />
          {testMode && (
            <Pressable onPress={openTestModal} hitSlop={8}>
              <Ionicons name="create-outline" size={18} color={colors.ink} />
            </Pressable>
          )}
        </View>
      </SafeAreaView>
      )}

      {/* Bottom panel: idle status, or the active delivery's details/actions */}
      <SafeAreaView className="absolute bottom-0 w-full px-4 pb-2">
        <View className="gap-3 rounded-3xl bg-surface/95 p-5 shadow-xl shadow-ink/20">
          {activeOrder ? (
            <>
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 text-lg font-extrabold text-ink">{activeOrder.restaurant_name}</Text>
                <View className="rounded-full bg-primary-soft px-3 py-1">
                  <Text className="text-xs font-bold text-primary-dark">
                    {activeOrder.stage === 'assigned' ? 'HEADING TO PICKUP' : 'OUT FOR DELIVERY'}
                  </Text>
                </View>
              </View>
              <View className="gap-1.5">
                <View className="flex-row items-start gap-2">
                  <Ionicons name="storefront" size={14} color={colors.primary.DEFAULT} />
                  <Text className="flex-1 text-xs text-muted">{activeOrder.pickup.address}</Text>
                </View>
                <View className="flex-row items-start gap-2">
                  <Ionicons name="location" size={14} color={colors.success} />
                  <Text className="flex-1 text-xs text-muted">{activeOrder.drop.address}</Text>
                </View>
              </View>

              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Button
                    label={navigating ? 'Stop navigation' : `Navigate to ${destination.title}`}
                    variant={navigating ? 'outline' : 'dark'}
                    onPress={() => setNavigatingLeg(navigating ? null : legKey)}
                  />
                </View>
                <Pressable
                  className="items-center justify-center rounded-2xl border border-border px-4 active:opacity-80"
                  onPress={openNavigation}
                >
                  <Ionicons name="open-outline" size={20} color={colors.ink} />
                </Pressable>
                {activeOrder.contact_phone ? (
                  <Pressable
                    className="items-center justify-center rounded-2xl border border-border px-4 active:opacity-80"
                    accessibilityLabel={`Call ${activeOrder.contact_name || 'customer'}`}
                    onPress={() => Linking.openURL(`tel:${activeOrder.contact_phone}`).catch(() => {})}
                  >
                    <Ionicons name="call" size={20} color={colors.success} />
                  </Pressable>
                ) : null}
              </View>
              {activeOrder.contact_name ? (
                <Text className="text-xs text-muted">Deliver to: {activeOrder.contact_name}</Text>
              ) : null}

              {error ? <Text className="text-sm text-danger">{error}</Text> : null}

              {activeOrder.stage === 'assigned' ? (
                <View className="gap-2">
                  <Button label="Picked up" loading={actionLoading} onPress={handlePickedUp} />
                  <Button label="Cancel (e.g. stuck in traffic)" variant="danger" disabled={actionLoading} onPress={handleCancel} />
                </View>
              ) : (
                <View className="gap-2">
                  <Field
                    keyboardType="number-pad"
                    maxLength={4}
                    value={otp}
                    onChangeText={setOtp}
                    placeholder="Enter delivery OTP from the customer"
                  />
                  <Button label="Mark delivered" loading={actionLoading} disabled={otp.length < 4} onPress={handleDelivered} />
                </View>
              )}
            </>
          ) : (
            <>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3">
                  <View className={`h-3 w-3 rounded-full ${isOnline ? 'bg-success' : 'bg-subtle'}`} />
                  <View>
                    <Text className="text-lg font-extrabold text-ink">{isOnline ? "You're online" : "You're offline"}</Text>
                    <Text className="text-xs text-muted">
                      {isOnline ? 'Waiting for delivery requests' : 'Go online to start receiving orders'}
                    </Text>
                  </View>
                </View>
                {statusLoading ? (
                  <ActivityIndicator color={colors.primary.DEFAULT} />
                ) : (
                  <Switch
                    value={isOnline}
                    onValueChange={toggleOnline}
                    trackColor={{ true: colors.success, false: colors.border }}
                  />
                )}
              </View>
              {error ? <Text className="text-sm text-danger">{error}</Text> : null}
              {firebaseDebug ? (
                <Text selectable className="rounded-xl bg-background p-2 text-xs text-muted">
                  {firebaseDebug}
                </Text>
              ) : null}
            </>
          )}
        </View>
      </SafeAreaView>

      {/* Test-coordinate entry popup */}
      <Modal visible={testModalVisible} transparent animationType="fade" onRequestClose={() => setTestModalVisible(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full gap-3 rounded-3xl bg-surface p-5">
            <Text className="text-lg font-extrabold text-ink">Set test location</Text>
            <Field
              value={testLatInput}
              onChangeText={setTestLatInput}
              keyboardType="numbers-and-punctuation"
              placeholder="Latitude e.g. 12.9121"
            />
            <Field
              value={testLngInput}
              onChangeText={setTestLngInput}
              keyboardType="numbers-and-punctuation"
              placeholder="Longitude e.g. 77.6444"
            />
            <View className="flex-row gap-3 pt-1">
              <View className="flex-1">
                <Button
                  label="Cancel"
                  variant="outline"
                  onPress={() => {
                    setTestModalVisible(false);
                    if (!testLocation) setTestMode(false);
                  }}
                />
              </View>
              <View className="flex-1">
                <Button label="Set" onPress={handleSetTestLocation} />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <OfferSheet
        offer={offer}
        onAccept={handleAccept}
        onReject={handleReject}
        onExpire={handleOfferExpired}
        busy={offerBusy}
      />
    </View>
  );
}

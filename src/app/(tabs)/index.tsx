import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Switch, Text, TextInput, View } from 'react-native';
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
import { useRouteTracking } from '@/hooks/useRouteTracking';
import { useNavigationProgress } from '@/hooks/useNavigationProgress';
import { ApiError } from '@/lib/api';
import OfferSheet from '@/components/OfferSheet';
import HomeMap from '@/components/HomeMap';
import ActiveDeliveryMap, { MapPoint } from '@/components/ActiveDeliveryMap';
import NavigationBanner from '@/components/NavigationBanner';
import type { DeliveryOffer } from '@/types/delivery';

const TRAIL_MAX_POINTS = 50;

type LatLng = { lat: number; lng: number };

export default function HomeScreen() {
  const { userId } = useSessionStore();
  const { activeOrder, acceptOrder, setActiveOrder, setStage, clearActiveOrder } = useDeliveryStore();
  const { testMode, testLocation, setTestMode, setTestLocation } = useLocationTestStore();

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
  const legKey = activeOrder ? `${activeOrder.restaurant_order_id}:${activeOrder.stage}` : null;
  const navigating = legKey !== null && navigatingLeg === legKey;

  const currentLocation = testMode ? testLocation : myLocation;

  useLocationWatcher(!testMode, (lat, lng) => {
    setMyLocation({ lat, lng });
    setTrail((prev) => [...prev.slice(-(TRAIL_MAX_POINTS - 1)), { lat, lng }]);
    if (activeOrder?.stage === 'out_for_delivery') {
      writeTrackingLocation(activeOrder.restaurant_order_id, lat, lng).catch(() => {});
    }
  });

  // Test mode has no live movement, so mirror a single position update to
  // Firebase once (real GPS keeps pushing continuously via the watcher above).
  useEffect(() => {
    if (!testMode || !testLocation || !activeOrder || activeOrder.stage !== 'out_for_delivery') return;
    writeTrackingLocation(activeOrder.restaurant_order_id, testLocation.lat, testLocation.lng).catch(() => {});
  }, [testMode, testLocation, activeOrder?.stage, activeOrder?.restaurant_order_id]);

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
            const [restaurantOrderId, latestOffer] = entries.reduce((latest, entry) =>
              entry[1].offered_at > latest[1].offered_at ? entry : latest
            );
            setOffer({ ...latestOffer, restaurant_order_id: restaurantOrderId });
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
      await acceptOffer(offer.restaurant_order_id);
      acceptOrder(offer);
      setOffer(null);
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
      await rejectOffer(rejected.restaurant_order_id);
    } catch {
      // Best-effort - the offer will simply expire on the backend side if this fails.
    } finally {
      setOfferBusy(false);
    }
  };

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
      await markPickedUp(activeOrder.restaurant_order_id);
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
      await cancelAcceptedDelivery(activeOrder.restaurant_order_id);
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
      await markDelivered(activeOrder.restaurant_order_id, otp);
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
        <View className="flex-row items-center gap-2 rounded-full bg-white/95 px-3 py-2 shadow">
          <Text className="text-sm font-medium text-gray-700">Test</Text>
          <Switch value={testMode} onValueChange={handleToggleTestMode} />
          {testMode && (
            <Pressable onPress={openTestModal} hitSlop={8}>
              <Ionicons name="create-outline" size={18} color="#374151" />
            </Pressable>
          )}
        </View>
      </SafeAreaView>
      )}

      {/* Bottom panel: idle status, or the active delivery's details/actions */}
      <SafeAreaView className="absolute bottom-0 w-full px-4 pb-2">
        <View className="gap-2 rounded-2xl bg-white/95 p-4 shadow">
          {activeOrder ? (
            <>
              <Text className="text-lg font-bold">{activeOrder.restaurant_name}</Text>
              <Text className="text-sm text-gray-500">
                {activeOrder.stage === 'assigned' ? 'Heading to pickup' : 'Out for delivery'}
              </Text>
              <Text className="text-xs text-gray-600">Pickup: {activeOrder.pickup.address}</Text>
              <Text className="text-xs text-gray-600">Drop: {activeOrder.drop.address}</Text>

              <View className="flex-row gap-2">
                <Pressable
                  className={`flex-1 rounded-lg py-2 ${navigating ? 'border border-blue-500' : 'bg-blue-600'}`}
                  onPress={() => setNavigatingLeg(navigating ? null : legKey)}
                >
                  <Text className={`text-center font-semibold ${navigating ? 'text-blue-600' : 'text-white'}`}>
                    {navigating ? 'Stop navigation' : `Start navigation to ${destination.title}`}
                  </Text>
                </Pressable>
                <Pressable className="rounded-lg border border-gray-300 px-3 py-2" onPress={openNavigation}>
                  <Ionicons name="open-outline" size={20} color="#374151" />
                </Pressable>
              </View>

              {error ? <Text className="text-sm text-red-600">{error}</Text> : null}

              {activeOrder.stage === 'assigned' ? (
                <View className="gap-2 pt-1">
                  <Pressable className="rounded-lg bg-black py-3" disabled={actionLoading} onPress={handlePickedUp}>
                    {actionLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text className="text-center font-semibold text-white">Picked Up</Text>
                    )}
                  </Pressable>
                  <Pressable
                    className="rounded-lg border border-red-400 py-3"
                    disabled={actionLoading}
                    onPress={handleCancel}
                  >
                    <Text className="text-center font-semibold text-red-600">Cancel (e.g. stuck in traffic)</Text>
                  </Pressable>
                </View>
              ) : (
                <View className="gap-2 pt-1">
                  <TextInput
                    className="rounded-lg border border-gray-300 px-4 py-3 text-base"
                    keyboardType="number-pad"
                    maxLength={4}
                    value={otp}
                    onChangeText={setOtp}
                    placeholder="Enter delivery OTP from the customer"
                  />
                  <Pressable
                    className="rounded-lg bg-black py-3"
                    disabled={actionLoading || otp.length < 4}
                    onPress={handleDelivered}
                  >
                    {actionLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text className="text-center font-semibold text-white">Mark Delivered</Text>
                    )}
                  </Pressable>
                </View>
              )}
            </>
          ) : (
            <>
              <View className="flex-row items-center justify-between">
                <Text className="text-base font-medium">{isOnline ? 'Online' : 'Offline'}</Text>
                {statusLoading ? <ActivityIndicator /> : <Switch value={isOnline} onValueChange={toggleOnline} />}
              </View>
              {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
              {firebaseDebug ? (
                <Text selectable className="rounded-lg bg-gray-100 p-2 text-xs text-gray-700">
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
          <View className="w-full gap-3 rounded-2xl bg-white p-5">
            <Text className="text-base font-semibold">Set test location</Text>
            <TextInput
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              value={testLatInput}
              onChangeText={setTestLatInput}
              keyboardType="numbers-and-punctuation"
              placeholder="Latitude e.g. 12.9121"
            />
            <TextInput
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              value={testLngInput}
              onChangeText={setTestLngInput}
              keyboardType="numbers-and-punctuation"
              placeholder="Longitude e.g. 77.6444"
            />
            <View className="flex-row gap-3 pt-1">
              <Pressable
                className="flex-1 rounded-lg border border-gray-300 py-2.5"
                onPress={() => {
                  setTestModalVisible(false);
                  if (!testLocation) setTestMode(false);
                }}
              >
                <Text className="text-center font-medium text-gray-700">Cancel</Text>
              </Pressable>
              <Pressable className="flex-1 rounded-lg bg-black py-2.5" onPress={handleSetTestLocation}>
                <Text className="text-center font-medium text-white">Set</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <OfferSheet offer={offer} onAccept={handleAccept} onReject={handleReject} busy={offerBusy} />
    </View>
  );
}

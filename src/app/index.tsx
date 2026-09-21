import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSessionStore } from '@/store/session';
import { useDeliveryStore } from '@/store/delivery';
import { getFirebaseToken, acceptOffer, pingLocation, rejectOffer, updatePartnerStatus } from '@/lib/deliveryApi';
import { isFirebaseConfigured, signInToFirebase, signOutOfFirebase, watchOffers } from '@/lib/firebase';
import { useLocationWatcher, getCurrentPosition } from '@/hooks/useLocationWatcher';
import { ApiError } from '@/lib/api';
import type { DeliveryOffer } from '@/types/delivery';

export default function HomeScreen() {
  const { hasHydrated, accessToken, userId, needsRegistration, phone, logout } = useSessionStore();
  const { activeOrder, acceptOrder, clearActiveOrder } = useDeliveryStore();
  const router = useRouter();

  const [isOnline, setIsOnline] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<DeliveryOffer | null>(null);
  const [offerBusy, setOfferBusy] = useState(false);

  const ready = hasHydrated && Boolean(accessToken) && !needsRegistration;

  // Sign into Firebase once per session, so the RTDB offer feed can be read.
  useEffect(() => {
    if (!ready || !userId || !isFirebaseConfigured) return;
    let unsubscribe: (() => void) | undefined;

    getFirebaseToken()
      .then(async ({ firebase_token }) => {
        if (!firebase_token) return;
        await signInToFirebase(firebase_token);
        unsubscribe = watchOffers(userId, (offers) => {
          if (!offers) {
            setOffer(null);
            return;
          }
          const [restaurantOrderId, firstOffer] = Object.entries(offers)[0] as [string, DeliveryOffer];
          setOffer({ ...firstOffer, restaurant_order_id: restaurantOrderId });
        });
      })
      .catch(() => {
        // Tracking/offers just won't be available this session; the rest of the app still works.
      });

    return () => unsubscribe?.();
  }, [ready, userId]);

  // Only ping the backend while online AND not already on a delivery - once
  // busy, location goes straight to Firebase from the active-delivery screen.
  useLocationWatcher(isOnline && !activeOrder, (lat, lng) => {
    pingLocation(lat, lng).catch(() => {});
  });

  useEffect(() => {
    if (ready && activeOrder) {
      router.replace('/delivery/active');
    }
  }, [ready, activeOrder, router]);

  if (!hasHydrated) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (!accessToken) {
    return <Redirect href="/login" />;
  }

  if (needsRegistration) {
    return <Redirect href="/register" />;
  }

  const toggleOnline = async (next: boolean) => {
    setError(null);
    setStatusLoading(true);
    try {
      if (next) {
        const position = await getCurrentPosition();
        if (!position) {
          setError('Location permission is required to go online');
          return;
        }
        await updatePartnerStatus({ status: 'online', lat: position.lat, lng: position.lng });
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

  const handleLogout = () => {
    signOutOfFirebase().catch(() => {});
    clearActiveOrder();
    logout();
  };

  return (
    <SafeAreaView className="flex-1 items-center justify-center gap-4 px-6">
      <Text className="text-lg font-semibold">Logged in as {phone}</Text>

      <View className="flex-row items-center gap-3">
        <Text className="text-base">{isOnline ? 'Online' : 'Offline'}</Text>
        {statusLoading ? <ActivityIndicator /> : <Switch value={isOnline} onValueChange={toggleOnline} />}
      </View>

      {error ? <Text className="text-center text-sm text-red-600">{error}</Text> : null}

      {offer ? (
        <View className="w-full gap-3 rounded-xl border border-gray-300 p-4">
          <Text className="text-base font-semibold">New delivery: {offer.restaurant_name}</Text>
          <Text className="text-sm text-gray-600">{offer.distance_km.toFixed(1)} km away</Text>
          <Text className="text-sm text-gray-600">Pickup: {offer.pickup.address}</Text>
          <Text className="text-sm text-gray-600">Drop: {offer.drop.address}</Text>
          <View className="flex-row gap-3">
            <Pressable
              className="flex-1 rounded-lg bg-black py-3"
              disabled={offerBusy}
              onPress={handleAccept}
            >
              <Text className="text-center font-semibold text-white">Accept</Text>
            </Pressable>
            <Pressable
              className="flex-1 rounded-lg border border-gray-400 py-3"
              disabled={offerBusy}
              onPress={handleReject}
            >
              <Text className="text-center font-semibold text-gray-700">Reject</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Pressable className="rounded-lg bg-red-500 px-4 py-2" onPress={handleLogout}>
        <Text className="font-semibold text-white">Logout</Text>
      </Pressable>
    </SafeAreaView>
  );
}

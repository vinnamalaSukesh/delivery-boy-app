import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDeliveryStore } from '@/store/delivery';
import { markDelivered, markPickedUp } from '@/lib/deliveryApi';
import { writeTrackingLocation } from '@/lib/firebase';
import { useLocationWatcher } from '@/hooks/useLocationWatcher';
import { ApiError } from '@/lib/api';

export default function ActiveDeliveryScreen() {
  const router = useRouter();
  const { activeOrder, setStage, clearActiveOrder } = useDeliveryStore();

  const [loading, setLoading] = useState(false);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Once picked up, location goes straight to Firebase - no backend relay.
  useLocationWatcher(activeOrder?.stage === 'out_for_delivery', (lat, lng) => {
    if (activeOrder) writeTrackingLocation(activeOrder.restaurant_order_id, lat, lng).catch(() => {});
  });

  if (!activeOrder) {
    return <Redirect href="/" />;
  }

  const handlePickedUp = async () => {
    setError(null);
    setLoading(true);
    try {
      await markPickedUp(activeOrder.restaurant_order_id);
      setStage('out_for_delivery');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update pickup status');
    } finally {
      setLoading(false);
    }
  };

  const handleDelivered = async () => {
    setError(null);
    setLoading(true);
    try {
      await markDelivered(activeOrder.restaurant_order_id, otp);
      clearActiveOrder();
      router.replace('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to confirm delivery');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 gap-4 px-6 pt-6">
      <Text className="text-2xl font-bold">{activeOrder.restaurant_name}</Text>
      <Text className="text-sm text-gray-500">
        {activeOrder.stage === 'assigned' ? 'Heading to pickup' : 'Out for delivery'}
      </Text>

      <View className="gap-2 rounded-xl border border-gray-300 p-4">
        <Text className="text-sm font-semibold text-gray-700">Pickup</Text>
        <Text className="text-base">{activeOrder.pickup.address}</Text>
      </View>

      <View className="gap-2 rounded-xl border border-gray-300 p-4">
        <Text className="text-sm font-semibold text-gray-700">Drop</Text>
        <Text className="text-base">{activeOrder.drop.address}</Text>
      </View>

      {error ? <Text className="text-center text-sm text-red-600">{error}</Text> : null}

      {activeOrder.stage === 'assigned' ? (
        <Pressable className="rounded-lg bg-black py-3" disabled={loading} onPress={handlePickedUp}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Picked Up</Text>}
        </Pressable>
      ) : (
        <View className="gap-3">
          <Text className="text-sm text-gray-600">Enter the delivery OTP from the customer</Text>
          <TextInput
            className="rounded-lg border border-gray-300 px-4 py-3 text-base"
            keyboardType="number-pad"
            maxLength={4}
            value={otp}
            onChangeText={setOtp}
            placeholder="OTP"
          />
          <Pressable className="rounded-lg bg-black py-3" disabled={loading || otp.length < 4} onPress={handleDelivered}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Mark Delivered</Text>}
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { useSessionStore } from '@/store/session';
import { VEHICLE_TYPES } from '@/types/onboarding';
import type { RegisterDeliveryPartnerPayload, RegisterDeliveryPartnerResponse } from '@/types/auth';

// Only the account basics live here. Documents, vehicle, licence, insurance and bank
// details are collected next on the onboarding screen.
export default function RegisterScreen() {
  const router = useRouter();
  const phone = useSessionStore((state) => state.phone);
  const completeRegistration = useSessionStore((state) => state.completeRegistration);

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [vehicleType, setVehicleType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isComplete = name.trim().length > 0 && city.trim().length > 0 && vehicleType.length > 0;

  const fillTestData = () => {
    setName('Ravi Kumar');
    setCity('Bengaluru');
    setVehicleType('bike');
  };

  const submit = async () => {
    if (!phone) return;
    setError(null);
    setLoading(true);
    try {
      const payload: RegisterDeliveryPartnerPayload = {
        name: name.trim(),
        phone,
        city: city.trim(),
        vehicle_type: vehicleType,
      };
      const res = await apiRequest<RegisterDeliveryPartnerResponse>('/auth/delivery/register', {
        method: 'POST',
        body: payload,
        auth: true,
      });
      completeRegistration(res.onboarding_status);
      router.replace('/onboarding');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView className="flex-1 px-6 pt-6" contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Text className="mb-2 text-2xl font-bold">Create your account</Text>
        <Text className="mb-6 text-sm text-gray-500">You will add your documents and bank details in the next step.</Text>

        {__DEV__ ? (
          <TouchableOpacity className="mb-4 rounded-lg border border-dashed border-gray-400 py-2" onPress={fillTestData}>
            <Text className="text-center text-sm font-semibold text-gray-600">Fill test data</Text>
          </TouchableOpacity>
        ) : null}

        <TextInput
          className="mb-4 rounded-lg border border-gray-300 px-4 py-3 text-base"
          value={name}
          onChangeText={setName}
          placeholder="Full name"
        />
        <TextInput
          className="mb-4 rounded-lg border border-gray-300 px-4 py-3 text-base"
          value={city}
          onChangeText={setCity}
          placeholder="City"
        />

        <Text className="mb-2 text-sm font-semibold text-gray-700">Vehicle type</Text>
        <View className="mb-6 flex-row flex-wrap gap-2">
          {VEHICLE_TYPES.map((type) => (
            <TouchableOpacity
              key={type}
              onPress={() => setVehicleType(type)}
              className={`rounded-full border px-4 py-2 ${vehicleType === type ? 'border-black bg-black' : 'border-gray-300'}`}
            >
              <Text className={`text-sm font-medium capitalize ${vehicleType === type ? 'text-white' : 'text-gray-700'}`}>{type}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity className="rounded-lg bg-black py-3" disabled={loading || !isComplete} onPress={submit}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Continue</Text>}
        </TouchableOpacity>

        {error ? <Text className="mt-4 text-center text-sm text-red-600">{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

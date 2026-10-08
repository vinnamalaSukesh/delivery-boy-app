import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { getCurrentPosition } from '@/hooks/useLocationWatcher';
import { useSessionStore } from '@/store/session';
import { VEHICLE_TYPES } from '@/types/onboarding';
import type {
  RegisterDeliveryPartnerPayload,
  RegisterDeliveryPartnerResponse,
  SignupRegion,
  SignupRegionsResponse,
} from '@/types/auth';

// Only the account basics live here. Documents, vehicle, licence, insurance and bank
// details are collected next on the onboarding screen.
export default function RegisterScreen() {
  const router = useRouter();
  const phone = useSessionStore((state) => state.phone);
  const completeRegistration = useSessionStore((state) => state.completeRegistration);

  const [name, setName] = useState('');
  const [regions, setRegions] = useState<SignupRegion[]>([]);
  const [regionId, setRegionId] = useState('');
  const [suggestedId, setSuggestedId] = useState<string | null>(null);
  const [vehicleType, setVehicleType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRegion = regions.find((r) => r.id === regionId);
  const isComplete = name.trim().length > 0 && regionId.length > 0 && vehicleType.length > 0;

  // Ask the server which region the rider is standing in and pre-select it. If location
  // is denied or they are outside every region, they just pick from the list.
  useEffect(() => {
    (async () => {
      try {
        const position = await getCurrentPosition().catch(() => null);
        const query = position ? `?lat=${position.lat}&lng=${position.lng}` : '';
        const data = await apiRequest<SignupRegionsResponse>(`/auth/delivery/regions${query}`);
        setRegions(data.regions);
        setSuggestedId(data.suggested_region_id);
        if (data.suggested_region_id) setRegionId(data.suggested_region_id);
      } catch {
        setError('Could not load service areas');
      }
    })();
  }, []);

  const fillTestData = () => {
    setName('Ravi Kumar');
    setRegionId(regions[0]?.id ?? '');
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
        city: selectedRegion?.name ?? '',
        region_id: regionId,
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

        <Text className="mb-2 text-sm font-semibold text-gray-700">Service area</Text>
        <View className="mb-2 flex-row flex-wrap gap-2">
          {regions.map((region) => (
            <TouchableOpacity
              key={region.id}
              onPress={() => setRegionId(region.id)}
              className={`rounded-full border px-4 py-2 ${regionId === region.id ? 'border-black bg-black' : 'border-gray-300'}`}
            >
              <Text className={`text-sm font-medium ${regionId === region.id ? 'text-white' : 'text-gray-700'}`}>{region.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text className="mb-4 text-xs text-gray-500">
          {selectedRegion
            ? `${selectedRegion.id === suggestedId ? 'Based on your location. ' : ''}${selectedRegion.description || 'Deliveries in this area.'}`
            : 'Pick the area you will deliver in.'}
        </Text>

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

import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { getCurrentPosition } from '@/hooks/useLocationWatcher';
import { useSessionStore } from '@/store/session';
import { colors } from '@/theme';
import { Button, Chip, Field } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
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
  const [regionsLoading, setRegionsLoading] = useState(true);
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
      } finally {
        setRegionsLoading(false);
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

  // Hold the form back until the location lookup and region list are done, so the
  // suggested service area is already selected when the rider first sees it.
  if (regionsLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
        <Text className="text-sm text-muted">Finding service areas near you...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View className="rounded-b-[36px] bg-primary px-6 pb-8 pt-20">
          <View className="mb-3 h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            <Ionicons name="person-add" size={24} color={colors.surface} />
          </View>
          <Text className="text-2xl font-extrabold text-white">Create your account</Text>
          <Text className="mt-1 text-sm text-white/80">Documents and bank details come in the next step.</Text>
        </View>

        <View className="-mt-4 mx-4 gap-5 rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
          {__DEV__ ? (
            <TouchableOpacity className="rounded-2xl border border-dashed border-border py-2.5" onPress={fillTestData}>
              <Text className="text-center text-sm font-semibold text-muted">Fill test data</Text>
            </TouchableOpacity>
          ) : null}

          <Field label="Full name" value={name} onChangeText={setName} placeholder="As on your ID" />

          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wide text-muted">Service area</Text>
            <View className="flex-row flex-wrap gap-2">
              {regions.map((region) => (
                <Chip key={region.id} label={region.name} selected={regionId === region.id} onPress={() => setRegionId(region.id)} />
              ))}
            </View>
            <Text className="text-xs text-muted">
              {selectedRegion
                ? `${selectedRegion.id === suggestedId ? 'Based on your location. ' : ''}${selectedRegion.description || 'Deliveries in this area.'}`
                : 'Pick the area you will deliver in.'}
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wide text-muted">Vehicle type</Text>
            <View className="flex-row flex-wrap gap-2">
              {VEHICLE_TYPES.map((type) => (
                <Chip key={type} label={type} selected={vehicleType === type} onPress={() => setVehicleType(type)} capitalize />
              ))}
            </View>
          </View>

          <Button label="Continue" loading={loading} disabled={!isComplete} onPress={submit} />

          {error ? <Text className="text-center text-sm text-danger">{error}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

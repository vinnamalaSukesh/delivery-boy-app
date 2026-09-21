import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { useSessionStore } from '@/store/session';
import type { RegisterDeliveryPartnerPayload, RegisterDeliveryPartnerResponse } from '@/types/auth';

const FIELDS: { key: keyof RegisterDeliveryPartnerPayload; label: string; placeholder: string }[] = [
  { key: 'name', label: 'Full name', placeholder: 'Your name' },
  { key: 'city', label: 'City', placeholder: 'Your city' },
  { key: 'vehicle_type', label: 'Vehicle type', placeholder: 'e.g. Bike, Scooter' },
  { key: 'vehicle_number', label: 'Vehicle number', placeholder: 'e.g. KA01AB1234' },
  { key: 'driving_license', label: 'Driving license', placeholder: 'License document/URL' },
  { key: 'driving_liscence_number', label: 'Driving license number', placeholder: 'License number' },
];

export default function RegisterScreen() {
  const router = useRouter();
  const phone = useSessionStore((state) => state.phone);
  const completeRegistration = useSessionStore((state) => state.completeRegistration);

  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isComplete = FIELDS.every((field) => (form[field.key] ?? '').trim().length > 0);

  const fillTestData = () => {
    setForm({
      name: 'Ravi Kumar',
      city: 'Bengaluru',
      vehicle_type: 'Bike',
      vehicle_number: 'KA01AB1234',
      driving_license: 'https://example.com/uploads/dl_ravi.jpg',
      driving_liscence_number: 'KA0120210001234',
    });
  };

  const submit = async () => {
    if (!phone) return;
    setError(null);
    setLoading(true);
    try {
      const payload: RegisterDeliveryPartnerPayload = {
        name: form.name,
        phone,
        city: form.city,
        vehicle_type: form.vehicle_type,
        vehicle_number: form.vehicle_number,
        driving_license: form.driving_license,
        driving_liscence_number: form.driving_liscence_number,
      };
      await apiRequest<RegisterDeliveryPartnerResponse>('/auth/delivery/register', {
        method: 'POST',
        body: payload,
        auth: true,
      });
      completeRegistration();
      router.replace('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView className="flex-1 px-6 pt-6" contentContainerStyle={{ paddingBottom: 32 }}>
        <Text className="mb-6 text-2xl font-bold">Complete your profile</Text>

        {__DEV__ ? (
          <TouchableOpacity className="mb-4 rounded-lg border border-dashed border-gray-400 py-2" onPress={fillTestData}>
            <Text className="text-center text-sm font-semibold text-gray-600">Fill test data</Text>
          </TouchableOpacity>
        ) : null}

        {FIELDS.map((field) => (
          <TextInput
            key={field.key}
            className="mb-4 rounded-lg border border-gray-300 px-4 py-3 text-base"
            value={form[field.key] ?? ''}
            onChangeText={(text) => setForm((prev) => ({ ...prev, [field.key]: text }))}
            placeholder={field.placeholder}
          />
        ))}

        <TouchableOpacity className="rounded-lg bg-black py-3" disabled={loading || !isComplete} onPress={submit}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Register</Text>}
        </TouchableOpacity>

        {error ? <Text className="mt-4 text-center text-sm text-red-600">{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
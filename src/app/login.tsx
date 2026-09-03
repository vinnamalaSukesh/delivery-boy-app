import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError } from '@/lib/api';
import { useSessionStore } from '@/store/session';
import type { SendOtpResponse, VerifyOtpResponse } from '@/types/auth';

type Step = 'PHONE' | 'OTP';

export default function LoginScreen() {
  const router = useRouter();
  const setSession = useSessionStore((state) => state.setSession);

  const [step, setStep] = useState<Step>('PHONE');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendOtp = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<SendOtpResponse>('/auth/send-otp', {
        method: 'POST',
        body: { phone_number: phone },
      });
      
      setStep('OTP');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<VerifyOtpResponse>('/auth/delivery/verify-otp', {
        method: 'POST',
        body: { phone_number: phone, otp_code: otp },
      });
      setSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        userId: data.user_id,
        phone,
        needsRegistration: data.needs_registration,
      });
      router.replace(data.needs_registration ? '/register' : '/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to verify OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 justify-center px-6">
      <Text className="mb-6 text-2xl font-bold">Delivery Partner Login</Text>

      {step === 'PHONE' ? (
        <>
          <Text className="mb-2 text-sm text-gray-600">Phone number</Text>
          <TextInput
            className="mb-4 rounded-lg border border-gray-300 px-4 py-3 text-base"
            keyboardType="number-pad"
            maxLength={10}
            value={phone}
            onChangeText={setPhone}
            placeholder="10-digit phone number"
          />
          <TouchableOpacity
            className="rounded-lg bg-black py-3"
            disabled={loading || phone.length !== 10}
            onPress={sendOtp}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Send OTP</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text className="mb-2 text-sm text-gray-600">Enter the OTP sent to {phone}</Text>
          <TextInput
            className="mb-4 rounded-lg border border-gray-300 px-4 py-3 text-base"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={setOtp}
            placeholder="OTP"
          />
          <TouchableOpacity
            className="rounded-lg bg-black py-3"
            disabled={loading || otp.length < 4}
            onPress={verifyOtp}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-semibold text-white">Verify</Text>}
          </TouchableOpacity>
          <TouchableOpacity className="mt-4" onPress={() => setStep('PHONE')}>
            <Text className="text-center text-sm text-gray-600">Change phone number</Text>
          </TouchableOpacity>
        </>
      )}

      {error ? <Text className="mt-4 text-center text-sm text-red-600">{error}</Text> : null}
    </SafeAreaView>
  );
}
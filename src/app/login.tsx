import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, ApiError, BASE_URL } from '@/lib/api';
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
  const [debugInfo, setDebugInfo] = useState<string | null>(null);

  const describeFailure = (path: string, body: unknown, err: unknown) => {
    const lines = [
      `URL: POST ${BASE_URL}${path}`,
      `Payload: ${JSON.stringify(body)}`,
    ];
    if (err instanceof ApiError) {
      lines.push(`HTTP status: ${err.status}`, `Server message: ${err.message}`);
    } else if (err instanceof Error) {
      lines.push(`Error type: ${err.name}`, `Error message: ${err.message}`);
      if (err.stack) lines.push(`Stack: ${err.stack}`);
    } else {
      lines.push(`Unknown error: ${String(err)}`);
    }
    return lines.join('\n');
  };

  const sendOtp = async () => {
    setError(null);
    setDebugInfo(null);
    setLoading(true);
    const body = { phone_number: phone };
    try {
      await apiRequest<SendOtpResponse>('/auth/send-otp', {
        method: 'POST',
        body,
      });

      setStep('OTP');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP');
      setDebugInfo(describeFailure('/auth/send-otp', body, err));
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setError(null);
    setDebugInfo(null);
    setLoading(true);
    const body = { phone_number: phone, otp_code: otp };
    try {
      const data = await apiRequest<VerifyOtpResponse>('/auth/delivery/verify-otp', {
        method: 'POST',
        body,
      });
      setSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        userId: data.user_id,
        phone,
        needsRegistration: data.needs_registration,
        onboardingStatus: data.onboarding_status,
      });
      // Partners who aren't approved yet can log in but only see onboarding, never orders.
      if (data.needs_registration) router.replace('/register');
      else if (data.onboarding_status !== 'approved') router.replace('/onboarding');
      else router.replace('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to verify OTP');
      setDebugInfo(describeFailure('/auth/delivery/verify-otp', body, err));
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
      {debugInfo ? (
        <Text selectable className="mt-2 rounded-lg bg-gray-100 p-3 text-xs text-gray-700">
          {debugInfo}
        </Text>
      ) : null}
    </SafeAreaView>
  );
}
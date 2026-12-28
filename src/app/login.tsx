import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, ApiError, BASE_URL } from '@/lib/api';
import { useSessionStore } from '@/store/session';
import { Button, Field } from '@/components/ui';
import { colors } from '@/theme';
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
    <SafeAreaView className="flex-1 bg-surface">
      <View className="items-center justify-center rounded-b-[40px] bg-primary px-6 pb-10 pt-16">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-white/20">
          <Ionicons name="bicycle" size={34} color={colors.surface} />
        </View>
        <Text className="text-3xl font-extrabold text-white">Ride & Earn</Text>
        <Text className="mt-1 text-sm text-white/80">Delivery partner app</Text>
      </View>

      <View className="flex-1 gap-4 px-6 pt-8">
        <Text className="text-xl font-bold text-ink">{step === 'PHONE' ? 'Welcome back' : 'Verify your number'}</Text>

        {step === 'PHONE' ? (
          <>
            <Field
              label="Phone number"
              keyboardType="number-pad"
              maxLength={10}
              value={phone}
              onChangeText={setPhone}
              placeholder="10-digit phone number"
            />
            <Button label="Send OTP" loading={loading} disabled={phone.length !== 10} onPress={sendOtp} />
          </>
        ) : (
          <>
            <Field
              label={`OTP sent to ${phone}`}
              keyboardType="number-pad"
              maxLength={6}
              value={otp}
              onChangeText={setOtp}
              placeholder="Enter 123456"
            />
            <Button label="Verify & continue" loading={loading} disabled={otp.length < 4} onPress={verifyOtp} />
            <TouchableOpacity onPress={() => setStep('PHONE')}>
              <Text className="text-center text-sm font-medium text-primary-dark">Change phone number</Text>
            </TouchableOpacity>
          </>
        )}

        {error ? <Text className="text-center text-sm text-danger">{error}</Text> : null}
        {debugInfo ? (
          <Text selectable className="rounded-xl bg-background p-3 text-xs text-muted">
            {debugInfo}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
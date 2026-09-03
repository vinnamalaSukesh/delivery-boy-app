import { ActivityIndicator, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSessionStore } from '@/store/session';

export default function HomeScreen() {
  const { hasHydrated, accessToken, needsRegistration, phone } = useSessionStore();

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

  return (
    <SafeAreaView className="flex-1 items-center justify-center">
      <Text className="text-lg font-semibold">Logged in as {phone}</Text>
    </SafeAreaView>
  );
}
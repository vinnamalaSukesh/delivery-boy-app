import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSessionStore } from '@/store/session';
import { useDeliveryStore } from '@/store/delivery';
import { signOutOfFirebase } from '@/lib/firebase';

export default function ProfileScreen() {
  const { phone, logout } = useSessionStore();
  const { clearActiveOrder } = useDeliveryStore();

  const handleLogout = () => {
    signOutOfFirebase().catch(() => {});
    clearActiveOrder();
    logout();
  };

  return (
    <SafeAreaView className="flex-1 px-6 pt-6">
      <View className="items-center gap-3 py-8">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-gray-100">
          <Ionicons name="person" size={40} color="#6b7280" />
        </View>
        <Text className="text-lg font-semibold">{phone}</Text>
      </View>

      <Pressable className="rounded-lg bg-red-500 px-4 py-3" onPress={handleLogout}>
        <Text className="text-center font-semibold text-white">Logout</Text>
      </Pressable>
    </SafeAreaView>
  );
}

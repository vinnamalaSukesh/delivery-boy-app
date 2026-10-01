import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
};

// Placeholder tab content - the backend data these tabs need (payout
// history, delivery history, ratings) isn't wired up yet, so this keeps
// navigation working and expectations honest rather than a dead-end blank
// screen or a crash.
export default function ComingSoonScreen({ icon, title, description }: Props) {
  return (
    <SafeAreaView className="flex-1 items-center justify-center gap-3 px-8">
      <Ionicons name={icon} size={48} color="#9ca3af" />
      <Text className="text-lg font-semibold text-gray-800">{title}</Text>
      <Text className="text-center text-sm text-gray-500">{description}</Text>
    </SafeAreaView>
  );
}

import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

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
    <SafeAreaView className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <View className="h-24 w-24 items-center justify-center rounded-full bg-primary-soft">
        <Ionicons name={icon} size={44} color={colors.primary.DEFAULT} />
      </View>
      <Text className="mt-2 text-xl font-bold text-ink">{title}</Text>
      <Text className="text-center text-sm leading-5 text-muted">{description}</Text>
      <View className="mt-1 rounded-full bg-primary-faint px-3 py-1">
        <Text className="text-xs font-semibold text-primary-dark">Coming soon</Text>
      </View>
    </SafeAreaView>
  );
}

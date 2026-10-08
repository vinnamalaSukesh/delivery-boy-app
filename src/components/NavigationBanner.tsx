import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NavigationProgress } from '@/hooks/useNavigationProgress';
import { colors } from '@/theme';

type Props = {
  progress: NavigationProgress;
  destinationTitle: string;
  loading: boolean;
  onStop: () => void;
};

function formatDistance(meters: number | null): string {
  if (meters === null) return '';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function maneuverIcon(maneuver: string): keyof typeof Ionicons.glyphMap {
  if (maneuver.includes('UTURN')) return 'return-down-back';
  if (maneuver.includes('LEFT')) return 'arrow-back';
  if (maneuver.includes('RIGHT')) return 'arrow-forward';
  return 'arrow-up';
}

// Google returns HTML-ish text for some instructions; keep just the words.
function plainText(instruction: string): string {
  return instruction.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
}

export default function NavigationBanner({ progress, destinationTitle, loading, onStop }: Props) {
  const { step, distanceToStepMeters, remainingMeters, etaMinutes, arrived } = progress;

  return (
    <SafeAreaView className="absolute left-0 top-0 w-full px-3 pt-2">
      <View className="gap-1 rounded-3xl bg-ink p-4 shadow-xl shadow-ink/30">
        {arrived ? (
          <Text className="text-lg font-bold text-white">You have arrived at the {destinationTitle.toLowerCase()}</Text>
        ) : step ? (
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-primary">
              <Ionicons name={maneuverIcon(step.maneuver)} size={28} color={colors.surface} />
            </View>
            <View className="flex-1">
              <Text className="text-xl font-bold text-white">{formatDistance(distanceToStepMeters)}</Text>
              <Text className="text-sm text-subtle" numberOfLines={2}>
                {plainText(step.instruction) || 'Continue'}
              </Text>
            </View>
          </View>
        ) : (
          <Text className="text-base font-medium text-white">
            {loading ? 'Finding the best route...' : 'Route unavailable - check the map key'}
          </Text>
        )}

        <View className="flex-row items-center justify-between pt-1">
          <Text className="text-xs text-subtle">
            {remainingMeters !== null ? `${formatDistance(remainingMeters)}${etaMinutes ? ` · ${etaMinutes} min` : ''} to ${destinationTitle}` : ''}
          </Text>
          <Pressable onPress={onStop} hitSlop={8} className="rounded-full bg-white/20 px-3 py-1">
            <Text className="text-xs font-semibold text-white">Exit</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

import { ActivityIndicator, Pressable, Text, TextInput, TextInputProps, View } from 'react-native';
import type { ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'dark' | 'outline' | 'danger';
};

const BUTTON_STYLES = {
  primary: { box: 'bg-primary', text: 'text-white', spinner: colors.surface },
  dark: { box: 'bg-ink', text: 'text-white', spinner: colors.surface },
  outline: { box: 'border border-border bg-surface', text: 'text-ink', spinner: colors.ink },
  danger: { box: 'border border-danger-border bg-danger-soft', text: 'text-danger', spinner: colors.danger.DEFAULT },
} as const;

export function Button({ label, onPress, loading, disabled, variant = 'primary' }: ButtonProps) {
  const style = BUTTON_STYLES[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      className={`items-center justify-center rounded-2xl py-3.5 active:opacity-80 ${style.box} ${inactive ? 'opacity-50' : ''}`}
      disabled={inactive}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color={style.spinner} />
      ) : (
        <Text className={`text-base font-semibold ${style.text}`}>{label}</Text>
      )}
    </Pressable>
  );
}

type FieldProps = TextInputProps & { label?: string };

export function Field({ label, ...props }: FieldProps) {
  return (
    <View className="gap-1.5">
      {label ? <Text className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</Text> : null}
      <TextInput
        className="rounded-2xl border border-border bg-background px-4 py-3.5 text-base text-ink"
        placeholderTextColor={colors.subtle}
        {...props}
      />
    </View>
  );
}

export function Stat({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'good' }) {
  return (
    <View className="flex-1 items-center">
      <Text className="text-[11px] font-medium uppercase tracking-wide text-subtle">{label}</Text>
      <Text className={`mt-0.5 text-lg font-bold ${tone === 'good' ? 'text-success' : 'text-ink'}`}>{value}</Text>
    </View>
  );
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View className="flex-row gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons key={n} name={n <= Math.round(value) ? 'star' : 'star-outline'} size={size} color={colors.primary.DEFAULT} />
      ))}
    </View>
  );
}

export function EmptyState({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  return (
    <View className="items-center gap-2 px-8 py-16">
      <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-soft">
        <Ionicons name={icon} size={36} color={colors.primary.DEFAULT} />
      </View>
      <Text className="mt-2 text-lg font-bold text-ink">{title}</Text>
      <Text className="text-center text-sm text-muted">{text}</Text>
    </View>
  );
}

type ChipProps = { label: string; selected: boolean; onPress: () => void; capitalize?: boolean };

export function Chip({ label, selected, onPress, capitalize }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      className={`rounded-full border px-4 py-2 ${selected ? 'border-primary bg-primary-soft' : 'border-border bg-surface'}`}
    >
      <Text
        className={`text-sm font-semibold ${capitalize ? 'capitalize' : ''} ${selected ? 'text-primary-dark' : 'text-muted'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View className="rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">{children}</View>;
}

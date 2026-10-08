import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getDeliveryHistory } from '@/lib/deliveryApi';
import { formatDate, formatRupees, formatTime } from '@/lib/format';
import { usePagedList, type Page } from '@/hooks/usePagedList';
import { EmptyState, Stat } from '@/components/ui';
import { colors } from '@/theme';
import type { DeliveryHistoryItem, DeliveryHistoryResponse } from '@/types/delivery';

type Summary = DeliveryHistoryResponse['summary'];

const fetchDeliveries = async (skip: number): Promise<Page<DeliveryHistoryItem, Summary>> => {
  const res = await getDeliveryHistory(skip);
  return { items: res.deliveries, hasMore: res.has_more, summary: res.summary };
};

function DeliveryCard({ item }: { item: DeliveryHistoryItem }) {
  return (
    <View className="mx-4 mb-3 rounded-3xl bg-surface p-4 shadow-lg shadow-ink/10">
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 text-base font-bold text-ink" numberOfLines={1}>
          {item.restaurant_name ?? 'Restaurant'}
        </Text>
        <Text className="text-lg font-extrabold text-success">{formatRupees(item.payout_amount)}</Text>
      </View>
      <View className="mt-2 flex-row items-start gap-2">
        <Ionicons name="location" size={14} color={colors.success} />
        <Text className="flex-1 text-xs text-muted" numberOfLines={2}>
          {item.drop_address ?? 'Address unavailable'}
        </Text>
      </View>
      <View className="mt-2 flex-row items-center gap-1.5">
        <Ionicons name="checkmark-circle" size={14} color={colors.success} />
        <Text className="text-xs text-subtle">
          Delivered {formatDate(item.delivered_at)} · {formatTime(item.delivered_at)}
        </Text>
      </View>
    </View>
  );
}

export default function DeliveriesScreen() {
  const { items, summary, loading, refreshing, loadingMore, error, refresh, loadMore } = usePagedList(fetchDeliveries);

  if (loading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.order_id}
        renderItem={({ item }) => <DeliveryCard item={item} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.surface} />}
        ListHeaderComponent={
          <View className="mb-4">
            <View className="rounded-b-[36px] bg-primary px-6 pb-14 pt-20">
              <Text className="text-2xl font-extrabold text-white">Deliveries</Text>
              <Text className="mt-1 text-sm text-white/80">Your completed orders</Text>
            </View>
            <View className="-mt-8 mx-4 flex-row rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
              <Stat label="Completed" value={String(summary?.total_deliveries ?? 0)} />
              <Stat label="Total earned" value={formatRupees(summary?.total_earned ?? 0)} tone="good" />
            </View>
            {error ? (
              <View className="mx-4 mt-4 rounded-2xl border border-danger-border bg-danger-soft p-4">
                <Text className="text-sm text-danger">{error}</Text>
                <Text className="mt-1 text-xs text-muted">Pull down to try again.</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error ? null : (
            <EmptyState icon="bicycle" title="No deliveries yet" text="Orders you complete will show up here with what you earned." />
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator className="py-4" color={colors.primary.DEFAULT} /> : null}
      />
    </SafeAreaView>
  );
}

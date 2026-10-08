import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMyReviews } from '@/lib/deliveryApi';
import { formatDate } from '@/lib/format';
import { usePagedList, type Page } from '@/hooks/usePagedList';
import { EmptyState, Stars } from '@/components/ui';
import { colors } from '@/theme';
import type { DeliveryReview, DeliveryReviewsResponse } from '@/types/delivery';

type Summary = DeliveryReviewsResponse['summary'];

const fetchReviews = async (skip: number): Promise<Page<DeliveryReview, Summary>> => {
  const res = await getMyReviews(skip);
  return { items: res.reviews, hasMore: res.has_more, summary: res.summary };
};

function Distribution({ summary }: { summary: Summary }) {
  return (
    <View className="flex-1 gap-1.5">
      {[5, 4, 3, 2, 1].map((star) => {
        const count = summary.distribution[String(star)] ?? 0;
        const share = summary.total ? (count / summary.total) * 100 : 0;
        return (
          <View key={star} className="flex-row items-center gap-2">
            <Text className="w-3 text-xs font-semibold text-muted">{star}</Text>
            <View className="h-2 flex-1 overflow-hidden rounded-full bg-border">
              <View className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} />
            </View>
            <Text className="w-6 text-right text-xs text-subtle">{count}</Text>
          </View>
        );
      })}
    </View>
  );
}

function ReviewCard({ item }: { item: DeliveryReview }) {
  return (
    <View className="mx-4 mb-3 rounded-3xl bg-surface p-4 shadow-lg shadow-ink/10">
      <View className="flex-row items-center justify-between">
        <Stars value={item.rating} />
        <Text className="text-xs text-subtle">{formatDate(item.created_at)}</Text>
      </View>
      {item.text ? <Text className="mt-2 text-sm leading-5 text-ink">{item.text}</Text> : null}
      <Text className="mt-2 text-xs font-semibold text-muted">— {item.customer_name}</Text>
    </View>
  );
}

export default function ReviewsScreen() {
  const { items, summary, loading, refreshing, loadingMore, error, refresh, loadMore } = usePagedList(fetchReviews);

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
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ReviewCard item={item} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.surface} />}
        ListHeaderComponent={
          <View className="mb-4">
            <View className="rounded-b-[36px] bg-primary px-6 pb-14 pt-20">
              <Text className="text-2xl font-extrabold text-white">Ratings</Text>
              <Text className="mt-1 text-sm text-white/80">What customers say about your deliveries</Text>
            </View>
            {summary ? (
              <View className="-mt-8 mx-4 flex-row items-center gap-5 rounded-3xl bg-surface p-5 shadow-lg shadow-ink/10">
                <View className="items-center">
                  <Text className="text-4xl font-extrabold text-ink">{summary.total ? summary.average.toFixed(1) : '—'}</Text>
                  <Stars value={summary.average} />
                  <Text className="mt-1 text-xs text-subtle">{summary.total} ratings</Text>
                </View>
                <Distribution summary={summary} />
              </View>
            ) : null}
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
            <EmptyState icon="star" title="No ratings yet" text="When customers rate your delivery, it will appear here." />
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator className="py-4" color={colors.primary.DEFAULT} /> : null}
      />
    </SafeAreaView>
  );
}

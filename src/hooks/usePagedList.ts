import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';

export type Page<T, S> = { items: T[]; hasMore: boolean; summary: S };

const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');

// Shared by the Deliveries and Ratings tabs: first page on mount, pull-to-refresh,
// and "load the next page" when the list end is reached. `fetchPage` must be a
// stable reference (define it outside the component or wrap it in useCallback).
export function usePagedList<T, S>(fetchPage: (skip: number) => Promise<Page<T, S>>) {
  const [items, setItems] = useState<T[]>([]);
  const [summary, setSummary] = useState<S | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchingMore = useRef(false);

  const loadFirst = useCallback(() => {
    return fetchPage(0)
      .then((page) => {
        setItems(page.items);
        setSummary(page.summary);
        setHasMore(page.hasMore);
        setError(null);
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [fetchPage]);

  useEffect(() => {
    // State is only set once the request settles, never synchronously here.
    void loadFirst();
  }, [loadFirst]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void loadFirst();
  }, [loadFirst]);

  const loadMore = useCallback(() => {
    if (fetchingMore.current || !hasMore || loading || refreshing) return;
    fetchingMore.current = true;
    setLoadingMore(true);
    fetchPage(items.length)
      .then((page) => {
        setItems((prev) => [...prev, ...page.items]);
        setHasMore(page.hasMore);
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => {
        fetchingMore.current = false;
        setLoadingMore(false);
      });
  }, [fetchPage, hasMore, items.length, loading, refreshing]);

  return { items, summary, loading, refreshing, loadingMore, error, refresh, loadMore };
}

import { create } from 'zustand';
import type { ActiveDelivery, ActiveDeliveryStage, DeliveryOffer } from '@/types/delivery';

interface DeliveryState {
  activeOrder?: ActiveDelivery;
  acceptOrder: (offer: DeliveryOffer) => void;
  setActiveOrder: (order: ActiveDelivery | undefined) => void;
  setStage: (stage: ActiveDeliveryStage) => void;
  clearActiveOrder: () => void;
}

// In-memory only, deliberately not persisted to storage - a locally-cached
// active order can silently drift from server truth (reassigned, cancelled,
// or reset elsewhere), leaving the app stuck showing a delivery that no
// longer exists. GET /delivery/active-order is the source of truth instead,
// fetched fresh on every app load - see (tabs)/index.tsx.
export const useDeliveryStore = create<DeliveryState>()((set) => ({
  activeOrder: undefined,
  acceptOrder: (offer) =>
    set({
      activeOrder: {
        restaurant_order_id: offer.restaurant_order_id,
        restaurant_id: offer.restaurant_id,
        restaurant_name: offer.restaurant_name,
        pickup: offer.pickup,
        drop: offer.drop,
        stage: 'assigned',
      },
    }),
  setActiveOrder: (activeOrder) => set({ activeOrder }),
  setStage: (stage) => set((state) => (state.activeOrder ? { activeOrder: { ...state.activeOrder, stage } } : state)),
  clearActiveOrder: () => set({ activeOrder: undefined }),
}));

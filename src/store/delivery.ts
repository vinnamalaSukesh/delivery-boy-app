import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as SecureStore from 'expo-secure-store';
import type { ActiveDelivery, ActiveDeliveryStage, DeliveryOffer } from '@/types/delivery';

const secureStorage = {
  getItem: (name: string) => SecureStore.getItemAsync(name),
  setItem: (name: string, value: string) => SecureStore.setItemAsync(name, value),
  removeItem: (name: string) => SecureStore.deleteItemAsync(name),
};

interface DeliveryState {
  hasHydrated: boolean;
  activeOrder?: ActiveDelivery;
  acceptOrder: (offer: DeliveryOffer) => void;
  setStage: (stage: ActiveDeliveryStage) => void;
  clearActiveOrder: () => void;
}

export const useDeliveryStore = create<DeliveryState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      activeOrder: undefined,
      acceptOrder: (offer) => set({ activeOrder: { ...offer, stage: 'assigned' } }),
      setStage: (stage) =>
        set((state) => (state.activeOrder ? { activeOrder: { ...state.activeOrder, stage } } : state)),
      clearActiveOrder: () => set({ activeOrder: undefined }),
    }),
    {
      name: 'delivery-active-order',
      storage: createJSONStorage(() => secureStorage),
      onRehydrateStorage: () => () => {
        useDeliveryStore.setState({ hasHydrated: true });
      },
    }
  )
);

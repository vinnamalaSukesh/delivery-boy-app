import { create } from 'zustand';

type LatLng = { lat: number; lng: number };

interface LocationTestState {
  testMode: boolean;
  testLocation: LatLng | null;
  setTestMode: (testMode: boolean) => void;
  setTestLocation: (testLocation: LatLng | null) => void;
}

// Shared across the home tab and the active-delivery screen, so whichever
// location source you're testing with (real GPS vs a manually-entered
// coordinate) stays consistent across navigation instead of silently
// resetting to real GPS the moment you accept an offer.
export const useLocationTestStore = create<LocationTestState>((set) => ({
  testMode: false,
  testLocation: null,
  setTestMode: (testMode) => set({ testMode }),
  setTestLocation: (testLocation) => set({ testLocation }),
}));

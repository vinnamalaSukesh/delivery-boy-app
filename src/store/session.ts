import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as SecureStore from 'expo-secure-store';

const secureStorage = {
  getItem: (name: string) => SecureStore.getItemAsync(name),
  setItem: (name: string, value: string) => SecureStore.setItemAsync(name, value),
  removeItem: (name: string) => SecureStore.deleteItemAsync(name),
};

interface Session {
  accessToken: string;
  refreshToken: string;
  userId: string;
  phone: string;
  needsRegistration: boolean;
}

interface SessionState extends Partial<Session> {
  hasHydrated: boolean;
  setSession: (session: Session) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  completeRegistration: () => void;
  logout: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      accessToken: undefined,
      refreshToken: undefined,
      userId: undefined,
      phone: undefined,
      needsRegistration: undefined,
      hasHydrated: false,
      setSession: (session) => set(session),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      completeRegistration: () => set({ needsRegistration: false }),
      logout: () =>
        set({
          accessToken: undefined,
          refreshToken: undefined,
          userId: undefined,
          phone: undefined,
          needsRegistration: undefined,
        }),
    }),
    {
      name: 'delivery-session',
      storage: createJSONStorage(() => secureStorage),
      onRehydrateStorage: () => () => {
        useSessionStore.setState({ hasHydrated: true });
      },
    }
  )
);
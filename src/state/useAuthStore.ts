import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  fetchProfileFromBackend,
  pullProgressFromBackend,
  pushAllProgress,
  pushCoinBalance,
  resolveUser,
} from '../services/backend';
import type { Profile } from '../types';
import { useProgressStore } from './useProgressStore';

interface AuthState {
  status: 'loading' | 'ready';
  /** Supabase user id, or null when running purely locally. */
  userId: string | null;
  profile: Profile;
  initialize: () => Promise<void>;
  addCoins: (amount: number) => void;
}

const guestProfile: Profile = {
  userId: 'local-guest',
  displayName: 'Player',
  coinBalance: 0,
  isAnonymous: true,
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      status: 'loading',
      userId: null,
      profile: guestProfile,

      initialize: async () => {
        try {
          // Backend priority: Supabase (when .env is set) -> local dev server
          // -> guest (AsyncStorage only). See services/backend.ts.
          const { userId, mode } = await resolveUser();
          if (mode === 'guest' || !userId) {
            set({ status: 'ready' });
            return;
          }
          set({ userId });
          const remoteProfile = await fetchProfileFromBackend(userId, get().profile);
          if (remoteProfile) {
            // Coins never decrease in this build (no store to spend them), so
            // reconcile upward: coins earned as an offline guest must survive
            // the first contact with a backend whose profile starts at 0.
            const localBalance = get().profile.coinBalance;
            if (localBalance > remoteProfile.coinBalance) {
              set({ profile: { ...remoteProfile, coinBalance: localBalance } });
              void pushCoinBalance(userId, localBalance);
            } else {
              set({ profile: remoteProfile });
            }
          }

          // Cross-device reconcile on reconnect: pull, merge
          // (highest-star-wins per field), then push the merged result.
          const remoteRows = await pullProgressFromBackend(userId);
          if (remoteRows) {
            useProgressStore.getState().mergeRemote(remoteRows);
            await pushAllProgress(userId, useProgressStore.getState().progress);
          }
        } catch (err) {
          console.warn('auth: initialize failed, continuing offline', err);
        }
        set({ status: 'ready' });
      },

      addCoins: (amount) => {
        const profile = get().profile;
        const next = { ...profile, coinBalance: Math.max(0, profile.coinBalance + amount) };
        set({ profile: next });
        const userId = get().userId;
        if (userId) void pushCoinBalance(userId, next.coinBalance);
      },
    }),
    {
      name: '@jigsaw/auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ profile: state.profile }) as Partial<AuthState>,
    },
  ),
);

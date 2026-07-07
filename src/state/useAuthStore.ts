import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  AuthResult,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../services/authService';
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
  /** True while a sign-in/up/out call is in flight (disables the forms). */
  authBusy: boolean;
  /** Error from the last auth action, or null. */
  authError: string | null;
  /** Informational follow-up ("check your inbox"), or null. */
  authNotice: string | null;
  initialize: () => Promise<void>;
  addCoins: (amount: number) => void;
  signInEmail: (email: string, password: string) => Promise<boolean>;
  signUpEmail: (email: string, password: string) => Promise<boolean>;
  signInGoogle: () => Promise<boolean>;
  signOutAccount: () => Promise<boolean>;
  clearAuthMessages: () => void;
}

const guestProfile: Profile = {
  userId: 'local-guest',
  displayName: 'Player',
  coinBalance: 0,
  isAnonymous: true,
  email: null,
  isAdmin: false,
};

/** Bumped by every initialize() run; stale runs stop writing (see below). */
let initGeneration = 0;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      status: 'loading',
      userId: null,
      profile: guestProfile,
      authBusy: false,
      authError: null,
      authNotice: null,

      initialize: async () => {
        // Generation guard: initialize() runs at boot AND after every auth
        // action. A newer run supersedes an older in-flight one — the stale
        // run must not write anything after any of its awaits, or a slow
        // boot run could clobber the freshly signed-in account's state.
        const gen = ++initGeneration;
        const stale = () => gen !== initGeneration;
        try {
          // Backend priority: Supabase (when .env is set) -> local dev server
          // -> guest (AsyncStorage only). See services/backend.ts.
          const { userId, mode } = await resolveUser();
          if (stale()) return;
          if (mode === 'guest' || !userId) {
            set({ status: 'ready' });
            return;
          }
          set({ userId });

          // Progress ownership: switching cloud accounts on one device must
          // not push the previous account's history into the new one.
          if (mode === 'supabase') {
            useProgressStore.getState().adoptCloudOwner(userId);
          }

          const remoteProfile = await fetchProfileFromBackend(userId, get().profile);
          if (stale()) return;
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
          if (stale()) return;
          if (remoteRows) {
            useProgressStore.getState().mergeRemote(remoteRows);
            await pushAllProgress(userId, useProgressStore.getState().progress);
          }
        } catch (err) {
          if (stale()) return;
          console.warn('auth: initialize failed, continuing offline', err);
        }
        if (!stale()) set({ status: 'ready' });
      },

      addCoins: (amount) => {
        const profile = get().profile;
        const next = { ...profile, coinBalance: Math.max(0, profile.coinBalance + amount) };
        set({ profile: next });
        const userId = get().userId;
        if (userId) void pushCoinBalance(userId, next.coinBalance);
      },

      signInEmail: (email, password) => runAuthAction(set, get, () => signInWithEmail(email, password)),
      signUpEmail: (email, password) => runAuthAction(set, get, () => signUpWithEmail(email, password)),
      signInGoogle: () => runAuthAction(set, get, signInWithGoogle),
      signOutAccount: () => runAuthAction(set, get, signOutUser),

      clearAuthMessages: () => set({ authError: null, authNotice: null }),
    }),
    {
      name: '@jigsaw/auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ profile: state.profile }) as Partial<AuthState>,
    },
  ),
);

/**
 * Shared wrapper for every auth action: run it, surface its message, then
 * re-initialize (resolve user -> fetch profile -> pull/merge/push progress).
 *
 * When the action did NOT preserve the user id (switching to a different
 * account, or signing out), the locally-persisted profile is reset first so
 * one account's coin balance can never bleed into another via the
 * "reconcile upward" rule in initialize(). The device's puzzle progress
 * intentionally stays: it merges into whichever account is now active
 * (highest-star-wins), which is the offline-first behavior we want.
 */
async function runAuthAction(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState,
  action: () => Promise<AuthResult>,
): Promise<boolean> {
  set({ authBusy: true, authError: null, authNotice: null });
  try {
    const result = await action();
    if (!result.ok) {
      set({ authError: result.message ?? 'Something went wrong.' });
      return false;
    }
    if (!result.preservedId) {
      set({ userId: null, profile: { ...guestProfile } });
    }
    await get().initialize();
    if (result.message) set({ authNotice: result.message });
    return true;
  } catch (err) {
    set({ authError: String(err) });
    return false;
  } finally {
    set({ authBusy: false });
  }
}

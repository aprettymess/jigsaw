import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SettingsState {
  /** Faint full image inside the board frame as an assembly guide. */
  showGhostPreview: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  /**
   * Piece rotation applies to HARD puzzles only (easy/medium always spawn
   * upright); this toggle lets players turn it off for hard too.
   */
  hardRotationEnabled: boolean;
  toggle: (key: 'showGhostPreview' | 'soundEnabled' | 'hapticsEnabled' | 'hardRotationEnabled') => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      showGhostPreview: true,
      soundEnabled: true,
      hapticsEnabled: true,
      hardRotationEnabled: true,
      toggle: (key) => set((state) => ({ [key]: !state[key] }) as Partial<SettingsState>),
    }),
    {
      name: '@jigsaw/settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

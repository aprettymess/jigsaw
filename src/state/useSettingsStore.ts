import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SettingsState {
  /** Faint full image inside the board frame as an assembly guide. */
  showGhostPreview: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  /** Subtle looping background music in the game scene. */
  musicEnabled: boolean;
  /**
   * Piece rotation applies to HARD puzzles only (easy/medium always spawn
   * upright); this toggle lets players turn it off for hard too.
   */
  hardRotationEnabled: boolean;
  toggle: (
    key: 'showGhostPreview' | 'soundEnabled' | 'hapticsEnabled' | 'musicEnabled' | 'hardRotationEnabled',
  ) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      showGhostPreview: true,
      soundEnabled: true,
      hapticsEnabled: true,
      musicEnabled: true,
      hardRotationEnabled: true,
      toggle: (key) =>
        set((state) => {
          const next = !state[key];
          if (key === 'musicEnabled') {
            // Deferred require avoids a settings->music->settings import cycle.
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            require('../services/music').onMusicSettingChanged(next);
          }
          return { [key]: next } as Partial<SettingsState>;
        }),
    }),
    {
      name: '@jigsaw/settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

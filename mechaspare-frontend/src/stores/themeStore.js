import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useThemeStore = create(
  persist(
    (set) => ({
      // Light for everyone; dark only when someone switches to it.
      theme: 'light',
      toggleTheme: () => set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' })),
    }),
    {
      // New key: the old one could hold 'dark' picked up from the device, not chosen.
      name: 'mechaspare-theme-choice',
    }
  )
);

// src/stores/mechanicStore.js
// One source of truth for the mechanic's online/offline state across the portal.

import { create } from 'zustand';
import { bookingService } from '../services/bookingService';

export const useMechanicStore = create((set, get) => ({
  profile: null,
  online: false,
  loaded: false,

  load: async () => {
    try {
      const profile = await bookingService.getProfile();
      set({ profile, online: !!profile?.availability?.isAvailable, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  // Throws so the caller can show the error.
  setOnline: async (online) => {
    const prev = get().online;
    set({ online });
    try {
      await bookingService.setAvailability(online);
    } catch (e) {
      set({ online: prev });
      throw e;
    }
  },
}));

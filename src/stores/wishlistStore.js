// src/stores/wishlistStore.js
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useWishlistStore = create(
  persist(
    (set, get) => ({
      items: [],
      addToWishlist: (product) => set((state) => ({ items: [...state.items, product] })),
      removeFromWishlist: (productId) => set((state) => ({
        items: state.items.filter(item => item.id !== productId),
      })),
      isProductInWishlist: (productId) => {
        const state = get();
        return state.items.some(item => item.id === productId);
      },
    }),
    {
      name: 'mechalink-wishlist-storage', // name of the item in localStorage
    }
  )
);
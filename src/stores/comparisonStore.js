import { create } from 'zustand';

export const useComparisonStore = create((set) => ({
  compareItems: [],
  addToCompare: (product) => set((state) => {
    if (state.compareItems.find(item => item.id === product.id)) return state;
    if (state.compareItems.length >= 3) {
      return state;
    }
    return { compareItems: [...state.compareItems, product] };
  }),
  removeFromCompare: (productId) => set((state) => ({
    compareItems: state.compareItems.filter(item => item.id !== productId)
  })),
  clearCompare: () => set({ compareItems: [] }),
}));

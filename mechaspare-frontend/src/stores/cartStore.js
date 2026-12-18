// src/stores/cartStore.js
import { create } from 'zustand';
import { cartService } from '../services/cartService';
import { normalizePart, placeholderImage, resolveAssetUrl } from '../services/sparePartsService';

const isAuthenticated = () => !!localStorage.getItem('token');

// Cart items from the API look like { part, name, price, quantity, image };
// guest items start out as full parts. Give both one shape with a stable `id`.
const normalizeItem = (item) => {
  const id = String(item.part?._id || item.part || item.id || item._id);
  const image = item.image && !String(item.image).includes('via.placeholder.com') && !String(item.image).startsWith('{')
    ? resolveAssetUrl(item.image)
    : (item.images ? normalizePart(item).image : placeholderImage(item.name));
  return {
    id,
    part: id,
    name: item.name,
    price: Number(item.price) || 0,
    quantity: Number(item.quantity) || 1,
    stock: item.stock,
    image
  };
};

const normalizeItems = (items = []) => items.map(normalizeItem);

export const useCartStore = create((set, get) => ({
  items: [],
  isOpen: false,
  loading: false,
  error: null,

  // Load the signed-in user's cart; anything added as a guest is moved into it first.
  loadCart: async () => {
    if (!isAuthenticated()) return;
    set({ loading: true, error: null });
    try {
      const guestItems = get().items;
      for (const item of guestItems) {
        try { await cartService.addToCart(item.id, item.quantity); } catch { /* out of stock etc. */ }
      }
      const cart = await cartService.getCart();
      set({ items: normalizeItems(cart?.items), loading: false });
    } catch (error) {
      set({ error: error.message, loading: false });
    }
  },

  // Throws with the server's message (e.g. "Only 2 left in stock") so the page can show it.
  addToCart: async (product, quantity = 1) => {
    const id = String(product._id || product.id || product.part);
    if (isAuthenticated()) {
      set({ loading: true });
      try {
        const cart = await cartService.addToCart(id, quantity);
        set({ items: normalizeItems(cart?.items), loading: false });
      } catch (error) {
        set({ loading: false });
        throw error;
      }
      return;
    }
    const existing = get().items.find((i) => i.id === id);
    if (existing && product.stock !== undefined && existing.quantity + quantity > product.stock) {
      throw new Error(`Only ${product.stock} of ${product.name} in stock`);
    }
    set((state) => ({
      items: existing
        ? state.items.map((i) => (i.id === id ? { ...i, quantity: i.quantity + quantity } : i))
        : [...state.items, normalizeItem({ ...product, id, quantity })]
    }));
  },

  removeFromCart: async (id) => {
    if (isAuthenticated()) {
      set({ loading: true });
      try {
        const cart = await cartService.removeFromCart(id);
        set({ items: normalizeItems(cart?.items), loading: false });
      } catch (error) {
        set({ loading: false });
        throw error;
      }
      return;
    }
    set((state) => ({ items: state.items.filter((i) => i.id !== String(id)) }));
  },

  updateQuantity: async (id, quantity) => {
    const qty = Math.max(1, Number(quantity) || 1);
    if (isAuthenticated()) {
      set({ loading: true });
      try {
        const cart = await cartService.updateCartItem(id, qty);
        set({ items: normalizeItems(cart?.items), loading: false });
      } catch (error) {
        set({ loading: false });
        throw error;
      }
      return;
    }
    set((state) => ({ items: state.items.map((i) => (i.id === String(id) ? { ...i, quantity: qty } : i)) }));
  },

  clearCart: async () => {
    if (isAuthenticated()) {
      try { await cartService.clearCart(); } catch { /* still clear locally */ }
    }
    set({ items: [] });
  },

  // Local reset on logout (the server cart stays with the account).
  resetCart: () => set({ items: [], isOpen: false }),

  toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
}));

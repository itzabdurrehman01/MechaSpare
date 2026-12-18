// src/stores/cartStore.js
import { create } from 'zustand';
import { cartService } from '../services/cartService';

// Helper to check if user is authenticated
const isAuthenticated = () => {
  return !!localStorage.getItem('token');
};

export const useCartStore = create((set, get) => ({
  items: [],
  isOpen: false,
  loading: false,
  error: null,

  // Load cart from backend
  loadCart: async () => {
    if (!isAuthenticated()) {
      return; // Don't load if not authenticated
    }
    
    try {
      set({ loading: true, error: null });
      const cart = await cartService.getCart();
      set({ 
        items: cart.items || [],
        loading: false 
      });
    } catch (error) {
      console.error('Failed to load cart:', error);
      set({ 
        error: error.message,
        loading: false,
        items: [] // Fallback to empty cart
      });
    }
  },

  // Add to cart (syncs with backend if authenticated)
  addToCart: async (product) => {
    const productId = product._id || product.id;
    
    if (isAuthenticated() && productId) {
      try {
        set({ loading: true });
        const cart = await cartService.addToCart(productId, 1);
        set({ 
          items: cart.items || [],
          loading: false 
        });
      } catch (error) {
        console.error('Failed to add to cart:', error);
        set({ loading: false });
        // Fallback to local state
        set((state) => {
          const existingItem = state.items.find(item => 
            String(item.part) === String(productId) || 
            String(item.id) === String(productId) ||
            String(item._id) === String(productId)
          );
          if (existingItem) {
            return { 
              items: state.items.map(item => 
                (String(item.part) === String(productId) || 
                 String(item.id) === String(productId) ||
                 String(item._id) === String(productId))
                  ? { ...item, quantity: item.quantity + 1 } 
                  : item
              ) 
            };
          }
          return { 
            items: [...state.items, { 
              ...product, 
              part: productId,
              quantity: 1 
            }] 
          };
        });
      }
    } else {
      // Local state for unauthenticated users
      set((state) => {
        const existingItem = state.items.find(item => 
          String(item.id) === String(productId) || 
          String(item._id) === String(productId)
        );
        if (existingItem) {
          return { 
            items: state.items.map(item => 
              (String(item.id) === String(productId) || String(item._id) === String(productId))
                ? { ...item, quantity: item.quantity + 1 } 
                : item
            ) 
          };
        }
        return { items: [...state.items, { ...product, quantity: 1 }] };
      });
    }
  },

  removeFromCart: async (productId) => {
    if (isAuthenticated()) {
      try {
        set({ loading: true });
        const cart = await cartService.removeFromCart(productId);
        set({ 
          items: cart.items || [],
          loading: false 
        });
      } catch (error) {
        console.error('Failed to remove from cart:', error);
        set({ loading: false });
        // Fallback to local state
        set((state) => ({
          items: state.items.filter(item => 
            String(item.part) !== String(productId) && 
            String(item.id) !== String(productId) &&
            String(item._id) !== String(productId)
          ),
        }));
      }
    } else {
      set((state) => ({
        items: state.items.filter(item => 
          String(item.id) !== String(productId) &&
          String(item._id) !== String(productId)
        ),
      }));
    }
  },
  
  updateQuantity: async (productId, quantity) => {
    if (isAuthenticated()) {
      try {
        set({ loading: true });
        const cart = await cartService.updateCartItem(productId, quantity);
        set({ 
          items: cart.items || [],
          loading: false 
        });
      } catch (error) {
        console.error('Failed to update cart:', error);
        set({ loading: false });
        // Fallback to local state
        set((state) => ({
          items: state.items.map(item => 
            (String(item.part) === String(productId) || 
             String(item.id) === String(productId) ||
             String(item._id) === String(productId))
              ? { ...item, quantity: Math.max(1, quantity) } 
              : item
          )
        }));
      }
    } else {
      set((state) => ({
        items: state.items.map(item => 
          (String(item.id) === String(productId) || String(item._id) === String(productId))
            ? { ...item, quantity: Math.max(1, quantity) } 
            : item
        )
      }));
    }
  },

  clearCart: async () => {
    if (isAuthenticated()) {
      try {
        set({ loading: true });
        await cartService.clearCart();
        set({ items: [], loading: false });
      } catch (error) {
        console.error('Failed to clear cart:', error);
        set({ loading: false, items: [] });
      }
    } else {
      set({ items: [] });
    }
  },
  
  toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
}));
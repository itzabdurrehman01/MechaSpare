// src/stores/appStore.js
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authService } from '../services/authService';

// --- Auth Slice ---
const createAuthSlice = (set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  login: async (email, password, role) => {
    const data = await authService.login(email, password, role);
    set({ user: data.user, token: data.token, isAuthenticated: true });
    localStorage.setItem('token', data.token); // Persist token manually
    return data;
  },
  register: async (userData) => {
    const data = await authService.register(userData);
    set({ user: data.user, token: data.token, isAuthenticated: true });
    localStorage.setItem('token', data.token);
    return data;
  },
  logout: () => {
    authService.logout();
    set({ user: null, token: null, isAuthenticated: false });
    localStorage.removeItem('token');
  },
  checkAuth: () => {
    const token = localStorage.getItem('token');
    if (token) {
      // In a real app, you'd verify the token with the backend and get user data
      // For this mock version, we'll just set a placeholder user if a token exists.
      const mockUser = { id: 1, name: "Returning User", email: "user@example.com" };
      set({ user: mockUser, token: token, isAuthenticated: true });
    }
  }
});

// --- Cart Slice ---
const createCartSlice = (set) => ({
  cartItems: [],
  isCartOpen: false,
  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),
  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),
  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),
  clearCart: () => set({ cartItems: [] }),
  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),
});

// --- Wishlist Slice (using persist for local storage) ---
const createWishlistSlice = persist(
  (set) => ({
    wishlistItems: [],
    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),
    removeFromWishlist: (productId) => set((state) => ({
      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),
    })),
  }),
  { name: 'mechalink-wishlist' }
);

// --- Combine Slices into a Single Store ---
export const useAppStore = create((...a) => ({
  ...createAuthSlice(...a),
  ...createCartSlice(...a),
  ...createWishlistSlice(...a),
}));
    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

    }

  }

});



// --- Cart Slice ---

const createCartSlice = (set) => ({

  cartItems: [],

  isCartOpen: false,

  addToCart: (product) => set((state) => { /* ... same logic as before ... */ }),

  removeFromCart: (productId) => set((state) => ({ /* ... same logic as before ... */ })),

  updateQuantity: (productId, quantity) => set((state) => ({ /* ... same logic as before ... */ })),

  clearCart: () => set({ cartItems: [] }),

  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

});



// --- Wishlist Slice (using persist for local storage) ---

const createWishlistSlice = persist(

  (set) => ({

    wishlistItems: [],

    addToWishlist: (product) => set((state) => ({ wishlistItems: [...state.wishlistItems, product] })),

    removeFromWishlist: (productId) => set((state) => ({

      wishlistItems: state.wishlistItems.filter(item => item.id !== productId),

    })),

  }),

  { name: 'mechalink-wishlist' }

);



// --- Combine Slices into a Single Store ---

export const useAppStore = create((...a) => ({

  ...createAuthSlice(...a),

  ...createCartSlice(...a),

  ...createWishlistSlice(...a),

}));

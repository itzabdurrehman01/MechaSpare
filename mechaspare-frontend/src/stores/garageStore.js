import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useGarageStore = create(
  persist(
    (set) => ({
      vehicles: [],
      addVehicle: (vehicle) => set((state) => ({ vehicles: [...state.vehicles, { ...vehicle, id: Date.now() }] })),
      removeVehicle: (id) => set((state) => ({ vehicles: state.vehicles.filter(v => v.id !== id) })),
      selectedVehicle: null,
      selectVehicle: (id) => set((state) => ({ selectedVehicle: state.vehicles.find(v => v.id === id) || null })),
    }),
    {
      name: 'mechaspare-garage',
    }
  )
);

// src/config/requests.js
// The choices on a request for help, the same on every screen that shows one.
import { BatteryWarning, CircleDot, KeyRound, Thermometer, Cog, Disc3, Zap, Fuel, Truck, Wrench } from 'lucide-react';

// Starting prices are suggestions only; the customer sets the final offer.
// `like`: use the set price of the same job, so the two never disagree.
export const PROBLEMS = [
  { id: 'battery', label: 'Battery / jump start', icon: BatteryWarning, price: 2000, like: 'jump_start', type: 'emergency' },
  { id: 'tyre', label: 'Flat tyre', icon: CircleDot, price: 1500, like: 'tyre_change', type: 'emergency' },
  { id: 'nostart', label: "Car won't start", icon: KeyRound, price: 2000, type: 'emergency' },
  { id: 'overheat', label: 'Overheating', icon: Thermometer, price: 3000, type: 'repair' },
  { id: 'engine', label: 'Engine check', icon: Cog, price: 2000, type: 'diagnostic' },
  { id: 'brakes', label: 'Brakes', icon: Disc3, price: 2500, type: 'repair' },
  { id: 'electrical', label: 'Electrical', icon: Zap, price: 2000, type: 'repair' },
  { id: 'fuel', label: 'Out of fuel', icon: Fuel, price: 2000, type: 'emergency' },
  { id: 'tow', label: 'Towing', icon: Truck, price: 5500, type: 'tow' },
  { id: 'other', label: 'Something else', icon: Wrench, price: 2000, type: 'repair' },
];

export const VEHICLE_TYPES = [['car', 'Car'], ['suv', 'SUV or jeep'], ['van', 'Van'], ['truck', 'Truck'], ['motorcycle', 'Motorcycle'], ['rickshaw', 'Rickshaw']];
export const FUELS = [['petrol', 'Petrol'], ['diesel', 'Diesel'], ['cng', 'CNG'], ['hybrid', 'Hybrid'], ['electric', 'Electric']];
const labelIn = (list) => (id) => list.find(([k]) => k === id)?.[1] || '';
export const vehicleTypeLabel = labelIn(VEHICLE_TYPES);
export const fuelLabel = labelIn(FUELS);

// Where the work happens. A tow has its own place to go to.
export const PLACES = [
  ['roadside', 'On the road', 'A mechanic comes to where your vehicle stopped.'],
  ['home', 'At home', 'A mechanic comes to your home or office.'],
  ['workshop', 'At a workshop', 'You drive to the mechanic. Their address shows once you choose one.'],
];
export const placeLabel = labelIn(PLACES);

/** The one line that names a job, as the server wants it: 10 to 500 characters. */
export const issueLine = (label, notes = '') => {
  const line = notes.trim() ? `${label}: ${notes.trim()}` : `${label} - needs help`;
  return line.length < 10 ? `${line} (help needed)` : line.slice(0, 500);
};

/** The parts of a request that can be changed later, in words. */
export const CHANGED = { place: 'The place', landmark: 'The landmark', problem: 'The problem' };

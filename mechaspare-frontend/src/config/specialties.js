// What a mechanic can say they do. "Towing" means they have a tow truck, and gets them tow requests.
export const SPECIALTIES = ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'AC', 'General', 'Towing'];
export const specialtyLabel = (s) => (s === 'Towing' ? 'Towing (I have a tow truck)' : s);

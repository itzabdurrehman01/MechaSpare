// src/data/cities.js
// Cities with their own landing page at /car-mechanic/<slug>.
// Areas are the neighbourhoods people search for alongside "mechanic".

export const CITIES = [
  { slug: 'islamabad', name: 'Islamabad', areas: ['F-6', 'F-7', 'F-8', 'F-10', 'F-11', 'G-9', 'G-10', 'G-11', 'G-13', 'I-8', 'E-11', 'Blue Area', 'DHA', 'Bahria Town', 'Bani Gala'] },
  { slug: 'rawalpindi', name: 'Rawalpindi', areas: ['Saddar', 'Satellite Town', 'Commercial Market', 'Chaklala', 'Westridge', 'Bahria Town', 'DHA', 'Peshawar Road', 'Murree Road', 'Gulraiz'] },
  { slug: 'lahore', name: 'Lahore', areas: ['Gulberg', 'DHA', 'Johar Town', 'Model Town', 'Bahria Town', 'Wapda Town', 'Cantt', 'Garden Town', 'Township', 'Faisal Town'] },
  { slug: 'karachi', name: 'Karachi', areas: ['Clifton', 'DHA', 'Gulshan-e-Iqbal', 'North Nazimabad', 'PECHS', 'Saddar', 'Gulistan-e-Jauhar', 'Korangi', 'Malir', 'Bahadurabad'] },
  { slug: 'peshawar', name: 'Peshawar', areas: ['Hayatabad', 'University Town', 'Saddar', 'Cantt', 'Gulbahar', 'Board Bazaar', 'Ring Road', 'Warsak Road'] },
  { slug: 'faisalabad', name: 'Faisalabad', areas: ['Peoples Colony', 'Madina Town', 'Gulberg', 'D Ground', 'Susan Road', 'Canal Road', 'Jinnah Colony', 'Satiana Road'] },
  { slug: 'multan', name: 'Multan', areas: ['Gulgasht', 'Cantt', 'Bosan Road', 'Shah Rukn-e-Alam', 'New Multan', 'DHA', 'Mumtazabad', 'Vehari Road'] },
];

export const SERVICES = [
  { name: 'Flat tyre', note: 'Puncture repair or spare fitted where you are.' },
  { name: 'Battery / jump start', note: 'Jump start, or a new battery fitted on the spot.' },
  { name: 'Car won’t start', note: 'Starter, fuel, ignition and electrical checks.' },
  { name: 'Overheating', note: 'Coolant, radiator, fan and thermostat.' },
  { name: 'Engine check', note: 'Warning lights, noises, oil leaks.' },
  { name: 'Brakes', note: 'Pads, fluid and brake noises.' },
  { name: 'Out of fuel', note: 'Fuel brought to your car.' },
  { name: 'Towing', note: 'When the car can’t be fixed by the roadside.' },
];

export const cityBySlug = (slug) => CITIES.find((c) => c.slug === String(slug || '').toLowerCase());

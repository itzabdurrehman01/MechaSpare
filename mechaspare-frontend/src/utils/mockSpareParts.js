// src/utils/mockSpareParts.js

// This is the main array of parts used to display the product grid on the Spare Parts page.
export const mockParts = [
  { 
    id: 1, 
    name: 'Engine Oil Filter', 
    category: 'Engine', 
    company: 'Toyota', 
    price: 1200, 
    oldPrice: 1500, 
    stock: 15, 
    rating: 4.8, 
    reviews: 120, 
    image: 'https://via.placeholder.com/300x300.png?text=Oil+Filter' 
  },
  { 
    id: 2, 
    name: 'Brake Pads (Front)', 
    category: 'Brakes', 
    company: 'Honda', 
    price: 3500, 
    stock: 8, 
    rating: 4.7, 
    reviews: 95, 
    image: 'https://via.placeholder.com/300x300.png?text=Brake+Pads' 
  },
  { 
    id: 3, 
    name: 'Spark Plugs (4 pcs)', 
    category: 'Engine', 
    company: 'Suzuki', 
    price: 2200, 
    stock: 25, 
    rating: 4.9, 
    reviews: 210, 
    image: 'https://via.placeholder.com/300x300.png?text=Spark+Plugs' 
  },
  { 
    id: 4, 
    name: 'Air Filter', 
    category: 'Engine', 
    company: 'Toyota', 
    price: 900, 
    stock: 0, 
    rating: 4.5, 
    reviews: 78, 
    image: 'https://via.placeholder.com/300x300.png?text=Air+Filter' 
  },
  { 
    id: 5, 
    name: 'Headlight Bulb', 
    category: 'Electrical', 
    company: 'Honda', 
    price: 800, 
    stock: 50, 
    rating: 4.6, 
    reviews: 150, 
    image: 'https://via.placeholder.com/300x300.png?text=Headlight' 
  },
  { 
    id: 6, 
    name: 'Alloy Rims 15-inch', 
    category: 'Tyres', 
    company: 'Suzuki', 
    price: 25000, 
    stock: 5, 
    rating: 4.9, 
    reviews: 45, 
    image: 'https://via.placeholder.com/300x300.png?text=Alloy+Rims' 
  },
];

// This is the detailed data for a single product, used on the Product Detail Page.
// The 'export' keyword ensures it can be imported by other files.
export const mockPartDetail = {
  id: 2,
  name: 'Brake Pads (Front Set)',
  partNumber: 'HBP-45022',
  brand: 'Nissin',
  price: 3500,
  oldPrice: 4200,
  stock: 8,
  rating: 4.7,
  reviews: 95,
  images: [
    'https://via.placeholder.com/600x600.png?text=Brake+Pads+1',
    'https://via.placeholder.com/600x600.png?text=Brake+Pads+2',
    'https://via.placeholder.com/600x600.png?text=Brake+Pads+3',
  ],
  description: 'High-performance ceramic brake pads designed for superior stopping power and low dust. Engineered for a perfect fit and long-lasting durability.',
  specifications: [
    { label: 'Material', value: 'Ceramic' },
    { label: 'Position', value: 'Front Axle' },
    { label: 'Warranty', value: '1 Year' },
    { label: 'In the box', value: '4 Brake Pads' },
  ],
  compatibility: ['Honda Civic (2018-2022)', 'Honda City (2019-2023)'],
};
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const SparePart = require('../models/SparePart');

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mechaspare', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const seedDatabase = async () => {
  try {
    console.log('Starting database seeding...');

    // Clear existing data
    await User.deleteMany({});
    await Mechanic.deleteMany({});
    await SparePart.deleteMany({});

    // Create sample users
    const customer = new User({
      name: 'Muhammad Abdur Rehman',
      email: 'user@example.com',
      password: 'password123',
      phone: '+923001234567',
      role: 'customer',
      location: {
        type: 'Point',
        coordinates: [33.6844, 73.0479], // Islamabad
        address: 'Blue Area, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    const mechanicUser = new User({
      name: 'Zain Ahmed',
      email: 'mechanic@example.com',
      password: 'password123',
      phone: '+923001234568',
      role: 'mechanic',
      location: {
        type: 'Point',
        coordinates: [33.6944, 73.0519], // Near Islamabad
        address: 'F-8, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    const adminUser = new User({
      name: 'MechaSpare Admin',
      email: 'admin@example.com',
      password: 'password123',
      phone: '+923001234569',
      role: 'admin',
      location: {
        type: 'Point',
        coordinates: [33.6844, 73.0479], // Islamabad
        address: 'Blue Area, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    await customer.save();
    await mechanicUser.save();
    await adminUser.save();

    // Create mechanic profile
    const mechanic = new Mechanic({
      user: mechanicUser._id,
      licenseNumber: 'LIC123456',
      specialties: ['Engine', 'Brakes', 'Electrical'],
      experience: 5,
      hourlyRate: 2000,
      minPrice: 1000,
      maxDistance: 50,
      availability: {
        isAvailable: true,
        workingHours: {
          start: '08:00',
          end: '20:00'
        },
        workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      },
      rating: {
        average: 4.8,
        count: 25
      },
      vehicle: {
        make: 'Honda',
        model: 'CD70',
        year: 2020,
        color: 'Red',
        plateNumber: 'ISB-1234'
      },
      isVerified: true,
      verificationStatus: 'approved',
      totalJobs: 50,
      completedJobs: 48,
      earnings: {
        total: 100000,
        pending: 5000,
        paid: 95000
      }
    });

    await mechanic.save();

    // Create sample spare parts
    const spareParts = [
      {
        name: 'Engine Oil Filter',
        partNumber: 'EOF-001',
        category: 'Engine',
        brand: 'Toyota',
        company: 'Toyota',
        description: 'High-quality engine oil filter for Toyota vehicles. Provides excellent filtration and extends engine life.',
        price: 1200,
        oldPrice: 1500,
        stock: 15,
        minStock: 5,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Oil+Filter', alt: 'Engine Oil Filter', isPrimary: true }
        ],
        specifications: [
          { label: 'Material', value: 'Synthetic Fiber' },
          { label: 'Compatibility', value: 'Toyota Corolla 2015-2022' },
          { label: 'Warranty', value: '6 Months' }
        ],
        compatibility: [
          { make: 'Toyota', model: 'Corolla', year: '2015-2022' },
          { make: 'Toyota', model: 'Camry', year: '2018-2022' }
        ],
        rating: { average: 4.8, count: 120 },
        tags: ['engine', 'oil', 'filter', 'toyota'],
        isActive: true,
        isFeatured: true
      },
      {
        name: 'Brake Pads (Front)',
        partNumber: 'BPF-002',
        category: 'Brakes',
        brand: 'Honda',
        company: 'Honda',
        description: 'Premium ceramic brake pads for Honda vehicles. Superior stopping power and low dust generation.',
        price: 3500,
        stock: 8,
        minStock: 3,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Brake+Pads', alt: 'Brake Pads', isPrimary: true }
        ],
        specifications: [
          { label: 'Material', value: 'Ceramic' },
          { label: 'Position', value: 'Front Axle' },
          { label: 'Warranty', value: '1 Year' }
        ],
        compatibility: [
          { make: 'Honda', model: 'Civic', year: '2018-2022' },
          { make: 'Honda', model: 'City', year: '2019-2023' }
        ],
        rating: { average: 4.7, count: 95 },
        tags: ['brakes', 'pads', 'ceramic', 'honda'],
        isActive: true,
        isFeatured: true
      },
      {
        name: 'Spark Plugs (Set of 4)',
        partNumber: 'SP4-003',
        category: 'Engine',
        brand: 'Suzuki',
        company: 'Suzuki',
        description: 'Iridium spark plugs for Suzuki vehicles. Improved fuel efficiency and engine performance.',
        price: 2200,
        stock: 25,
        minStock: 10,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Spark+Plugs', alt: 'Spark Plugs', isPrimary: true }
        ],
        specifications: [
          { label: 'Material', value: 'Iridium' },
          { label: 'Quantity', value: '4 Pieces' },
          { label: 'Warranty', value: '2 Years' }
        ],
        compatibility: [
          { make: 'Suzuki', model: 'Swift', year: '2017-2022' },
          { make: 'Suzuki', model: 'Cultus', year: '2018-2022' }
        ],
        rating: { average: 4.9, count: 210 },
        tags: ['spark', 'plugs', 'iridium', 'suzuki'],
        isActive: true,
        isFeatured: false
      },
      {
        name: 'Air Filter',
        partNumber: 'AF-004',
        category: 'Engine',
        brand: 'Toyota',
        company: 'Toyota',
        description: 'High-flow air filter for Toyota vehicles. Better air intake and engine performance.',
        price: 900,
        stock: 0,
        minStock: 5,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Air+Filter', alt: 'Air Filter', isPrimary: true }
        ],
        specifications: [
          { label: 'Type', value: 'High Flow' },
          { label: 'Material', value: 'Cotton Gauze' },
          { label: 'Warranty', value: '6 Months' }
        ],
        compatibility: [
          { make: 'Toyota', model: 'Corolla', year: '2015-2022' }
        ],
        rating: { average: 4.5, count: 78 },
        tags: ['air', 'filter', 'toyota'],
        isActive: true,
        isFeatured: false
      },
      {
        name: 'Headlight Bulb',
        partNumber: 'HLB-005',
        category: 'Electrical',
        brand: 'Honda',
        company: 'Honda',
        description: 'LED headlight bulb for Honda vehicles. Bright white light with long lifespan.',
        price: 800,
        stock: 50,
        minStock: 10,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Headlight', alt: 'Headlight Bulb', isPrimary: true }
        ],
        specifications: [
          { label: 'Type', value: 'LED' },
          { label: 'Color', value: 'White' },
          { label: 'Warranty', value: '1 Year' }
        ],
        compatibility: [
          { make: 'Honda', model: 'Civic', year: '2018-2022' },
          { make: 'Honda', model: 'City', year: '2019-2023' }
        ],
        rating: { average: 4.6, count: 150 },
        tags: ['headlight', 'led', 'bulb', 'honda'],
        isActive: true,
        isFeatured: false
      },
      {
        name: 'Alloy Rims 15-inch',
        partNumber: 'AR15-006',
        category: 'Tyres',
        brand: 'Suzuki',
        company: 'Suzuki',
        description: 'Premium alloy rims for Suzuki vehicles. Lightweight and stylish design.',
        price: 25000,
        stock: 5,
        minStock: 2,
        images: [
          { url: 'https://via.placeholder.com/300x300.png?text=Alloy+Rims', alt: 'Alloy Rims', isPrimary: true }
        ],
        specifications: [
          { label: 'Size', value: '15 inch' },
          { label: 'Material', value: 'Aluminum Alloy' },
          { label: 'Warranty', value: '2 Years' }
        ],
        compatibility: [
          { make: 'Suzuki', model: 'Swift', year: '2017-2022' },
          { make: 'Suzuki', model: 'Cultus', year: '2018-2022' }
        ],
        rating: { average: 4.9, count: 45 },
        tags: ['alloy', 'rims', 'wheels', 'suzuki'],
        isActive: true,
        isFeatured: true
      }
    ];

    await SparePart.insertMany(spareParts);

    console.log('Database seeded successfully!');
    console.log('Created:');
    console.log('- 3 users (1 customer, 1 mechanic, 1 admin)');
    console.log('- 1 mechanic profile');
    console.log('- 6 spare parts');
    console.log('\nTest credentials:');
    console.log('Customer: user@example.com / password123');
    console.log('Mechanic: mechanic@example.com / password123');
    console.log('Admin:    admin@example.com / password123');

  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    mongoose.connection.close();
  }
};

seedDatabase();

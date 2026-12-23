const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const SparePart = require('../models/SparePart');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Ticket = require('../models/Ticket');
const { buildSpareParts, sampleMechanics } = require('./catalog');
const { createBackup } = require('../utils/backup');

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare');

// DESTRUCTIVE: deletes every user, mechanic, part, job, order, cart and ticket.
// Run with:  npm run seed:reset -- --yes
if (!process.argv.includes('--yes')) {
  console.error('\nThis wipes the whole MechaSpare database, including real accounts.');
  console.error('If you really mean it, run:  npm run seed:reset -- --yes');
  console.error('To add the sample catalogue without deleting anything, run:  npm run seed\n');
  process.exit(1);
}

const seedDatabase = async () => {
  try {
    console.log('Starting database seeding...');

    await mongoose.connection.asPromise();
    // Everything below is deleted, so save it first (npm run restore undoes this).
    const saved = await createBackup({ reason: 'before-reset' });
    console.log(`Current data backed up to ${saved.dir}`);

    // Clear existing data
    await User.deleteMany({});
    await Mechanic.deleteMany({});
    await SparePart.deleteMany({});
    // Jobs, orders and carts point at the users above, so clear them too.
    await ServiceRequest.deleteMany({});
    await Order.deleteMany({});
    await Cart.deleteMany({});
    await Ticket.deleteMany({});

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
      isVerified: true,
      phoneVerified: true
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
      isVerified: true,
      phoneVerified: true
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
      isVerified: true,
      phoneVerified: true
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

    // A few more approved mechanics around Islamabad / Rawalpindi so a
    // customer can receive competing offers.
    const moreMechanics = sampleMechanics;
    for (const m of moreMechanics) {
      const u = await new User({
        name: m.name,
        email: m.email,
        password: 'password123',
        phone: m.phone,
        role: 'mechanic',
        location: { type: 'Point', coordinates: m.coords, address: m.address, city: m.address.split(', ').pop(), province: m.address.includes('Rawalpindi') ? 'Punjab' : 'Federal' },
        isVerified: true,
        phoneVerified: true
      }).save();
      await new Mechanic({
        user: u._id,
        licenseNumber: `LIC${m.phone.slice(-6)}`,
        specialties: m.specialties,
        experience: 3 + Math.round(m.rating.count / 10),
        hourlyRate: 1800,
        minPrice: m.minPrice,
        maxDistance: 30,
        availability: { isAvailable: true, workingHours: { start: '08:00', end: '22:00' }, workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
        rating: m.rating,
        vehicle: { ...m.vehicle, year: 2019 },
        isVerified: true,
        verificationStatus: 'approved',
        totalJobs: m.rating.count + 4,
        completedJobs: m.rating.count + 2,
        earnings: { total: m.rating.count * 1600, pending: 0, paid: m.rating.count * 1600 }
      }).save();
    }

    // Create sample spare parts
    const spareParts = buildSpareParts();

    await SparePart.insertMany(spareParts);

    console.log('Database seeded successfully!');
    console.log('Created:');
    console.log('- 6 users (1 customer, 4 mechanics, 1 admin)');
    console.log('- 4 approved mechanic profiles');
    console.log(`- ${spareParts.length} spare parts`);
    console.log('\nTest credentials:');
    console.log('Customer: user@example.com / password123');
    console.log('Mechanic: mechanic@example.com / password123 (also mechanic2..4@example.com)');
    console.log('Admin:    admin@example.com / password123');

  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    mongoose.connection.close();
  }
};

seedDatabase();

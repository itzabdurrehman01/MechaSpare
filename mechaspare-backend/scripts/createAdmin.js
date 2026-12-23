// scripts/createAdmin.js
// Make the first admin (or another one) on a server:
//   npm run create-admin -- you@yourdomain.com "Your Name"
// Prints a random password once; change it after signing in at /admin/login.
// An existing account with that email becomes an admin and keeps its password.

require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');

const [email, name = 'MechaSpare Admin'] = process.argv.slice(2);

(async () => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) {
    console.error('Usage: npm run create-admin -- you@yourdomain.com "Your Name"');
    process.exitCode = 1;
    return;
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare');
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      await User.updateOne({ _id: existing._id }, { $set: { role: 'admin' } });
      console.log(`${email} is now an admin (same password as before).`);
      return;
    }
    const password = crypto.randomBytes(12).toString('base64url');
    await new User({ name, email: email.toLowerCase(), password, phone: '+923000000000', role: 'admin', isVerified: true }).save();
    console.log(`Admin created: ${email}\nPassword (shown once): ${password}\nSign in at /admin/login, then set your phone number and a new password in Settings.`);
  } catch (err) {
    console.error('Could not create the admin:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();

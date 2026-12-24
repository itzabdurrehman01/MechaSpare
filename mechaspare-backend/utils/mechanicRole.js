// utils/mechanicRole.js
// Only an approved application makes someone a mechanic. Everyone else, including
// people whose application is waiting or was turned down, is a customer.
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');

const setRole = (userId, role) => User.updateOne({ _id: userId, role: { $in: ['customer', 'mechanic'] } }, { $set: { role } });

/** Put every account in the role its application says. Runs at startup; safe to repeat. */
const syncMechanicRoles = async () => {
  // Sign-ups from before applications existed never sent a CNIC: let them finish the application.
  await Mechanic.updateMany({ verificationStatus: 'pending', cnicNumber: null }, { $set: { verificationStatus: 'draft' } });
  const approved = await Mechanic.distinct('user', { verificationStatus: 'approved' });
  const [down, up] = await Promise.all([
    User.updateMany({ role: 'mechanic', _id: { $nin: approved } }, { $set: { role: 'customer' } }),
    User.updateMany({ role: 'customer', _id: { $in: approved } }, { $set: { role: 'mechanic' } })
  ]);
  return { toCustomer: down.modifiedCount, toMechanic: up.modifiedCount };
};

module.exports = { setRole, syncMechanicRoles };

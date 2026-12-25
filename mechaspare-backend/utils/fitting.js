// utils/fitting.js
// Fitting booked together with a parts order. The customer picked the car and the
// place at checkout, so once the parts arrive one tap sends a mechanic.
const ServiceRequest = require('../models/ServiceRequest');
const { broadcastJob } = require('./jobDispatch');

/** Why the fitting can't start yet, or null. `order.fitting.serviceRequest` must be populated. */
const whyNot = (order) => {
  const f = order.fitting;
  if (!f?.price || !f.location) return 'Fitting wasn’t booked with this order';
  if (f.serviceRequest && f.serviceRequest.status !== 'cancelled') return 'A mechanic was already asked to fit these parts';
  if (order.orderStatus !== 'delivered') return 'You can send the mechanic once your parts arrive';
  return null;
};

/** Open the fitting job to nearby mechanics at the price agreed at checkout. */
const startFitting = async (io, order, scheduleDate) => {
  const { vehicle, location, price } = order.fitting;
  const parts = order.items.map((i) => `${i.quantity} x ${i.name}`).join(', ');
  const job = await ServiceRequest.create({
    customer: order.user,
    serviceType: 'repair',
    fixedJob: 'fitting',
    vehicle: { make: vehicle.make, model: vehicle.model, year: vehicle.year },
    issue: `Fit parts from order #${String(order._id).slice(-6).toUpperCase()}: ${parts}`.slice(0, 500),
    location: { type: 'Point', coordinates: [...location.coordinates], address: location.address, city: location.city },
    pricing: { customerOffer: price },
    scheduleDate: scheduleDate ? new Date(scheduleDate) : undefined,
    isScheduled: !!scheduleDate,
    fitOrder: order._id
  });
  order.fitting.serviceRequest = job._id;
  await order.save();
  return { job, notifiedMechanics: await broadcastJob(io, job) };
};

module.exports = { whyNot, startFitting };

const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');

// Create payment intent
const createPaymentIntent = async (req, res) => {
  const { amount, serviceRequestId, currency = 'pkr' } = req.body;

  try {
    // Verify service request exists and belongs to user
    const serviceRequest = await ServiceRequest.findOne({
      _id: serviceRequestId,
      customer: req.user._id
    });

    if (!serviceRequest) {
      return res.status(404).json({ message: 'Service request not found' });
    }

    // Convert PKR to cents (Stripe uses cents)
    const amountInCents = Math.round(amount * 100);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: currency.toLowerCase(),
      metadata: {
        serviceRequestId: serviceRequestId,
        customerId: req.user._id.toString(),
        customerEmail: req.user.email
      },
      automatic_payment_methods: {
        enabled: true,
      },
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    });
  } catch (error) {
    console.error('Stripe payment intent error:', error);
    res.status(500).json({ message: 'Failed to create payment intent' });
  }
};

// Handle successful payment
const confirmPayment = async (req, res) => {
  const { paymentIntentId, serviceRequestId } = req.body;

  try {
    // Retrieve payment intent from Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({ message: 'Payment not completed' });
    }

    // Update service request with payment information
    const serviceRequest = await ServiceRequest.findOneAndUpdate(
      { _id: serviceRequestId, customer: req.user._id },
      {
        'payment.status': 'paid',
        'payment.transactionId': paymentIntent.id,
        'payment.amount': paymentIntent.amount / 100,
        'payment.method': 'card',
        'payment.paidAt': new Date()
      },
      { returnDocument: 'after' }
    );

    if (!serviceRequest) {
      return res.status(404).json({ message: 'Service request not found' });
    }

    // Update mechanic earnings
    if (serviceRequest.mechanic) {
      const Mechanic = require('../models/Mechanic');
      const mechanic = await Mechanic.findById(serviceRequest.mechanic);
      if (mechanic) {
        mechanic.earnings.pending -= serviceRequest.payment.amount;
        mechanic.earnings.paid += serviceRequest.payment.amount;
        await mechanic.save();
      }
    }

    res.json({
      message: 'Payment confirmed successfully',
      payment: {
        id: paymentIntent.id,
        amount: paymentIntent.amount / 100,
        status: paymentIntent.status,
        paidAt: new Date()
      }
    });
  } catch (error) {
    console.error('Payment confirmation error:', error);
    res.status(500).json({ message: 'Failed to confirm payment' });
  }
};

// Create customer portal session
const createCustomerPortalSession = async (req, res) => {
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: req.user.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/settings`,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error('Customer portal error:', error);
    res.status(500).json({ message: 'Failed to create customer portal session' });
  }
};

// Webhook handler for Stripe events
const handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object;
      console.log('PaymentIntent was successful:', paymentIntent.id);
      
      // Update service request status
      await ServiceRequest.findOneAndUpdate(
        { 'payment.transactionId': paymentIntent.id },
        { 'payment.status': 'paid', 'payment.paidAt': new Date() }
      );
      break;

    case 'payment_intent.payment_failed':
      const failedPayment = event.data.object;
      console.log('PaymentIntent failed:', failedPayment.id);
      
      // Update service request status
      await ServiceRequest.findOneAndUpdate(
        { 'payment.transactionId': failedPayment.id },
        { 'payment.status': 'failed' }
      );
      break;

    case 'customer.subscription.created':
      const subscription = event.data.object;
      console.log('Subscription created:', subscription.id);
      break;

    case 'customer.subscription.updated':
      const updatedSubscription = event.data.object;
      console.log('Subscription updated:', updatedSubscription.id);
      break;

    case 'customer.subscription.deleted':
      const deletedSubscription = event.data.object;
      console.log('Subscription deleted:', deletedSubscription.id);
      break;

    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  res.json({ received: true });
};

// Create subscription
const createSubscription = async (req, res) => {
  const { priceId, customerId } = req.body;

  try {
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      expand: ['latest_invoice.payment_intent'],
    });

    res.json({
      subscriptionId: subscription.id,
      clientSecret: subscription.latest_invoice.payment_intent.client_secret,
    });
  } catch (error) {
    console.error('Subscription creation error:', error);
    res.status(500).json({ message: 'Failed to create subscription' });
  }
};

// Get subscription details
const getSubscription = async (req, res) => {
  try {
    const subscription = await stripe.subscriptions.retrieve(req.params.subscriptionId);
    res.json({ subscription });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ message: 'Failed to get subscription' });
  }
};

// Cancel subscription
const cancelSubscription = async (req, res) => {
  try {
    const subscription = await stripe.subscriptions.update(req.params.subscriptionId, {
      cancel_at_period_end: true,
    });

    res.json({ subscription });
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ message: 'Failed to cancel subscription' });
  }
};

// Get payment methods
const getPaymentMethods = async (req, res) => {
  try {
    const paymentMethods = await stripe.paymentMethods.list({
      customer: req.user.stripeCustomerId,
      type: 'card',
    });

    res.json({ paymentMethods: paymentMethods.data });
  } catch (error) {
    console.error('Get payment methods error:', error);
    res.status(500).json({ message: 'Failed to get payment methods' });
  }
};

// Add payment method
const addPaymentMethod = async (req, res) => {
  const { paymentMethodId } = req.body;

  try {
    const paymentMethod = await stripe.paymentMethods.attach(paymentMethodId, {
      customer: req.user.stripeCustomerId,
    });

    res.json({ paymentMethod });
  } catch (error) {
    console.error('Add payment method error:', error);
    res.status(500).json({ message: 'Failed to add payment method' });
  }
};

// Remove payment method
const removePaymentMethod = async (req, res) => {
  try {
    await stripe.paymentMethods.detach(req.params.paymentMethodId);
    res.json({ message: 'Payment method removed successfully' });
  } catch (error) {
    console.error('Remove payment method error:', error);
    res.status(500).json({ message: 'Failed to remove payment method' });
  }
};

module.exports = {
  createPaymentIntent,
  confirmPayment,
  createCustomerPortalSession,
  handleWebhook,
  createSubscription,
  getSubscription,
  cancelSubscription,
  getPaymentMethods,
  addPaymentMethod,
  removePaymentMethod
};


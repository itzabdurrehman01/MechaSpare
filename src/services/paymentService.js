import api from './apiService';

const createPaymentIntent = async (amount, serviceRequestId) => {
  try {
    const response = await api.post('/payments/create-payment-intent', {
      amount,
      serviceRequestId
    });
    return response.data.paymentIntent;
  } catch (error) {
    console.error('Create payment intent error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to create payment intent");
  }
};

const confirmPayment = async (paymentData) => {
  try {
    const response = await api.post('/payments/confirm-payment', paymentData);
    return response.data.payment;
  } catch (error) {
    console.error('Confirm payment error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to confirm payment");
  }
};

const getPaymentHistory = async (page = 1, limit = 10) => {
  try {
    const response = await api.get('/payments/history', {
      params: { page, limit }
    });
    return response.data;
  } catch (error) {
    console.error('Get payment history error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch payment history");
  }
};

// Placeholder for order payment processing (for spare parts orders)
const processOrderPayment = async (orderId, paymentDetails) => {
  try {
    // For now, this is a placeholder
    // In production, integrate with payment gateway
    console.log("Processing order payment:", orderId, paymentDetails);
    await new Promise(resolve => setTimeout(resolve, 1500));
    return { success: true, transactionId: `txn_${Date.now()}` };
  } catch (error) {
    console.error('Process order payment error:', error);
    throw new Error("Failed to process payment");
  }
};

export const paymentService = {
  createPaymentIntent,
  confirmPayment,
  getPaymentHistory,
  processOrderPayment
};
const nodemailer = require('nodemailer');
const handlebars = require('handlebars');
const fs = require('fs');
const path = require('path');

// Create transporter
const createTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Load email templates
const loadTemplate = (templateName) => {
  const templatePath = path.join(__dirname, '../templates/emails', `${templateName}.hbs`);
  const templateSource = fs.readFileSync(templatePath, 'utf8');
  return handlebars.compile(templateSource);
};

// Send welcome email
const sendWelcomeEmail = async (user) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('welcome');
    
    const html = template({
      name: user.name,
      email: user.email,
      role: user.role,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Welcome to MechaSpare!',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Welcome email sent to:', user.email);
  } catch (error) {
    console.error('Welcome email error:', error);
  }
};

// Send service request confirmation
const sendServiceRequestConfirmation = async (serviceRequest, user) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('service-confirmation');
    
    const html = template({
      userName: user.name,
      serviceId: serviceRequest._id,
      serviceType: serviceRequest.serviceType,
      vehicle: serviceRequest.vehicle,
      issue: serviceRequest.issue,
      location: serviceRequest.location.address,
      estimatedPrice: serviceRequest.pricing.customerOffer,
      status: serviceRequest.status,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Service Request Confirmed - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Service confirmation email sent to:', user.email);
  } catch (error) {
    console.error('Service confirmation email error:', error);
  }
};

// Send mechanic assignment notification
const sendMechanicAssignmentNotification = async (serviceRequest, user, mechanic) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('mechanic-assigned');
    
    const html = template({
      userName: user.name,
      serviceId: serviceRequest._id,
      mechanicName: mechanic.user.name,
      mechanicPhone: mechanic.user.phone,
      mechanicRating: mechanic.rating.average,
      estimatedArrival: serviceRequest.estimatedArrival,
      finalPrice: serviceRequest.pricing.finalPrice,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Mechanic Assigned to Your Service - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Mechanic assignment email sent to:', user.email);
  } catch (error) {
    console.error('Mechanic assignment email error:', error);
  }
};

// Send service completion notification
const sendServiceCompletionNotification = async (serviceRequest, user) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('service-completed');
    
    const html = template({
      userName: user.name,
      serviceId: serviceRequest._id,
      serviceType: serviceRequest.serviceType,
      finalPrice: serviceRequest.payment.amount,
      completionTime: serviceRequest.completionTime,
      duration: serviceRequest.duration,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Service Completed - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Service completion email sent to:', user.email);
  } catch (error) {
    console.error('Service completion email error:', error);
  }
};

// Send payment confirmation
const sendPaymentConfirmation = async (serviceRequest, user) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('payment-confirmation');
    
    const html = template({
      userName: user.name,
      serviceId: serviceRequest._id,
      amount: serviceRequest.payment.amount,
      paymentMethod: serviceRequest.payment.method,
      transactionId: serviceRequest.payment.transactionId,
      paidAt: serviceRequest.payment.paidAt,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Payment Confirmed - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Payment confirmation email sent to:', user.email);
  } catch (error) {
    console.error('Payment confirmation email error:', error);
  }
};

// Send mechanic job notification
const sendMechanicJobNotification = async (serviceRequest, mechanic) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('mechanic-job-notification');
    
    const html = template({
      mechanicName: mechanic.user.name,
      serviceId: serviceRequest._id,
      serviceType: serviceRequest.serviceType,
      vehicle: serviceRequest.vehicle,
      issue: serviceRequest.issue,
      location: serviceRequest.location.address,
      customerOffer: serviceRequest.pricing.customerOffer,
      distance: serviceRequest.distance,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: mechanic.user.email,
      subject: 'New Job Available - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Mechanic job notification sent to:', mechanic.user.email);
  } catch (error) {
    console.error('Mechanic job notification error:', error);
  }
};

// Send password reset email
const sendPasswordResetEmail = async (user, resetToken) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('password-reset');
    
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    
    const html = template({
      userName: user.name,
      resetUrl: resetUrl,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Password Reset Request - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Password reset email sent to:', user.email);
  } catch (error) {
    console.error('Password reset email error:', error);
  }
};

// Send verification email
const sendVerificationEmail = async (user, verificationToken) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('email-verification');
    
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
    
    const html = template({
      userName: user.name,
      verificationUrl: verificationUrl,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Verify Your Email - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Verification email sent to:', user.email);
  } catch (error) {
    console.error('Verification email error:', error);
  }
};

// Send low stock alert
const sendLowStockAlert = async (sparePart, adminEmails) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('low-stock-alert');
    
    const html = template({
      partName: sparePart.name,
      partNumber: sparePart.partNumber,
      currentStock: sparePart.stock,
      minStock: sparePart.minStock,
      category: sparePart.category,
      brand: sparePart.brand,
      appName: 'MechaSpare',
      supportEmail: 'support@mechaspare.com'
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: adminEmails.join(', '),
      subject: 'Low Stock Alert - MechaSpare',
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Low stock alert sent to admins');
  } catch (error) {
    console.error('Low stock alert error:', error);
  }
};

// Send newsletter
const sendNewsletter = async (subscribers, newsletterData) => {
  try {
    const transporter = createTransporter();
    const template = loadTemplate('newsletter');
    
    const html = template({
      title: newsletterData.title,
      content: newsletterData.content,
      appName: 'MechaSpare',
      unsubscribeUrl: `${process.env.FRONTEND_URL}/unsubscribe`
    });

    const mailOptions = {
      from: `"MechaSpare" <${process.env.EMAIL_USER}>`,
      to: subscribers.join(', '),
      subject: newsletterData.subject,
      html: html
    };

    await transporter.sendMail(mailOptions);
    console.log('Newsletter sent to subscribers');
  } catch (error) {
    console.error('Newsletter error:', error);
  }
};

module.exports = {
  sendWelcomeEmail,
  sendServiceRequestConfirmation,
  sendMechanicAssignmentNotification,
  sendServiceCompletionNotification,
  sendPaymentConfirmation,
  sendMechanicJobNotification,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendLowStockAlert,
  sendNewsletter
};


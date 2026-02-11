const axios = require('axios');

class ThirdPartyIntegrationsService {
  constructor() {
    this.googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY;
    this.weatherApiKey = process.env.WEATHER_API_KEY;
    this.whatsappApiKey = process.env.WHATSAPP_API_KEY;
    this.smsApiKey = process.env.SMS_API_KEY;
  }

  // Google Maps Integration
  async geocodeAddress(address) {
    try {
      const response = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
        params: {
          address: address,
          key: this.googleMapsApiKey
        }
      });

      if (response.data.status === 'OK' && response.data.results.length > 0) {
        const result = response.data.results[0];
        return {
          success: true,
          coordinates: {
            lat: result.geometry.location.lat,
            lng: result.geometry.location.lng
          },
          formattedAddress: result.formatted_address,
          addressComponents: result.address_components
        };
      }

      return { success: false, error: 'Address not found' };
    } catch (error) {
      console.error('Google Maps geocoding error:', error);
      return { success: false, error: 'Geocoding service unavailable' };
    }
  }

  async reverseGeocode(lat, lng) {
    try {
      const response = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
        params: {
          latlng: `${lat},${lng}`,
          key: this.googleMapsApiKey
        }
      });

      if (response.data.status === 'OK' && response.data.results.length > 0) {
        const result = response.data.results[0];
        return {
          success: true,
          address: result.formatted_address,
          addressComponents: result.address_components
        };
      }

      return { success: false, error: 'Location not found' };
    } catch (error) {
      console.error('Google Maps reverse geocoding error:', error);
      return { success: false, error: 'Reverse geocoding service unavailable' };
    }
  }

  async getDirections(origin, destination, mode = 'driving') {
    try {
      const response = await axios.get('https://maps.googleapis.com/maps/api/directions/json', {
        params: {
          origin: origin,
          destination: destination,
          mode: mode,
          key: this.googleMapsApiKey
        }
      });

      if (response.data.status === 'OK' && response.data.routes.length > 0) {
        const route = response.data.routes[0];
        return {
          success: true,
          distance: route.legs[0].distance,
          duration: route.legs[0].duration,
          steps: route.legs[0].steps,
          polyline: route.overview_polyline.points
        };
      }

      return { success: false, error: 'Route not found' };
    } catch (error) {
      console.error('Google Maps directions error:', error);
      return { success: false, error: 'Directions service unavailable' };
    }
  }

  async getNearbyPlaces(location, radius = 5000, type = 'gas_station') {
    try {
      const response = await axios.get('https://maps.googleapis.com/maps/api/place/nearbysearch/json', {
        params: {
          location: `${location.lat},${location.lng}`,
          radius: radius,
          type: type,
          key: this.googleMapsApiKey
        }
      });

      if (response.data.status === 'OK') {
        return {
          success: true,
          places: response.data.results
        };
      }

      return { success: false, error: 'Places not found' };
    } catch (error) {
      console.error('Google Maps places error:', error);
      return { success: false, error: 'Places service unavailable' };
    }
  }

  // Weather API Integration
  async getCurrentWeather(lat, lng) {
    try {
      const response = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
        params: {
          lat: lat,
          lon: lng,
          appid: this.weatherApiKey,
          units: 'metric'
        }
      });

      return {
        success: true,
        weather: {
          temperature: response.data.main.temp,
          description: response.data.weather[0].description,
          humidity: response.data.main.humidity,
          windSpeed: response.data.wind.speed,
          visibility: response.data.visibility
        }
      };
    } catch (error) {
      console.error('Weather API error:', error);
      return { success: false, error: 'Weather service unavailable' };
    }
  }

  async getWeatherForecast(lat, lng, days = 5) {
    try {
      const response = await axios.get('https://api.openweathermap.org/data/2.5/forecast', {
        params: {
          lat: lat,
          lon: lng,
          appid: this.weatherApiKey,
          units: 'metric',
          cnt: days * 8 // 8 forecasts per day (every 3 hours)
        }
      });

      return {
        success: true,
        forecast: response.data.list
      };
    } catch (error) {
      console.error('Weather forecast error:', error);
      return { success: false, error: 'Weather forecast service unavailable' };
    }
  }

  // WhatsApp Business API Integration
  async sendWhatsAppMessage(phoneNumber, message, templateName = null) {
    try {
      const payload = {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: 'text',
        text: { body: message }
      };

      if (templateName) {
        payload.type = 'template';
        payload.template = {
          name: templateName,
          language: { code: 'en' }
        };
      }

      const response = await axios.post(
        `https://graph.facebook.com/v17.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.whatsappApiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return {
        success: true,
        messageId: response.data.messages[0].id
      };
    } catch (error) {
      console.error('WhatsApp API error:', error);
      return { success: false, error: 'WhatsApp service unavailable' };
    }
  }

  async sendWhatsAppTemplate(phoneNumber, templateName, parameters = []) {
    try {
      const payload = {
        messaging_product: 'whatsapp',
        to: phoneNumber,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en' },
          components: parameters.length > 0 ? [{
            type: 'body',
            parameters: parameters.map(param => ({ type: 'text', text: param }))
          }] : []
        }
      };

      const response = await axios.post(
        `https://graph.facebook.com/v17.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.whatsappApiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return {
        success: true,
        messageId: response.data.messages[0].id
      };
    } catch (error) {
      console.error('WhatsApp template error:', error);
      return { success: false, error: 'WhatsApp template service unavailable' };
    }
  }

  // SMS Integration
  async sendSMS(phoneNumber, message) {
    try {
      const response = await axios.post('https://api.sms.pk/api/send', {
        api_key: this.smsApiKey,
        to: phoneNumber,
        message: message,
        sender: 'MechaSpare'
      });

      if (response.data.status === 'success') {
        return {
          success: true,
          messageId: response.data.message_id
        };
      }

      return { success: false, error: response.data.message };
    } catch (error) {
      console.error('SMS API error:', error);
      return { success: false, error: 'SMS service unavailable' };
    }
  }

  // Social Media Login Integration
  async verifyGoogleToken(token) {
    try {
      const response = await axios.get(`https://www.googleapis.com/oauth2/v1/userinfo?access_token=${token}`);
      
      return {
        success: true,
        user: {
          id: response.data.id,
          email: response.data.email,
          name: response.data.name,
          picture: response.data.picture
        }
      };
    } catch (error) {
      console.error('Google token verification error:', error);
      return { success: false, error: 'Invalid Google token' };
    }
  }

  async verifyFacebookToken(token) {
    try {
      const response = await axios.get(`https://graph.facebook.com/me?access_token=${token}&fields=id,name,email,picture`);
      
      return {
        success: true,
        user: {
          id: response.data.id,
          email: response.data.email,
          name: response.data.name,
          picture: response.data.picture.data.url
        }
      };
    } catch (error) {
      console.error('Facebook token verification error:', error);
      return { success: false, error: 'Invalid Facebook token' };
    }
  }

  // Payment Gateway Integration
  async initiateJazzCashPayment(amount, orderId, customerPhone) {
    try {
      const response = await axios.post('https://sandbox.jazzcash.com.pk/ApplicationAPI/API/Payment/DoTransaction', {
        pp_Version: '1.1',
        pp_TxnType: 'MWALLET',
        pp_Language: 'EN',
        pp_MerchantID: process.env.JAZZCASH_MERCHANT_ID,
        pp_Password: process.env.JAZZCASH_PASSWORD,
        pp_SubMerchantID: '',
        pp_TxnRefNo: orderId,
        pp_Amount: amount,
        pp_TxnCurrency: 'PKR',
        pp_TxnDateTime: new Date().toISOString(),
        pp_BillReference: orderId,
        pp_Description: 'MechaSpare Service Payment',
        pp_TxnExpiryDateTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 minutes
        pp_ReturnURL: `${process.env.FRONTEND_URL}/payment/callback`,
        pp_SecureHash: this.generateJazzCashHash(orderId, amount)
      });

      return {
        success: true,
        paymentUrl: response.data.pp_RedirectURL,
        transactionId: response.data.pp_TxnRefNo
      };
    } catch (error) {
      console.error('JazzCash payment error:', error);
      return { success: false, error: 'Payment service unavailable' };
    }
  }

  async initiateEasyPaisaPayment(amount, orderId, customerPhone) {
    try {
      const response = await axios.post('https://easypay.easypaisa.com.pk/easypay/Index.jsf', {
        storeId: process.env.EASYPAISA_STORE_ID,
        amount: amount,
        postBackURL: `${process.env.FRONTEND_URL}/payment/callback`,
        orderRefNum: orderId,
        merchantHashedReq: this.generateEasyPaisaHash(orderId, amount)
      });

      return {
        success: true,
        paymentUrl: response.data.paymentUrl,
        transactionId: response.data.orderRefNum
      };
    } catch (error) {
      console.error('EasyPaisa payment error:', error);
      return { success: false, error: 'Payment service unavailable' };
    }
  }

  // Utility methods
  generateJazzCashHash(orderId, amount) {
    const crypto = require('crypto');
    const data = `${process.env.JAZZCASH_MERCHANT_ID}${orderId}${amount}${process.env.JAZZCASH_PASSWORD}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  generateEasyPaisaHash(orderId, amount) {
    const crypto = require('crypto');
    const data = `${process.env.EASYPAISA_STORE_ID}${orderId}${amount}${process.env.EASYPAISA_PASSWORD}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  // Notification Integration
  async sendPushNotification(deviceToken, title, body, data = {}) {
    try {
      const response = await axios.post('https://fcm.googleapis.com/fcm/send', {
        to: deviceToken,
        notification: {
          title: title,
          body: body
        },
        data: data
      }, {
        headers: {
          'Authorization': `key=${process.env.FCM_SERVER_KEY}`,
          'Content-Type': 'application/json'
        }
      });

      return {
        success: true,
        messageId: response.data.message_id
      };
    } catch (error) {
      console.error('Push notification error:', error);
      return { success: false, error: 'Push notification service unavailable' };
    }
  }
}

module.exports = new ThirdPartyIntegrationsService();


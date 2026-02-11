const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const User = require('../models/User');

class TwoFactorAuthService {
  // Generate secret for user
  generateSecret(user) {
    const secret = speakeasy.generateSecret({
      name: `MechaSpare (${user.email})`,
      issuer: 'MechaSpare',
      length: 32
    });
    
    return {
      secret: secret.base32,
      qrCodeUrl: secret.otpauth_url
    };
  }

  // Generate QR code
  async generateQRCode(secretUrl) {
    try {
      const qrCodeUrl = await QRCode.toDataURL(secretUrl);
      return qrCodeUrl;
    } catch (error) {
      console.error('QR Code generation error:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  // Verify TOTP token
  verifyToken(token, secret) {
    return speakeasy.totp.verify({
      secret: secret,
      encoding: 'base32',
      token: token,
      window: 2 // Allow 2 time steps (60 seconds) tolerance
    });
  }

  // Generate backup codes
  generateBackupCodes() {
    const codes = [];
    for (let i = 0; i < 10; i++) {
      codes.push(this.generateRandomCode());
    }
    return codes;
  }

  generateRandomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  // Enable 2FA for user
  async enable2FA(userId, token) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Verify the token
      if (!this.verifyToken(token, user.twoFactorSecret)) {
        throw new Error('Invalid verification code');
      }

      // Generate backup codes
      const backupCodes = this.generateBackupCodes();

      // Update user
      user.twoFactorEnabled = true;
      user.twoFactorBackupCodes = backupCodes.map(code => ({
        code: code,
        used: false
      }));
      await user.save();

      return {
        success: true,
        backupCodes: backupCodes
      };
    } catch (error) {
      console.error('Enable 2FA error:', error);
      throw error;
    }
  }

  // Disable 2FA for user
  async disable2FA(userId, token) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Verify the token
      if (!this.verifyToken(token, user.twoFactorSecret)) {
        throw new Error('Invalid verification code');
      }

      // Update user
      user.twoFactorEnabled = false;
      user.twoFactorSecret = undefined;
      user.twoFactorBackupCodes = undefined;
      await user.save();

      return { success: true };
    } catch (error) {
      console.error('Disable 2FA error:', error);
      throw error;
    }
  }

  // Verify 2FA token
  async verify2FA(userId, token) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      if (!user.twoFactorEnabled) {
        return { verified: true }; // 2FA not enabled
      }

      // Check if it's a backup code
      const backupCode = user.twoFactorBackupCodes.find(
        bc => bc.code === token.toUpperCase() && !bc.used
      );

      if (backupCode) {
        // Mark backup code as used
        backupCode.used = true;
        await user.save();
        return { verified: true, usedBackupCode: true };
      }

      // Verify TOTP token
      const verified = this.verifyToken(token, user.twoFactorSecret);
      return { verified };
    } catch (error) {
      console.error('Verify 2FA error:', error);
      throw error;
    }
  }

  // Generate new backup codes
  async generateNewBackupCodes(userId, token) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Verify the token
      if (!this.verifyToken(token, user.twoFactorSecret)) {
        throw new Error('Invalid verification code');
      }

      // Generate new backup codes
      const backupCodes = this.generateBackupCodes();

      // Update user
      user.twoFactorBackupCodes = backupCodes.map(code => ({
        code: code,
        used: false
      }));
      await user.save();

      return {
        success: true,
        backupCodes: backupCodes
      };
    } catch (error) {
      console.error('Generate backup codes error:', error);
      throw error;
    }
  }

  // Check if user has 2FA enabled
  async is2FAEnabled(userId) {
    try {
      const user = await User.findById(userId).select('twoFactorEnabled');
      return user ? user.twoFactorEnabled : false;
    } catch (error) {
      console.error('Check 2FA enabled error:', error);
      return false;
    }
  }

  // Get remaining backup codes
  async getRemainingBackupCodes(userId) {
    try {
      const user = await User.findById(userId).select('twoFactorBackupCodes');
      if (!user || !user.twoFactorBackupCodes) {
        return 0;
      }

      return user.twoFactorBackupCodes.filter(code => !code.used).length;
    } catch (error) {
      console.error('Get remaining backup codes error:', error);
      return 0;
    }
  }

  // Validate backup code format
  validateBackupCode(code) {
    return /^[A-Z0-9]{6}$/.test(code);
  }

  // Validate TOTP token format
  validateTOTPToken(token) {
    return /^\d{6}$/.test(token);
  }

  // Get time remaining for current token
  getTimeRemaining() {
    const epoch = Math.round(new Date().getTime() / 1000.0);
    const timeStep = 30;
    const timeRemaining = timeStep - (epoch % timeStep);
    return timeRemaining;
  }

  // Generate recovery codes (alternative to backup codes)
  generateRecoveryCodes() {
    const codes = [];
    for (let i = 0; i < 8; i++) {
      const code = this.generateRecoveryCode();
      codes.push(code);
    }
    return codes;
  }

  generateRecoveryCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  // Verify recovery code
  async verifyRecoveryCode(userId, code) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const recoveryCode = user.twoFactorRecoveryCodes.find(
        rc => rc.code === code.toUpperCase() && !rc.used
      );

      if (recoveryCode) {
        // Mark recovery code as used
        recoveryCode.used = true;
        await user.save();
        return { verified: true };
      }

      return { verified: false };
    } catch (error) {
      console.error('Verify recovery code error:', error);
      throw error;
    }
  }
}

module.exports = new TwoFactorAuthService();


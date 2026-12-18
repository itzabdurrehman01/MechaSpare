// src/pages/AuthPage.js - Enhanced with Animations

import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import LoginForm from '../components/Auth/LoginForm';
import RegisterForm from '../components/Auth/RegisterForm';
import ForgotPasswordForm from '../components/Auth/ForgotPasswordForm';
import { Sparkles, Shield, Zap, Users } from 'lucide-react';
import './AuthPage.scss';

const AuthPage = () => {
  const location = useLocation();
  const [isLoginView, setIsLoginView] = useState(!location.state?.isRegister);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  useEffect(() => {
    setIsLoginView(!location.state?.isRegister);
  }, [location.state]);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.5,
        ease: "easeOut"
      }
    }
  };

  const features = [
    { icon: Zap, text: "Lightning Fast" },
    { icon: Shield, text: "Secure & Safe" },
    { icon: Users, text: "Trusted by Thousands" }
  ];

  const renderContent = () => {
    if (showForgotPassword) {
      return <ForgotPasswordForm onBackToLogin={() => setShowForgotPassword(false)} />;
    }
    return isLoginView ? <LoginForm /> : <RegisterForm />;
  };

  return (
    <div className="auth-page-container">
      <div className="auth-panel">
        <motion.div 
          className="auth-form-container"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {renderContent()}
          {!showForgotPassword && (
            <motion.div 
              className="auth-toggle"
              variants={itemVariants}
            >
              {isLoginView ? (
                <p>
                  Don't have an account?{' '}
                  <span onClick={() => setIsLoginView(false)}>Sign Up</span>
                </p>
              ) : (
                <p>
                  Already have an account?{' '}
                  <span onClick={() => setIsLoginView(true)}>Login</span>
                </p>
              )}
              {isLoginView && (
                <p>
                  <span onClick={() => setShowForgotPassword(true)}>Forgot Password?</span>
                </p>
              )}
            </motion.div>
          )}
        </motion.div>

        <motion.div 
          className="auth-illustration-panel"
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <div className="illustration-overlay"></div>
          <motion.div 
            className="illustration-content"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            <motion.div variants={itemVariants} className="illustration-badge">
              <Sparkles size={20} />
              <span>Join MechaSpare Today</span>
            </motion.div>
            
            <motion.h2 variants={itemVariants}>
              Fast. Reliable. Always There.
            </motion.h2>
            
            <motion.p variants={itemVariants}>
              Join thousands of drivers who trust MechaSpare to get them back on the road.
            </motion.p>

            <motion.div 
              className="illustration-features"
              variants={containerVariants}
            >
              {features.map((feature, index) => (
                <motion.div
                  key={index}
                  className="feature-item"
                  variants={itemVariants}
                  whileHover={{ scale: 1.05 }}
                >
                  <feature.icon size={24} />
                  <span>{feature.text}</span>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default AuthPage;

// src/pages/AuthPage.js

import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom'; // <-- Import useLocation
import LoginForm from '../components/Auth/LoginForm';
import RegisterForm from '../components/Auth/RegisterForm';
import ForgotPasswordForm from '../components/Auth/ForgotPasswordForm';
import './AuthPage.scss';

const AuthPage = () => {
  const location = useLocation(); // <-- Get the location object

  // Check if the state was passed from the Link component. Default to login view.
  const [isLoginView, setIsLoginView] = useState(!location.state?.isRegister);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  // This effect ensures that if the user navigates back and forth, the state is respected.
  useEffect(() => {
    setIsLoginView(!location.state?.isRegister);
  }, [location.state]);
  
  const renderContent = () => {
      if (showForgotPassword) {
          return <ForgotPasswordForm onBackToLogin={() => setShowForgotPassword(false)} />;
      }
      return isLoginView ? <LoginForm /> : <RegisterForm />;
  };

  return (
    <div className="auth-page-container">
      <div className="auth-panel">
        <div className="auth-form-container">
          {renderContent()}
          {!showForgotPassword && (
              <div className="auth-toggle">
                  {isLoginView ? (
                      <p>Don't have an account? <span onClick={() => setIsLoginView(false)}>Sign Up</span></p>
                  ) : (
                      <p>Already have an account? <span onClick={() => setIsLoginView(true)}>Login</span></p>
                  )}
                  {isLoginView && <p><span onClick={() => setShowForgotPassword(true)}>Forgot Password?</span></p>}
              </div>
          )}
        </div>
        <div className="auth-illustration-panel">
          <div className="illustration-overlay"></div>
          <div className="illustration-content">
            <h2>Fast. Reliable. Always There.</h2>
            <p>Join thousands of drivers who trust MechaLink to get them back on the road.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
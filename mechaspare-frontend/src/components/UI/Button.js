import React from 'react';
import { motion } from 'framer-motion';
import './Button.scss';

const Button = ({ 
  children, 
  variant = 'primary', 
  size = 'medium', 
  fullWidth = false, 
  disabled = false, 
  loading = false,
  icon,
  leftIcon,
  onClick,
  type = 'button',
  className = '',
  ...props 
}) => {
  const baseClasses = `btn btn--${variant} btn--${size}`;
  const fullWidthClass = fullWidth ? 'btn--full-width' : '';
  const disabledClass = disabled || loading ? 'btn--disabled' : '';
  const finalClassName = `${baseClasses} ${fullWidthClass} ${disabledClass} ${className}`.trim();

  const buttonVariants = {
    hover: { 
      scale: disabled || loading ? 1 : 1.02,
      transition: { duration: 0.2 }
    },
    tap: { 
      scale: disabled || loading ? 1 : 0.98,
      transition: { duration: 0.1 }
    }
  };

  return (
    <motion.button
      type={type}
      className={finalClassName}
      disabled={disabled || loading}
      onClick={onClick}
      variants={buttonVariants}
      whileHover="hover"
      whileTap="tap"
      {...props}
    >
      {loading && (
        <motion.div
          className="btn__spinner"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="31.416" strokeDashoffset="31.416">
              <animate attributeName="stroke-dasharray" dur="2s" values="0 31.416;15.708 15.708;0 31.416" repeatCount="indefinite"/>
              <animate attributeName="stroke-dashoffset" dur="2s" values="0;-15.708;-31.416" repeatCount="indefinite"/>
            </circle>
          </svg>
        </motion.div>
      )}
      
      {leftIcon && !loading && (
        <span className="btn__icon btn__icon--left">{leftIcon}</span>
      )}
      
      <span className={loading ? 'btn__text--loading' : 'btn__text'}>
        {children}
      </span>

      {icon && !loading && (
        <span className="btn__icon btn__icon--right">{icon}</span>
      )}
    </motion.button>
  );
};

export default Button;
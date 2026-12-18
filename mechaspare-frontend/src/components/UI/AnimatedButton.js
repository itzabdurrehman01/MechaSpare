import React from 'react';
import { motion } from 'framer-motion';
import './AnimatedButton.scss';

const AnimatedButton = ({ 
  children, 
  variant = 'primary', 
  size = 'medium', 
  fullWidth = false, 
  disabled = false, 
  loading = false,
  icon,
  onClick,
  className = '',
  ...props 
}) => {
  const baseClasses = `animated-button animated-button--${variant} animated-button--${size}`;
  const fullWidthClass = fullWidth ? 'animated-button--full-width' : '';
  const disabledClass = disabled ? 'animated-button--disabled' : '';
  const loadingClass = loading ? 'animated-button--loading' : '';
  
  const buttonClasses = `${baseClasses} ${fullWidthClass} ${disabledClass} ${loadingClass} ${className}`.trim();

  const buttonVariants = {
    hover: { 
      scale: disabled ? 1 : 1.02,
      transition: { duration: 0.2 }
    },
    tap: { 
      scale: disabled ? 1 : 0.98,
      transition: { duration: 0.1 }
    }
  };

  const iconVariants = {
    hover: { 
      rotate: variant === 'primary' ? 5 : 0,
      transition: { duration: 0.2 }
    }
  };

  return (
    <motion.button
      className={buttonClasses}
      disabled={disabled || loading}
      onClick={onClick}
      whileHover={buttonVariants.hover}
      whileTap={buttonVariants.tap}
      {...props}
    >
      {loading && (
        <motion.div 
          className="animated-button__spinner"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        />
      )}
      
      {icon && !loading && (
        <motion.span 
          className="animated-button__icon"
          variants={iconVariants}
          whileHover="hover"
        >
          {icon}
        </motion.span>
      )}
      
      <span className={`animated-button__text ${loading ? 'animated-button__text--loading' : ''}`}>
        {children}
      </span>
    </motion.button>
  );
};

export default AnimatedButton;

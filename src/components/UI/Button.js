// src/components/UI/Button.js

import React from 'react';
import './Button.scss';

const Button = ({ children, onClick, type = 'button', variant = 'primary', size = 'normal', disabled = false, fullWidth = false, leftIcon = null }) => {
  const className = `btn btn-${variant} btn-${size} ${fullWidth ? 'btn-fullwidth' : ''}`;
  
  return (
    <button type={type} className={className} onClick={onClick} disabled={disabled}>
      {leftIcon && <span className="btn-icon">{leftIcon}</span>}
      {children}
    </button>
  );
};

export default Button;
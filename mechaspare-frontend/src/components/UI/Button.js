import React from 'react';
import './Button.scss';

// Plain <button> with CSS-only feedback. It used to be a framer-motion
// element, which meant a JS animation controller for every button on the page.
const Button = ({
  children,
  variant = 'primary',
  size = 'medium',
  fullWidth = false,
  disabled = false,
  loading = false,
  isLoading = false,
  icon,
  leftIcon,
  onClick,
  type = 'button',
  className = '',
  ...props
}) => {
  const busy = loading || isLoading;
  const classes = [
    'btn',
    `btn--${variant}`,
    `btn--${size}`,
    fullWidth && 'btn--full-width',
    (disabled || busy) && 'btn--disabled',
    busy && 'btn--busy',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={onClick}
      {...props}
    >
      {busy && <span className="btn__spinner" aria-hidden="true" />}
      {leftIcon && !busy && <span className="btn__icon btn__icon--left">{leftIcon}</span>}
      <span className="btn__text">{children}</span>
      {icon && !busy && <span className="btn__icon btn__icon--right">{icon}</span>}
    </button>
  );
};

export default Button;

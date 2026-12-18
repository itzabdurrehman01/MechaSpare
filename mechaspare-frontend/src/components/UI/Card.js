import React from 'react';
import { motion } from 'framer-motion';
import './Card.scss';

const Card = ({
  children,
  variant = 'default',
  padding = 'medium',
  hover = false,
  clickable = false,
  onClick,
  className = '',
  ...props
}) => {
  const cardVariants = {
    hover: hover ? {
      y: -4,
      boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)',
      transition: { duration: 0.2 }
    } : {},
    tap: clickable ? { scale: 0.98 } : {}
  };

  const baseClasses = `card card--${variant} card--${padding}`;
  const clickableClass = clickable ? 'card--clickable' : '';
  const finalClassName = `${baseClasses} ${clickableClass} ${className}`.trim();

  return (
    <motion.div
      className={finalClassName}
      onClick={onClick}
      variants={cardVariants}
      whileHover="hover"
      whileTap="tap"
      {...props}
    >
      {children}
    </motion.div>
  );
};

export default Card;

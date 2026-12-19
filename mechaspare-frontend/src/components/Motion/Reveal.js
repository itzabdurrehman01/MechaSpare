// src/components/Motion/Reveal.js
// Rises content into place the first time it scrolls into view.
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const Reveal = ({ children, delay = 0, y = 28, tilt = 16, as = 'div', className, ...rest }) => {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.div;
  if (reduce) return <Tag className={className} {...rest}>{children}</Tag>;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y, rotateX: tilt, transformPerspective: 900 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, transformPerspective: 900 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      style={{ transformOrigin: '50% 100%', ...(rest.style || {}) }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
};

export default Reveal;

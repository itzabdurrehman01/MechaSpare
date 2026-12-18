// src/components/Motion/Reveal.js
// Rises content into place the first time it scrolls into view.
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const Reveal = ({ children, delay = 0, y = 24, as = 'div', className, ...rest }) => {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.div;
  if (reduce) return <Tag className={className} {...rest}>{children}</Tag>;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
};

export default Reveal;

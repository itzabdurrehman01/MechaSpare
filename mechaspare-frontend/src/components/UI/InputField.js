import React, { useState, forwardRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';
import './InputField.scss';
import { useT } from '../../i18n';

const InputField = forwardRef(({
  label,
  name,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  required = false,
  disabled = false,
  error,
  success,
  helperText,
  icon,
  iconPosition = 'left',
  className = '',
  ...props
}, ref) => {
  const t = useT();
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  
  const inputType = type === 'password' ? (showPassword ? 'text' : 'password') : type;
  const hasError = !!error;
  const hasSuccess = !!success && !hasError;
  
  const handleFocus = () => setIsFocused(true);
  const handleBlur = (e) => {
    setIsFocused(false);
    if (onBlur) onBlur(e);
  };
  
  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };
  
  return (
    <div className={`input-field ${className}`.trim()}>
      {label && (
        <label className="input-field__label" htmlFor={name}>
          {t(label)}
          {required && <span className="input-field__required">*</span>}
        </label>
      )}
      
      <div className={`input-field__container ${hasError ? 'input-field__container--error' : ''} ${hasSuccess ? 'input-field__container--success' : ''} ${isFocused ? 'input-field__container--focused' : ''}`}>
        {icon && iconPosition === 'left' && (
          <div className="input-field__icon input-field__icon--left">
            {icon}
          </div>
        )}
        
        <input
          ref={ref}
          id={name}
          name={name}
          type={inputType}
          value={value}
          onChange={onChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className="input-field__input"
          {...props}
        />
        
        {type === 'password' && (
          <button
            type="button"
            className="input-field__password-toggle"
            onClick={togglePasswordVisibility}
            aria-label={showPassword ? t('Hide password') : t('Show password')}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
        
        {icon && iconPosition === 'right' && (
          <div className="input-field__icon input-field__icon--right">
            {icon}
          </div>
        )}
        
        <AnimatePresence>
          {hasError && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="input-field__status input-field__status--error"
            >
              <AlertCircle size={16} />
            </motion.div>
          )}
          
          {hasSuccess && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="input-field__status input-field__status--success"
            >
              <CheckCircle size={16} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      
      <AnimatePresence>
        {(error || helperText) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="input-field__message"
          >
            {error && (
              <span className="input-field__error">
                {t(error)}
              </span>
            )}
            {helperText && !error && (
              <span className="input-field__helper">
                {helperText}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

InputField.displayName = 'InputField';

export default InputField;
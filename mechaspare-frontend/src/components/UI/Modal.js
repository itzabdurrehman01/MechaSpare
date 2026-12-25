import React, { useEffect, useId, useRef } from 'react';
import ReactDOM from 'react-dom';
import './Modal.scss';
import { useT } from '../../i18n';

const Modal = ({ isOpen, onClose, title, children }) => {
  const t = useT();
  const titleId = useId();
  const box = useRef(null);

  // Move the keyboard into the window, and give it back to the button that opened it.
  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    box.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen || !onClose) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="modal" ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-header">
          <h4 className="modal-title" id={titleId}>{t(title)}</h4>
          <button type="button" onClick={onClose} className="modal-close-button" aria-label={t('Close')}>&times;</button>
        </div>
        <div className="modal-body">
          {children}
        </div>
      </div>
    </>,
    document.getElementById('root') // Portals are often attached to the body or root
  );
};

export default Modal;
import React from 'react';
import ReactDOM from 'react-dom';
import './Modal.scss';

const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="modal">
        <div className="modal-header">
          <h4 className="modal-title">{title}</h4>
          <button type="button" onClick={onClose} className="modal-close-button" aria-label="Close">&times;</button>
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
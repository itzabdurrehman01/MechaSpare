// src/components/UI/ReceiptButton.js
// Downloads the PDF receipt of a finished job or a parts order.
import React, { useState } from 'react';
import { FileDown } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';

const ReceiptButton = ({ kind, refId, className = '', label = 'Receipt' }) => {
  const t = useT();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/receipts', { kind, ref: refId });
      // A plain link: the browser saves the file, and the phone app hands it to the phone's browser.
      window.location.assign(`${api.defaults.baseURL}${data.path}`);
    } catch (e) {
      showToast(e.message || 'Could not get the receipt', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={className} onClick={download} disabled={busy}>
      <FileDown size={16} aria-hidden="true" /> {t(busy ? 'Preparing…' : label)}
    </button>
  );
};

export default ReceiptButton;

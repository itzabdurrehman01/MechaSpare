// src/components/Mechanic/IdDocuments.js
// Mechanic uploads CNIC, licence and workshop photo for approval.
import React, { useEffect, useRef, useState } from 'react';
import { FileCheck2, FileClock, FileX2, Upload, Eye, Loader2 } from 'lucide-react';
import { docsService, DOC_LABELS } from '../../services/docsService';
import { useToast } from '../../contexts/ToastContext';
import './IdDocuments.scss';

const ICON = { approved: FileCheck2, pending: FileClock, rejected: FileX2, missing: Upload };
const STATUS = { approved: 'Approved', pending: 'Waiting for review', rejected: 'Needs a new copy', missing: 'Not uploaded' };

const IdDocuments = ({ onChange }) => {
  const { showToast } = useToast();
  const [docs, setDocs] = useState(null);
  const [busy, setBusy] = useState(null);
  const inputs = useRef({});
  useEffect(() => { if (docs?.length) onChange?.(docs); }, [docs, onChange]);

  useEffect(() => { docsService.mine().then((d) => setDocs(d.documents)).catch(() => setDocs([])); }, []);

  const upload = async (type, file) => {
    if (!file) return;
    setBusy(type);
    try {
      const d = await docsService.upload(type, file);
      setDocs(d.documents);
      showToast(`${DOC_LABELS[type]} uploaded`, 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (docs === null) return <p>Loading your documents…</p>;
  return (
    <section className="id-docs" aria-labelledby="id-docs-title">
      <h3 id="id-docs-title">Your documents</h3>
      <p className="id-docs__lead">Only MechaSpare’s team sees these. Clear photos or PDFs, up to 8 MB.</p>
      <ul>
        {docs.map((d) => {
          const Icon = ICON[d.status] || Upload;
          return (
            <li key={d.type} className={`is-${d.status}`}>
              <Icon size={22} />
              <div className="id-docs__main">
                <strong>{DOC_LABELS[d.type]}{d.required ? '' : ' (optional)'}</strong>
                <span>{STATUS[d.status]}{d.note ? `: ${d.note}` : ''}</span>
              </div>
              <div className="id-docs__actions">
                {d.key && (
                  <button type="button" onClick={() => docsService.open(d.key).catch((e) => showToast(e.message, 'error'))} aria-label={`View ${DOC_LABELS[d.type]}`}><Eye size={16} /></button>
                )}
                {d.status !== 'approved' && (
                  <button type="button" className="id-docs__up" onClick={() => inputs.current[d.type]?.click()} disabled={busy === d.type}>
                    {busy === d.type ? <Loader2 className="spin" size={16} /> : <Upload size={16} />} {d.key ? 'Replace' : 'Upload'}
                  </button>
                )}
                <input ref={(el) => { inputs.current[d.type] = el; }} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => { upload(d.type, e.target.files[0]); e.target.value = ''; }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default IdDocuments;

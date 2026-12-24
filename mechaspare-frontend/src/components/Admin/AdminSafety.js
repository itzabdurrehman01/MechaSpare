// src/components/Admin/AdminSafety.js — two-step sign-in and backups, on the Settings page.
import React, { useEffect, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { day } from './AdminBits';

const Password = ({ value, onChange, label = 'Your password' }) => (
  <label className="adm-field"><span>{label}</span><input type="password" autoComplete="current-password" value={value} onChange={(e) => onChange(e.target.value)} required /></label>
);
const Code = ({ value, onChange }) => (
  <label className="adm-field"><span>Code from the app</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={value} onChange={(e) => onChange(e.target.value)} required /></label>
);

export const TwoStepPanel = () => {
  const { showToast } = useToast();
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState(''); // '' | password | scan | codes | off
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/auth/two-factor').then((r) => setStatus(r.data)).catch(() => setStatus(false));
  useEffect(() => { load(); }, []);

  const run = (fn) => async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await fn(); } catch (err) { showToast(err.message, 'error'); } finally { setBusy(false); setCode(''); }
  };
  const begin = run(async () => { setSetup((await api.post('/auth/two-factor/setup', { password })).data); setPassword(''); setStep('scan'); });
  const enable = run(async () => { setCodes((await api.post('/auth/two-factor/enable', { code })).data.backupCodes); setSetup(null); setStep('codes'); load(); });
  const disable = run(async () => { await api.post('/auth/two-factor/disable', { password, code }); setPassword(''); setStep(''); showToast('Two-step sign-in is off', 'success'); load(); });
  const back = () => { setStep(''); setPassword(''); setCode(''); setSetup(null); };

  return (
    <section className="admin-tool adm-safety">
      <h2>Two-step sign-in</h2>
      <p className="admin-tool__muted">After your password, you also enter a code from an app on your phone. Someone who steals your password still can’t get in.</p>
      {status === false && <p className="admin-tool__muted">Couldn’t load this. Refresh the page to try again.</p>}
      {status && step === '' && (
        <div className="adm-actions">
          {status.enabled ? (
            <>
              <p className="adm-on"><ShieldCheck size={18} /> On. {status.backupCodesLeft} backup {status.backupCodesLeft === 1 ? 'code' : 'codes'} left.</p>
              <button type="button" className="adm-btn" onClick={() => setStep('off')}>Turn off</button>
            </>
          ) : <button type="button" className="adm-btn adm-btn--main" onClick={() => setStep('password')}>Turn on</button>}
        </div>
      )}
      {step === 'password' && (
        <form className="adm-reason" onSubmit={begin}>
          <Password value={password} onChange={setPassword} />
          <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>Continue</button><button type="button" className="adm-btn" onClick={back}>Go back</button></div>
        </form>
      )}
      {step === 'scan' && setup && (
        <form className="adm-reason" onSubmit={enable}>
          <p>Open Google Authenticator or Microsoft Authenticator on your phone, add an account, and scan this:</p>
          <img className="adm-qr" src={setup.qr} alt="QR code for your authenticator app" width="220" height="220" />
          <p className="adm-note">Can’t scan? Type this key into the app: <code>{setup.secret}</code></p>
          <Code value={code} onChange={setCode} />
          <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>Turn on</button><button type="button" className="adm-btn" onClick={back}>Go back</button></div>
        </form>
      )}
      {step === 'codes' && (
        <div className="adm-reason" role="status">
          <p><strong>Two-step sign-in is on. Write these backup codes down now.</strong> They’re shown only once. Each one signs you in once if you lose your phone.</p>
          <ul className="adm-codes">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
          <div className="adm-actions"><button type="button" className="adm-btn adm-btn--main" onClick={() => { setCodes([]); setStep(''); }}>I’ve saved them</button></div>
        </div>
      )}
      {step === 'off' && (
        <form className="adm-reason" onSubmit={disable}>
          <Password value={password} onChange={setPassword} />
          <Code value={code} onChange={setCode} />
          <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--danger" disabled={busy}>Turn off two-step sign-in</button><button type="button" className="adm-btn" onClick={back}>Go back</button></div>
        </form>
      )}
    </section>
  );
};

export const BackupPanel = () => {
  const { showToast } = useToast();
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/admin/backups').then((r) => setInfo(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const download = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/admin/backups/download', { password }, { responseType: 'blob', timeout: 300000 });
      const url = URL.createObjectURL(data);
      const a = Object.assign(document.createElement('a'), { href: url, download: `mechaspare-backup-${new Date().toISOString().slice(0, 10)}.tar` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setOpen(false);
      showToast('Backup downloaded', 'success');
      setTimeout(load, 1000);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
      setPassword('');
    }
  };

  const last = info?.lastDownloadAt;
  const old = info && (!last || Date.now() - new Date(last).getTime() > 7 * 86400000);
  return (
    <section className="admin-tool adm-safety">
      <h2>Backup</h2>
      <p className="admin-tool__muted">Download a copy of all accounts, jobs, orders and photos. Keep it somewhere private, because it holds your customers’ details.</p>
      {info && <p className={old ? 'adm-warn' : 'admin-tool__muted'}>{last ? `Last downloaded on ${day(last)}.` : 'You haven’t downloaded a backup yet.'}{old ? ' Once a week is a good habit.' : ''}</p>}
      {open ? (
        <form className="adm-reason" onSubmit={download}>
          <Password value={password} onChange={setPassword} />
          <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Preparing…' : 'Download backup'}</button><button type="button" className="adm-btn" onClick={() => { setOpen(false); setPassword(''); }}>Go back</button></div>
        </form>
      ) : <div className="adm-actions"><button type="button" className="adm-btn" onClick={() => setOpen(true)}><Download size={16} /> Download a backup</button></div>}
    </section>
  );
};

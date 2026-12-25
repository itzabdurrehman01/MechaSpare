// src/components/Booking/VoiceNote.js
// Say what's wrong instead of typing it. One recording, up to 2 minutes.
import React, { useState } from 'react';
import { Loader2, Mic, Square, Trash2 } from 'lucide-react';
import useVoiceRecorder, { canRecord, clock } from '../../hooks/useVoiceRecorder';
import { customerService } from '../../services/customerService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useT } from '../../i18n';
import './RequestExtras.scss';

/** The recording, for whoever opens the request. */
export const VoicePlayer = ({ url }) => {
  const t = useT();
  if (!url) return null;
  return <audio className="voice-note__play" controls preload="none" src={resolveAssetUrl(url)} aria-label={t('Voice note about the problem')} />;
};

const VoiceNote = ({ value, onChange }) => {
  const t = useT();
  const [error, setError] = useState('');
  const voice = useVoiceRecorder(async (file) => {
    try { onChange((await customerService.upload('voice-note', file)).url); } catch (e) { setError(e.message); }
  });
  if (!value && !canRecord()) return null;
  const start = () => { setError(''); voice.start().catch((e) => setError(e.message)); };
  return (
    <div className="voice-note">
      {value ? (
        <div className="voice-note__row"><VoicePlayer url={value} /><button type="button" className="voice-note__icon" onClick={() => onChange('')} aria-label={t('Delete recording')}><Trash2 size={18} /></button></div>
      ) : voice.state === 'recording' ? (
        <div className="voice-note__row" role="status">
          <span className="voice-note__dot" /> <span dir="ltr">{clock(voice.seconds)}</span>
          <button type="button" className="voice-note__stop" onClick={voice.stop}><Square size={15} aria-hidden="true" /> {t('Finish')}</button>
          <button type="button" className="voice-note__icon" onClick={voice.cancel} aria-label={t('Delete recording')}><Trash2 size={18} /></button>
        </div>
      ) : (
        <button type="button" className="voice-note__start" onClick={start} disabled={voice.state === 'sending'}>
          {voice.state === 'sending' ? <Loader2 className="spin" size={18} /> : <Mic size={18} aria-hidden="true" />} {t('Record a voice note')}
        </button>
      )}
      {error && <p className="voice-note__error" role="alert">{t(error)}</p>}
    </div>
  );
};

export default VoiceNote;

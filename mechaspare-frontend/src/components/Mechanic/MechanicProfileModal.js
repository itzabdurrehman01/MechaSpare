// src/components/Mechanic/MechanicProfileModal.js
// A mechanic's work and reviews, for a customer deciding who to choose.
import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Star, Wrench } from 'lucide-react';
import Modal from '../UI/Modal';
import api from '../../services/apiService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useT } from '../../i18n';
import './MechanicProfileModal.scss';

const MechanicProfileModal = ({ mechanicId, onClose }) => {
  const t = useT();
  const [m, setM] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!mechanicId) return undefined;
    let live = true;
    setM(null);
    setError('');
    api.get(`/mechanics/${mechanicId}/public`).then((r) => live && setM(r.data.mechanic)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [mechanicId]);

  return (
    <Modal isOpen={!!mechanicId} onClose={onClose} title={m?.name || t('Your mechanic')}>
      {error ? <p role="alert">{t(error)}</p> : !m ? <p className="mprofile__loading"><Loader2 className="spin" size={22} /> {t('Loading…')}</p> : (
        <div className="mprofile">
          <ul className="mprofile__facts">
            <li><Star size={17} /> {m.rating.count ? `${m.rating.average} (${m.rating.count})` : t('No reviews yet')}</li>
            <li><CheckCircle2 size={17} /> {t('{n} jobs done', { n: m.completedJobs })}</li>
            <li><Wrench size={17} /> {t('{n} years of experience', { n: m.experience })}</li>
          </ul>
          {m.specialties.length > 0 && <p className="mprofile__skills">{m.specialties.join(', ')}</p>}

          <h3>{t('Past work')}</h3>
          {m.portfolio.length === 0 ? <p className="mprofile__none">{t('No photos yet.')}</p> : (
            <ul className="mprofile__work">
              {m.portfolio.map((p) => (
                <li key={p._id}>
                  <a href={resolveAssetUrl(p.url)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(p.url)} alt={p.caption || t('Past work')} loading="lazy" /></a>
                  {p.caption && <span>{p.caption}</span>}
                </li>
              ))}
            </ul>
          )}

          {m.reviews.length > 0 && (
            <>
              <h3>{t('What customers said')}</h3>
              <ul className="mprofile__reviews">
                {m.reviews.map((r) => <li key={r._id}><strong>{r.name}</strong><span><Star size={13} /> {r.rating}</span><p>{r.comment}</p></li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </Modal>
  );
};

export default MechanicProfileModal;

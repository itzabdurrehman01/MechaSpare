// src/components/Mechanic/MechanicProfileModal.js
// A mechanic's work and reviews, for a customer deciding who to choose.
import React, { useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, Loader2, Percent, Star, Store, Wrench } from 'lucide-react';
import Modal from '../UI/Modal';
import api from '../../services/apiService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { vehicleTypeLabel } from '../../config/requests';
import { useT } from '../../i18n';
import '../Booking/RequestExtras.scss';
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
          {m.avatar && <img className="mprofile__face" src={resolveAssetUrl(m.avatar)} alt="" />}
          <ul className="mprofile__facts">
            <li className="verified"><BadgeCheck size={17} aria-hidden="true" /> {t('CNIC, licence and face checked')}</li>
            <li><Star size={17} /> {m.isNew ? t('New') : m.rating.count ? `${m.rating.average} (${m.rating.count})` : t('No reviews yet')}</li>
            <li><CheckCircle2 size={17} /> {t('{n} jobs done', { n: m.completedJobs })}</li>
            {m.completedJobs >= 5 && m.completion != null && <li><Percent size={17} /> {t('Finishes {n}% of jobs', { n: m.completion })}</li>}
            <li><Wrench size={17} /> {t('{n} years of experience', { n: m.experience })}</li>
            {m.workshop && <li><Store size={17} /> {m.workshop}</li>}
          </ul>
          {m.specialties.length > 0 && <p className="mprofile__skills">{m.specialties.join(', ')}</p>}
          {m.vehicleTypes?.length > 0 && <p className="mprofile__skills">{t('Works on')}: {m.vehicleTypes.map((v) => t(vehicleTypeLabel(v))).join(`${t(',')} `)}</p>}
          {m.tags?.length > 0 && <ul className="mprofile__tags">{m.tags.map((x) => <li key={x.tag}>{t(x.tag)} <b>{x.count}</b></li>)}</ul>}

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

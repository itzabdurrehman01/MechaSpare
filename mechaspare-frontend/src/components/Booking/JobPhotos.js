// src/components/Booking/JobPhotos.js
// Before and after photos of a job, side by side.
import React from 'react';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useT } from '../../i18n';
import './Booking.scss';

const JobPhotos = ({ photos }) => {
  const t = useT();
  const groups = [['Before', photos?.before], ['After', photos?.after]].filter(([, list]) => list?.length);
  if (!groups.length) return null;
  return (
    <div className="job-photos">
      {groups.map(([label, list]) => (
        <figure key={label}>
          <figcaption>{t(label)}</figcaption>
          <div className="photo-strip">
            {list.map((u) => <a key={u} href={resolveAssetUrl(u)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(u)} alt={t(label)} loading="lazy" /></a>)}
          </div>
        </figure>
      ))}
    </div>
  );
};

export default JobPhotos;

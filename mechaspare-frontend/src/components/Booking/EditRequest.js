// src/components/Booking/EditRequest.js
// Change the place or the problem and keep the request, instead of cancelling it.
import React, { useEffect, useState } from 'react';
import { Loader2, LocateFixed, MapPin } from 'lucide-react';
import Modal from '../UI/Modal';
import LiveMap from '../Map/LiveMap';
import PriceRange from './PriceRange';
import PlaceSearch from './PlaceSearch';
import { bookingService, pkr } from '../../services/bookingService';
import { PROBLEMS, issueLine } from '../../config/requests';
import { usePrices } from '../../stores/siteStore';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import './RequestExtras.scss';

const far = (a, b) => Math.abs(a[0] - b[0]) > 0.0002 || Math.abs(a[1] - b[1]) > 0.0002; // about 20 m

/** Only before the mechanic sets off. */
export const canEdit = (job) => ['pending', 'accepted', 'assigned'].includes(job?.status);

const Form = ({ job, onSaved, onClose }) => {
  const t = useT();
  const { showToast } = useToast();
  const prices = usePrices();
  const start = job.location.coordinates;
  const waiting = job.status === 'pending';
  const changesProblem = job.serviceType !== 'tow' && !job.fixedJob && !job.guaranteeOf;
  const [center, setCenter] = useState(start);
  const [fly, setFly] = useState({ to: start, key: 0 });
  const [address, setAddress] = useState(job.location.address || '');
  const [landmark, setLandmark] = useState(job.landmark || '');
  const [problem, setProblem] = useState(job.problem || '');
  const [amount, setAmount] = useState(job.pricing.customerOffer);
  const [area, setArea] = useState(null);
  const [busy, setBusy] = useState(false);
  const moved = far(center, start);
  const pin = center.map((n) => n.toFixed(4)).join(',');

  useEffect(() => {
    if (!moved) { setAddress(job.location.address || ''); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      bookingService.reverse(center[0], center[1]).then((p) => live && setAddress(p.address || '')).catch(() => live && setAddress(''));
    }, 450);
    return () => { live = false; clearTimeout(timer); };
  }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  // A different job or place can have a different price.
  const asks = waiting && changesProblem && problem && problem !== 'other' && (moved || problem !== job.problem);
  useEffect(() => {
    if (!asks) { setArea(null); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      bookingService.priceRange({ job: problem, lat: center[0], lng: center[1], vehicle: job.vehicle.type }).then((d) => {
        if (!live) return;
        setArea(d.range ? d : null);
        if (d.range && d.limited) setAmount((a) => (a < d.range.min || a > d.range.max ? d.range.fair : a));
      }).catch(() => live && setArea(null));
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [asks, problem, pin]); // eslint-disable-line react-hooks/exhaustive-deps

  const here = () => navigator.geolocation?.getCurrentPosition(
    (p) => { const c = [p.coords.latitude, p.coords.longitude]; setCenter(c); setFly({ to: c, key: Date.now() }); },
    () => showToast("Couldn't get your location. Allow location access, or move the map to where you are.", 'info'), { enableHighAccuracy: true, timeout: 10000 },
  );

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const kind = problem !== job.problem && PROBLEMS.find((p) => p.id === problem);
      const { serviceRequest, message } = await bookingService.changeDetails(job._id, {
        ...(moved ? { location: { coordinates: center, address: address.slice(0, 200) } } : {}),
        ...(landmark.trim() !== (job.landmark || '') ? { landmark: landmark.trim() } : {}),
        ...(kind ? { problem, issue: issueLine(kind.label, job.details || ''), serviceType: kind.type } : {}),
        ...(waiting && !job.fixedJob ? { amount } : {}),
      });
      showToast(message, 'success');
      onSaved(serviceRequest);
      onClose();
    } catch (err) {
      showToast(err.message, 'error');
      if (err.data?.range) { setArea({ range: err.data.range, limited: true }); setAmount(err.data.range.fair); }
      setBusy(false);
    }
  };

  return (
    <form className="edit-request" onSubmit={save}>
      <p>{waiting ? t('Mechanics who already sent an offer will be asked to confirm it again.') : t('Your mechanic has to agree to the change before they set off.')}</p>
      <div className="edit-request__map">
        <LiveMap center={fly.to} centerKey={fly.key} zoom={16} pickMode onCenterChange={setCenter}>
          <button type="button" className="book__locate" onClick={here} aria-label={t('Use my current location')}><LocateFixed size={20} /></button>
        </LiveMap>
      </div>
      <p className="edit-request__place"><MapPin size={17} aria-hidden="true" /> <strong>{address || t('Pinned location')}</strong></p>
      <PlaceSearch label={t('Search an address or landmark')} onPick={(r) => { setCenter(r.coordinates); setFly({ to: r.coordinates, key: Date.now() }); }} />
      <label className="edit-request__field"><span>{t('Landmark (optional)')}</span><input value={landmark} maxLength={120} placeholder={t('Opposite the petrol pump, blue gate')} onChange={(e) => setLandmark(e.target.value)} /></label>
      {changesProblem && (
        <fieldset className="edit-request__problems">
          <legend>{t("What's wrong?")}</legend>
          {PROBLEMS.filter((p) => p.type !== 'tow' && (p.id === job.problem || !prices?.jobsOff?.includes(p.id))).map((p) => (
            <button type="button" key={p.id} className={`chip ${problem === p.id ? 'is-on' : ''}`} aria-pressed={problem === p.id} onClick={() => setProblem(p.id)}>{t(p.label)}</button>
          ))}
        </fieldset>
      )}
      {area && <><p>{t('Your offer')}: <strong>{pkr(amount)}</strong></p><PriceRange range={area.range} offer={amount} limited={area.limited} onPick={setAmount} /></>}
      <div className="cancel-job__buttons">
        <button type="button" className="cancel-job__keep" onClick={onClose}>{t('Close')}</button>
        <button type="submit" className="edit-request__save" disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : t('Save changes')}</button>
      </div>
    </form>
  );
};

const EditRequest = ({ job, open, onClose, onSaved }) => {
  const t = useT();
  return <Modal isOpen={open && !!job} onClose={onClose} title={t('Change your request')}>{open && job && <Form job={job} onSaved={onSaved} onClose={onClose} />}</Modal>;
};

export default EditRequest;

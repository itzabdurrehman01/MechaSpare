import React, { useState } from 'react';
import { Car, Trash2, Plus, Check } from 'lucide-react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import InputField from '../UI/InputField';
import { useGarageStore } from '../../stores/garageStore';
import './GarageModal.scss';
import '../../pages/RequestServicePage.scss';
import VehicleKind from '../Booking/VehicleKind';
import { useT } from '../../i18n';

const GarageModal = ({ isOpen, onClose }) => {
  const t = useT();
  const { vehicles, addVehicle, removeVehicle, selectedVehicle, selectVehicle } = useGarageStore();
  const [isAdding, setIsAdding] = useState(false);
  const [newVehicle, setNewVehicle] = useState({ make: '', model: '', year: '', type: 'car', fuel: '' });

  const handleAdd = (e) => {
    e.preventDefault();
    if (newVehicle.make && newVehicle.model && newVehicle.year) {
      addVehicle(newVehicle);
      setNewVehicle({ make: '', model: '', year: '', type: 'car', fuel: '' });
      setIsAdding(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('My Garage')}>
      <div className="garage-modal-content">
        {vehicles.length === 0 && !isAdding ? (
          <div className="empty-garage">
            <Car size={48} className="text-gray-400" />
            <p>{t('Your garage is empty.')}</p>
            <Button onClick={() => setIsAdding(true)} variant="primary">{t('Add Vehicle')}</Button>
          </div>
        ) : (
          <>
             {!isAdding && (
                 <div className="vehicle-list">
                    {vehicles.map(vehicle => (
                        <div 
                          key={vehicle.id} 
                          className={`vehicle-item ${selectedVehicle?.id === vehicle.id ? 'selected' : ''}`} 
                          onClick={() => selectVehicle(vehicle.id)}
                        >
                            <div className="vehicle-info">
                                <Car size={20} />
                                <span>{vehicle.year} {vehicle.make} {vehicle.model}</span>
                            </div>
                            <div className="vehicle-actions">
                                {selectedVehicle?.id === vehicle.id && <Check size={16} className="text-success" />}
                                <button onClick={(e) => { e.stopPropagation(); removeVehicle(vehicle.id); }} className="delete-btn">
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    ))}
                    <Button onClick={() => setIsAdding(true)} variant="secondary" className="add-btn" fullWidth>
                        <Plus size={16} />{' '}{t('Add Another Vehicle')}
                    </Button>
                 </div>
             )}
          </>
        )}

        {isAdding && (
          <form onSubmit={handleAdd} className="add-vehicle-form">
            <div className="book__vehicle"><VehicleKind value={newVehicle} onChange={setNewVehicle} /></div>
            <InputField 
                label={t('Make')} 
                name="make"
                value={newVehicle.make} 
                onChange={e => setNewVehicle({...newVehicle, make: e.target.value})} 
                placeholder={t('e.g. Toyota')} 
                required 
            />
            <InputField 
                label={t('Model')} 
                name="model"
                value={newVehicle.model} 
                onChange={e => setNewVehicle({...newVehicle, model: e.target.value})} 
                placeholder={t('e.g. Corolla')} 
                required 
            />
            <InputField 
                label={t('Year')} 
                name="year"
                type="number"
                value={newVehicle.year} 
                onChange={e => setNewVehicle({...newVehicle, year: e.target.value})} 
                placeholder="e.g. 2020" 
                required 
            />
            <div className="form-actions">
                <Button type="button" variant="secondary" onClick={() => setIsAdding(false)}>{t('Cancel')}</Button>
                <Button type="submit" variant="primary">{t('Save Vehicle')}</Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default GarageModal;

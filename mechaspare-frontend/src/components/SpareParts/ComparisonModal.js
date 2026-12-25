import React from 'react';
import { X, Check } from 'lucide-react';
import { useComparisonStore } from '../../stores/comparisonStore';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import './ComparisonModal.scss';
import { useT } from '../../i18n';

const ComparisonModal = ({ isOpen, onClose }) => {
  const t = useT();
  const { compareItems, removeFromCompare } = useComparisonStore();

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('Product Comparison')}>
      <div className="comparison-table-container">
        <table className="comparison-table">
            <thead>
                <tr>
                    <th>{t('Feature')}</th>
                    {compareItems.map(item => (
                        <th key={item.id}>
                            <div className="th-content">
                                <img src={item.image} alt={item.name} />
                                <span>{item.name}</span>
                                <button onClick={() => removeFromCompare(item.id)} className="remove-col-btn">
                                    <X size={14} />{' '}{t('Remove')}
                                </button>
                            </div>
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td className="feature-label">{t('Price')}</td>
                    {compareItems.map(item => (
                        <td key={item.id} className="price-cell">
                            {t('PKR {x}', { x: item.price.toLocaleString() })}
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">{t('Rating')}</td>
                    {compareItems.map(item => (
                        <td key={item.id}>
                            {item.rating} / 5 ({item.reviews})
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">{t('Availability')}</td>
                    {compareItems.map(item => (
                        <td key={item.id}>
                            {item.stock > 0 ? (
                                <span className="text-success"><Check size={14} />{' '}{t('In Stock')}</span>
                            ) : (
                                <span className="text-danger"><X size={14} />{' '}{t('Out of Stock')}</span>
                            )}
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">{t('Category')}</td>
                    {compareItems.map(item => (
                        <td key={item.id}>{item.category}</td>
                    ))}
                </tr>
                 <tr>
                    <td className="feature-label">{t('Company')}</td>
                    {compareItems.map(item => (
                        <td key={item.id}>{item.company || 'N/A'}</td>
                    ))}
                </tr>
            </tbody>
        </table>
        {compareItems.length === 0 && (
            <div className="empty-state">
                <p>{t('No items to compare.')}</p>
                <Button onClick={onClose}>{t('Close')}</Button>
            </div>
        )}
      </div>
    </Modal>
  );
};

export default ComparisonModal;

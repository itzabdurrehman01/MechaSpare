import React from 'react';
import { X, Check } from 'lucide-react';
import { useComparisonStore } from '../../stores/comparisonStore';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import './ComparisonModal.scss';

const ComparisonModal = ({ isOpen, onClose }) => {
  const { compareItems, removeFromCompare } = useComparisonStore();

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Product Comparison">
      <div className="comparison-table-container">
        <table className="comparison-table">
            <thead>
                <tr>
                    <th>Feature</th>
                    {compareItems.map(item => (
                        <th key={item.id}>
                            <div className="th-content">
                                <img src={item.image} alt={item.name} />
                                <span>{item.name}</span>
                                <button onClick={() => removeFromCompare(item.id)} className="remove-col-btn">
                                    <X size={14} /> Remove
                                </button>
                            </div>
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td className="feature-label">Price</td>
                    {compareItems.map(item => (
                        <td key={item.id} className="price-cell">
                            PKR {item.price.toLocaleString()}
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">Rating</td>
                    {compareItems.map(item => (
                        <td key={item.id}>
                            {item.rating} / 5 ({item.reviews})
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">Availability</td>
                    {compareItems.map(item => (
                        <td key={item.id}>
                            {item.stock > 0 ? (
                                <span className="text-success"><Check size={14} /> In Stock</span>
                            ) : (
                                <span className="text-danger"><X size={14} /> Out of Stock</span>
                            )}
                        </td>
                    ))}
                </tr>
                <tr>
                    <td className="feature-label">Category</td>
                    {compareItems.map(item => (
                        <td key={item.id}>{item.category}</td>
                    ))}
                </tr>
                 <tr>
                    <td className="feature-label">Company</td>
                    {compareItems.map(item => (
                        <td key={item.id}>{item.company || 'N/A'}</td>
                    ))}
                </tr>
            </tbody>
        </table>
        {compareItems.length === 0 && (
            <div className="empty-state">
                <p>No items to compare.</p>
                <Button onClick={onClose}>Close</Button>
            </div>
        )}
      </div>
    </Modal>
  );
};

export default ComparisonModal;

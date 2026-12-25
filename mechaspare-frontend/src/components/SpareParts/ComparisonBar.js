import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';
import { useComparisonStore } from '../../stores/comparisonStore';
import Button from '../UI/Button';
import './ComparisonBar.scss';
import { useT } from '../../i18n';

const ComparisonBar = ({ onCompare }) => {
  const t = useT();
  const { compareItems, removeFromCompare, clearCompare } = useComparisonStore();

  if (compareItems.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div 
        className="comparison-bar"
        initial={{ y: 100 }}
        animate={{ y: 0 }}
        exit={{ y: 100 }}
      >
        <div className="comparison-content">
          <div className="comparison-items">
            {compareItems.map(item => (
              <div key={item.id} className="compare-item-preview">
                <img src={item.image} alt={item.name} />
                <button 
                  className="remove-btn"
                  onClick={() => removeFromCompare(item.id)}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {Array.from({ length: 3 - compareItems.length }).map((_, idx) => (
                <div key={`empty-${idx}`} className="compare-item-placeholder">
                    <span>{t('Add Item')}</span>
                </div>
            ))}
          </div>
          
          <div className="comparison-actions">
            <span className="count-text">{t('{length} / 3 Items', { length: compareItems.length })}</span>
            <Button variant="secondary" size="small" onClick={clearCompare}>{t('Clear')}</Button>
            <Button variant="primary" size="small" onClick={onCompare} disabled={compareItems.length < 2}>
              {t('Compare Now')}{' '}<ArrowRight size={16} />
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ComparisonBar;

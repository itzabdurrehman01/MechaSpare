import { useContext } from 'react';
import { ServiceContext } from '../contexts/ServiceContext';

const useServiceRequest = () => {
  const context = useContext(ServiceContext);
  if (!context) {
    throw new Error('useServiceRequest must be used within a ServiceProvider');
  }
  return context;
};

export default useServiceRequest;
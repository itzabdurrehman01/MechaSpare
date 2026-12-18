import React, { createContext, useState } from 'react';
import { mechanicService } from '../services/mechanicService';

export const ServiceContext = createContext(null);

export const ServiceProvider = ({ children }) => {
  const [currentService, setCurrentService] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const createServiceRequest = async (requestDetails) => {
    setIsLoading(true);
    setError(null);
    try {
      const service = await mechanicService.requestService(requestDetails);
      setCurrentService(service);
      return service;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const fetchServiceStatus = async (serviceId) => {
    setIsLoading(true);
    setError(null);
    try {
      const service = await mechanicService.getServiceStatus(serviceId);
      setCurrentService(service);
      return service;
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const value = {
    currentService,
    isLoading,
    error,
    createServiceRequest,
    fetchServiceStatus,
  };

  return (
    <ServiceContext.Provider value={value}>
      {children}
    </ServiceContext.Provider>
  );
};
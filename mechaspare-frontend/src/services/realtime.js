// src/services/realtime.js
//
// One Socket.io connection per signed-in browser tab. The server puts the
// socket in the user's own rooms from the JWT; pages subscribe to events
// with useRealtime(event, handler).

import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api';
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');

let socket = null;
let socketToken = null;
let openRooms = 0;

// A connection keeps the free server running, so a tab nobody has looked at for
// a minute lets go of it, unless a job is open there. Push notifications still arrive.
const HIDDEN_FOR = 60_000;
let hiddenTimer = null;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.hidden) {
    hiddenTimer = setTimeout(() => { if (socket && !openRooms) socket.disconnect(); }, HIDDEN_FOR);
  } else if (socket && !socket.active) {
    socket.connect();
  }
});

export const getSocket = () => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  if (socket && socketToken === token) return socket;
  if (socket) socket.disconnect();
  socketToken = token;
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'], // the free host can't do long polling
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
  return socket;
};

export const disconnectSocket = () => {
  if (socket) socket.disconnect();
  socket = null;
  socketToken = null;
};

// Join a job's room (customer, assigned mechanic or bidder) for chat and live location.
export const joinServiceRoom = (serviceId) => {
  const s = getSocket();
  if (!s || !serviceId) return;
  const join = () => s.emit('join-service-room', String(serviceId));
  if (s.connected) join();
  s.on('connect', join); // re-join after reconnects
  openRooms += 1;
  let left = false;
  return () => {
    if (left) return;
    left = true;
    openRooms -= 1;
    s.off('connect', join);
  };
};

export const emit = (event, payload) => {
  const s = getSocket();
  if (s) s.emit(event, payload);
};

// Subscribe to a socket event for the life of a component.
export const useRealtime = (event, handler) => {
  const saved = useRef(handler);
  useEffect(() => { saved.current = handler; }, [handler]);
  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    const listener = (...args) => saved.current(...args);
    s.on(event, listener);
    return () => s.off(event, listener);
  }, [event]);
};

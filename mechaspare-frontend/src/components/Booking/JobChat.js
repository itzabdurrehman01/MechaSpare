// src/components/Booking/JobChat.js
// Live chat between the customer and the mechanic on one job (Socket.io).
// Messages are kept for the browser session so a refresh doesn't wipe them.

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Send, X } from 'lucide-react';
import { emit, useRealtime } from '../../services/realtime';
import './JobChat.scss';

const QUICK = {
  customer: ["I'm next to the car", 'How long will you be?', 'Please call me'],
  mechanic: ["I'm on my way", "I've arrived", 'Can you share a landmark?'],
};

const JobChat = ({ serviceId, selfId, role, otherName, open, onClose, onUnread }) => {
  const key = `mechaspare-chat-${serviceId}`;
  const [messages, setMessages] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(key)) || []; } catch { return []; }
  });
  const [text, setText] = useState('');
  const listRef = useRef(null);

  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(messages.slice(-100))); }, [key, messages]);
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [open, messages]);

  useRealtime('new-message', (m) => {
    if (!m) return;
    setMessages((list) => [...list, m]);
    if (!open && String(m.senderId) !== String(selfId) && onUnread) onUnread();
  });

  const send = (body) => {
    const message = (body ?? text).trim();
    if (!message) return;
    emit('chat-message', { serviceId, message });
    setText('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          className="job-chat"
          role="dialog"
          aria-label={`Chat with ${otherName}`}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2 }}
        >
          <header className="job-chat__head">
            <strong>{otherName}</strong>
            <button type="button" onClick={onClose} aria-label="Close chat"><X size={18} /></button>
          </header>
          <div className="job-chat__list" ref={listRef}>
            {messages.length === 0 && <p className="job-chat__empty">Messages you send here go straight to {otherName}.</p>}
            {messages.map((m, i) => {
              const mine = String(m.senderId) === String(selfId);
              return (
                <div key={`${m.timestamp}-${i}`} className={`job-chat__msg ${mine ? 'is-mine' : ''}`}>
                  <span>{m.message}</span>
                  <time>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </div>
              );
            })}
          </div>
          <div className="job-chat__quick">
            {(QUICK[role] || []).map((q) => <button type="button" key={q} onClick={() => send(q)}>{q}</button>)}
          </div>
          <form className="job-chat__form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message" aria-label="Message" maxLength={500} />
            <button type="submit" aria-label="Send" disabled={!text.trim()}><Send size={18} /></button>
          </form>
        </motion.section>
      )}
    </AnimatePresence>
  );
};

export default JobChat;

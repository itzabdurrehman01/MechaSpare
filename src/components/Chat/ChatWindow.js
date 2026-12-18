import React, { useState, useEffect } from 'react';
import Button from '../UI/Button';
import InputField from '../UI/InputField';
import './ChatWindow.scss';

const ChatWindow = ({ mechanicName, customerName, currentUserRole = 'user', initialMessages = [] }) => {
    const [messages, setMessages] = useState(initialMessages);
    const [newMessage, setNewMessage] = useState('');
    const chatPartnerName = currentUserRole === 'mechanic' ? customerName : mechanicName;

    const handleSendMessage = (e) => {
        e.preventDefault();
        if (newMessage.trim() === '') return;

        const message = {
            id: Date.now(),
            sender: currentUserRole,
            text: newMessage,
        };
        setMessages([...messages, message]);
        setNewMessage('');
        // In a real app, you'd send this message to the backend via WebSockets
    };

    return (
        <div className="chat-window">
            <div className="chat-header">
                <h4>Chat with {chatPartnerName || 'User'}</h4>
            </div>
            <div className="chat-messages">
                {messages.length === 0 ? (
                    <p className="no-messages">No messages yet.</p>
                ) : (
                    messages.map(msg => (
                        <div key={msg.id} className={`message ${msg.sender === currentUserRole ? 'sent' : 'received'}`}>
                            <p>{msg.text}</p>
                        </div>
                    ))
                )}
            </div>
            <form className="chat-input-form" onSubmit={handleSendMessage}>
                <InputField 
                    name="chat"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                />
                <Button type="submit">Send</Button>
            </form>
        </div>
    );
};

export default ChatWindow;
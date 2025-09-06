import React, { useState } from 'react';
import Button from '../UI/Button';
import InputField from '../UI/InputField';
import './ChatWindow.scss';

// Mock messages for UI development
const initialMessages = [
    { id: 1, sender: 'mechanic', text: "Hi, I'm on my way. Should be there in about 15 minutes." },
    { id: 2, sender: 'user', text: "Great, thank you! I'm in a white Suzuki Alto." },
];

const ChatWindow = ({ mechanicName }) => {
    const [messages, setMessages] = useState(initialMessages);
    const [newMessage, setNewMessage] = useState('');

    const handleSendMessage = (e) => {
        e.preventDefault();
        if (newMessage.trim() === '') return;

        const message = {
            id: Date.now(),
            sender: 'user',
            text: newMessage,
        };
        setMessages([...messages, message]);
        setNewMessage('');
        // In a real app, you'd send this message to the backend via WebSockets
    };

    return (
        <div className="chat-window">
            <div className="chat-header">
                <h4>Chat with {mechanicName || 'your mechanic'}</h4>
            </div>
            <div className="chat-messages">
                {messages.map(msg => (
                    <div key={msg.id} className={`message ${msg.sender === 'user' ? 'sent' : 'received'}`}>
                        <p>{msg.text}</p>
                    </div>
                ))}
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
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { QUICK_PROMPTS, getAssistantResponse } from '../utils/aiAssistantKnowledge';
import '../styles/AIAssistant.css';

const WELCOME_MESSAGE = {
    id: 1,
    sender: 'bot',
    title: 'Hi! I am your Bylot AI Help 🤖',
    text: 'I can guide you step-by-step on how to sell (/sell), how to buy (/browse), app navigation, and staying secure. Tap a quick topic below or ask a question!',
    actions: [
        { label: '🏪 Sell Items (/sell)', to: '/sell' },
        { label: '🛒 Browse Deals (/browse)', to: '/browse' },
        { label: '🐛 Report Issue (/feedback)', to: '/feedback' },
    ],
};

const AIAssistant = () => {
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([WELCOME_MESSAGE]);
    const [inputText, setInputText] = useState('');
    const messagesEndRef = useRef(null);
    const nextIdRef = useRef(2);

    useEffect(() => {
        if (isOpen && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, isOpen]);

    const toggleChat = () => {
        setIsOpen((prev) => !prev);
    };

    const submitQuestion = (rawText) => {
        const cleaned = String(rawText || '').trim();
        if (!cleaned) return;

        const userId = nextIdRef.current;
        const botId = nextIdRef.current + 1;
        nextIdRef.current += 2;

        const userMsg = { id: userId, text: cleaned, sender: 'user' };
        const reply = getAssistantResponse(cleaned);
        const botMsg = {
            id: botId,
            sender: 'bot',
            title: reply.title,
            text: reply.text,
            steps: reply.steps || null,
            actions: reply.actions || null,
        };

        setMessages((prev) => [...prev, userMsg, botMsg]);
    };

    const handleSendMessage = (e) => {
        e.preventDefault();
        if (!inputText.trim()) return;
        const current = inputText;
        setInputText('');
        submitQuestion(current);
    };

    const handleNavigateAction = (to) => {
        navigate(to);
        if (typeof window !== 'undefined' && window.innerWidth <= 640) {
            setIsOpen(false);
        }
    };

    return (
        <div className="ai-assistant-container">
            {isOpen && (
                <div className="chat-window" role="dialog" aria-label="Bylot AI Help Assistant">
                    <div className="chat-header">
                        <div className="header-info">
                            <div className="bot-avatar-sm">🤖</div>
                            <div>
                                <h3>Bylot AI Help</h3>
                                <span className="chat-subtitle">Instant App Guide &amp; Safety</span>
                            </div>
                        </div>
                        <div className="chat-header-actions">
                            <button
                                type="button"
                                onClick={() => setMessages([WELCOME_MESSAGE])}
                                className="clear-chat-btn"
                                title="Reset conversation"
                                aria-label="Reset conversation"
                            >
                                ↺
                            </button>
                            <button
                                type="button"
                                onClick={toggleChat}
                                className="close-btn"
                                aria-label="Close AI Help"
                            >
                                &times;
                            </button>
                        </div>
                    </div>

                    <div className="ai-quick-prompts" aria-label="Quick help topics">
                        {QUICK_PROMPTS.map((qp) => (
                            <button
                                key={qp.id}
                                type="button"
                                className="ai-quick-chip"
                                onClick={() => submitQuestion(qp.query)}
                            >
                                {qp.label}
                            </button>
                        ))}
                    </div>

                    <div className="chat-messages">
                        {messages.map((msg) => (
                            <div key={msg.id} className={`message ${msg.sender}`}>
                                <div className="message-content">
                                    {msg.title && <div className="msg-title">{msg.title}</div>}
                                    {msg.text && <div className="msg-body">{msg.text}</div>}
                                    {Array.isArray(msg.steps) && msg.steps.length > 0 && (
                                        <ul className="msg-steps">
                                            {msg.steps.map((step, idx) => (
                                                <li key={idx}>{step}</li>
                                            ))}
                                        </ul>
                                    )}
                                    {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                                        <div className="msg-actions">
                                            {msg.actions.map((act) => (
                                                <button
                                                    key={act.to + act.label}
                                                    type="button"
                                                    className="msg-action-btn"
                                                    onClick={() => handleNavigateAction(act.to)}
                                                >
                                                    {act.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        <div ref={messagesEndRef} />
                    </div>

                    <form onSubmit={handleSendMessage} className="chat-input-area">
                        <input
                            type="text"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            placeholder="Ask how to sell, buy, security..."
                            className="chat-input"
                        />
                        <button type="submit" className="send-btn" aria-label="Send message">
                            ➤
                        </button>
                    </form>
                </div>
            )}

            <button className="ai-fab" onClick={toggleChat} aria-label="Open AI Assistant">
                <span className="fab-icon">🤖</span>
                <span className="fab-text">AI Help</span>
            </button>
        </div>
    );
};

export default AIAssistant;

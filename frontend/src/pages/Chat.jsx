import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';

export default function Chat() {
  const { interestId } = useParams();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    let mounted = true;

    api
      .messages(interestId)
      .then(({ messages }) => mounted && setMessages(messages))
      .catch((err) => setError(err.message));

    const socket = getSocket();

    function handleJoined() {
      setConnected(true);
    }
    function handleNewMessage({ message }) {
      setMessages((prev) => [...prev, message]);
    }
    function handleError({ error }) {
      setError(error);
    }

    socket.on('joined', handleJoined);
    socket.on('new_message', handleNewMessage);
    socket.on('error', handleError);
    socket.emit('join_conversation', { interestId });

    return () => {
      mounted = false;
      socket.off('joined', handleJoined);
      socket.off('new_message', handleNewMessage);
      socket.off('error', handleError);
    };
  }, [interestId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleSend(e) {
    e.preventDefault();
    if (!input.trim()) return;
    const socket = getSocket();
    socket.emit('send_message', { interestId, content: input.trim() });
    setInput('');
  }

  return (
    <div className="container" style={{ maxWidth: 700 }}>
      <Link to={user?.role === 'OWNER' ? '/owner' : '/tenant'} className="muted">&larr; Back to dashboard</Link>
      <h2>Conversation {connected ? '(live)' : '(connecting...)'}</h2>
      {error && <div className="error-text">{error}</div>}
      <div className="chat-window">
        <div className="chat-messages">
          {messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.senderId === user?.id ? 'mine' : 'theirs'}`}>
              <div style={{ fontSize: '0.7rem', opacity: 0.7, marginBottom: 2 }}>
                {m.sender?.name || 'Them'}
              </div>
              {m.content}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <form className="chat-input" onSubmit={handleSend}>
          <input
            placeholder="Type a message..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="btn" type="submit">Send</button>
        </form>
      </div>
    </div>
  );
}

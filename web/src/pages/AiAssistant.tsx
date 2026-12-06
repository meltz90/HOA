import { useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const WELCOME: ChatMessage = {
  role: 'assistant',
  text:
    'Hi! I’m the HOA assistant. Ask me about dues, billing, service requests, ' +
    'community policies, facilities, or meetings.',
};

export function AiAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  async function send(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || sending) return;

    setMessages((current) => [...current, { role: 'user', text: message }]);
    setInput('');
    setSending(true);
    setError('');

    try {
      const response = await api<{ reply: string }>('/ai/chat', {
        method: 'POST',
        body: { message },
      });
      setMessages((current) => [...current, { role: 'assistant', text: response.reply }]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The assistant could not respond');
    } finally {
      setSending(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>AI Assistant</h1>
          <p>Ask questions about the community, billing, and policies.</p>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card chat-card">
        <div className="chat-box">
          {messages.map((message, index) => (
            <div className={`chat-msg ${message.role}`} key={index}>
              <div className="chat-bubble">{message.text}</div>
            </div>
          ))}
          {sending ? (
            <div className="chat-msg assistant">
              <div className="chat-bubble muted">Thinking…</div>
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        <form className="chat-input" onSubmit={send}>
          <input
            className="search-input"
            placeholder="Ask the HOA assistant…"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={sending}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

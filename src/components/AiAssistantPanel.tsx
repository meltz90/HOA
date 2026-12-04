import React, { useState } from 'react';
import { Bot, Send, User } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AuthSession, TenantConfig } from '../types/hoa';

interface AiAssistantPanelProps {
  session: AuthSession | null;
  onRequireAuth: () => void;
  tenant: TenantConfig;
  mode: 'admin' | 'homeowner';
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  session,
  onRequireAuth,
  tenant,
  mode,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text:
        mode === 'admin'
          ? `Hello! I am the ${tenant.hoaName} Admin AI Assistant. Ask me about overdue balances, monthly collection performance, open maintenance tickets, or drafting resident notices.`
          : `Hello! I am your ${tenant.hoaName} Resident AI Assistant. Ask me about your dues balance, GCash/Maya/QR PH payment channels, subdivision bylaws, or service request updates.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions =
    mode === 'admin'
      ? [
          'Which homeowners currently have overdue balances?',
          'Summarize open and high-priority service request tickets.',
          'Draft a polite monthly dues reminder for Block 5 & 6.',
        ]
      : [
          'What is my current dues balance and how do I pay via QR PH?',
          'When is the next community assembly or road update?',
          'What are the requirements for a home renovation clearance?',
        ];

  const sendPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;
    setError(null);

    if (!session) {
      onRequireAuth();
      return;
    }

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<{ answer: string }>('/api/ai/chat', {
        method: 'POST',
        token: session.token,
        body: {
          question: trimmed,
          history: nextMessages.slice(-6),
        },
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach HOA AI Assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[560px]">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === 'admin' ? 'Admin AI Assistant' : 'Homeowner AI Assistant'}
            </h3>
            <p className="text-xs text-slate-500">
              Tenant-aware responses · {tenant.subdivisionName}
            </p>
          </div>
        </div>
        {!session && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-3 py-1.5 rounded-lg bg-[#0B253A] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Sign In to Chat
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                msg.role === 'user'
                  ? 'bg-[#0B253A] text-white'
                  : 'bg-teal-50 text-teal-800 border border-teal-200'
              }`}
            >
              {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>
            <div
              className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#0B253A] text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-800'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div className="rounded-2xl px-4 py-3 text-xs text-slate-500 bg-slate-50 border border-slate-200">
              Reviewing {tenant.subdivisionName} records...
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-2.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => sendPrompt(s)}
            className="text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-teal-500 hover:text-teal-800 transition-colors cursor-pointer text-left"
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-5 py-2 bg-red-50 border-t border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about dues, tickets, bylaws, or community notices..."
          className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};

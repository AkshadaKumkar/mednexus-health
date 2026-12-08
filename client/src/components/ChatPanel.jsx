import { useEffect, useRef, useState } from 'react';
import { Send, Bot, Sparkles, User } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { Spinner } from './ui';

export default function ChatPanel({ endpoint, title = 'AI Assistant', subtitle, suggestions = [], greeting, className = 'h-[560px]' }) {
  const [messages, setMessages] = useState([{ role: 'assistant', content: greeting || 'Hello! How can I help you today?' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, busy]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput('');
    const history = messages.slice(1);
    setMessages((m) => [...m, { role: 'user', content: msg }]);
    setBusy(true);
    try {
      const { reply } = await api.post(endpoint, { message: msg, history });
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: `Sorry — ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={clsx('card flex flex-col overflow-hidden', className)}>
      <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-violet-50 to-sky-50 px-5 py-3.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 text-white"><Sparkles className="h-4 w-4" /></div>
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-5 scrollbar-thin">
        {messages.map((m, i) => (
          <div key={i} className={clsx('flex gap-2.5', m.role === 'user' && 'flex-row-reverse')}>
            <div className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', m.role === 'user' ? 'bg-sky-600 text-white' : 'bg-violet-100 text-violet-600')}>
              {m.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
            </div>
            <div className={clsx('max-w-[80%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap', m.role === 'user' ? 'rounded-tr-sm bg-sky-600 text-white' : 'rounded-tl-sm bg-slate-100 text-slate-800')}>{m.content}</div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-slate-500"><Spinner className="h-4 w-4" /> Thinking…</div>
        )}
        <div ref={endRef} />
      </div>
      {suggestions.length > 0 && messages.length < 3 && (
        <div className="flex flex-wrap gap-2 px-5 pb-2">
          {suggestions.map((s) => (
            <button key={s} onClick={() => send(s)} className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100">{s}</button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-slate-100 p-3">
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question…" maxLength={2000} />
        <button className="btn-primary px-3" disabled={busy || !input.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}

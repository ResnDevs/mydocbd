import { useState } from 'react';
import { Card, PageHeader } from '@connected-care/ui';
import { apiFetch } from '../../lib/api';
import { DoctorPortal } from '../../layouts/DoctorPortal';

const suggestions = ['Summarise my latest patient', 'Draft follow-up SMS', 'Explain hypertension management'];

export default function AiChatPage() {
  const [messages, setMessages] = useState<Array<{ role: string; text: string; source?: string }>>([
    { role: 'assistant', text: 'Hello. I can summarise patient records, draft messages, and answer clinical questions — grounded in your clinic data when available.' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    const prior = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-8)
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text }));
    setMessages((m) => [...m, { role: 'user', text: userMsg }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiFetch<{ reply: string; source?: string; disclaimer?: string }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: userMsg, history: prior }),
      });
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: res.reply + (res.disclaimer ? `\n\n${res.disclaimer}` : ''), source: res.source },
      ]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: e instanceof Error ? e.message : 'Could not reach AI service' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DoctorPortal activePage="ai" title="AI Chat">
      <PageHeader title="AI clinical assistant" subtitle="Powered by clinic records · Configure ANTHROPIC_API_KEY for Claude" />
      <div className="card" style={{ maxWidth: 800, margin: '0 auto' }}>
        <div style={{ padding: 20, minHeight: 400, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {messages.map((msg, i) => (
            <div key={i} style={{ alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '85%', padding: '12px 16px', borderRadius: 12, background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--color-bg-soft)', color: msg.role === 'user' ? '#fff' : 'inherit' }}>
              <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
              {msg.source && <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>{msg.source}</div>}
            </div>
          ))}
          {loading && <p className="muted" style={{ fontSize: 13 }}>Thinking…</p>}
        </div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {suggestions.map((s) => (
              <button key={s} type="button" className="chip chip-sm" onClick={() => setInput(s)}>{s}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" style={{ flex: 1 }} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void send()} placeholder="Ask about a patient or draft a message…" />
            <button type="button" className="btn btn-primary" disabled={loading} onClick={() => void send()}>Send</button>
          </div>
        </div>
      </div>
    </DoctorPortal>
  );
}

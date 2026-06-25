import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chatSuggestions } from '@/data/patientData';
import { Icon } from '@/components/Icon';
import { patientFetch } from '@/lib/api';

interface Message {
  id: string;
  role: 'ai' | 'me';
  text: string;
  src?: string;
}

interface ChatPageProps {
  variant?: 'sheet' | 'desktop';
}

export function ChatPage({ variant = 'sheet' }: ChatPageProps) {
  const { t, i18n } = useTranslation();
  const isBn = i18n.language === 'bn';
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'greeting',
      role: 'ai',
      text: variant === 'desktop' ? t('desktop.chatGreeting') : t('chat.greeting'),
    },
  ]);
  const [input, setInput] = useState('');
  const [showSugg, setShowSugg] = useState(true);
  const [loading, setLoading] = useState(false);

  const pushMessage = (role: 'ai' | 'me', text: string, src?: string) => {
    setMessages((prev) => [...prev, { id: String(Date.now()), role, text, src }]);
  };

  const askAi = async (text: string) => {
    if (loading) return;
    pushMessage('me', text);
    setShowSugg(false);
    setLoading(true);
    try {
      const prior = messages
        .filter((m) => m.role === 'ai' || m.role === 'me')
        .slice(-8)
        .map((m) => ({
          role: (m.role === 'me' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.text,
        }));
      const res = await patientFetch<{ reply: string; source?: string; disclaimer?: string }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, locale: i18n.language, history: prior }),
      });
      const reply = res.reply + (res.disclaimer ? `\n\n${res.disclaimer}` : '');
      pushMessage('ai', reply, res.source);
    } catch {
      pushMessage('ai', t('chat.fallback'));
    } finally {
      setLoading(false);
    }
  };

  const askSuggestion = (idx: number) => {
    const qa = chatSuggestions[idx];
    void askAi(t(qa.qKey));
  };

  const sendFree = () => {
    const v = input.trim();
    if (!v) return;
    setInput('');
    void askAi(v);
  };

  if (variant === 'desktop') {
    return (
      <>
        <div className="pchat-body">
          {messages.map((m) => (
            <div key={m.id} className={`pbub ${m.role}${isBn ? ' bn' : ''}`}>
              {m.text}
              {m.src && (
                <span className="src">
                  <Icon name="shield" size={12} />
                  {m.src}
                </span>
              )}
            </div>
          ))}
          {loading && <div className="pbub ai muted">…</div>}
        </div>
        {showSugg && (
          <div className="pchat-sugg">
            {chatSuggestions.map((qa, i) => (
              <button key={qa.qKey} type="button" onClick={() => askSuggestion(i)} className={isBn ? 'bn' : ''}>
                {t(qa.qKey)}
              </button>
            ))}
          </div>
        )}
        <div className="pchat-foot">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('chat.placeholder')}
            onKeyDown={(e) => e.key === 'Enter' && sendFree()}
            disabled={loading}
          />
          <button type="button" onClick={sendFree} aria-label="Send" disabled={loading}>
            <Icon name="send" size={19} />
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="chat-body">
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}${isBn ? ' bn' : ''}`}>
            {m.text}
            {m.src && (
              <span className="src">
                <Icon name="shield" size={11} />
                {m.src}
              </span>
            )}
          </div>
        ))}
        {loading && <div className="bubble ai muted">…</div>}
      </div>
      {showSugg && (
        <div className="chat-sugg">
          {chatSuggestions.map((qa, i) => (
            <button key={qa.qKey} type="button" onClick={() => askSuggestion(i)} className={isBn ? 'bn' : ''}>
              {t(qa.qKey)}
            </button>
          ))}
        </div>
      )}
      <div className={`ai-disclaimer${isBn ? ' bn' : ''}`}>{t('chat.disclaimer')}</div>
      <div className="chat-input">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('chat.placeholder')}
          onKeyDown={(e) => e.key === 'Enter' && sendFree()}
          disabled={loading}
        />
        <button type="button" onClick={sendFree} aria-label="Send" disabled={loading}>
          <Icon name="send" size={19} />
        </button>
      </div>
    </>
  );
}

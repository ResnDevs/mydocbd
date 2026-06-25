import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface ToastContextValue {
  showToast: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [message, setMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  const showToast = useCallback((msg: string) => {
    setMessage(msg);
    setVisible(true);
    window.setTimeout(() => setVisible(false), 2000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {message && (
        <div
          className={i18n.language === 'bn' ? 'bn' : ''}
          style={{
            position: 'absolute',
            bottom: 100,
            left: '50%',
            transform: visible
              ? 'translateX(-50%) translateY(0)'
              : 'translateX(-50%) translateY(12px)',
            background: 'var(--color-primary-dark)',
            color: '#fff',
            padding: '11px 18px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            opacity: visible ? 1 : 0,
            transition: '0.25s',
            zIndex: 30,
            maxWidth: '80%',
            textAlign: 'center',
            boxShadow: 'var(--shadow-modal)',
            pointerEvents: 'none',
          }}
        >
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

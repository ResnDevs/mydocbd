import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export interface ToastItem {
  id: string;
  message: string;
}

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
      <div className="cc-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="cc-toast in ok">
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

interface ModalContextValue {
  confirm: (opts: { title: string; body: string; confirmLabel?: string }) => Promise<boolean>;
}

const ModalContext = createContext<ModalContextValue | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    title: string;
    body: string;
    confirmLabel: string;
    resolve: (v: boolean) => void;
  } | null>(null);

  const confirm = useCallback(
    (opts: { title: string; body: string; confirmLabel?: string }) =>
      new Promise<boolean>((resolve) => {
        setState({
          title: opts.title,
          body: opts.body,
          confirmLabel: opts.confirmLabel ?? 'Confirm',
          resolve,
        });
      }),
    [],
  );

  const close = (result: boolean) => {
    state?.resolve(result);
    setState(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && state) close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  return (
    <ModalContext.Provider value={{ confirm }}>
      {children}
      {state && (
        <div className="cc-confirm-bg show" onClick={() => close(false)}>
          <div className="cc-confirm" onClick={(e) => e.stopPropagation()}>
            <div className="cc-confirm-body">
              <div>
                <h3>{state.title}</h3>
                <p>{state.body}</p>
              </div>
            </div>
            <div className="cc-confirm-f">
              <button type="button" className="btn btn-ghost" onClick={() => close(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={() => close(true)}>
                {state.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModal must be used within ModalProvider');
  return ctx;
}

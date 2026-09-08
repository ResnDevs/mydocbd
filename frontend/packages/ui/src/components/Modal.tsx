import { useId, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { Plus, X, type LucideIcon } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';

export type ModalSize = 'md' | 'lg' | 'xl';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  size?: ModalSize;
  children: ReactNode;
  footer?: ReactNode;
  id?: string;
}

export function Modal({ open, onClose, title, subtitle, icon: Icon, size = 'md', children, footer, id }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const autoId = useId();
  useDialogA11y(open, ref, onClose);

  if (!open) return null;

  // A fixed id collides as soon as two modals are mounted; fall back to a unique one.
  const titleId = id ?? autoId;

  return (
    <div className="cc-modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`cc-modal cc-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cc-modal-h">
          {Icon && (
            <span className="cc-modal-icon" aria-hidden>
              <Icon size={20} strokeWidth={2.2} />
            </span>
          )}
          <div className="cc-modal-titles">
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="cc-modal-x" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cc-modal-b">{children}</div>
        {footer && <div className="cc-modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export function ModalField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="cc-modal-field">
      <span className="cc-modal-label">{label}</span>
      {children}
      {hint && <span className="cc-modal-hint">{hint}</span>}
    </div>
  );
}

export function ModalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="cc-modal-section">
      <div className="cc-modal-section-title">{title}</div>
      {children}
    </div>
  );
}

export function ModalRow({ children }: { children: ReactNode }) {
  return <div className="cc-modal-row">{children}</div>;
}

export function ModalFooter({
  onCancel,
  cancelLabel = 'Cancel',
  primaryLabel,
  onPrimary,
  primaryDisabled,
  loading,
}: {
  onCancel: () => void;
  cancelLabel?: string;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  loading?: boolean;
}) {
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        {cancelLabel}
      </button>
      <button type="button" className="btn btn-primary" disabled={primaryDisabled || loading} onClick={onPrimary}>
        {loading ? 'Please wait…' : primaryLabel}
      </button>
    </>
  );
}

export function AddActionButton({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn btn-primary cc-add-btn${className ? ` ${className}` : ''}`} {...props}>
      <Plus size={16} strokeWidth={2.5} aria-hidden />
      <span>{children}</span>
    </button>
  );
}

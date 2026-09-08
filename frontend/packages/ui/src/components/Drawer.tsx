import { useId, useRef, type ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';

export type DrawerSize = 'sm' | 'md' | 'lg';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  size?: DrawerSize;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Side sheet. Use instead of a Modal when the content is a record the user
 * reads alongside the list they came from — a patient chart, a lab order, an
 * invoice. Becomes a bottom sheet under 560px.
 */
export function Drawer({ open, onClose, title, subtitle, icon: Icon, size = 'md', children, footer }: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogA11y(open, ref, onClose);

  if (!open) return null;

  return (
    <div className="cc-drawer-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`cc-drawer ${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="cc-drawer-h">
          {Icon && (
            <span className="cc-modal-icon" aria-hidden>
              <Icon size={20} strokeWidth={2.2} />
            </span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <div className="sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={18} />
          </button>
        </div>
        <div className="cc-drawer-body">{children}</div>
        {footer && <div className="cc-drawer-f">{footer}</div>}
      </div>
    </div>
  );
}

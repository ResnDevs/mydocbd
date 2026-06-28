import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  titleBn?: boolean;
  /** Fixed to viewport (standalone mobile app) instead of phone shell */
  viewport?: boolean;
}

export function Sheet({ open, onClose, title, children, titleBn, viewport = false }: SheetProps) {
  const bgClass = `sheet-bg${open ? ' show' : ''}${viewport ? ' sheet-viewport' : ''}`;
  const sheetClass = `sheet${open ? ' show' : ''}${viewport ? ' sheet-viewport' : ''}`;

  return (
    <>
      <div className={bgClass} onClick={onClose} role="presentation" />
      <div className={sheetClass}>
        <div className="sheet-grab" />
        <div id="sheetContent">
          <div className="sheet-h">
            <h3 className={titleBn ? 'bn' : ''}>{title}</h3>
            <button type="button" className="x" onClick={onClose} aria-label="Close">
              <Icon name="x" size={17} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

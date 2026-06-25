import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  titleBn?: boolean;
}

export function Sheet({ open, onClose, title, children, titleBn }: SheetProps) {
  return (
    <>
      <div
        className={`sheet-bg${open ? ' show' : ''}`}
        onClick={onClose}
        role="presentation"
      />
      <div className={`sheet${open ? ' show' : ''}`}>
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

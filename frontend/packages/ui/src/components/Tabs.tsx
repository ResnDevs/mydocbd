import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Optional count pill, e.g. a queue length. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name for the tab list, e.g. "Patient segments". */
  label: string;
  className?: string;
}

/**
 * Keyboard-navigable tabs following the ARIA tabs pattern: arrow keys move
 * between tabs, Home/End jump to the ends. Pair with `TabPanel`.
 */
export function Tabs<T extends string = string>({ items, value, onChange, label, className }: TabsProps<T>) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  const move = (delta: number) => {
    const enabled = items.filter((i) => !i.disabled);
    if (enabled.length === 0) return;
    const current = enabled.findIndex((i) => i.id === value);
    const next = enabled[(current + delta + enabled.length) % enabled.length];
    onChange(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(`${baseId}-tab-${next.id}`)}`)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = items.find((i) => !i.disabled);
      if (first) onChange(first.id);
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = [...items].reverse().find((i) => !i.disabled);
      if (last) onChange(last.id);
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={['cc-tabs', className].filter(Boolean).join(' ')}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            id={`${baseId}-tab-${item.id}`}
            type="button"
            role="tab"
            className="cc-tab"
            aria-selected={selected}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.count !== undefined && <span className="cc-tab-count">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  children: ReactNode;
  /** Must match the `id` of the selected tab and the `label` passed to Tabs. */
  tabId: string;
  className?: string;
}

/**
 * Renders the panel for the active tab. Only mount the panel that is showing —
 * `role="tabpanel"` implies exactly one visible region per tablist.
 */
export function TabPanel({ children, tabId, className }: TabPanelProps) {
  return (
    <div role="tabpanel" aria-label={tabId} tabIndex={0} className={['cc-tabpanel', className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}

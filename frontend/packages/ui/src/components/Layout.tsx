import type { CSSProperties, ReactNode } from 'react';
import { Search } from 'lucide-react';

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

function gapVar(gap?: Gap): CSSProperties | undefined {
  return gap === undefined ? undefined : ({ gap: `var(--sp-${gap})` } as CSSProperties);
}

export interface StackProps {
  children: ReactNode;
  /** Step on the 4px spacing scale. Omit to use the density default. */
  gap?: Gap;
  className?: string;
  as?: 'div' | 'section' | 'form' | 'li';
  style?: CSSProperties;
}

/** Vertical flow. Use instead of margin-bottom on each child — margins collapse, gaps don't. */
export function Stack({ children, gap, className, as: Tag = 'div', style }: StackProps) {
  return (
    <Tag className={['cc-stack', className].filter(Boolean).join(' ')} style={{ ...gapVar(gap), ...style }}>
      {children}
    </Tag>
  );
}

export interface RowProps {
  children: ReactNode;
  gap?: Gap;
  /** Push the last child to the far edge. */
  between?: boolean;
  end?: boolean;
  /** Align to the top instead of centre — for rows of differing heights. */
  top?: boolean;
  /** Prevent wrapping (default is to wrap, which is what you want on mobile). */
  nowrap?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Horizontal flow that wraps by default. */
export function Row({ children, gap, between, end, top, nowrap, className, style }: RowProps) {
  return (
    <div
      className={['cc-row', between ? 'between' : '', end ? 'end' : '', top ? 'top' : '', nowrap ? 'nowrap' : '', className]
        .filter(Boolean)
        .join(' ')}
      style={{ ...gapVar(gap), ...style }}
    >
      {children}
    </div>
  );
}

export interface GridProps {
  children: ReactNode;
  /** Minimum column width; the grid fits as many as will hold their content. */
  min?: number;
  /** Fixed column count instead of auto-fit. */
  cols?: number;
  gap?: Gap;
  className?: string;
  style?: CSSProperties;
}

/**
 * Auto-fitting grid. `min` picks a column count the items actually fill, so a
 * lone card never stretches across dead space.
 */
export function Grid({ children, min = 220, cols, gap, className, style }: GridProps) {
  return (
    <div
      className={['cc-grid', className].filter(Boolean).join(' ')}
      style={{
        gridTemplateColumns: cols ? `repeat(${cols}, minmax(0, 1fr))` : `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`,
        ...gapVar(gap),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Eats the free space in a Row or Toolbar. */
export function Spacer() {
  return <span className="cc-spacer" aria-hidden />;
}

export interface ToolbarProps {
  /** Renders a search field on the left when provided. */
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    /** Accessible name. Defaults to the placeholder. */
    label?: string;
  };
  /** Filter chips, segment tabs — anything that narrows the list below. */
  children?: ReactNode;
  /** Right-aligned actions. */
  actions?: ReactNode;
  className?: string;
}

/** The bar above a table: search, filters, actions. */
export function Toolbar({ search, children, actions, className }: ToolbarProps) {
  return (
    <div className={['cc-toolbar', className].filter(Boolean).join(' ')}>
      {search && (
        <div className="cc-toolbar-search">
          <Search aria-hidden />
          <input
            type="search"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder ?? 'Search'}
            aria-label={search.label ?? search.placeholder ?? 'Search'}
          />
        </div>
      )}
      {children}
      {actions && (
        <>
          <Spacer />
          {actions}
        </>
      )}
    </div>
  );
}

/** Small uppercase label that heads a group inside a page. */
export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={['cc-section-title', className].filter(Boolean).join(' ')}>{children}</div>;
}

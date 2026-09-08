import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  /** Small trailing unit inside the value, e.g. "৳" or "%". */
  unit?: string;
  icon?: LucideIcon;
  /** Icon swatch. Pass a token, e.g. `var(--tint-blue)`. */
  iconBg?: string;
  iconColor?: string;
  /** Context line under the value — a delta, a period, a target. */
  foot?: ReactNode;
  /** Colours the foot green/red. Leave undefined for neutral. */
  trend?: 'up' | 'down';
  className?: string;
}

/**
 * One number with its label. Deliberately plainer than `KpiTile` — reach for
 * this in dense clinical views where a row of tiles is context, not the point
 * of the page.
 */
export function StatTile({ label, value, unit, icon: Icon, iconBg, iconColor, foot, trend, className }: StatTileProps) {
  return (
    <div className={['cc-stat', className].filter(Boolean).join(' ')}>
      <div className="cc-stat-top">
        {Icon && (
          <span className="cc-stat-ic" style={{ background: iconBg ?? 'var(--tint-primary)', color: iconColor ?? 'var(--color-primary)' }} aria-hidden>
            <Icon />
          </span>
        )}
        <span className="cc-stat-label">{label}</span>
      </div>
      <div className="cc-stat-value">
        {value}
        {unit && <small> {unit}</small>}
      </div>
      {foot && <div className={['cc-stat-foot', trend ?? ''].filter(Boolean).join(' ')}>{foot}</div>}
    </div>
  );
}

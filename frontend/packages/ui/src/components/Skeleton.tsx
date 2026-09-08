import type { CSSProperties } from 'react';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  /** Renders a circle — for avatars. */
  circle?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Loading placeholder. Marked `aria-hidden` because a screen reader should hear
 * the region's own `aria-busy`, not a description of grey boxes.
 */
export function Skeleton({ width, height = 12, circle, className, style }: SkeletonProps) {
  return (
    <span
      aria-hidden
      className={['skel', circle ? 'skel-circle' : 'skel-line', className].filter(Boolean).join(' ')}
      style={{ display: 'block', width: width ?? '100%', height, ...style }}
    />
  );
}

export interface SkeletonListProps {
  rows?: number;
  /** Show a leading avatar circle on each row. */
  avatar?: boolean;
}

/** A stack of skeleton rows, for card lists and inboxes. */
export function SkeletonList({ rows = 5, avatar }: SkeletonListProps) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="cc-sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div className="skel-row" key={i}>
          {avatar && <Skeleton circle width={36} height={36} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Skeleton width="45%" height={13} />
            <Skeleton width="70%" height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

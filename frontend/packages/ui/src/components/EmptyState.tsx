import type { ReactNode } from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';

export interface EmptyStateProps {
  title: string;
  /** Say what the reader can do next, not just that there is nothing here. */
  description?: ReactNode;
  icon?: LucideIcon;
  /** Buttons. Put the primary action first. */
  actions?: ReactNode;
  /** Red treatment for a failed load rather than an empty result. */
  variant?: 'empty' | 'error';
  className?: string;
}

/**
 * What a list shows when it has nothing to show. Distinguishes "no results yet"
 * from "the request failed", because those need different actions from the user.
 */
export function EmptyState({ title, description, icon: Icon = Inbox, actions, variant = 'empty', className }: EmptyStateProps) {
  return (
    <div
      className={['state', variant === 'error' ? 'err' : '', className].filter(Boolean).join(' ')}
      role={variant === 'error' ? 'alert' : undefined}
    >
      <div className="ic" aria-hidden>
        <Icon />
      </div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  /** The error thrown by the query. A string is used as-is. */
  error?: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
}

/** Convenience wrapper for a failed fetch — shows the message and a retry. */
export function ErrorState({ error, onRetry, title = 'Could not load this', className }: ErrorStateProps) {
  const message =
    typeof error === 'string' ? error : error instanceof Error ? error.message : 'Something went wrong. Try again.';
  return (
    <EmptyState
      variant="error"
      title={title}
      description={message}
      className={className}
      actions={
        onRetry && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
            Try again
          </button>
        )
      }
    />
  );
}

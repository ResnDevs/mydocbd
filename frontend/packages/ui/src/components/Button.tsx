import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

export type ButtonVariant = 'primary' | 'ghost' | 'soft' | 'cta' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const sizeClass: Record<ButtonSize, string> = { sm: 'btn-sm', md: '', lg: 'btn-lg' };

function classes(variant: ButtonVariant, size: ButtonSize, block?: boolean, extra?: string) {
  return ['btn', `btn-${variant}`, sizeClass[size], block ? 'btn-block' : '', extra ?? '']
    .filter(Boolean)
    .join(' ');
}

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon. Sized by CSS — pass the component, not an element. */
  icon?: LucideIcon;
  /** Trailing icon, e.g. a chevron. */
  iconAfter?: LucideIcon;
  /** Disables the button and swaps the label for a busy state. */
  loading?: boolean;
  block?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * The one button. Replaces hand-rolled `<button className="btn btn-primary" style={{...}}>`
 * so padding, height and focus ring come from the density tokens rather than by eye.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'ghost', size = 'md', icon: Icon, iconAfter: IconAfter, loading, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={classes(variant, size, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
      {IconAfter && <IconAfter aria-hidden />}
    </button>
  );
});

export interface LinkButtonProps {
  to: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  block?: boolean;
  className?: string;
  children?: ReactNode;
  /** Render an `<a>` for external/absolute URLs instead of a router Link. */
  external?: boolean;
  target?: string;
  rel?: string;
  onClick?: () => void;
}

/** Same visual object as Button, but it navigates. Keeps anchors as anchors. */
export function LinkButton({
  to,
  variant = 'ghost',
  size = 'md',
  icon: Icon,
  block,
  className,
  children,
  external,
  ...rest
}: LinkButtonProps) {
  const cls = classes(variant, size, block, className);
  const inner = (
    <>
      {Icon && <Icon aria-hidden />}
      {children}
    </>
  );
  if (external) {
    return (
      <a href={to} className={cls} {...rest}>
        {inner}
      </a>
    );
  }
  return (
    <Link to={to} className={cls} {...rest}>
      {inner}
    </Link>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'aria-label'> {
  icon: LucideIcon;
  /** Required — an icon-only control is invisible to a screen reader without it. */
  label: string;
  className?: string;
  /** Show a small notification dot in the top-right corner. */
  dot?: boolean;
}

export function IconButton({ icon: Icon, label, className, dot, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} className={['icon-btn', className].filter(Boolean).join(' ')} aria-label={label} title={label} {...rest}>
      <Icon aria-hidden />
      {dot && <span className="dot" aria-hidden />}
    </button>
  );
}

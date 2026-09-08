import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export interface FieldProps {
  label: string;
  /** Helper text below the control. Hidden while an error is showing. */
  hint?: ReactNode;
  /** Validation message. Presence switches the control to its invalid state. */
  error?: string | null;
  required?: boolean;
  children: (props: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  className?: string;
}

/**
 * Label + control + hint/error as one object, with the wiring a screen reader
 * needs: a real `<label for>`, `aria-describedby` on the hint, and
 * `aria-invalid` + `role="alert"` on the error.
 *
 * ```tsx
 * <Field label="Mobile" error={err} required>
 *   {(p) => <Input {...p} value={phone} onChange={...} />}
 * </Field>
 * ```
 */
export function Field({ label, hint, error, required, children, className }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = error ? errId : hint ? hintId : undefined;

  return (
    <div className={['cc-field', className].filter(Boolean).join(' ')}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-hidden>
            *
          </span>
        )}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <span className="cc-err" id={errId} role="alert">
          {error}
        </span>
      ) : (
        hint && (
          <span className="cc-hint" id={hintId}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}

/** Props a `Field` hands to its control. Spread them onto Input/Select/Textarea. */
export interface ControlProps {
  id?: string;
  describedBy?: string;
  invalid?: boolean;
}

function controlAttrs({ id, describedBy, invalid }: ControlProps) {
  return {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
  };
}

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> &
  ControlProps & { className?: string };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, describedBy, invalid, className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={['input', invalid ? 'invalid' : '', className].filter(Boolean).join(' ')}
      {...controlAttrs({ id, describedBy, invalid })}
      {...rest}
    />
  );
});

export type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> &
  ControlProps & { className?: string };

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, describedBy, invalid, className, rows = 3, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={['input', invalid ? 'invalid' : '', className].filter(Boolean).join(' ')}
      {...controlAttrs({ id, describedBy, invalid })}
      {...rest}
    />
  );
});

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> &
  ControlProps & { className?: string; children: ReactNode };

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, describedBy, invalid, className, children, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      className={['input', invalid ? 'invalid' : '', className].filter(Boolean).join(' ')}
      {...controlAttrs({ id, describedBy, invalid })}
      {...rest}
    >
      {children}
    </select>
  );
});

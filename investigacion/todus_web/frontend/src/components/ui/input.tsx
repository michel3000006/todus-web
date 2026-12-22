import { clsx } from 'clsx';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  /** Oculta la etiqueta visualmente (sigue accesible). */
  hideLabel?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function Input({
  label,
  hint,
  error,
  hideLabel = false,
  leading,
  trailing,
  className,
  ...rest
}: InputProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={clsx('text-[13px] font-medium text-[var(--text)]', hideLabel && 'sr-only')}
      >
        {label}
      </label>
      <div className="relative flex items-center">
        {leading ? (
          <span className="pointer-events-none absolute left-3 text-[var(--muted)]">{leading}</span>
        ) : null}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={clsx(
            'td-input',
            leading && 'pl-9',
            trailing && 'pr-10',
            error && 'border-[var(--danger)]',
            className
          )}
          {...rest}
        />
        {trailing ? <span className="absolute right-2 flex items-center">{trailing}</span> : null}
      </div>
      {hint ? (
        <p id={hintId} className="text-[12px] text-[var(--muted)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-[12px] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

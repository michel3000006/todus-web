import { clsx } from 'clsx';
import type { ReactNode } from 'react';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONES: Record<Tone, string> = {
  neutral: 'bg-[var(--surface-2)] text-[var(--muted)]',
  primary: 'bg-[var(--bubble-out)] text-[var(--primary-strong)]',
  success: 'bg-[var(--surface-2)] text-[var(--success)]',
  warning: 'bg-[var(--surface-2)] text-[var(--warning)]',
  danger: 'bg-[var(--surface-2)] text-[var(--danger)]',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

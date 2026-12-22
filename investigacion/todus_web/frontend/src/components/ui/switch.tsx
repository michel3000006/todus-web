/* Switch simple sin dependencias de Radix. */
import { useCallback, useRef, useState } from 'react';

interface SwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
  required?: boolean;
  value?: string;
  'aria-label'?: string;
}

export function Switch({
  checked: controlledChecked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  className = '',
  id,
  name,
  required = false,
  value,
  'aria-label': ariaLabel,
}: SwitchProps) {
  const [unchecked, setUnchecked] = useState(!defaultChecked);
  const isControlled = controlledChecked !== undefined;
  const isChecked = isControlled ? controlledChecked : !unchecked;

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (disabled) return;
      const next = event.target.checked;
      if (!isControlled) setUnchecked(!next);
      onCheckedChange?.(next);
    },
    [disabled, isControlled, onCheckedChange],
  );

  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <span
      className={`inline-flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
        isChecked ? 'bg-[var(--primary)] border-transparent' : 'bg-[var(--input)] border-[var(--border)]'
      } ${className}`}
    >
      <input
        ref={inputRef}
        type="checkbox"
        role="switch"
        checked={isChecked}
        onChange={handleChange}
        disabled={disabled}
        id={id}
        name={name}
        required={required}
        value={value}
        aria-label={ariaLabel}
        className="sr-only peer"
        readOnly
      />
      <span
        className="pointer-events-none block h-[20px] w-[20px] transform rounded-full border-2 bg-white transition-all duration-200"
        data-state={isChecked ? 'checked' : 'unchecked'}
        style={{
          transform: isChecked ? 'translate-x(20px)' : 'translate-x(0)',
        }}
      />
    </span>
  );
}
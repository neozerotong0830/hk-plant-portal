import React, { useEffect, useRef, useState } from 'react';
import { Filter } from 'lucide-react';

export interface EfFilterOption<T extends string = string> {
  value: T;
  label: string;
  meta?: string;
}

interface EfFilterSelectProps<T extends string = string> {
  value: T;
  options: EfFilterOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  prefix?: string;
  icon?: React.ReactNode;
  hideIcon?: boolean;
  align?: 'left' | 'right';
  minMenuWidth?: number;
  fullWidth?: boolean;
}

export function EfFilterSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  prefix,
  icon,
  hideIcon = false,
  align = 'left',
  minMenuWidth = 188,
  fullWidth = false,
}: EfFilterSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div
      className="ef-popover-wrap"
      ref={wrapRef}
      style={fullWidth ? { flex: 1, display: 'flex' } : undefined}
    >
      <button
        type="button"
        className="ef-btn ef-btn--light ef-btn--sm"
        style={{
          minHeight: 38,
          padding: '0 12px 0 24px',
          width: fullWidth ? '100%' : undefined,
          justifyContent: fullWidth ? 'flex-start' : undefined,
        }}
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {!hideIcon && (icon ?? <Filter size={13} />)}
        <span style={fullWidth ? { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : undefined}>
          {current?.label ?? value}
        </span>
        {prefix && (
          <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
            {prefix}
          </span>
        )}
      </button>

      <div
        className={`ef-popover ${open ? 'is-open' : ''}`}
        style={{
          left: align === 'left' ? 0 : 'auto',
          right: align === 'right' ? 0 : 'auto',
          minWidth: fullWidth ? '100%' : minMenuWidth,
          maxHeight: 280,
          overflowY: 'auto',
          zIndex: 1300,
        }}
        role="listbox"
        aria-label={ariaLabel}
        aria-hidden={!open}
      >
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="option"
            aria-selected={opt.value === value}
            className={`ef-popover__item ${opt.value === value ? 'is-active' : ''}`}
            onClick={() => {
              onChange(opt.value);
              setOpen(false);
            }}
          >
            <span>{opt.label}</span>
            {opt.meta && (
              <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                {opt.meta}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

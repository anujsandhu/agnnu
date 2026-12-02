import React from 'react';

const VARIANT_CLASSES = {
  primary:
    'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold shadow-sm hover:opacity-95',
  secondary:
    'app-well text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)]',
  ghost:
    'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-well)]',
  danger:
    'bg-[var(--status-danger)] text-white font-semibold shadow-sm hover:opacity-95',
  icon:
    'app-well text-[var(--text-primary)] hover:border-[var(--border-strong)] p-0'
};

const SIZE_CLASSES = {
  sm: 'min-h-[36px] px-3 text-[12px] rounded-xl',
  md: 'min-h-[44px] px-4 text-[13px] rounded-2xl',
  lg: 'min-h-[48px] px-5 text-[14px] rounded-2xl',
  iconSm: 'h-9 w-9 rounded-full',
  iconMd: 'h-11 w-11 rounded-full'
};

/**
 * Shared editorial button primitive with accessible touch target and theme tokens.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  children,
  ...props
}) {
  const sizeClass =
    variant === 'icon'
      ? size === 'sm'
        ? SIZE_CLASSES.iconSm
        : SIZE_CLASSES.iconMd
      : SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-2 cursor-pointer select-none',
        'active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        sizeClass,
        className
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;

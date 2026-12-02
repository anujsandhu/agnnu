import React from 'react';
import { Button } from './Button';

/**
 * Quiet editorial empty state for lists, albums, and timeline sections.
 */
export function EmptyState({
  icon = null,
  title,
  description = '',
  body = '',
  actionLabel = '',
  onAction = null,
  className = ''
}) {
  const subtitle = description || body;
  const renderedIcon = !icon
    ? null
    : React.isValidElement(icon)
      ? icon
      : typeof icon === 'function' || (typeof icon === 'object' && icon.$$typeof)
        ? React.createElement(icon, { className: 'h-5 w-5' })
        : icon;

  return (
    <div
      className={`app-well px-5 py-7 text-center flex flex-col items-center justify-center ${className}`.trim()}
    >
      {renderedIcon && (
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3"
          style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
        >
          {renderedIcon}
        </div>
      )}
      <p className="font-editorial text-[17px] font-semibold text-[var(--text-primary)]">
        {title}
      </p>
      {subtitle && (
        <p className="type-caption text-[var(--text-muted)] mt-1 max-w-[260px]">
          {subtitle}
        </p>
      )}
      {actionLabel && onAction && (
        <Button
          variant="primary"
          size="sm"
          onClick={onAction}
          className="mt-4"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export default EmptyState;

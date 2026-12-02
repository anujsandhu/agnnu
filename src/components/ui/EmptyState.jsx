import React from 'react';
import { Button } from './Button';

/**
 * Quiet editorial empty state for lists, albums, and timeline sections.
 */
export function EmptyState({
  icon = null,
  title,
  description = '',
  actionLabel = '',
  onAction = null,
  className = ''
}) {
  return (
    <div
      className={`app-well px-5 py-7 text-center flex flex-col items-center justify-center ${className}`.trim()}
    >
      {icon && (
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3"
          style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
        >
          {icon}
        </div>
      )}
      <p className="font-editorial text-[17px] font-semibold text-[var(--text-primary)]">
        {title}
      </p>
      {description && (
        <p className="type-caption text-[var(--text-muted)] mt-1 max-w-[260px]">
          {description}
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

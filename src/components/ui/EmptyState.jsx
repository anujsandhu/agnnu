import React from 'react';
import { Button } from './Button';
import { CardArtwork } from './CardArtwork.jsx';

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
        ? React.createElement(icon, { className: 'h-7 w-7' })
        : icon;

  return (
    <div
      className={`app-well relative overflow-hidden px-5 py-7 text-center flex flex-col items-center justify-center ${className}`.trim()}
    >
      <CardArtwork src="/us-cards/lovenotes.webp" opacity={0.14} />
      <div className="relative z-10 flex flex-col items-center justify-center">
        {renderedIcon && (
          <div className="mb-2.5 flex items-center justify-center text-[var(--accent)]">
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
    </div>
  );
}

export default EmptyState;

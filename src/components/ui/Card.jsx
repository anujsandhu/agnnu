import React from 'react';

/**
 * Consistent surface container wrapping design tokens (.app-card / .app-card-strong / .app-well).
 */
export function SurfaceCard({
  variant = 'default',
  as: Component = 'div',
  className = '',
  children,
  ...props
}) {
  const baseClass =
    variant === 'strong'
      ? 'app-card-strong'
      : variant === 'well'
        ? 'app-well'
        : 'app-card';

  return (
    <Component className={`${baseClass} ${className}`.trim()} {...props}>
      {children}
    </Component>
  );
}

/**
 * Editorial section heading with optional icon, eyebrow label, and trailing action.
 */
export function SectionHeader({
  eyebrow = '',
  title,
  subtitle = '',
  icon = null,
  action = null,
  className = ''
}) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`.trim()}>
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && (
          <div className="w-9 h-9 rounded-xl app-well flex items-center justify-center shrink-0 text-[var(--accent)]">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="type-label text-[var(--accent)] opacity-90 truncate">
              {eyebrow}
            </p>
          )}
          <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="type-caption text-[var(--text-muted)] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0 flex items-center gap-1.5">{action}</div>}
    </div>
  );
}

export default SurfaceCard;

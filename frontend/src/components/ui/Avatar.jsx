import React from 'react';
import { cn } from '../../utils/cn';
import { getInitials } from '../../utils/formatters';

const SIZE_MAP = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
};

export function Avatar({ name = 'TaskFlow', src = null, size = 'md', className = '' }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(
          'rounded-full object-cover ring-2 ring-white dark:ring-slate-900',
          SIZE_MAP[size] || SIZE_MAP.md,
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700 ring-2 ring-white dark:bg-brand-900/60 dark:text-brand-300 dark:ring-slate-900',
        SIZE_MAP[size] || SIZE_MAP.md,
        className
      )}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}

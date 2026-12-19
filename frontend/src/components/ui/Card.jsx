import React from 'react';
import { cn } from '../../utils/cn';

export function Card({ children, className = '', hoverable = false, ...props }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900',
        hoverable && 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={cn('px-6 pt-5 pb-3', className)}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={cn('text-base font-semibold text-slate-900 dark:text-slate-100', className)}>
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '' }) {
  return (
    <p className={cn('mt-1 text-sm text-slate-500 dark:text-slate-400', className)}>{children}</p>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={cn('px-6 pb-6', className)}>{children}</div>;
}

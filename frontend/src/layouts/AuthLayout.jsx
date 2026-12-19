import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { KanbanSquare, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export function AuthLayout() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8 dark:bg-slate-950">
      {/* Theme toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle dark mode"
        className="absolute right-6 top-6 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 shadow-xs transition-colors hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="mx-auto w-full max-w-md">
        <Link to="/dashboard" className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <KanbanSquare className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            TaskFlow
          </span>
        </Link>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  CalendarDays,
  CheckSquare,
  FolderKanban,
  KanbanSquare,
  LayoutDashboard,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { useAuth } from '../context/AuthContext';

const MAIN_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/kanban', label: 'Kanban Board', icon: KanbanSquare },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
];

const WORKSPACE_NAV_ITEMS = [
  { to: '/admin', label: 'Admin Console', icon: ShieldCheck },
  { to: '/profile', label: 'Profile', icon: UserCog },
];

function NavSection({ title, items, onNavigate }) {
  return (
    <div>
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
        {title}
      </p>
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-brand-50 text-brand-700 shadow-xs dark:bg-brand-950/70 dark:text-brand-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-colors',
                      isActive
                        ? 'text-brand-600 dark:text-brand-400'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    )}
                    size={18}
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();
  const visibleWorkspaceItems = WORKSPACE_NAV_ITEMS.filter(
    (item) => item.to !== '/admin' || user?.role === 'Admin'
  );

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5 dark:border-slate-800">
        <NavLink to="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <KanbanSquare className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              TaskFlow
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Workspace
            </span>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation links */}
      <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <NavSection title="Workspace" items={MAIN_NAV_ITEMS} onNavigate={onClose} />
        <NavSection title="Administration" items={visibleWorkspaceItems} onNavigate={onClose} />
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop static sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}

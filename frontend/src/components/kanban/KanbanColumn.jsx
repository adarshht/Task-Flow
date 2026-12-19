import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { Badge } from '../ui';
import { KanbanCard } from './KanbanCard';
import { cn } from '../../utils/cn';

const COLUMN_DOT = {
  'To Do': 'bg-slate-400',
  'In Progress': 'bg-sky-500',
  'In Review': 'bg-violet-500',
  Completed: 'bg-emerald-500',
};

export function KanbanColumn({
  id,
  label,
  badgeVariant,
  tasks,
  onAddTask,
  onOpenDetail,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${id}`,
    data: {
      type: 'column',
      status: id,
    },
  });

  const sortableIds = tasks.map((t) => `task-${t.id}`);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[480px] flex-col rounded-2xl border p-3.5 transition-colors duration-150',
        isOver
          ? 'border-brand-400 bg-brand-50/60 ring-2 ring-brand-500/20 dark:border-brand-600 dark:bg-brand-950/30'
          : 'border-slate-200/80 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/60'
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={cn('h-2 w-2 rounded-full', COLUMN_DOT[id] || 'bg-slate-400')} />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</h3>
          <Badge variant={badgeVariant}>{tasks.length}</Badge>
        </div>

        <button
          type="button"
          onClick={() => onAddTask(id)}
          title={`Add task to ${label}`}
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/40 p-4 text-center dark:border-slate-700/80 dark:bg-slate-900/30">
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Drop a task here or click +
              </p>
            </div>
          ) : (
            tasks.map((task) => (
              <KanbanCard key={task.id} task={task} onOpenDetail={onOpenDetail} />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}

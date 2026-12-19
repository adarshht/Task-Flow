import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertCircle, Calendar, GripVertical } from 'lucide-react';
import { Avatar, Badge } from '../ui';
import { cn } from '../../utils/cn';
import { formatDate, PRIORITY_BADGE_MAP } from '../../utils/formatters';

function isOverdue(task) {
  if (!task.due_date || task.status === 'Completed') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${task.due_date}T00:00:00`) < today;
}

export function KanbanCardContent({ task, isOverlay = false, onOpenDetail }) {
  const overdue = isOverdue(task);

  return (
    <div
      onClick={() => !isOverlay && onOpenDetail?.(task.id)}
      className={cn(
        'group cursor-pointer rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs transition-all duration-150 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700',
        isOverlay && 'rotate-1 scale-[1.02] border-brand-400 shadow-xl ring-2 ring-brand-500/20'
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
          {task.priority}
        </Badge>
        <GripVertical className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500 dark:text-slate-600 dark:group-hover:text-slate-400" />
      </div>

      <h4 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
        {task.title}
      </h4>

      {task.project?.name && (
        <p className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {task.project.name}
        </p>
      )}

      {task.labels && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels
            .split(',')
            .filter((l) => l.trim())
            .slice(0, 3)
            .map((label) => (
              <span
                key={label.trim()}
                className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {label.trim()}
              </span>
            ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
        <div className="flex items-center gap-1 text-xs">
          {task.due_date ? (
            <>
              {overdue ? (
                <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
              ) : (
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span
                className={cn(
                  overdue
                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {formatDate(task.due_date)}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-slate-400">No deadline</span>
          )}
        </div>

        {task.assignee ? (
          <div className="flex items-center gap-1.5" title={task.assignee.full_name}>
            <Avatar name={task.assignee.full_name} src={task.assignee.avatar_url} size="xs" />
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Unassigned</span>
        )}
      </div>
    </div>
  );
}

export function KanbanCard({ task, onOpenDetail }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `task-${task.id}`,
    data: {
      type: 'task',
      task,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(isDragging && 'opacity-35')}
    >
      <KanbanCardContent task={task} onOpenDetail={onOpenDetail} />
    </div>
  );
}

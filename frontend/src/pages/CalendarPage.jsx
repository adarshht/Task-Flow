import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  PageLoader,
  Select,
} from '../components/ui';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { cn } from '../utils/cn';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../utils/formatters';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateKey(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isTaskOverdue(task, todayKey) {
  return Boolean(task.due_date && task.status !== 'Completed' && task.due_date < todayKey);
}

export function CalendarPage() {
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState('month');
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [projectFilter, setProjectFilter] = useState('ALL');

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detailTaskId, setDetailTaskId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await taskService.list({
        project_id: projectFilter,
        sort_by: 'due_date',
        sort_order: 'asc',
      });
      setTasks(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load calendar tasks.');
    } finally {
      setLoading(false);
    }
  }, [projectFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    Promise.all([
      projectService.list(),
      taskService.listUsers(),
      taskService.listCategories(),
    ])
      .then(([projList, userList, catList]) => {
        setProjects(projList);
        setUsers(userList);
        setCategories(catList);
      })
      .catch(() => {});
  }, []);

  const tasksByDate = useMemo(() => {
    const map = {};
    tasks.forEach((task) => {
      if (!task.due_date) return;
      if (!map[task.due_date]) map[task.due_date] = [];
      map[task.due_date].push(task);
    });
    return map;
  }, [tasks]);

  const overdueTasks = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, todayKey)),
    [tasks, todayKey]
  );

  const upcomingTasks = useMemo(() => {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 14);
    const limitKey = toDateKey(limitDate);
    return tasks.filter(
      (t) =>
        t.due_date &&
        t.status !== 'Completed' &&
        t.due_date >= todayKey &&
        t.due_date <= limitKey
    );
  }, [tasks, todayKey]);

  const monthCells = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [currentDate]);

  const weekDays = useMemo(() => {
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + idx);
      return d;
    });
  }, [currentDate]);

  const headerLabel = useMemo(() => {
    if (viewMode === 'month') {
      return currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    const first = weekDays[0];
    const last = weekDays[6];
    return `${first.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [viewMode, currentDate, weekDays]);

  const shiftPeriod = (delta) => {
    setCurrentDate((prev) => {
      if (viewMode === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + delta, 1);
      }
      const next = new Date(prev);
      next.setDate(prev.getDate() + delta * 7);
      return next;
    });
  };

  const handleSaveTask = async (payload) => {
    if (editingTask) {
      await taskService.update(editingTask.id, payload);
      toast.success('Task updated', 'Changes saved.');
    } else {
      await taskService.create(payload);
      toast.success('Task created', 'Added to calendar.');
    }
    setEditingTask(null);
    await loadData();
  };

  const handleStatusChange = async (taskId, newStatus) => {
    await taskService.updateStatus(taskId, newStatus);
    toast.success('Status updated', `Moved task to "${newStatus}".`);
    await loadData();
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    await taskService.remove(task.id);
    if (detailTaskId === task.id) setDetailTaskId(null);
    toast.success('Task deleted', `"${task.title}" removed.`);
    await loadData();
  };

  const getPillStyle = (task) => {
    if (task.status === 'Completed') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    }
    if (isTaskOverdue(task, todayKey)) {
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    }
    if (task.priority === 'Urgent' || task.priority === 'High') {
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    }
    return 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/50 dark:text-brand-300 dark:border-brand-800';
  };

  return (
    <div>
      <PageHeader
        title="Calendar & Deadlines"
        description="Track task due dates across monthly and weekly views with overdue alerts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
                <option value="ALL">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant={viewMode === 'month' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setViewMode('month')}
            >
              Month
            </Button>
            <Button
              variant={viewMode === 'week' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setViewMode('week')}
            >
              Week
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingTask(null);
                setIsFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          </div>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadData} />
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading calendar..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {/* Calendar Grid */}
          <Card className="xl:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>{headerLabel}</CardTitle>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => shiftPeriod(-1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>
                  Today
                </Button>
                <Button variant="outline" size="sm" onClick={() => shiftPeriod(1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              {viewMode === 'month' ? (
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-400"
                    >
                      {day}
                    </div>
                  ))}

                  {monthCells.map((dateObj, idx) => {
                    if (!dateObj) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="min-h-[104px] rounded-xl bg-slate-50/40 dark:bg-slate-900/20"
                        />
                      );
                    }

                    const dateKey = toDateKey(dateObj);
                    const dayTasks = tasksByDate[dateKey] || [];
                    const isToday = dateKey === todayKey;

                    return (
                      <div
                        key={dateKey}
                        className={cn(
                          'flex min-h-[104px] flex-col rounded-xl border p-1.5 transition-colors',
                          isToday
                            ? 'border-brand-500 bg-brand-50/40 dark:border-brand-500 dark:bg-brand-950/30'
                            : 'border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900'
                        )}
                      >
                        <span
                          className={cn(
                            'mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold',
                            isToday
                              ? 'bg-brand-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {dateObj.getDate()}
                        </span>

                        <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
                          {dayTasks.slice(0, 3).map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => setDetailTaskId(task.id)}
                              className={cn(
                                'truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium transition-opacity hover:opacity-80',
                                getPillStyle(task)
                              )}
                              title={`${task.title} (${task.status})`}
                            >
                              {task.title}
                            </button>
                          ))}
                          {dayTasks.length > 3 && (
                            <button
                              type="button"
                              onClick={() => setDetailTaskId(dayTasks[3].id)}
                              className="text-left text-[10px] font-semibold text-slate-400 hover:text-brand-600"
                            >
                              +{dayTasks.length - 3} more
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
                  {weekDays.map((dateObj) => {
                    const dateKey = toDateKey(dateObj);
                    const dayTasks = tasksByDate[dateKey] || [];
                    const isToday = dateKey === todayKey;

                    return (
                      <div
                        key={dateKey}
                        className={cn(
                          'flex min-h-[260px] flex-col rounded-xl border p-2.5',
                          isToday
                            ? 'border-brand-500 bg-brand-50/40 dark:border-brand-500 dark:bg-brand-950/30'
                            : 'border-slate-100 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/40'
                        )}
                      >
                        <div className="mb-2 border-b border-slate-100 pb-2 text-center dark:border-slate-800">
                          <p className="text-[11px] font-semibold uppercase text-slate-400">
                            {WEEKDAYS[dateObj.getDay()]}
                          </p>
                          <p
                            className={cn(
                              'text-sm font-bold',
                              isToday
                                ? 'text-brand-600 dark:text-brand-400'
                                : 'text-slate-900 dark:text-white'
                            )}
                          >
                            {dateObj.getDate()}
                          </p>
                        </div>

                        <div className="flex flex-1 flex-col gap-2">
                          {dayTasks.length === 0 ? (
                            <p className="mt-4 text-center text-[11px] text-slate-400">No tasks</p>
                          ) : (
                            dayTasks.map((task) => (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => setDetailTaskId(task.id)}
                                className={cn(
                                  'rounded-lg border p-2 text-left transition-shadow hover:shadow-sm',
                                  getPillStyle(task)
                                )}
                              >
                                <p className="line-clamp-2 text-xs font-semibold">{task.title}</p>
                                <p className="mt-1 text-[10px] opacity-80">{task.priority}</p>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Deadlines Sidebar */}
          <div className="space-y-6">
            {/* Overdue */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-4 w-4" />
                  Overdue Tasks
                </CardTitle>
                <Badge variant="danger">{overdueTasks.length}</Badge>
              </CardHeader>
              <CardContent>
                {overdueTasks.length === 0 ? (
                  <p className="text-xs text-slate-400">No overdue tasks. Great job!</p>
                ) : (
                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {overdueTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setDetailTaskId(task.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-rose-200/80 bg-rose-50/50 p-2.5 text-left transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/30"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {task.title}
                          </p>
                          <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            Due {formatDate(task.due_date)}
                          </p>
                        </div>
                        {task.assignee && <Avatar name={task.assignee.full_name} size="xs" />}
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Upcoming */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-brand-600" />
                  Upcoming (14 Days)
                </CardTitle>
                <Badge variant="info">{upcomingTasks.length}</Badge>
              </CardHeader>
              <CardContent>
                {upcomingTasks.length === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="No upcoming deadlines"
                    description="Tasks due within the next 14 days will appear here."
                  />
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {upcomingTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setDetailTaskId(task.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-2.5 text-left transition-colors hover:border-brand-200 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {task.title}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
                              {task.priority}
                            </Badge>
                            <Badge variant={STATUS_BADGE_MAP[task.status] || 'neutral'}>
                              {task.status}
                            </Badge>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-slate-500">
                          {formatDate(task.due_date)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <TaskFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleSaveTask}
        initialTask={editingTask}
        users={users}
        categories={categories}
        projects={projects}
      />

      <TaskDetailModal
        taskId={detailTaskId}
        isOpen={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onStatusChange={handleStatusChange}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setIsFormOpen(true);
        }}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}

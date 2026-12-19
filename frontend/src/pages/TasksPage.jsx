import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorBanner,
  Input,
  PageLoader,
  Select,
} from '../components/ui';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { formatDate, PRIORITY_BADGE_MAP } from '../utils/formatters';

function isOverdue(task) {
  if (!task.due_date || task.status === 'Completed') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${task.due_date}T00:00:00`) < today;
}

export function TasksPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await taskService.list({
        search: search.trim(),
        status: statusFilter,
        priority: priorityFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      setTasks(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load tasks from the server.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTasks();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadTasks]);

  useEffect(() => {
    Promise.all([
      taskService.listUsers(),
      taskService.listCategories(),
      projectService.list(),
    ])
      .then(([userList, categoryList, projectList]) => {
        setUsers(userList);
        setCategories(categoryList);
        setProjects(projectList);
      })
      .catch(() => {
        // Non-blocking metadata load
      });
  }, []);

  const handleSaveTask = async (payload) => {
    if (editingTask) {
      await taskService.update(editingTask.id, payload);
      toast.success('Task updated', 'Task changes saved to PostgreSQL.');
    } else {
      await taskService.create(payload);
      toast.success('Task created', 'New task added to your workspace.');
    }
    setEditingTask(null);
    await loadTasks();
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      await taskService.updateStatus(taskId, newStatus);
      toast.success('Status updated', `Moved task to "${newStatus}".`);
      await loadTasks();
    } catch (err) {
      toast.error('Update failed', err.response?.data?.detail || 'Could not update status.');
    }
  };

  const handleDeleteTask = async (task) => {
    const confirmed = window.confirm(`Delete task "${task.title}"? This action cannot be undone.`);
    if (!confirmed) return;

    try {
      await taskService.remove(task.id);
      toast.success('Task deleted', `"${task.title}" has been removed.`);
      if (detailTaskId === task.id) setDetailTaskId(null);
      await loadTasks();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.detail || 'Could not delete task.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Tasks"
        description="Create, assign, search, filter, and track tasks across your workspace."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditingTask(null);
              setIsFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        }
      />

      {/* Filters Toolbar */}
      <Card className="mb-6">
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Input
                icon={Search}
                placeholder="Search title, description, or labels..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="To Do">To Do</option>
              <option value="In Progress">In Progress</option>
              <option value="In Review">In Review</option>
              <option value="Completed">Completed</option>
            </Select>
            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="ALL">All Priorities</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </Select>
            <div className="flex gap-2">
              <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="created_at">Created Date</option>
                <option value="due_date">Due Date</option>
                <option value="priority">Priority</option>
                <option value="title">Title</option>
              </Select>
              <Button
                variant="outline"
                size="md"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                title={`Sort order: ${sortOrder.toUpperCase()}`}
              >
                <ArrowUpDown className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadTasks} />
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading tasks..." />
      ) : tasks.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              title="No tasks found"
              description="Create your first task or adjust your search and filter criteria."
              action={
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingTask(null);
                    setIsFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Create Task
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Task</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Priority</th>
                  <th className="px-4 py-3.5">Assignee</th>
                  <th className="px-4 py-3.5">Due Date</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((task) => {
                  const overdue = isOverdue(task);
                  return (
                    <tr
                      key={task.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setDetailTaskId(task.id)}
                          className="text-left font-semibold text-slate-900 hover:text-brand-600 dark:text-slate-100 dark:hover:text-brand-400"
                        >
                          {task.title}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {task.project?.name && (
                            <span className="text-xs text-slate-400">{task.project.name}</span>
                          )}
                          {task.labels &&
                            task.labels
                              .split(',')
                              .filter((l) => l.trim())
                              .map((label) => (
                                <Badge key={label.trim()} variant="neutral" className="text-[11px]">
                                  {label.trim()}
                                </Badge>
                              ))}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <select
                          value={task.status}
                          onChange={(e) => handleStatusChange(task.id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <option value="To Do">To Do</option>
                          <option value="In Progress">In Progress</option>
                          <option value="In Review">In Review</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </td>

                      <td className="px-4 py-4">
                        <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
                          {task.priority}
                        </Badge>
                      </td>

                      <td className="px-4 py-4">
                        {task.assignee ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={task.assignee.full_name} size="xs" />
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {task.assignee.full_name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-1.5 text-xs">
                          {overdue ? (
                            <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <span
                            className={
                              overdue
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {formatDate(task.due_date)}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailTaskId(task.id)}
                            title="View task details"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingTask(task);
                              setIsFormOpen(true);
                            }}
                            title="Edit task"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteTask(task)}
                            title="Delete task"
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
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

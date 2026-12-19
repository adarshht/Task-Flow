import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  History,
  ListTodo,
  Plus,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  PageLoader,
} from '../components/ui';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { useToast } from '../context/ToastContext';
import { analyticsService } from '../services/analyticsService';
import { taskService } from '../services/taskService';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../utils/formatters';

export function DashboardPage() {
  const { toast } = useToast();

  const [dashboard, setDashboard] = useState(null);
  const [projectProgress, setProjectProgress] = useState([]);
  const [productivity, setProductivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailTaskId, setDetailTaskId] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashData, projData, prodData] = await Promise.all([
        analyticsService.getDashboard(),
        analyticsService.getProjects(),
        analyticsService.getProductivity(),
      ]);
      setDashboard(dashData);
      setProjectProgress(projData);
      setProductivity(prodData);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleStatusChange = async (taskId, newStatus) => {
    await taskService.updateStatus(taskId, newStatus);
    toast.success('Status updated', `Moved task to "${newStatus}".`);
    await loadAnalytics();
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    await taskService.remove(task.id);
    setDetailTaskId(null);
    toast.success('Task deleted', `"${task.title}" removed.`);
    await loadAnalytics();
  };

  if (loading) return <PageLoader label="Loading dashboard analytics..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadAnalytics} />;
  if (!dashboard) return null;

  const stats = [
    {
      title: 'Total Projects',
      value: dashboard.total_projects,
      subtitle: 'Accessible workspace projects',
      icon: FolderKanban,
      tone: 'brand',
    },
    {
      title: 'Total Tasks',
      value: dashboard.total_tasks,
      subtitle: 'Across all projects',
      icon: ListTodo,
      tone: 'slate',
    },
    {
      title: 'Completed Tasks',
      value: dashboard.completed_tasks,
      subtitle: `Completion rate: ${dashboard.completion_percentage}%`,
      icon: CheckCircle2,
      tone: 'emerald',
    },
    {
      title: 'In Progress',
      value: dashboard.in_progress_tasks,
      subtitle: 'Actively being worked on',
      icon: Clock,
      tone: 'sky',
    },
    {
      title: 'Pending Tasks',
      value: dashboard.pending_tasks,
      subtitle: 'To Do & In Review',
      icon: TrendingUp,
      tone: 'amber',
    },
    {
      title: 'Overdue Tasks',
      value: dashboard.overdue_tasks,
      subtitle: 'Past due date',
      icon: AlertTriangle,
      tone: 'rose',
    },
  ];

  const weeklyData = productivity?.weekly_productivity || [];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Real-time overview of workspace projects, task completion, and team velocity."
        actions={
          <>
            <Link to="/kanban">
              <Button variant="outline" size="md">
                Open Kanban
              </Button>
            </Link>
            <Link to="/tasks">
              <Button variant="primary" size="md">
                <Plus className="h-4 w-4" />
                Manage Tasks
              </Button>
            </Link>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((item) => (
          <StatCard
            key={item.title}
            title={item.title}
            value={item.value}
            subtitle={item.subtitle}
            icon={item.icon}
            tone={item.tone}
          />
        ))}
      </div>

      {/* Charts Row */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly Productivity</CardTitle>
            <CardDescription>
              Tasks created vs. completed over the past 7 days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {weeklyData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="created" name="Created" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="completed" name="Completed" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No productivity metrics yet"
                description="Create and complete tasks to visualize weekly team velocity."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Project Progress</CardTitle>
            <CardDescription>Completion percentage across active projects</CardDescription>
          </CardHeader>
          <CardContent>
            {projectProgress.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={projectProgress.slice(0, 6)} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fontSize: 12 }}
                    />
                    <Tooltip formatter={(val) => [`${val}%`, 'Completion']} />
                    <Bar dataKey="progress_percentage" name="Progress" fill="#10b981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No projects yet"
                description="Create a project and assign tasks to track completion progress."
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Deadlines & Activity Row */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-brand-600" />
              Upcoming Deadlines
            </CardTitle>
            <CardDescription>Next open tasks sorted by due date</CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard.upcoming_deadlines.length === 0 ? (
              <EmptyState
                title="No upcoming deadlines"
                description="Open tasks with future due dates will appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {dashboard.upcoming_deadlines.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDetailTaskId(item.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3 text-left transition-colors hover:border-brand-200 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {item.project_name && (
                          <span className="text-xs text-slate-400">{item.project_name}</span>
                        )}
                        <Badge variant={PRIORITY_BADGE_MAP[item.priority] || 'neutral'}>
                          {item.priority}
                        </Badge>
                        <Badge variant={STATUS_BADGE_MAP[item.status] || 'neutral'}>
                          {item.status}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.assignee && <Avatar name={item.assignee.full_name} size="xs" />}
                      <span className="text-xs font-medium text-slate-500">
                        {formatDate(item.due_date)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-brand-600" />
              Recent Activity
            </CardTitle>
            <CardDescription>Latest task updates, status changes, and comments</CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard.recent_activities.length === 0 ? (
              <EmptyState
                title="No recent activity"
                description="Activity logs will populate automatically as your team collaborates."
              />
            ) : (
              <div className="space-y-2.5">
                {dashboard.recent_activities.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-start gap-2.5">
                      <Avatar name={log.user?.full_name || 'System'} size="xs" />
                      <div>
                        <p className="text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {log.user?.full_name || 'System'}
                          </span>{' '}
                          {log.details}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">{log.action}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatDate(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <TaskDetailModal
        taskId={detailTaskId}
        isOpen={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onStatusChange={handleStatusChange}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}

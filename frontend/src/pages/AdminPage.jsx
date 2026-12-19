import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
  ErrorBanner,
  PageLoader,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { analyticsService } from '../services/analyticsService';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import api from '../services/api';
import { cn } from '../utils/cn';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../utils/formatters';

const STATUS_COLORS = ['#94a3b8', '#0ea5e9', '#8b5cf6', '#10b981'];

export function AdminPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();

  const [overview, setOverview] = useState(null);
  const [productivity, setProductivity] = useState(null);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeTab, setActiveTab] = useState('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewData, prodData, userList, projList, taskList] = await Promise.all([
        analyticsService.getAdminOverview(),
        analyticsService.getProductivity(),
        taskService.listUsers(),
        projectService.list(),
        taskService.list({ sort_by: 'created_at', sort_order: 'desc' }),
      ]);
      setOverview(overviewData);
      setProductivity(prodData);
      setUsers(userList);
      setProjects(projList);
      setTasks(taskList);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load administrator data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.put(`/users/${userId}`, { role: newRole });
      toast.success('Role updated', `User role changed to ${newRole}.`);
      await loadAdminData();
    } catch (err) {
      toast.error('Update failed', err.response?.data?.detail || 'Could not update role.');
    }
  };

  const handleToggleActive = async (targetUser) => {
    if (targetUser.id === currentUser?.id) {
      toast.warning('Action blocked', 'You cannot deactivate your own active admin account.');
      return;
    }
    try {
      await api.put(`/users/${targetUser.id}`, { is_active: !targetUser.is_active });
      toast.success(
        targetUser.is_active ? 'User deactivated' : 'User activated',
        `${targetUser.full_name}'s account status updated.`
      );
      await loadAdminData();
    } catch (err) {
      toast.error('Update failed', err.response?.data?.detail || 'Could not update status.');
    }
  };

  const handleDeleteProject = async (proj) => {
    if (!window.confirm(`Delete project "${proj.name}" and all its tasks?`)) return;
    try {
      await projectService.remove(proj.id);
      toast.success('Project deleted', `"${proj.name}" removed.`);
      await loadAdminData();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.detail || 'Could not delete project.');
    }
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    try {
      await taskService.remove(task.id);
      toast.success('Task deleted', `"${task.title}" removed.`);
      await loadAdminData();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.detail || 'Could not delete task.');
    }
  };

  if (loading) return <PageLoader label="Loading admin console..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadAdminData} />;
  if (!overview) return null;

  return (
    <div>
      <PageHeader
        title="Admin Console"
        description="System-wide analytics, user role management, and project/task governance."
      />

      {/* Admin KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Users"
          value={overview.total_users}
          subtitle={`${overview.active_users} active`}
          icon={Users}
          tone="brand"
        />
        <StatCard title="Projects" value={overview.total_projects} icon={FolderKanban} tone="sky" />
        <StatCard title="Total Tasks" value={overview.total_tasks} icon={ListTodo} tone="slate" />
        <StatCard
          title="Completed"
          value={overview.completed_tasks}
          subtitle={`${overview.completion_percentage}%`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard title="Pending" value={overview.pending_tasks} icon={Clock} tone="amber" />
        <StatCard title="Overdue" value={overview.overdue_tasks} icon={AlertTriangle} tone="rose" />
      </div>

      {/* Analytics Charts */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Task Status Distribution</CardTitle>
            <CardDescription>System-wide breakdown across workflow stages</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={productivity?.status_distribution || []}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, count }) => `${name}: ${count}`}
                  >
                    {(productivity?.status_distribution || []).map((entry, idx) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tasks by Priority</CardTitle>
            <CardDescription>Workload distribution across priority tiers</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productivity?.priority_distribution || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Tasks" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Management Tabs */}
      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>System Governance</CardTitle>
            <CardDescription>Manage user roles, projects, and tasks across TaskFlow</CardDescription>
          </div>
          <div className="flex gap-1.5">
            {[
              { id: 'users', label: `Users (${users.length})` },
              { id: 'projects', label: `Projects (${projects.length})` },
              { id: 'tasks', label: `Tasks (${tasks.length})` },
            ].map((tab) => (
              <Button
                key={tab.id}
                variant={activeTab === tab.id ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          {activeTab === 'users' && (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.full_name} size="sm" />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {u.full_name}
                          </p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Project Manager">Project Manager</option>
                        <option value="Team Member">Team Member</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={u.is_active ? 'success' : 'danger'}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant={u.is_active ? 'outline' : 'secondary'}
                        size="sm"
                        onClick={() => handleToggleActive(u)}
                        className={cn(u.id === currentUser?.id && 'opacity-50')}
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'projects' && (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {p.name}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant="info">{p.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {p.manager?.full_name || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      {p.progress_percentage}% ({p.completed_tasks}/{p.total_tasks})
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteProject(p)}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'tasks' && (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {t.title}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {t.project?.name || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={STATUS_BADGE_MAP[t.status] || 'neutral'}>{t.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={PRIORITY_BADGE_MAP[t.priority] || 'neutral'}>
                        {t.priority}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteTask(t)}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}

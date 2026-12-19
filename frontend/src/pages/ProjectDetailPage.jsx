import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Edit3,
  Plus,
  Trash2,
  UserPlus,
  X,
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
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../utils/formatters';

export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [project, setProject] = useState(null);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await projectService.getById(id);
      setProject(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load project details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    Promise.all([taskService.listUsers(), taskService.listCategories()])
      .then(([u, c]) => {
        setUsers(u);
        setCategories(c);
      })
      .catch(() => {});
  }, []);

  if (loading) return <PageLoader label="Loading project..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadProject} />;
  if (!project) return null;

  const canManage =
    user?.role === 'Admin' ||
    project.manager_id === user?.id ||
    project.created_by === user?.id;

  const memberIds = new Set((project.members || []).map((m) => m.user_id));
  const availableUsersToAdd = users.filter((u) => !memberIds.has(u.id));

  const handleUpdateProject = async (payload) => {
    await projectService.update(project.id, payload);
    toast.success('Project updated', 'Changes saved.');
    await loadProject();
  };

  const handleDeleteProject = async () => {
    const ok = window.confirm(`Delete project "${project.name}"? All tasks inside will be deleted.`);
    if (!ok) return;
    try {
      await projectService.remove(project.id);
      toast.success('Project deleted', `"${project.name}" removed.`);
      navigate('/projects');
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.detail || 'Could not delete project.');
    }
  };

  const handleAddMember = async () => {
    if (!selectedMemberId) return;
    try {
      await projectService.addMember(project.id, {
        user_id: Number(selectedMemberId),
        member_role: 'Member',
      });
      setSelectedMemberId('');
      toast.success('Member added', 'User added to project team.');
      await loadProject();
    } catch (err) {
      toast.error('Failed to add member', err.response?.data?.detail || 'Error adding member.');
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      await projectService.removeMember(project.id, userId);
      toast.success('Member removed', 'User removed from project.');
      await loadProject();
    } catch (err) {
      toast.error('Failed to remove member', err.response?.data?.detail || 'Error removing member.');
    }
  };

  const handleSaveTask = async (payload) => {
    if (editingTask) {
      await taskService.update(editingTask.id, payload);
      toast.success('Task updated', 'Task saved.');
    } else {
      await taskService.create({ ...payload, project_id: project.id });
      toast.success('Task created', 'Task added to project.');
    }
    setEditingTask(null);
    await loadProject();
  };

  const handleStatusChange = async (taskId, newStatus) => {
    await taskService.updateStatus(taskId, newStatus);
    toast.success('Status updated', `Moved task to "${newStatus}".`);
    await loadProject();
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    await taskService.remove(task.id);
    if (detailTaskId === task.id) setDetailTaskId(null);
    toast.success('Task deleted', 'Task removed.');
    await loadProject();
  };

  return (
    <div>
      <div className="mb-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Link>
      </div>

      <PageHeader
        title={project.name}
        description={project.description || 'No description provided.'}
        actions={
          <>
            <Button
              variant="primary"
              onClick={() => {
                setEditingTask(null);
                setIsTaskModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Task
            </Button>
            {canManage && (
              <>
                <Button variant="outline" onClick={() => setIsProjectModalOpen(true)}>
                  <Edit3 className="h-4 w-4" />
                  Edit Project
                </Button>
                <Button variant="danger" onClick={handleDeleteProject}>
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Summary & Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Project Overview</CardTitle>
            <Badge variant="info">{project.status}</Badge>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Task Completion ({project.completed_tasks} of {project.total_tasks} completed)
                </span>
                <span className="font-bold text-brand-600 dark:text-brand-400">
                  {project.progress_percentage}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all duration-300"
                  style={{ width: `${project.progress_percentage}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <p className="text-xs text-slate-400">Manager</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {project.manager?.full_name || 'Unassigned'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <p className="text-xs text-slate-400">Start Date</p>
                <p className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {formatDate(project.start_date)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <p className="text-xs text-slate-400">Deadline</p>
                <p className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {formatDate(project.deadline)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Members */}
        <Card>
          <CardHeader>
            <CardTitle>Team Members ({project.members?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage && availableUsersToAdd.length > 0 && (
              <div className="flex gap-2">
                <Select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                >
                  <option value="">Select user to add...</option>
                  {availableUsersToAdd.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </Select>
                <Button variant="outline" onClick={handleAddMember} disabled={!selectedMemberId}>
                  <UserPlus className="h-4 w-4" />
                </Button>
              </div>
            )}

            <div className="max-h-56 space-y-2 overflow-y-auto">
              {(project.members || []).map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar name={member.user?.full_name} size="sm" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {member.user?.full_name}
                      </p>
                      <p className="text-[11px] text-slate-400">{member.member_role}</p>
                    </div>
                  </div>
                  {canManage && member.user_id !== project.manager_id && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.user_id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      title="Remove member"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Project Tasks */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Project Tasks ({project.tasks?.length || 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {!project.tasks || project.tasks.length === 0 ? (
            <EmptyState
              title="No tasks in this project yet"
              description="Add tasks to track milestones and progress."
              action={
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingTask(null);
                    setIsTaskModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add First Task
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {project.tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => setDetailTaskId(task.id)}
                      className="text-left text-sm font-semibold text-slate-900 hover:text-brand-600 dark:text-slate-100 dark:hover:text-brand-400"
                    >
                      {task.title}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <Badge variant={STATUS_BADGE_MAP[task.status] || 'neutral'}>
                        {task.status}
                      </Badge>
                      <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
                        {task.priority}
                      </Badge>
                      <span>Due: {formatDate(task.due_date)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {task.assignee && <Avatar name={task.assignee.full_name} size="xs" />}
                    <Button variant="outline" size="sm" onClick={() => setDetailTaskId(task.id)}>
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Project Activity Feed */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent Project Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {!project.activity_logs || project.activity_logs.length === 0 ? (
            <p className="text-xs text-slate-400">No activity recorded for this project yet.</p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {project.activity_logs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-2 text-xs dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {log.user?.full_name || 'System'}
                    </span>{' '}
                    <span className="text-slate-600 dark:text-slate-400">{log.details}</span>
                  </div>
                  <span className="shrink-0 text-slate-400">{formatDate(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ProjectFormModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        onSubmit={handleUpdateProject}
        initialProject={project}
        users={users}
      />

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleSaveTask}
        initialTask={editingTask}
        users={users}
        categories={categories}
        defaultProjectId={project.id}
      />

      <TaskDetailModal
        taskId={detailTaskId}
        isOpen={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onStatusChange={handleStatusChange}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setIsTaskModalOpen(true);
        }}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}

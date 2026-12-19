import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Edit3,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  Users,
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
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { formatDate } from '../utils/formatters';

const PROJECT_STATUS_BADGE = {
  Planning: 'neutral',
  Active: 'info',
  'On Hold': 'warning',
  Completed: 'success',
  Archived: 'neutral',
};

export function ProjectsPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);

  const canCreateProject = user?.role === 'Admin' || user?.role === 'Project Manager';

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await projectService.list({
        search: search.trim(),
        status: statusFilter,
      });
      setProjects(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProjects();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  useEffect(() => {
    taskService
      .listUsers()
      .then(setUsers)
      .catch(() => {});
  }, []);

  const handleSaveProject = async (payload) => {
    if (editingProject) {
      await projectService.update(editingProject.id, payload);
      toast.success('Project updated', 'Project details saved to PostgreSQL.');
    } else {
      await projectService.create(payload);
      toast.success('Project created', 'New project added to workspace.');
    }
    setEditingProject(null);
    await loadProjects();
  };

  const handleDeleteProject = async (project) => {
    const ok = window.confirm(
      `Delete project "${project.name}" and all of its tasks? This action cannot be undone.`
    );
    if (!ok) return;

    try {
      await projectService.remove(project.id);
      toast.success('Project deleted', `"${project.name}" has been removed.`);
      await loadProjects();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.detail || 'Could not delete project.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Organize initiatives, assign managers, manage team membership, and track progress."
        actions={
          canCreateProject && (
            <Button
              variant="primary"
              onClick={() => {
                setEditingProject(null);
                setIsModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          )
        }
      />

      <Card className="mb-6">
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                icon={Search}
                placeholder="Search projects by name or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Archived">Archived</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadProjects} />
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading projects..." />
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={FolderKanban}
              title="No projects found"
              description={
                canCreateProject
                  ? 'Create a project to organize tasks, assign team members, and track completion.'
                  : 'You have not been added to any projects yet.'
              }
              action={
                canCreateProject && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingProject(null);
                      setIsModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Create Project
                  </Button>
                )
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const canManage =
              user?.role === 'Admin' ||
              project.manager_id === user?.id ||
              project.created_by === user?.id;

            return (
              <Card key={project.id} hoverable className="flex flex-col">
                <CardContent className="flex flex-1 flex-col pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant={PROJECT_STATUS_BADGE[project.status] || 'neutral'}>
                      {project.status}
                    </Badge>
                    {canManage && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingProject(project);
                            setIsModalOpen(true);
                          }}
                          title="Edit project"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteProject(project)}
                          title="Delete project"
                          className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <Link
                    to={`/projects/${project.id}`}
                    className="mt-3 text-lg font-semibold text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                  >
                    {project.name}
                  </Link>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-500 dark:text-slate-400">
                    {project.description || 'No project description provided.'}
                  </p>

                  {/* Progress bar */}
                  <div className="mt-5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        Progress ({project.completed_tasks}/{project.total_tasks} tasks)
                      </span>
                      <span className="font-semibold text-brand-600 dark:text-brand-400">
                        {project.progress_percentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-brand-600 transition-all duration-300"
                        style={{ width: `${project.progress_percentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Footer metadata */}
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      {project.manager && (
                        <Avatar name={project.manager.full_name} size="xs" />
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {project.members?.length || 0}
                      </span>
                      {project.deadline && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDate(project.deadline)}
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-500"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ProjectFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleSaveProject}
        initialProject={editingProject}
        users={users}
      />
    </div>
  );
}

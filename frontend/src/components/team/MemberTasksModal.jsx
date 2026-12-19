import React, { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { Avatar, Badge, Button, Modal, PageLoader, Select } from '../ui';
import { projectService } from '../../services/projectService';
import { teamService } from '../../services/teamService';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../../utils/formatters';

export function MemberTasksModal({
  member,
  isOpen,
  onClose,
  projects = [],
  canManageMembership = false,
  onMembershipChanged,
  toast,
}) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  useEffect(() => {
    if (!isOpen || !member?.id) return;
    let active = true;
    setLoading(true);
    teamService
      .getMemberTasks(member.id)
      .then((data) => {
        if (active) setTasks(data);
      })
      .catch(() => {
        if (active) setTasks([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, member]);

  if (!member) return null;

  const currentProjectIds = new Set((member.projects || []).map((p) => p.id));
  const availableProjects = projects.filter((p) => !currentProjectIds.has(p.id));

  const handleAddToProject = async () => {
    if (!selectedProjectId) return;
    try {
      await projectService.addMember(Number(selectedProjectId), {
        user_id: member.id,
        member_role: 'Member',
      });
      setSelectedProjectId('');
      toast?.success('Membership updated', `${member.full_name} added to project.`);
      await onMembershipChanged?.();
    } catch (err) {
      toast?.error('Action failed', err.response?.data?.detail || 'Could not add to project.');
    }
  };

  const handleRemoveFromProject = async (projectId) => {
    try {
      await projectService.removeMember(projectId, member.id);
      toast?.success('Membership updated', `${member.full_name} removed from project.`);
      await onMembershipChanged?.();
    } catch (err) {
      toast?.error('Action failed', err.response?.data?.detail || 'Could not remove from project.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${member.full_name} — Assignments & Projects`}
      description={member.email}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <Avatar name={member.full_name} src={member.avatar_url} size="md" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {member.full_name}
              </p>
              <p className="text-xs text-slate-500">{member.role}</p>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold text-brand-600 dark:text-brand-400">
              {member.completion_rate}% completion rate
            </p>
            <p className="text-slate-500">
              {member.completed_tasks}/{member.assigned_tasks} tasks completed
            </p>
          </div>
        </div>

        {/* Project memberships */}
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Project Memberships
          </h4>
          {canManageMembership && availableProjects.length > 0 && (
            <div className="mb-3 flex gap-2">
              <Select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                <option value="">Add to project...</option>
                {availableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Button variant="outline" onClick={handleAddToProject} disabled={!selectedProjectId}>
                <FolderPlus className="h-4 w-4" />
                Add
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {member.projects && member.projects.length > 0 ? (
              member.projects.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {p.name}
                  {canManageMembership && (
                    <button
                      type="button"
                      onClick={() => handleRemoveFromProject(p.id)}
                      className="text-slate-400 hover:text-rose-600"
                      title="Remove from project"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))
            ) : (
              <p className="text-xs text-slate-400">No project memberships yet.</p>
            )}
          </div>
        </div>

        {/* Assigned Tasks */}
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Assigned Tasks ({tasks.length})
          </h4>
          {loading ? (
            <PageLoader label="Loading assignments..." />
          ) : tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
              No tasks currently assigned to {member.full_name}.
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {task.project?.name || 'Workspace'} • Due {formatDate(task.due_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
                      {task.priority}
                    </Badge>
                    <Badge variant={STATUS_BADGE_MAP[task.status] || 'neutral'}>
                      {task.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

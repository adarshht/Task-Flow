import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Plus, Search, UserPlus, Users } from 'lucide-react';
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
import { InviteMemberModal } from '../components/team/InviteMemberModal';
import { MemberTasksModal } from '../components/team/MemberTasksModal';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { teamService } from '../services/teamService';

const ROLE_BADGE_MAP = {
  Admin: 'purple',
  'Project Manager': 'brand',
  'Team Member': 'neutral',
};

export function TeamPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [assignTargetId, setAssignTargetId] = useState('');
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  const canInvite = user?.role === 'Admin' || user?.role === 'Project Manager';

  const loadTeamData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [memberList, projectList, catList] = await Promise.all([
        teamService.listMembers(),
        projectService.list(),
        taskService.listCategories(),
      ]);
      setMembers(memberList);
      setProjects(projectList);
      setCategories(catList);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load team members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const matchesRole = roleFilter === 'ALL' || m.role === roleFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [members, search, roleFilter]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const handleInvite = async (payload) => {
    await teamService.inviteMember(payload);
    toast.success('Member invited', `${payload.full_name} has been added to TaskFlow.`);
    await loadTeamData();
  };

  const handleCreateAssignedTask = async (payload) => {
    await taskService.create(payload);
    toast.success('Task assigned', 'Task saved and team member notified.');
    await loadTeamData();
  };

  return (
    <div>
      <PageHeader
        title="Team Management"
        description="View team members, manage project memberships, assign tasks, and track productivity."
        actions={
          canInvite && (
            <Button variant="primary" onClick={() => setIsInviteOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Invite Member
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
                placeholder="Search team members by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="ALL">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Project Manager">Project Manager</option>
              <option value="Team Member">Team Member</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadTeamData} />
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading team directory..." />
      ) : filteredMembers.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Users}
              title="No team members match your filter"
              description="Try clearing your search or invite new members to your workspace."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredMembers.map((member) => (
            <Card key={member.id} hoverable className="flex flex-col">
              <CardContent className="flex flex-1 flex-col pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={member.full_name} src={member.avatar_url} size="md" />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                        {member.full_name}
                      </h3>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {member.email}
                      </p>
                    </div>
                  </div>
                  <Badge variant={ROLE_BADGE_MAP[member.role] || 'neutral'}>
                    {member.role}
                  </Badge>
                </div>

                {/* Productivity stats */}
                <div className="mt-5 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800/50">
                  <div>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {member.assigned_tasks}
                    </p>
                    <p className="text-[10px] text-slate-500">Assigned</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {member.completed_tasks}
                    </p>
                    <p className="text-[10px] text-slate-500">Done</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-sky-600 dark:text-sky-400">
                      {member.in_progress_tasks}
                    </p>
                    <p className="text-[10px] text-slate-500">Active</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-rose-600 dark:text-rose-400">
                      {member.overdue_tasks}
                    </p>
                    <p className="text-[10px] text-slate-500">Overdue</p>
                  </div>
                </div>

                {/* Completion bar */}
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Productivity</span>
                    <span className="font-semibold text-brand-600 dark:text-brand-400">
                      {member.completion_rate}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all duration-300"
                      style={{ width: `${member.completion_rate}%` }}
                    />
                  </div>
                </div>

                {/* Project pills */}
                <div className="mt-4 flex flex-1 flex-wrap content-start gap-1.5">
                  {member.projects && member.projects.length > 0 ? (
                    member.projects.slice(0, 3).map((proj) => (
                      <span
                        key={proj.id}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {proj.name}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400">No projects assigned</span>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setSelectedMemberId(member.id)}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Assignments
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setAssignTargetId(String(member.id));
                      setIsTaskModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Assign Task
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onSubmit={handleInvite}
        projects={projects}
        isAdmin={user?.role === 'Admin'}
      />

      <MemberTasksModal
        member={selectedMember}
        isOpen={Boolean(selectedMember)}
        onClose={() => setSelectedMemberId(null)}
        projects={projects}
        canManageMembership={canInvite}
        onMembershipChanged={loadTeamData}
        toast={toast}
      />

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSubmit={handleCreateAssignedTask}
        users={members}
        categories={categories}
        projects={projects}
        defaultAssigneeId={assignTargetId}
      />
    </div>
  );
}

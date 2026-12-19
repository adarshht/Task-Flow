import React, { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '../ui';

const INITIAL_FORM = {
  name: '',
  description: '',
  status: 'Active',
  start_date: '',
  deadline: '',
  manager_id: '',
  member_ids: [],
};

export function ProjectFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialProject = null,
  users = [],
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isEditing = Boolean(initialProject?.id);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialProject) {
      setForm({
        name: initialProject.name || '',
        description: initialProject.description || '',
        status: initialProject.status || 'Active',
        start_date: initialProject.start_date || '',
        deadline: initialProject.deadline || '',
        manager_id: initialProject.manager_id ? String(initialProject.manager_id) : '',
        member_ids: (initialProject.members || []).map((m) => m.user_id),
      });
    } else {
      setForm(INITIAL_FORM);
    }
  }, [isOpen, initialProject]);

  const toggleMember = (userId) => {
    setForm((prev) => {
      const exists = prev.member_ids.includes(userId);
      return {
        ...prev,
        member_ids: exists
          ? prev.member_ids.filter((id) => id !== userId)
          : [...prev.member_ids, userId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.start_date && form.deadline && form.deadline < form.start_date) {
      setError('Deadline cannot be earlier than start date.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      status: form.status,
      start_date: form.start_date || null,
      deadline: form.deadline || null,
      manager_id: form.manager_id ? Number(form.manager_id) : null,
      member_ids: form.member_ids,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Project' : 'Create New Project'}
      description="Configure timeline, project manager, and team membership."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <Input
          label="Project Name"
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          placeholder="e.g., Q1 Platform Modernization"
          minLength={2}
          required
        />

        <Textarea
          label="Description"
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Outline project scope, milestones, and deliverables..."
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
          >
            <option value="Planning">Planning</option>
            <option value="Active">Active</option>
            <option value="On Hold">On Hold</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </Select>

          <Select
            label="Project Manager"
            value={form.manager_id}
            onChange={(e) => setForm((p) => ({ ...p, manager_id: e.target.value }))}
          >
            <option value="">Assign automatically (Me)</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.role})
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Start Date"
            type="date"
            value={form.start_date}
            onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
          />
          <Input
            label="Deadline"
            type="date"
            value={form.deadline}
            onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))}
          />
        </div>

        {users.length > 0 && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Team Members
            </label>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
              {users.map((u) => (
                <label
                  key={u.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.member_ids.includes(u.id)}
                      onChange={() => toggleMember(u.id)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span className="text-slate-800 dark:text-slate-200">{u.full_name}</span>
                  </span>
                  <span className="text-xs text-slate-400">{u.role}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {isEditing ? 'Update Project' : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

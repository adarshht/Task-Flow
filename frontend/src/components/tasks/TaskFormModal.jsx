import React, { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '../ui';

const INITIAL_FORM = {
  title: '',
  description: '',
  priority: 'Medium',
  status: 'To Do',
  assignee_id: '',
  category_id: '',
  project_id: '',
  labels: '',
  start_date: '',
  due_date: '',
};

export function TaskFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialTask = null,
  users = [],
  categories = [],
  projects = [],
  defaultProjectId = '',
  defaultStatus = 'To Do',
  defaultAssigneeId = '',
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isEditing = Boolean(initialTask?.id);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialTask) {
      setForm({
        title: initialTask.title || '',
        description: initialTask.description || '',
        priority: initialTask.priority || 'Medium',
        status: initialTask.status || 'To Do',
        assignee_id: initialTask.assignee_id ? String(initialTask.assignee_id) : '',
        category_id: initialTask.category_id ? String(initialTask.category_id) : '',
        project_id: initialTask.project_id ? String(initialTask.project_id) : '',
        labels: initialTask.labels || '',
        start_date: initialTask.start_date || '',
        due_date: initialTask.due_date || '',
      });
    } else {
      setForm({
        ...INITIAL_FORM,
        status: defaultStatus || 'To Do',
        project_id: defaultProjectId ? String(defaultProjectId) : '',
        assignee_id: defaultAssigneeId ? String(defaultAssigneeId) : '',
      });
    }
  }, [isOpen, initialTask, defaultProjectId, defaultStatus, defaultAssigneeId]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.start_date && form.due_date && form.due_date < form.start_date) {
      setError('Due date cannot be earlier than start date.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      status: form.status,
      labels: form.labels.trim() || null,
      start_date: form.start_date || null,
      due_date: form.due_date || null,
      assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
      category_id: form.category_id ? Number(form.category_id) : null,
    };

    if (form.project_id) {
      payload.project_id = Number(form.project_id);
    }

    setSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Task' : 'Create New Task'}
      description={
        isEditing
          ? 'Update task details, ownership, priority, or deadlines.'
          : 'Fill in task metadata and assign it to a team member.'
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <Input
          label="Task Title"
          value={form.title}
          onChange={handleChange('title')}
          placeholder="e.g., Implement PostgreSQL task filters"
          minLength={2}
          required
        />

        <Textarea
          label="Description"
          rows={2}
          value={form.description}
          onChange={handleChange('description')}
          placeholder="Add acceptance criteria, context, or checklist notes..."
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Priority" value={form.priority} onChange={handleChange('priority')}>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </Select>

          <Select label="Status" value={form.status} onChange={handleChange('status')}>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="In Review">In Review</option>
            <option value="Completed">Completed</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Assignee" value={form.assignee_id} onChange={handleChange('assignee_id')}>
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.role})
              </option>
            ))}
          </Select>

          <Select label="Category" value={form.category_id} onChange={handleChange('category_id')}>
            <option value="">None</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
        </div>

        <div className={projects.length > 0 ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : ''}>
          {projects.length > 0 && (
            <Select label="Project" value={form.project_id} onChange={handleChange('project_id')}>
              <option value="">General Workspace (Default)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}

          <Input
            label="Labels (comma-separated)"
            value={form.labels}
            onChange={handleChange('labels')}
            placeholder="backend, api, urgent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Start Date"
            type="date"
            value={form.start_date}
            onChange={handleChange('start_date')}
          />
          <Input
            label="Due Date"
            type="date"
            value={form.due_date}
            onChange={handleChange('due_date')}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {isEditing ? 'Update Task' : 'Create Task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

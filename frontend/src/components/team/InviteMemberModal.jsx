import React, { useEffect, useState } from 'react';
import { Lock, Mail, User } from 'lucide-react';
import { Button, Input, Modal, Select } from '../ui';

export function InviteMemberModal({
  isOpen,
  onClose,
  onSubmit,
  projects = [],
  isAdmin = false,
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Team Member');
  const [projectId, setProjectId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('Team Member');
    setProjectId('');
    setError('');
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        project_id: projectId ? Number(projectId) : null,
      });
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to invite team member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Invite Team Member"
      description="Create an account and optionally assign them to a project."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <Input
          label="Full Name"
          icon={User}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Jordan Lee"
          minLength={2}
          required
        />
        <Input
          label="Email Address"
          type="email"
          icon={Mail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="jordan@company.com"
          required
        />
        <Input
          label="Initial Password"
          type="password"
          icon={Lock}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 8 characters"
          minLength={8}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="Team Member">Team Member</option>
            <option value="Project Manager">Project Manager</option>
            {isAdmin && <option value="Admin">Admin</option>}
          </Select>

          <Select
            label="Initial Project (Optional)"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">None</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Send Invite
          </Button>
        </div>
      </form>
    </Modal>
  );
}

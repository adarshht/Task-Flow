import React, { useEffect, useState } from 'react';
import { Lock, Shield, User } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/formatters';

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setAvatarUrl(user.avatar_url || '');
    }
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        avatar_url: avatarUrl.trim() || null,
      };
      if (newPassword.trim()) {
        payload.password = newPassword;
      }

      await updateProfile(payload);
      setNewPassword('');
      toast.success('Profile updated', 'Your account details have been saved.');
    } catch (err) {
      toast.error('Update failed', err.response?.data?.detail || 'Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Profile Settings"
        description="Manage your account details, display name, and security credentials."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col items-center pt-8 text-center">
            <Avatar name={user?.full_name || 'User'} src={user?.avatar_url} size="lg" />
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              {user?.full_name}
            </h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
            <div className="mt-3">
              <Badge variant="brand">
                <Shield className="h-3 w-3" />
                {user?.role}
              </Badge>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Member since {formatDate(user?.created_at)}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            {/*<CardDescription>Changes are saved directly to PostgreSQL.</CardDescription>*/}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <Input
                label="Full Name"
                icon={User}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                minLength={2}
                required
              />
              <Input
                label="Email Address"
                type="email"
                value={user?.email || ''}
                disabled
              />
              <Input
                label="Avatar URL (optional)"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
              />
              <Input
                label="New Password (leave blank to keep current)"
                type="password"
                icon={Lock}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                placeholder="Minimum 8 characters"
              />
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" loading={saving}>
                  Save Changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

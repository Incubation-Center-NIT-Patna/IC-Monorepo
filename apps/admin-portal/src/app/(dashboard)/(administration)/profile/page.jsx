'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ROLE_LABELS, ROLE_COLORS, ROLES } from '@/constants/rbac';
import Toast from '@/components/Common/Toast';
import ProfileImageUploadModal from '@/components/Common/ProfileImageUploadModal';
import PageHeader from '@/components/common/PageHeader';
import { Button, Input, Textarea, Badge, Card } from '@/components/ui';
import {
  User,
  Edit2,
  Link2,
  Globe,
  Shield,
  Save,
  X,
  LogOut,
  CheckCircle2,
  Instagram,
  Camera,
} from '@/components/icons';

const IGNORED_PROFILE_RESOURCES = new Set([
  'cms_team',
  'documents',
  'team',
  'teams',
  'user',
  'users',
  'role',
  'roles',
  'settings',
  'activity_log',
  'cms',
]);

const RESOURCE_LABELS = {
  cms_gallery: 'Gallery',
  cms_notices: 'Notices',
  cms_incubations: 'Incubation',
  cms_events: 'Events',
  cms_talks: 'Entrepreneurship Talks',
  cms_faqs: 'FAQs',
  cms_queries: 'Inquiries',
  induction: 'Induction',
  induction_application: 'Induction',
  induction_evaluation: 'Induction',
  induction_interview: 'Induction',
  induction_settings: 'Induction',
  induction_account: 'Induction',
  analytics: 'Activity Logs',
};

export default function MyProfilePage() {
  const router = useRouter();
  const { currentUser, permissions, isSuperAdmin, updateProfile, logout } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const [formData, setFormData] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    post: currentUser?.post || '',
    department: currentUser?.department || '',
    avatar: currentUser?.avatar || '',
    bio:
      currentUser?.bio ||
      'Dedicated innovator and incubation team member contributing to technological entrepreneurship and ecosystem growth at NIT Patna.',
    linkedin: currentUser?.linkedin || 'https://linkedin.com/in/',
    github: currentUser?.github || 'https://github.com/',
    instagram: currentUser?.instagram || 'https://instagram.com/',
  });

  const roleStyle = ROLE_COLORS[currentUser?.role] || ROLE_COLORS.member;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const handleStartEdit = () => {
    setFormData({
      name: currentUser?.name || '',
      email: currentUser?.email || '',
      post: currentUser?.post || '',
      department: currentUser?.department || '',
      avatar: currentUser?.avatar || '',
      bio:
        currentUser?.bio ||
        'Dedicated innovator and incubation team member contributing to technological entrepreneurship and ecosystem growth at NIT Patna.',
      linkedin: currentUser?.linkedin || 'https://linkedin.com/in/',
      github: currentUser?.github || 'https://github.com/',
      instagram: currentUser?.instagram || 'https://instagram.com/',
    });
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      setToast({ message: 'Name and email are required.', type: 'error' });
      return;
    }

    try {
      await updateProfile(formData);
      setIsEditing(false);
      setToast({ message: 'Profile updated in PostgreSQL successfully!', type: 'success' });
    } catch (err) {
      setToast({ message: err.message || 'Failed to update profile.', type: 'error' });
    }
  };

  const handleAvatarSave = async (newAvatarUrl) => {
    try {
      await updateProfile({ ...currentUser, avatar: newAvatarUrl });
      setFormData((prev) => ({ ...prev, avatar: newAvatarUrl }));
      setToast({ message: 'Profile photo updated in PostgreSQL successfully!', type: 'success' });
    } catch (err) {
      setToast({ message: err.message || 'Failed to update photo.', type: 'error' });
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <Toast toast={toast} onClose={() => setToast(null)} duration={2000} />

      {/* Page Header */}
      <PageHeader
        icon={User}
        title="Profile"
        description="Manage your account details, profile image, and role permissions."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStartEdit}
              aria-label="Edit Profile"
              className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#1E40AF] dark:bg-blue-600 text-white hover:bg-[#1E3A8A] dark:hover:bg-blue-500 shadow-xs transition-colors cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              <span className="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20">
                Edit Profile
              </span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#0B0D13] text-rose-600 dark:text-red-400 hover:bg-rose-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20">
                Sign Out
              </span>
            </button>
          </div>
        }
      />

      {/* Profile Identity Card */}
      <Card padding="p-5">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div
            onClick={() => setIsAvatarModalOpen(true)}
            className="relative group w-16 h-16 rounded-full overflow-hidden border-2 border-[#1E40AF]/20 dark:border-blue-500/30 hover:border-[#1E40AF] dark:hover:border-blue-400 shrink-0 cursor-pointer shadow-xs select-none"
            title="Click to change profile picture"
          >
            {currentUser?.avatar ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            ) : (
              <span className="w-full h-full rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xl">
                {currentUser?.name?.[0] || 'U'}
              </span>
            )}
            <div className="absolute inset-0 bg-slate-900/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-semibold gap-0.5 rounded-full">
              <Camera className="w-4 h-4 text-white" />
              <span>Change</span>
            </div>
          </div>

          <div className="flex-1 text-center sm:text-left space-y-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{currentUser?.name}</h2>
              <Badge variant="blue" showDot>
                {ROLE_LABELS[currentUser?.role] || currentUser?.role || 'Member'}
              </Badge>
            </div>

            <p className="text-xs text-[#1E40AF] dark:text-blue-400 font-semibold">
              {(currentUser?.post && currentUser.post.toLowerCase() !== 'super admin'
                ? currentUser.post
                : null) ||
                currentUser?.teams?.map((t) => t.position).find(Boolean) ||
                'Member'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {currentUser?.department || 'Department not specified'}
            </p>

            {Array.isArray(currentUser?.teams) && currentUser.teams.length > 0 && (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1.5">
                {currentUser.teams.map((team) => (
                  <Badge key={team.id} variant="purple" size="xs">
                    {team.name === 'Executive & Global Leadership' ? 'Executive' : team.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Personal Details */}
        <Card padding="p-4 sm:p-5">
          <Card.Title>Personal Details</Card.Title>
          <div className="space-y-2.5 text-xs mt-3">
            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Full Name</span>
              <span className="font-semibold text-slate-900 dark:text-white">{currentUser?.name}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Email Address</span>
              <span className="font-semibold text-slate-900 dark:text-white">{currentUser?.email}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Designation</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {(currentUser?.post && currentUser.post.toLowerCase() !== 'super admin'
                  ? currentUser.post
                  : null) ||
                  currentUser?.teams?.map((t) => t.position).find(Boolean) ||
                  'Member'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Department</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {currentUser?.department || 'Not specified'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Team</span>
              <span className="font-semibold text-slate-900 dark:text-white text-right truncate">
                {Array.isArray(currentUser?.teams) && currentUser.teams.length > 0
                  ? currentUser.teams
                      .map((t) => (t.name === 'Executive & Global Leadership' ? 'Executive' : t.name))
                      .join(', ')
                  : 'Not assigned'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-500 dark:text-slate-400">Account Status</span>
              <Badge variant="emerald" icon={CheckCircle2}>Active</Badge>
            </div>
          </div>
        </Card>

        {/* Connected Links */}
        <Card padding="p-4 sm:p-5">
          <Card.Title>Connected Links</Card.Title>
          <div className="space-y-2.5 text-xs mt-3">
            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>LinkedIn</span>
              </span>
              {currentUser?.linkedin ? (
                <a href={currentUser.linkedin} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline truncate max-w-[180px]">
                  {currentUser.linkedin.replace('https://', '')}
                </a>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Not connected</span>
              )}
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>GitHub / Portfolio</span>
              </span>
              {currentUser?.github ? (
                <a href={currentUser.github} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline truncate max-w-[180px]">
                  {currentUser.github.replace('https://', '')}
                </a>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Not connected</span>
              )}
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                <span>Instagram</span>
              </span>
              {currentUser?.instagram ? (
                <a href={currentUser.instagram} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline truncate max-w-[180px]">
                  {currentUser.instagram.replace('https://', '')}
                </a>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Not connected</span>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Bio Statement */}
      <Card padding="p-4 sm:p-5">
        <Card.Title>About & Bio Statement</Card.Title>
        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed bg-[#F8FAFC] dark:bg-slate-900/70 p-3 rounded-md border border-slate-200 dark:border-slate-800 mt-2">
          {currentUser?.bio || 'Dedicated innovator and incubation team member contributing to technological entrepreneurship and ecosystem growth at NIT Patna.'}
        </p>
      </Card>

      {/* Role & Resource Access */}
      <Card padding="p-4" bg="bg-blue-50/50 dark:bg-blue-500/10" border="border-blue-200 dark:border-blue-500/30">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E40AF] dark:text-blue-400 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
            <span>My Resource Access</span>
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white">{ROLE_LABELS[currentUser?.role] || currentUser?.role || 'Member'}</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-2.5">
          {isSuperAdmin || currentUser?.role === ROLES.SUPER_ADMIN
            ? 'You have full administrative access to all resources across the portal.'
            : 'Resources you currently have access to:'}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {isSuperAdmin || currentUser?.role === ROLES.SUPER_ADMIN ? (
            <Badge variant="emerald" size="xs">All Resources (Full Access)</Badge>
          ) : (() => {
            const uniqueResources = Array.from(
              new Set(
                (permissions || [])
                  .map((p) => (typeof p === 'string' ? p.split(':')[0] : p?.resource || p?.key?.split(':')[0]))
                  .filter((res) => Boolean(res) && !IGNORED_PROFILE_RESOURCES.has(res))
                  .map((res) => RESOURCE_LABELS[res] || res.replace(/^cms_/, '').replace(/_/g, ' '))
              )
            );
            if (uniqueResources.length === 0) {
              return <span className="text-xs text-slate-400 dark:text-slate-500 italic">No extra resources assigned yet.</span>;
            }
            return uniqueResources.map((label) => (
              <Badge key={label} variant="blue" size="xs">
                {label}
              </Badge>
            ));
          })()}
        </div>
      </Card>

      {/* Modal Profile Avatar Crop */}
      <ProfileImageUploadModal
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        onSave={handleAvatarSave}
        initialImage={currentUser?.avatar || ''}
        title="Update Profile Picture"
      />

      {/* Edit Details Modal */}
      {isEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/80 animate-in fade-in">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-[#28354E] p-6 sm:p-7 shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] space-y-5 animate-in zoom-in-95">
            <Card.Header>
              <Card.Title icon={Edit2}>Edit Profile Details</Card.Title>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#121622] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Card.Header>

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="Full Name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                <Input label="Email" type="email" readOnly disabled value={formData.email} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Designation"
                  readOnly
                  disabled
                  value={
                    (formData.post && formData.post.toLowerCase() !== 'super admin'
                      ? formData.post
                      : null) ||
                    currentUser?.teams?.map((t) => t.position).find(Boolean) ||
                    'Member'
                  }
                />
                <div>
                  <Input
                    label="Department"
                    list="department-options"
                    placeholder="e.g. CSE, ECE, EE"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  />
                  <datalist id="department-options">
                    <option value="CSE" />
                    <option value="ECE" />
                    <option value="EE" />
                    <option value="ME" />
                    <option value="CE" />
                    <option value="CHE" />
                    <option value="ARCH" />
                    <option value="MME" />
                  </datalist>
                </div>
                <Input
                  label="Team"
                  readOnly
                  disabled
                  value={
                    Array.isArray(currentUser?.teams) && currentUser.teams.length > 0
                      ? currentUser.teams
                          .map((t) => (t.name === 'Executive & Global Leadership' ? 'Executive' : t.name))
                          .join(', ')
                      : 'Not assigned'
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input label="LinkedIn URL" type="url" value={formData.linkedin} onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." />
                <Input label="GitHub URL" type="url" value={formData.github} onChange={(e) => setFormData({ ...formData, github: e.target.value })} placeholder="https://github.com/..." />
                <Input label="Instagram URL" type="url" value={formData.instagram} onChange={(e) => setFormData({ ...formData, instagram: e.target.value })} placeholder="https://instagram.com/..." />
              </div>

              <Textarea label="Bio" rows={3} value={formData.bio} onChange={(e) => setFormData({ ...formData, bio: e.target.value })} placeholder="Write a short bio..." />

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-[#1B202C]">
                <Button variant="outline" onClick={() => setIsEditing(false)}>Cancel</Button>
                <Button type="submit" variant="primary" icon={Save}>Save Changes</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

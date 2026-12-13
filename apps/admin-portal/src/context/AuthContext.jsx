'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/api';
import { getApiBaseUrl } from '@/lib/env';
import { PERMISSIONS, ROLES } from '@/constants/rbac';
import { getPositionRank } from '@repo/rbac';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isTeamAdmin, setIsTeamAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  // Validate session against the centralized backend API
  const checkSession = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await apiClient.get('/users/me');
      if (res && res.user) {
        const primaryRole = res.isSuperAdmin
          ? 'Super Admin'
          : res.roles?.[0]?.name || res.user.role || 'Member';
        const userTeams = res.teams || res.user.teams || [];
        const teamAdminFlag =
          Boolean(res.isTeamAdmin) ||
          userTeams.some((t) => getPositionRank(t.position) >= 2);
        const normalizedUser = {
          ...res.user,
          role: primaryRole,
          roles: res.roles || [],
          teams: userTeams,
          isTeamAdmin: teamAdminFlag,
        };
        setCurrentUser(normalizedUser);
        setRoles(res.roles || []);
        setPermissions(res.permissions || []);
        setIsSuperAdmin(Boolean(res.isSuperAdmin));
        setIsTeamAdmin(teamAdminFlag);
        return normalizedUser;
      }
      setCurrentUser(null);
      setRoles([]);
      setPermissions([]);
      setIsSuperAdmin(false);
      setIsTeamAdmin(false);
      return null;
    } catch {
      // 401 Unauthorized or no active session
      setCurrentUser(null);
      setRoles([]);
      setPermissions([]);
      setIsSuperAdmin(false);
      setIsTeamAdmin(false);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) checkSession();
    });
    return () => {
      active = false;
    };
  }, [checkSession]);

  /**
   * Google OAuth Login Initiation
   * Redirects the user directly to BetterAuth Google Social sign-in
   */
  const initiateGoogleSignIn = useCallback(async () => {
    const apiBaseUrl = getApiBaseUrl();
    const callbackURL = `${window.location.origin}/dashboard`;

    const res = await fetch(`${apiBaseUrl}/auth/sign-in/social`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        provider: 'google',
        callbackURL,
      }),
    });

    if (!res.ok) {
      throw new Error('Failed to initiate Google sign-in.');
    }

    const data = await res.json();
    if (!data?.url) {
      throw new Error('Missing Google OAuth redirect URL.');
    }

    window.location.href = data.url;
  }, []);

  /**
   * Server-side Session Invalidation & Logout
   */
  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/sign-out', {});
    } catch (err) {
      console.warn('Error during backend sign out:', err);
    } finally {
      setCurrentUser(null);
      setRoles([]);
      setPermissions([]);
      setIsSuperAdmin(false);
      setIsTeamAdmin(false);
      router.push('/login');
    }
  }, [router]);

  /**
   * Permission Verification
   * Supports both legacy shorthand keys and backend canonical RBAC keys.
   */
  const hasPermission = useCallback((permission) => {
    if (!currentUser) return false;
    if (isSuperAdmin) return true;

    const userRole = roles[0]?.name || currentUser.role;
    if (userRole === ROLES.SUPER_ADMIN || userRole === 'Super Admin') return true;

    // Check direct match
    if (permissions.includes(permission)) return true;

    // Shorthand <-> Canonical key mapping
    const MAPPINGS = {
      [PERMISSIONS.MANAGE_GALLERY]: ['cms_gallery:manage:any', 'cms_gallery:read:any', 'cms_gallery:create:any', 'cms_gallery:update:any', 'cms_gallery:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_NOTICES]: ['cms_notices:manage:any', 'cms_notices:read:any', 'cms_notices:create:any', 'cms_notices:update:any', 'cms_notices:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_EVENTS]: ['cms_events:manage:any', 'cms_events:read:any', 'cms_events:create:any', 'cms_events:update:any', 'cms_events:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_INCUBATIONS]: ['cms_incubations:manage:any', 'cms_incubations:read:any', 'cms_incubations:create:any', 'cms_incubations:update:any', 'cms_incubations:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_TALKS]: ['cms_talks:manage:any', 'cms_talks:read:any', 'cms_talks:create:any', 'cms_talks:update:any', 'cms_talks:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_FAQS]: ['cms_faqs:manage:any', 'cms_faqs:read:any', 'cms_faqs:create:any', 'cms_faqs:update:any', 'cms_faqs:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_QUERIES]: ['cms_queries:manage:any', 'cms_queries:read:any', 'cms_queries:create:any', 'cms_queries:update:any', 'cms_queries:delete:any', 'cms:read:any'],
      [PERMISSIONS.MANAGE_TEAM]: ['cms_team:manage:any', 'cms_team:read:any', 'cms_team:create:any', 'cms_team:update:any', 'cms_team:delete:any', 'cms:read:any'],
      [PERMISSIONS.INDUCTION_VIEW]: ['induction_application:read:any', 'induction:read:any', 'induction:manage:any'],
      [PERMISSIONS.INDUCTION_EVALUATE]: ['induction_evaluation:create:any', 'induction_evaluation:read:any', 'induction_evaluation:read:own', 'induction:create:any', 'induction:update:any', 'induction:manage:any'],
      [PERMISSIONS.INDUCTION_SETTINGS]: ['induction_settings:read:any', 'induction_settings:update:any'],
    };

    if (permission === PERMISSIONS.MANAGE_TEAMS && isTeamAdmin) {
      return true;
    }

    const alternatives = MAPPINGS[permission];
    if (alternatives && alternatives.some((alt) => permissions.includes(alt))) {
      return true;
    }

    return false;
  }, [currentUser, isSuperAdmin, roles, permissions, isTeamAdmin]);

  /**
   * Granular CRUD check for a specific resource module (e.g. 'cms_gallery', 'create')
   */
  const hasCrudPermission = useCallback((resource, action = 'view') => {
    if (!currentUser) return false;
    if (isSuperAdmin) return true;
    const userRole = roles[0]?.name || currentUser.role;
    if (userRole === ROLES.SUPER_ADMIN || userRole === 'Super Admin') return true;

    const norm = action === 'view' ? 'read' : action;
    return (
      permissions.includes(`${resource}:${norm}:any`) ||
      permissions.includes(`${resource}:manage:any`) ||
      permissions.includes(`cms:${norm}:any`)
    );
  }, [currentUser, isSuperAdmin, roles, permissions]);

  /**
   * Route access verification
   */
  const canAccessRoute = useCallback((path) => {
    if (!currentUser) return false;
    if (isSuperAdmin) return true;

    const userRole = roles[0]?.name || currentUser.role;
    if (userRole === ROLES.SUPER_ADMIN || userRole === 'Super Admin') return true;

    if (path.startsWith('/profile') || path.startsWith('/activity-log')) return true;
    if (path === '/dashboard' || path === '/') return true;

    if (path.includes('/main-website/notices')) return hasPermission(PERMISSIONS.MANAGE_NOTICES);
    if (path.includes('/main-website/incubations')) return hasPermission(PERMISSIONS.MANAGE_INCUBATIONS);
    if (path.includes('/main-website/events')) return hasPermission(PERMISSIONS.MANAGE_EVENTS);
    if (path.includes('/main-website/team')) return isTeamAdmin || hasPermission(PERMISSIONS.MANAGE_TEAM) || hasPermission(PERMISSIONS.MANAGE_TEAMS);
    if (path.includes('/main-website/gallery')) return hasPermission(PERMISSIONS.MANAGE_GALLERY);
    if (path.includes('/main-website/faqs')) return hasPermission(PERMISSIONS.MANAGE_FAQS);
    if (path.includes('/main-website/talks')) return hasPermission(PERMISSIONS.MANAGE_TALKS);
    if (path.includes('/main-website/queries')) return hasPermission(PERMISSIONS.MANAGE_QUERIES);
    if (path.includes('/users')) return isSuperAdmin;
    if (path.startsWith('/team-management/')) {
      const targetTeamId = path.split('/')[2]?.split('?')[0];
      if (isSuperAdmin) return true;
      return Boolean(
        targetTeamId &&
          (currentUser?.teams || []).some(
            (t) => t.id === targetTeamId && getPositionRank(t.position) >= 2
          )
      );
    }
    if (path.includes('/team-management')) return isTeamAdmin || isSuperAdmin;
    if (path.includes('/induction/evaluation')) return hasPermission(PERMISSIONS.INDUCTION_EVALUATE);
    if (path.includes('/induction/settings')) return hasPermission(PERMISSIONS.INDUCTION_SETTINGS);
    if (path.includes('/induction')) return hasPermission(PERMISSIONS.INDUCTION_VIEW);
    if (path.includes('/role-management')) {
      return isSuperAdmin;
    }

    return false;
  }, [currentUser, isSuperAdmin, roles, isTeamAdmin, hasPermission]);

  /**
   * Update Profile
   */
  const updateProfile = useCallback(async (formData) => {
    try {
      const res = await apiClient.put('/users/me', formData);
      if (res && res.user) {
        const primaryRole = res.isSuperAdmin
          ? 'Super Admin'
          : res.roles?.[0]?.name || res.user.role || 'Member';
        const userTeams = res.teams || res.user.teams || [];
        const teamAdminFlag =
          Boolean(res.isTeamAdmin) ||
          userTeams.some((t) => getPositionRank(t.position) >= 2);
        const normalizedUser = {
          ...res.user,
          role: primaryRole,
          roles: res.roles || [],
          teams: userTeams,
          isTeamAdmin: teamAdminFlag,
        };
        setCurrentUser(normalizedUser);
        setIsTeamAdmin(teamAdminFlag);
        return normalizedUser;
      }
    } catch (err) {
      console.error('Failed to update profile:', err);
      throw err;
    }
  }, []);

  const isAdmin = isSuperAdmin || isTeamAdmin;
  const isMember = roles.some((r) => r.name === 'Member' || r.name === ROLES.MEMBER);
  const isDeveloper = roles.some((r) => r.name?.toLowerCase() === 'developer');
  const canAddUser = isSuperAdmin;

  const value = useMemo(
    () => ({
      currentUser,
      roles,
      permissions,
      isLoading,
      isAuthenticated: Boolean(currentUser),
      isSuperAdmin,
      isTeamAdmin,
      isAdmin,
      isMember,
      isDeveloper,
      canAddUser,
      updateProfile,
      login: initiateGoogleSignIn,
      initiateGoogleSignIn,
      logout,
      checkSession,
      hasPermission,
      hasCrudPermission,
      canAccessRoute,
    }),
    [
      currentUser,
      roles,
      permissions,
      isLoading,
      isSuperAdmin,
      isTeamAdmin,
      isAdmin,
      isMember,
      isDeveloper,
      canAddUser,
      updateProfile,
      initiateGoogleSignIn,
      logout,
      checkSession,
      hasPermission,
      hasCrudPermission,
      canAccessRoute,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

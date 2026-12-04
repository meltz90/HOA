import React, { useState } from 'react';
import { KeyRound, Pencil, Plus, Power, Shield, Trash2, UserCheck, UserCog, UserX } from 'lucide-react';
import { auth } from '../firebase';
import { apiRequest, formatShortDate } from '../lib/api';
import {
  removeAdminUserFromFirestore,
  removeRoleFromFirestore,
} from '../lib/firestoreSync';
import {
  ALL_ADMIN_MODULES,
  ALL_HEADER_MENUS,
  type AdminModuleKey,
  type AdminUser,
  type AuthSession,
  type HeaderMenuKey,
  type RoleDefinition,
  type TenantConfig,
} from '../types/hoa';

interface UsersRolesPanelProps {
  session: AuthSession | null;
  tenant: TenantConfig;
  adminUsers: AdminUser[];
  roles: RoleDefinition[];
  onRequireAdminAuth: () => void;
  onRefreshData: () => Promise<void>;
  onBanner: (msg: string) => void;
  onError: (msg: string) => void;
}

export const UsersRolesPanel: React.FC<UsersRolesPanelProps> = ({
  session,
  tenant,
  adminUsers,
  roles,
  onRequireAdminAuth,
  onRefreshData,
  onBanner,
  onError,
}) => {
  const [subTab, setSubTab] = useState<'users' | 'roles' | 'modules'>('users');
  const isSuperAdmin = session?.role === 'admin' && session?.roleId === 'role-super-admin';
  const visibleRoles = isSuperAdmin
    ? roles
    : roles.filter((r) => r.id !== 'role-super-admin');
  const visibleAdminUsers = isSuperAdmin
    ? adminUsers
    : adminUsers.filter((u) => u.roleId !== 'role-super-admin' && u.id !== 'adm-001');

  // Add Admin User state
  const [showAddUser, setShowAddUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRoleId, setNewRoleId] = useState(
    visibleRoles.find((r) => r.id !== 'role-super-admin')?.id ||
      visibleRoles[0]?.id ||
      'role-treasurer'
  );
  const [newPassword, setNewPassword] = useState('');

  // Edit Admin User state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserRoleId, setEditUserRoleId] = useState('');
  const [editUserStatus, setEditUserStatus] = useState<'active' | 'disabled'>('active');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Reset password modal state
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Add Role state
  const [showAddRole, setShowAddRole] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleModules, setRoleModules] = useState<AdminModuleKey[]>(['dashboard', 'tickets']);
  const [roleHeaderMenus, setRoleHeaderMenus] = useState<HeaderMenuKey[]>(['admin_dashboard']);

  // Draft module & header menu edits per role
  const [roleDrafts, setRoleDrafts] = useState<Record<string, AdminModuleKey[]>>({});
  const [roleHeaderDrafts, setRoleHeaderDrafts] = useState<Record<string, HeaderMenuKey[]>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingModuleKey, setTogglingModuleKey] = useState<AdminModuleKey | null>(null);

  if (session?.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-slate-900">Administrator Sign-In Required</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Sign in as an authorized HOA Administrator to manage admin user accounts, assign roles,
          and configure page access restrictions.
        </p>
        <button
          type="button"
          onClick={onRequireAdminAuth}
          style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
          className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
        >
          Sign In as Administrator
        </button>
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin-users', {
        method: 'POST',
        token: session.token,
        body: {
          name: newName,
          email: newEmail,
          roleId: newRoleId,
          password: newPassword,
        },
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setShowAddUser(false);
      onBanner('New admin user account created.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create admin user.');
    }
  };

  const startEditUser = (u: AdminUser) => {
    setResetUserId(null);
    setConfirmDeleteUserId(null);
    setEditingUserId(u.id);
    setEditUserName(u.name);
    setEditUserEmail(u.email);
    setEditUserRoleId(u.roleId);
    setEditUserStatus(u.status);
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    try {
      const body: Record<string, unknown> = {
        name: editUserName.trim(),
        email: editUserEmail.trim(),
      };
      if (editingUserId !== 'adm-001') {
        body.roleId = editUserRoleId;
        body.status = editUserStatus;
      }
      await apiRequest(`/api/admin-users/${editingUserId}`, {
        method: 'PATCH',
        token: session.token,
        body,
      });
      setEditingUserId(null);
      onBanner('Admin user details updated.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update admin user.');
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { roleId?: string; status?: 'active' | 'disabled'; password?: string }
  ) => {
    try {
      await apiRequest(`/api/admin-users/${userId}`, {
        method: 'PATCH',
        token: session.token,
        body: patch,
      });
      onBanner('Admin user updated.');
      setResetUserId(null);
      setResetPasswordVal('');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update admin user.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      await apiRequest(`/api/admin-users/${userId}`, {
        method: 'DELETE',
        token: session.token,
      });
      if (auth.currentUser) {
        await removeAdminUserFromFirestore(userId);
      }
      setConfirmDeleteUserId(null);
      onBanner('Admin user removed.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete admin user.');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/roles', {
        method: 'POST',
        token: session.token,
        body: {
          name: roleName,
          description: roleDesc,
          allowedModules: roleModules,
          allowedHeaderMenus: roleHeaderMenus,
        },
      });
      setRoleName('');
      setRoleDesc('');
      setRoleModules(['dashboard', 'tickets']);
      setRoleHeaderMenus(['admin_dashboard']);
      setShowAddRole(false);
      onBanner('New role, header menu, and page permissions saved.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create role.');
    }
  };

  const toggleDraftModule = (role: RoleDefinition, key: AdminModuleKey) => {
    const current = roleDrafts[role.id] ?? role.allowedModules;
    if (role.id === 'role-super-admin' && key === 'users_roles') return;
    const next = current.includes(key)
      ? current.filter((m) => m !== key)
      : [...current, key];
    setRoleDrafts((prev) => ({ ...prev, [role.id]: next }));
  };

  const toggleDraftHeaderMenu = (role: RoleDefinition, key: HeaderMenuKey) => {
    const current = roleHeaderDrafts[role.id] ?? role.allowedHeaderMenus ?? ['admin_dashboard'];
    if (role.id === 'role-super-admin' && key === 'admin_dashboard') return;
    const next = current.includes(key)
      ? current.filter((m) => m !== key)
      : [...current, key];
    setRoleHeaderDrafts((prev) => ({ ...prev, [role.id]: next }));
  };

  const handleSaveRolePermissions = async (role: RoleDefinition) => {
    const modulesToSave = roleDrafts[role.id] ?? role.allowedModules;
    const headerMenusToSave =
      roleHeaderDrafts[role.id] ?? role.allowedHeaderMenus ?? ['admin_dashboard'];
    setSavingId(role.id);
    try {
      await apiRequest(`/api/roles/${role.id}`, {
        method: 'PATCH',
        token: session.token,
        body: {
          allowedModules: modulesToSave,
          allowedHeaderMenus: headerMenusToSave,
        },
      });
      onBanner(`Updated page and header menu access permissions for "${role.name}".`);
      setRoleDrafts((prev) => {
        const copy = { ...prev };
        delete copy[role.id];
        return copy;
      });
      setRoleHeaderDrafts((prev) => {
        const copy = { ...prev };
        delete copy[role.id];
        return copy;
      });
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save role permissions.');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleSystemModule = async (moduleKey: AdminModuleKey) => {
    if (!isSuperAdmin || moduleKey === 'users_roles') return;
    const currentDisabled = tenant.disabledModules ?? [];
    const willDisable = !currentDisabled.includes(moduleKey);
    const nextDisabled = willDisable
      ? Array.from(new Set([...currentDisabled, moduleKey]))
      : currentDisabled.filter((m) => m !== moduleKey);

    setTogglingModuleKey(moduleKey);
    try {
      await apiRequest('/api/system-modules', {
        method: 'PATCH',
        token: session.token,
        body: { disabledModules: nextDisabled },
      });
      const label = ALL_ADMIN_MODULES.find((m) => m.key === moduleKey)?.label || moduleKey;
      onBanner(`Module "${label}" ${willDisable ? 'disabled' : 'enabled'} across the system.`);
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update module status.');
    } finally {
      setTogglingModuleKey(null);
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    try {
      await apiRequest(`/api/roles/${roleId}`, {
        method: 'DELETE',
        token: session.token,
      });
      if (auth.currentUser) {
        await removeRoleFromFirestore(roleId);
      }
      onBanner('Role deleted.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete role.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'users'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCog className="w-4 h-4" />
            Admin Users ({visibleAdminUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'roles'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-4 h-4" />
            Roles &amp; Access ({visibleRoles.length})
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('modules')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                subTab === 'modules'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Power className="w-4 h-4" />
              System Modules ({ALL_ADMIN_MODULES.length - (tenant.disabledModules?.length ?? 0)}/
              {ALL_ADMIN_MODULES.length})
            </button>
          )}
        </div>

        {subTab === 'users' && (
          <button
            type="button"
            onClick={() => setShowAddUser(!showAddUser)}
            style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
            className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Admin User
          </button>
        )}
        {subTab === 'roles' && (
          <button
            type="button"
            onClick={() => setShowAddRole(!showAddRole)}
            style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
            className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create Role
          </button>
        )}
      </div>

      {/* ADMIN USERS TAB */}
      {subTab === 'users' && (
        <div className="space-y-4">
          {showAddUser && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
            >
              <input
                type="text"
                required
                placeholder="Full Name (e.g. Maria Cruz)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <input
                type="email"
                required
                placeholder="Email (e.g. treasurer@hoa.ph)"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <select
                value={
                  visibleRoles.some((r) => r.id === newRoleId)
                    ? newRoleId
                    : visibleRoles[0]?.id || ''
                }
                onChange={(e) => setNewRoleId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                {visibleRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password (min 6 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
              >
                Create User
              </button>
            </form>
          )}

          {editingUserId && (
            <form
              onSubmit={handleSaveEditUser}
              className="bg-white border border-teal-300 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Edit Admin User ({adminUsers.find((u) => u.id === editingUserId)?.name})
                </span>
                <button
                  type="button"
                  onClick={() => setEditingUserId(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <select
                  value={editUserRoleId}
                  disabled={editingUserId === 'adm-001'}
                  onChange={(e) => setEditUserRoleId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                >
                  {visibleRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <select
                    value={editUserStatus}
                    disabled={editingUserId === 'adm-001'}
                    onChange={(e) => setEditUserStatus(e.target.value as 'active' | 'disabled')}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                  </select>
                  <button
                    type="submit"
                    style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                    className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}

          {resetUserId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleUpdateUser(resetUserId, { password: resetPasswordVal });
              }}
              className="bg-white border border-teal-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-xs font-semibold text-slate-900">
                Set New Password for{' '}
                {adminUsers.find((u) => u.id === resetUserId)?.name || 'Admin User'}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="New password (6+ chars)"
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
                <button
                  type="submit"
                  style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                  className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                >
                  Save Password
                </button>
                <button
                  type="button"
                  onClick={() => setResetUserId(null)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Admin User</th>
                    <th className="text-left px-4 py-3 font-semibold">Assigned Role</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleAdminUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {u.email} · Created {formatShortDate(u.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.name}`}
                          value={u.roleId}
                          disabled={u.id === 'adm-001'}
                          onChange={(e) => handleUpdateUser(u.id, { roleId: e.target.value })}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 cursor-pointer"
                        >
                          {visibleRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold ${
                            u.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {u.status === 'active' ? 'Active' : 'Disabled'}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          · {u.hasPassword ? 'Password Set' : 'Pending Claim'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => startEditUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                          aria-label={`Edit ${u.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUserId(null);
                            setConfirmDeleteUserId(null);
                            setResetUserId(u.id);
                            setResetPasswordVal('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Password
                        </button>
                        {u.id !== 'adm-001' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUser(u.id, {
                                  status: u.status === 'active' ? 'disabled' : 'active',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                            >
                              {u.status === 'active' ? (
                                <>
                                  <UserX className="w-3.5 h-3.5 text-amber-700" />
                                  Disable
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                                  Enable
                                </>
                              )}
                            </button>
                            {confirmDeleteUserId === u.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                                aria-label={`Delete ${u.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ROLES & PAGE ACCESS SETTINGS TAB */}
      {subTab === 'roles' && (
        <div className="space-y-5">
          {showAddRole && (
            <form
              onSubmit={handleCreateRole}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Role Name (e.g. Gate Security Officer)"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  placeholder="Short role description..."
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Permitted Header Menu Links
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {ALL_HEADER_MENUS.map((hm) => {
                    const checked = roleHeaderMenus.includes(hm.key);
                    return (
                      <label
                        key={hm.key}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                          checked ? 'border-teal-500 bg-teal-50/60' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRoleHeaderMenus((prev) =>
                              prev.includes(hm.key)
                                ? prev.filter((k) => k !== hm.key)
                                : [...prev, hm.key]
                            )
                          }
                          className="mt-0.5"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{hm.label}</p>
                          <p className="text-[11px] text-slate-500">{hm.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Permitted Pages for This Role
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ALL_ADMIN_MODULES.map((mod) => {
                    const checked = roleModules.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                          checked
                            ? 'border-teal-500 bg-teal-50/60'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRoleModules((prev) =>
                              prev.includes(mod.key)
                                ? prev.filter((k) => k !== mod.key)
                                : [...prev, mod.key]
                            )
                          }
                          className="mt-0.5"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{mod.label}</p>
                          <p className="text-[11px] text-slate-500">{mod.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                  className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                >
                  Save New Role
                </button>
              </div>
            </form>
          )}

          <div className="space-y-4">
            {visibleRoles.map((role) => {
              const activeMods = roleDrafts[role.id] ?? role.allowedModules;
              const activeHeaderMenus =
                roleHeaderDrafts[role.id] ?? role.allowedHeaderMenus ?? ['admin_dashboard'];
              const isDirty = Boolean(roleDrafts[role.id] || roleHeaderDrafts[role.id]);
              return (
                <div
                  key={role.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{role.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {role.description || 'Custom HOA staff role'} ·{' '}
                        <span className="font-semibold text-slate-700">
                          {activeMods.length} of {ALL_ADMIN_MODULES.length} pages ·{' '}
                          {activeHeaderMenus.length} of {ALL_HEADER_MENUS.length} header menus
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isDirty && (
                        <button
                          type="button"
                          disabled={savingId === role.id}
                          onClick={() => handleSaveRolePermissions(role)}
                          style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                          className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingId === role.id ? 'Saving...' : 'Save Permissions'}
                        </button>
                      )}
                      {!role.isSystem && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(role.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete ${role.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Header Menu Visibility
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {ALL_HEADER_MENUS.map((hm) => {
                        const allowed = activeHeaderMenus.includes(hm.key);
                        const locked =
                          role.id === 'role-super-admin' && hm.key === 'admin_dashboard';
                        return (
                          <label
                            key={hm.key}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs transition-colors ${
                              locked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              allowed
                                ? 'border-teal-300 bg-teal-50/50 text-slate-900'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={allowed}
                              disabled={locked}
                              onChange={() => toggleDraftHeaderMenu(role, hm.key)}
                            />
                            <span className="font-medium truncate">{hm.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Admin Module Pages
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                      {ALL_ADMIN_MODULES.map((mod) => {
                        const allowed = activeMods.includes(mod.key);
                        const locked = role.id === 'role-super-admin' && mod.key === 'users_roles';
                        const isSysDisabled = (tenant.disabledModules ?? []).includes(mod.key);
                        return (
                          <label
                            key={mod.key}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs transition-colors ${
                              locked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              allowed
                                ? 'border-emerald-300 bg-emerald-50/50 text-slate-900'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={allowed}
                              disabled={locked}
                              onChange={() => toggleDraftModule(role, mod.key)}
                            />
                            <span className="font-medium truncate">
                              {mod.label}
                              {isSysDisabled ? ' (Off)' : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUPER ADMIN: SYSTEM MODULES ENABLE / DISABLE */}
      {subTab === 'modules' && isSuperAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              System Module Controls (Super Admin)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enable or disable HOA modules across the Admin Dashboard, Homeowner Portal, and API
              endpoints. Disabled modules are hidden from all users until re-enabled.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ALL_ADMIN_MODULES.map((mod) => {
              const isCore = mod.key === 'users_roles';
              const isDisabled = !isCore && (tenant.disabledModules ?? []).includes(mod.key);
              const busy = togglingModuleKey === mod.key;
              return (
                <div
                  key={mod.key}
                  className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                    isDisabled
                      ? 'border-slate-200 bg-slate-50/80'
                      : 'border-emerald-200 bg-emerald-50/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{mod.label}</p>
                      <span
                        className={`text-[10px] font-semibold ${
                          isDisabled ? 'text-slate-500' : 'text-emerald-700'
                        }`}
                      >
                        {isCore ? 'Core Required' : isDisabled ? 'Disabled' : 'Enabled'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isCore || busy}
                    onClick={() => handleToggleSystemModule(mod.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                      isCore
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        : isDisabled
                          ? 'bg-[#0F766E] text-white hover:opacity-95 cursor-pointer'
                          : 'border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer'
                    }`}
                  >
                    {busy ? 'Updating...' : isCore ? 'Locked On' : isDisabled ? 'Enable' : 'Disable'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

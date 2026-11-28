import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AdminUser, Role, CreateUserPayload } from '../types/api.types';
import {
  ShieldCheck,
  UserPlus,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Users,
  UserCheck,
  UserX,
  X,
  AlertTriangle,
  Eye,
  EyeOff,
  Settings,
  Trash2,
  KeyRound,
  Copy,
  Check,
  MoreVertical,
  Pencil,
  Shield,
  ChevronLeft,
  ChevronRight,
  User as UserIcon,
} from 'lucide-react';

const ALL_ROLES: Role[] = ['ADMIN', 'MANAGER', 'EMPLOYEE'];
const SUPERVISOR_ROLES: Role[] = ['ADMIN', 'MANAGER'];
const MANAGER_FILTER_ROLES: Role[] = ['MANAGER'];

export const AdminUsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedManagerId, setSelectedManagerId] = useState<string>('ALL');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Three-dot action dropdown state (tracks which user's dropdown is open)
  const [activeDropdownUserId, setActiveDropdownUserId] = useState<string | null>(null);

  // "Create User" Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isSubmittingUser, setIsSubmittingUser] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [formData, setFormData] = useState<CreateUserPayload>({
    name: '',
    email: '',
    password: '',
    role: 'EMPLOYEE',
    supervisorId: '',
  });
  const [showModalPassword, setShowModalPassword] = useState<boolean>(false);

  // "Edit User / Change Role / Change Supervisor" Modal State
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editFormData, setEditFormData] = useState<{
    name: string;
    role: Role;
    supervisorId: string;
  }>({ name: '', role: 'EMPLOYEE', supervisorId: '' });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState<boolean>(false);
  const [editModalError, setEditModalError] = useState<string | null>(null);

  // Deactivate Confirmation Modal State
  const [confirmingUser, setConfirmingUser] = useState<AdminUser | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);

  // Delete Confirmation Modal State
  const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState<boolean>(false);

  // Password Reset Modal State
  const [resettingPasswordUser, setResettingPasswordUser] = useState<AdminUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [showResetPassword, setShowResetPassword] = useState<boolean>(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState<boolean>(false);
  const [copiedCredentials, setCopiedCredentials] = useState<boolean>(false);

  // System Settings State
  const [allowEmployeeReassignment, setAllowEmployeeReassignment] = useState<boolean>(false);
  const [isLoadingSettings, setIsLoadingSettings] = useState<boolean>(false);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState<boolean>(false);

  const fetchSettings = useCallback(async (): Promise<void> => {
    setIsLoadingSettings(true);
    try {
      const s = await api.settings.get();
      setAllowEmployeeReassignment(s.allowEmployeeReassignment);
    } catch (err) {
      console.error('Failed to load system settings:', err);
    } finally {
      setIsLoadingSettings(false);
    }
  }, []);

  const handleToggleForwarding = async (): Promise<void> => {
    const nextVal = !allowEmployeeReassignment;
    setIsUpdatingSettings(true);
    try {
      const updated = await api.settings.update({ allowEmployeeReassignment: nextVal });
      setAllowEmployeeReassignment(updated.allowEmployeeReassignment);
      setSuccessMessage(`Employee enquiry forwarding ${nextVal ? 'enabled' : 'disabled'} successfully.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update system settings');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const fetchUsers = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.users.list();
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch user list.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
    void fetchSettings();
  }, [fetchUsers, fetchSettings]);

  // Supervisors pool: active users with manager/admin roles
  const supervisorCandidates = users.filter(
    (u) => u.isActive && SUPERVISOR_ROLES.includes(u.role),
  );

  // Managers pool: users holding MANAGER role for hierarchy filter
  const managerFilterCandidates = useMemo(
    () => users.filter((u) => MANAGER_FILTER_ROLES.includes(u.role)),
    [users],
  );

  // Compute all direct and indirect subordinate IDs for selected manager
  const subordinateIdsForSelectedManager = useMemo(() => {
    if (selectedManagerId === 'ALL') return null;
    const ids = new Set<string>([selectedManagerId]);
    let added = true;
    while (added) {
      added = false;
      for (const u of users) {
        if (u.supervisorId && ids.has(u.supervisorId) && !ids.has(u.id)) {
          ids.add(u.id);
          added = true;
        }
      }
    }
    return ids;
  }, [selectedManagerId, users]);

  // Reset page when any filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedRole, selectedStatus, selectedManagerId, pageSize]);

  // Dynamic Statistics
  const totalUsersCount = users.length;
  const activeUsersCount = users.filter((u) => u.isActive).length;
  const deactivatedUsersCount = totalUsersCount - activeUsersCount;
  const administratorsCount = users.filter((u) => u.role === 'ADMIN').length;
  const managersCount = users.filter((u) => u.role === 'MANAGER').length;
  const employeesCount = users.filter((u) => u.role === 'EMPLOYEE').length;

  // Filtered users list
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // Hierarchy filter: manager + direct & indirect subordinates
      if (subordinateIdsForSelectedManager && !subordinateIdsForSelectedManager.has(u.id)) {
        return false;
      }

      // Search query (name or email)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = u.name.toLowerCase().includes(q);
        const matchesEmail = u.email.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail) return false;
      }

      // Role filter
      if (selectedRole !== 'ALL' && u.role !== selectedRole) {
        return false;
      }

      // Status filter
      if (selectedStatus === 'ACTIVE' && !u.isActive) return false;
      if (selectedStatus === 'INACTIVE' && u.isActive) return false;

      return true;
    });
  }, [users, subordinateIdsForSelectedManager, searchQuery, selectedRole, selectedStatus]);

  // Paginated users slice
  const totalFiltered = filteredUsers.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);
  const paginatedUsers = useMemo(
    () => filteredUsers.slice(startIndex, endIndex),
    [filteredUsers, startIndex, endIndex],
  );

  // Handle Add User Form Submission
  const handleAddUserSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setModalError(null);

    if (formData.name.trim().length < 2) {
      setModalError('Name must be at least 2 characters long.');
      return;
    }
    if (!formData.email.includes('@')) {
      setModalError('Please enter a valid email address.');
      return;
    }
    if (formData.password.length < 8) {
      setModalError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmittingUser(true);
    try {
      await api.users.create({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        role: formData.role,
        supervisorId: formData.role === 'EMPLOYEE' && formData.supervisorId ? formData.supervisorId : null,
      });

      setSuccessMessage(`User "${formData.name}" has been created successfully.`);
      setIsAddModalOpen(false);
      setShowModalPassword(false);
      setFormData({
        name: '',
        email: '',
        password: '',
        role: 'EMPLOYEE',
        supervisorId: '',
      });
      await fetchUsers();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to create user account.');
    } finally {
      setIsSubmittingUser(false);
    }
  };

  // Open Edit User Modal
  const handleOpenEditModal = (u: AdminUser) => {
    setEditingUser(u);
    setEditFormData({
      name: u.name,
      role: u.role,
      supervisorId: u.supervisorId || '',
    });
    setEditModalError(null);
    setActiveDropdownUserId(null);
  };

  // Submit Edit User
  const handleEditUserSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!editingUser) return;
    setEditModalError(null);

    if (editFormData.name.trim().length < 2) {
      setEditModalError('Name must be at least 2 characters long.');
      return;
    }

    setIsSubmittingEdit(true);
    try {
      await api.users.update(editingUser.id, {
        name: editFormData.name.trim(),
        role: editFormData.role,
        supervisorId: editFormData.role === 'EMPLOYEE' ? (editFormData.supervisorId || null) : null,
      });

      setSuccessMessage(`User "${editFormData.name}" updated successfully.`);
      setEditingUser(null);
      await fetchUsers();
    } catch (err) {
      setEditModalError(err instanceof Error ? err.message : 'Failed to update user account.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Handle Deactivate/Reactivate Action
  const handleToggleStatus = async (targetUser: AdminUser): Promise<void> => {
    setActiveDropdownUserId(null);
    if (targetUser.id === currentUser?.id && targetUser.isActive) {
      setError('You cannot deactivate your own administrative account.');
      return;
    }

    // If currently active, require explicit modal confirmation
    if (targetUser.isActive) {
      setConfirmingUser(targetUser);
      return;
    }

    // Reactivate directly
    await executeStatusChange(targetUser.id, true);
  };

  const executeStatusChange = async (userId: string, newActiveStatus: boolean): Promise<void> => {
    setIsUpdatingStatus(true);
    setError(null);
    try {
      await api.users.setStatus(userId, newActiveStatus);
      setSuccessMessage(
        newActiveStatus
          ? 'User account has been reactivated successfully.'
          : 'User account deactivated and all active sessions terminated.',
      );
      setConfirmingUser(null);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const executeDeleteUser = async (): Promise<void> => {
    if (!deletingUser) return;
    setIsDeletingUser(true);
    setError(null);
    try {
      await api.users.delete(deletingUser.id);
      setSuccessMessage(`User "${deletingUser.name}" was permanently deleted successfully.`);
      setDeletingUser(null);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user.');
      setDeletingUser(null);
    } finally {
      setIsDeletingUser(false);
    }
  };

  const generateSecurePassword = (): string => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    let res = '';
    for (let i = 0; i < 12; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  };

  const handleOpenResetPassword = (u: AdminUser): void => {
    setActiveDropdownUserId(null);
    setResettingPasswordUser(u);
    const initialPass = generateSecurePassword();
    setNewPasswordInput(initialPass);
    setShowResetPassword(true);
    setCopiedCredentials(false);
  };

  const handleCopyCredentials = async (): Promise<void> => {
    if (!resettingPasswordUser) return;
    const textToCopy = `User: ${resettingPasswordUser.name}\nEmail / Username: ${resettingPasswordUser.email}\nNew Password: ${newPasswordInput}`;
    await navigator.clipboard.writeText(textToCopy);
    setCopiedCredentials(true);
    setTimeout(() => setCopiedCredentials(false), 2500);
  };

  const executeResetPassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!resettingPasswordUser || !newPasswordInput.trim()) return;
    setIsUpdatingPassword(true);
    setError(null);
    try {
      await api.users.updatePassword(resettingPasswordUser.id, newPasswordInput.trim());
      setSuccessMessage(`Password for "${resettingPasswordUser.name}" has been successfully updated.`);
      setResettingPasswordUser(null);
      setNewPasswordInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const getRoleBadge = (role: Role) => {
    switch (role) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            ADMIN
          </span>
        );
      case 'MANAGER':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            MANAGER
          </span>
        );
      case 'EMPLOYEE':
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            EMPLOYEE
          </span>
        );
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedRole('ALL');
    setSelectedStatus('ALL');
    setSelectedManagerId('ALL');
  };

  const isAnyFilterActive =
    searchQuery.trim() !== '' ||
    selectedRole !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    selectedManagerId !== 'ALL';

  return (
    <div className="space-y-5">
      {/* Invisible backdrop to dismiss active dropdown when clicking anywhere outside */}
      {activeDropdownUserId && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setActiveDropdownUserId(null)}
        />
      )}

      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-50 border border-purple-200 text-purple-700">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  System Users
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {totalUsersCount} Total
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage users, roles, permissions and reporting hierarchy.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void fetchUsers()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Reload user list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Create User</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-700 animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. User Statistics (Six Compact Interactive Summary Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Users */}
        <button
          type="button"
          onClick={() => {
            setSelectedRole('ALL');
            setSelectedStatus('ALL');
            setSelectedManagerId('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedRole === 'ALL' && selectedStatus === 'ALL' && selectedManagerId === 'ALL'
              ? 'border-brand-500 ring-2 ring-brand-500/10 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Total Users</span>
            <Users className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">{totalUsersCount}</p>
        </button>

        {/* Active Users */}
        <button
          type="button"
          onClick={() => {
            setSelectedStatus('ACTIVE');
            setSelectedRole('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedStatus === 'ACTIVE'
              ? 'border-emerald-500 ring-2 ring-emerald-500/10 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Active Users</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>
          <p className="text-xl font-bold text-emerald-600 mt-1">{activeUsersCount}</p>
        </button>

        {/* Deactivated Users */}
        <button
          type="button"
          onClick={() => {
            setSelectedStatus('INACTIVE');
            setSelectedRole('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedStatus === 'INACTIVE'
              ? 'border-rose-500 ring-2 ring-rose-500/10 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Deactivated</span>
            <span className="w-2 h-2 rounded-full bg-rose-400" />
          </div>
          <p className="text-xl font-bold text-rose-600 mt-1">{deactivatedUsersCount}</p>
        </button>

        {/* Administrators */}
        <button
          type="button"
          onClick={() => {
            setSelectedRole('ADMIN');
            setSelectedStatus('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedRole === 'ADMIN'
              ? 'border-purple-500 ring-2 ring-purple-500/10 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Administrators</span>
            <Shield className="w-3.5 h-3.5 text-purple-600" />
          </div>
          <p className="text-xl font-bold text-purple-700 mt-1">{administratorsCount}</p>
        </button>

        {/* Managers */}
        <button
          type="button"
          onClick={() => {
            setSelectedRole('MANAGER');
            setSelectedStatus('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedRole === 'MANAGER'
              ? 'border-blue-500 ring-2 ring-blue-500/10 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Managers</span>
            <Users className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <p className="text-xl font-bold text-blue-700 mt-1">{managersCount}</p>
        </button>

        {/* Employees */}
        <button
          type="button"
          onClick={() => {
            setSelectedRole('EMPLOYEE');
            setSelectedStatus('ALL');
          }}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-white ${
            selectedRole === 'EMPLOYEE'
              ? 'border-slate-600 ring-2 ring-slate-400/20 shadow-xs'
              : 'border-slate-200/90 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Employees</span>
            <UserCheck className="w-3.5 h-3.5 text-slate-500" />
          </div>
          <p className="text-xl font-bold text-slate-800 mt-1">{employeesCount}</p>
        </button>
      </div>

      {/* 3. Search and Filters Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
          {/* Search Input */}
          <div className="lg:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-colors"
            />
          </div>

          {/* Role Filter */}
          <div className="lg:col-span-2 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">Super Admins</option>
              <option value="MANAGER">Managers</option>
              <option value="EMPLOYEE">Employees</option>
            </select>
          </div>

          {/* Supervisor / Hierarchy Filter */}
          <div className="lg:col-span-3 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedManagerId}
              onChange={(e) => setSelectedManagerId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 text-slate-800 rounded-lg text-xs font-semibold focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
              title="Filter by individual supervisor hierarchy"
            >
              <option value="ALL">All Supervisors / Teams</option>
              {managerFilterCandidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="lg:col-span-2">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Deactivated Only</option>
            </select>
          </div>

          {/* Reset Filters */}
          <div className="lg:col-span-1">
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={!isAnyFilterActive}
              className="w-full px-2 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-center disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Filter Stats Header */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
          <div>
            Showing <strong className="text-slate-800">{totalFiltered}</strong> of{' '}
            <strong className="text-slate-800">{totalUsersCount}</strong> total users
            {isAnyFilterActive && (
              <span className="ml-1.5 text-brand-600 font-semibold">(Filtered)</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400">Per page:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="text-[11px] font-semibold text-slate-700 bg-transparent border-none focus:outline-hidden cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Main User Table (Excel Inspired Zebra Table) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 text-center">
            <RefreshCw className="w-6 h-6 text-brand-600 animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-medium">Loading user directory...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-16 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">No matching users found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No users matched your current search and filter criteria. Try clearing or relaxing your filters.
            </p>
            {isAnyFilterActive && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-3 px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-fixed text-xs">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-300 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3.5 w-[28%]">User</th>
                  <th className="py-2.5 px-3 w-[13%]">Role</th>
                  <th className="py-2.5 px-3 w-[19%]">Supervisor</th>
                  <th className="py-2.5 px-3 w-[12%]">Status</th>
                  <th className="py-2.5 px-3 w-[13%]">Created Date</th>
                  <th className="py-2.5 px-3.5 w-[15%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {paginatedUsers.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const initials = u.name
                    ? u.name
                        .split(' ')
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()
                    : 'U';

                  const isDropdownOpen = activeDropdownUserId === u.id;

                  const formattedDate = new Date(u.createdAt).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });

                  return (
                    <tr
                      key={u.id}
                      className="odd:bg-[#F8FAFC] even:bg-white hover:bg-sky-50/40 transition-colors"
                    >
                      {/* Column 1: USER (Avatar, Name, Email) */}
                      <td className="py-2.5 px-3.5 align-middle">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0 flex-1 truncate">
                            <div className="flex items-center gap-1.5 truncate">
                              <Link
                                to={`/team/${u.id}`}
                                className="font-semibold text-xs text-slate-900 hover:text-brand-600 hover:underline truncate"
                                title={u.name}
                              >
                                {u.name}
                              </Link>
                              {isSelf && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-brand-50 text-brand-700 border border-brand-200 shrink-0">
                                  You
                                </span>
                              )}
                            </div>
                            <span
                              className="text-[11px] text-slate-400 font-mono block truncate"
                              title={u.email}
                            >
                              {u.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: ROLE */}
                      <td className="py-2.5 px-3 align-middle">
                        {getRoleBadge(u.role)}
                      </td>

                      {/* Column 3: SUPERVISOR */}
                      <td className="py-2.5 px-3 align-middle">
                        {u.supervisor ? (
                          <div className="truncate">
                            <Link
                              to={`/team/${u.supervisor.id}`}
                              className="font-medium text-xs text-slate-800 hover:text-brand-600 hover:underline block truncate"
                              title={`${u.supervisor.name} (${u.supervisor.role})`}
                            >
                              {u.supervisor.name}
                            </Link>
                            <span className="text-[10px] text-slate-400 block truncate">
                              {u.supervisor.role}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>

                      {/* Column 4: STATUS */}
                      <td className="py-2.5 px-3 align-middle">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Deactivated</span>
                          </span>
                        )}
                      </td>

                      {/* Column 5: CREATED DATE */}
                      <td className="py-2.5 px-3 align-middle text-slate-600 text-xs font-mono whitespace-nowrap">
                        {formattedDate}
                      </td>

                      {/* Column 6: ACTIONS (Compact Three-Dot Menu) */}
                      <td className="py-2.5 px-3.5 align-middle text-right relative">
                        <div className="inline-block text-left">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownUserId(isDropdownOpen ? null : u.id);
                            }}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isDropdownOpen
                                ? 'bg-slate-100 border-slate-300 text-slate-900'
                                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 hover:border-slate-200'
                            }`}
                            title="Actions menu"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {/* Floating Dropdown Card */}
                          {isDropdownOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-3 mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 text-left divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100"
                            >
                              {/* Group 1: Profile & Edit */}
                              <div className="py-1">
                                <Link
                                  to={`/team/${u.id}`}
                                  onClick={() => setActiveDropdownUserId(null)}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                                  <span>View Profile</span>
                                </Link>

                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(u)}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-slate-400" />
                                  <span>Edit User</span>
                                </button>
                              </div>

                              {/* Group 2: Role & Supervisor & Password */}
                              <div className="py-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenResetPassword(u)}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-sky-600" />
                                  <span>Reset Password</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(u)}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Shield className="w-3.5 h-3.5 text-purple-600" />
                                  <span>Change Role</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(u)}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Users className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Change Supervisor</span>
                                </button>
                              </div>

                              {/* Group 3: Destructive / Status Actions */}
                              {!isSelf && (
                                <div className="py-1">
                                  {u.isActive ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleStatus(u)}
                                      className="w-full px-3 py-1.5 text-xs text-amber-700 hover:bg-amber-50 flex items-center gap-2 cursor-pointer transition-colors"
                                    >
                                      <UserX className="w-3.5 h-3.5 text-amber-600" />
                                      <span>Deactivate</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleStatus(u)}
                                      className="w-full px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer transition-colors"
                                    >
                                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Reactivate</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveDropdownUserId(null);
                                      setDeletingUser(u);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                    <span>Delete User</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. Pagination Footer */}
        {totalFiltered > 0 && (
          <div className="p-3.5 border-t border-slate-200/90 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/60">
            <div>
              Showing <strong className="text-slate-800">{startIndex + 1}</strong>–
              <strong className="text-slate-800">{endIndex}</strong> of{' '}
              <strong className="text-slate-800">{totalFiltered}</strong> users
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">
                Page {currentPage} of {totalPages}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 border border-slate-200 rounded-lg hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                  title="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 border border-slate-200 rounded-lg hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                  title="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 6. System Settings & Permissions Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900">
                  Allow Employee-to-Employee Enquiry Forwarding
                </h3>
                <span
                  className={`inline-flex items-center px-2 py-0.2 rounded-full text-[10px] font-bold ${
                    allowEmployeeReassignment
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {allowEmployeeReassignment ? 'ACTIVE' : 'DISABLED'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-2xl leading-relaxed">
                When enabled, active employees can forward their assigned enquiries directly to peer active employees. Forwarding up the hierarchy to Managers or Admins remains strictly prohibited.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleForwarding()}
              disabled={isUpdatingSettings || isLoadingSettings}
              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden disabled:opacity-50 ${
                allowEmployeeReassignment ? 'bg-brand-600' : 'bg-slate-300'
              }`}
            >
              <span className="sr-only">Toggle employee forwarding</span>
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                  allowEmployeeReassignment ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <span className="text-xs font-semibold text-slate-700 min-w-[50px]">
              {allowEmployeeReassignment ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </div>
      </div>

      {/* MODAL 1: Create User */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-brand-600" />
                <h3 className="font-bold text-slate-900 text-sm">Create New CRM User</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAddUserSubmit(e)} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Sharma"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="rahul@hbpolytech.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Initial Password
                </label>
                <div className="relative">
                  <input
                    type={showModalPassword ? 'text' : 'password'}
                    required
                    placeholder="Min 8 characters"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full pl-3 pr-10 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalPassword(!showModalPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                    aria-label={showModalPassword ? 'Hide password' : 'Show password'}
                  >
                    {showModalPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Minimum 8 characters.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={formData.role}
                    onChange={(e) => {
                      const newRole = e.target.value as Role;
                      setFormData({
                        ...formData,
                        role: newRole,
                        supervisorId: newRole === 'EMPLOYEE' ? formData.supervisorId : '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none bg-white cursor-pointer"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Supervisor {formData.role !== 'EMPLOYEE' && '(N/A)'}
                  </label>
                  <select
                    disabled={formData.role !== 'EMPLOYEE'}
                    value={formData.supervisorId || ''}
                    onChange={(e) => setFormData({ ...formData, supervisorId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none bg-white disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <option value="">No Supervisor (Direct)</option>
                    {supervisorCandidates.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} ({sup.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingUser}
                  className="px-4 py-2 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingUser && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit User / Change Role / Change Supervisor */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-brand-600" />
                <h3 className="font-bold text-slate-900 text-sm">Edit User Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleEditUserSubmit(e)} className="p-6 space-y-4">
              {editModalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editModalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  disabled
                  value={editingUser.email}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-100 text-slate-500 cursor-not-allowed font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">Email / username cannot be altered.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                  <select
                    disabled={editingUser.id === currentUser?.id}
                    value={editFormData.role}
                    onChange={(e) => {
                      const newRole = e.target.value as Role;
                      setEditFormData({
                        ...editFormData,
                        role: newRole,
                        supervisorId: newRole === 'EMPLOYEE' ? editFormData.supervisorId : '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none bg-white disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {editingUser.id === currentUser?.id && (
                    <p className="text-[10px] text-slate-400 mt-0.5">Cannot change your own role.</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Supervisor {editFormData.role !== 'EMPLOYEE' && '(N/A)'}
                  </label>
                  <select
                    disabled={editFormData.role !== 'EMPLOYEE'}
                    value={editFormData.supervisorId || ''}
                    onChange={(e) => setEditFormData({ ...editFormData, supervisorId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none bg-white disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <option value="">No Supervisor (Direct)</option>
                    {supervisorCandidates
                      .filter((sup) => sup.id !== editingUser.id)
                      .map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name} ({sup.role})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-4 py-2 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingEdit && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Deactivation Confirmation */}
      {confirmingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Deactivate User Account?</h3>
                <p className="text-xs text-slate-500">
                  Target: <span className="font-semibold text-slate-800">{confirmingUser.name}</span> ({confirmingUser.email})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
              Deactivating this account will <strong>immediately revoke all active refresh tokens</strong>. 
              The user will be immediately signed out and blocked from logging in until an Administrator reactivates the account.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmingUser(null)}
                disabled={isUpdatingStatus}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeStatusChange(confirmingUser.id, false)}
                disabled={isUpdatingStatus}
                className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {isUpdatingStatus && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Deactivation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Permanent Delete Confirmation */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Permanently Delete User?</h3>
                <p className="text-xs text-slate-500">
                  Target: <span className="font-semibold text-slate-800">{deletingUser.name}</span> ({deletingUser.email})
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 leading-relaxed bg-rose-50/50 p-3 rounded-xl border border-rose-200/80 space-y-2">
              <p>
                <strong>Warning:</strong> This action is <strong>permanent</strong> and cannot be undone. 
                The user account, notifications, and login sessions will be purged immediately.
              </p>
              <p className="text-[11px] text-slate-500">
                Note: If this user already has historical records (such as enquiries, activities, quotations, or status logs), the system will prevent deletion to preserve business audit integrity and recommend deactivation instead.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                disabled={isDeletingUser}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeDeleteUser()}
                disabled={isDeletingUser}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeletingUser && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Reset Password */}
      {resettingPasswordUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Manage User Password</h3>
                  <p className="text-xs text-slate-500">
                    Target: <span className="font-semibold text-slate-800">{resettingPasswordUser.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResettingPasswordUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Name:</span>
                <span className="font-semibold text-slate-800">{resettingPasswordUser.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Username / Email:</span>
                <span className="font-semibold text-slate-800 font-mono">{resettingPasswordUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assigned Role:</span>
                <span className="font-semibold text-slate-800">{resettingPasswordUser.role}</span>
              </div>
            </div>

            <form onSubmit={executeResetPassword} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">New Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      const rand = generateSecurePassword();
                      setNewPasswordInput(rand);
                      setShowResetPassword(true);
                      setCopiedCredentials(false);
                    }}
                    className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Strong Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Enter at least 8 characters"
                    className="w-full px-3 py-2 pr-10 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(!showResetPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showResetPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Minimum 8 characters. Active sessions for this account will be logged out.
                </p>
              </div>

              {/* 1-Click Copy Credentials */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyCredentials()}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copiedCredentials ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-bold">Username & Password Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Copy Username & Password to Clipboard</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResettingPasswordUser(null)}
                  disabled={isUpdatingPassword}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPassword || newPasswordInput.trim().length < 8}
                  className="px-4 py-2 text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isUpdatingPassword && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Set New Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersPage;

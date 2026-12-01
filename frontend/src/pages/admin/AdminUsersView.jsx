import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, Search, UserCheck, UserPlus, UserX } from 'lucide-react';
import { adminApi } from '../../services/domainServices';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, LoadingSpinner, Modal } from '../../components/CommonStates';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';

export default function AdminUsersView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showCreateMgr, setShowCreateMgr] = useState(searchParams.get('create') === 'manager');
  const [mgrForm, setMgrForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [editUser, setEditUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, size: 12 };
      if (roleFilter) params.role = roleFilter;
      if (activeFilter !== '') params.active = activeFilter === 'true';
      if (search.trim()) params.search = search.trim();
      const res = await adminApi.getUsers(params);
      setPageData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, activeFilter, search, toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreateManager = async (e) => {
    e.preventDefault();
    if (!mgrForm.fullName || !mgrForm.email || !mgrForm.phone || mgrForm.password.length < 8) {
      toast.error('Provide valid manager details and an 8+ character password.');
      return;
    }
    setSubmitting(true);
    try {
      await adminApi.createManager(mgrForm);
      toast.success('Operations Manager created.');
      setShowCreateMgr(false);
      setMgrForm({ fullName: '', email: '', phone: '', password: '' });
      setSearchParams({});
      fetchUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setSubmitting(true);
    try {
      await adminApi.updateUser(editUser.userId, {
        fullName: editUser.fullName,
        phone: editUser.phone,
        isActive: editUser.isActive,
      });
      toast.success('User account updated.');
      setEditUser(null);
      fetchUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u) => {
    try {
      await adminApi.setUserStatus(u.userId, !u.isActive);
      toast.success(`${u.fullName} ${!u.isActive ? 'activated' : 'deactivated'}.`);
      fetchUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search name, email, phone..."
              className="input-field pl-9 w-60 py-2 text-xs"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(0);
            }}
            className="input-field w-40 py-2 text-xs"
          >
            <option value="">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="MANAGER">Manager</option>
            <option value="DRIVER">Driver</option>
            <option value="CUSTOMER">Customer</option>
          </select>
          <select
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
              setPage(0);
            }}
            className="input-field w-36 py-2 text-xs"
          >
            <option value="">All Status</option>
            <option value="true">Active Only</option>
            <option value="false">Deactivated</option>
          </select>
        </div>

        <button type="button" onClick={() => setShowCreateMgr(true)} className="btn-primary text-xs py-2">
          <UserPlus className="h-4 w-4" /> Create Manager
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading user accounts..." />
      ) : !pageData?.content?.length ? (
        <EmptyState title="No matching users" description="Adjust role or search filters." />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageData.content.map((u) => (
                  <tr key={u.userId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{u.fullName}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{u.phone}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.role} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setEditUser({ ...u })}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        {u.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5 text-rose-600" /> Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" /> Activate
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {pageData.page + 1} of {Math.max(1, pageData.totalPages)} ({pageData.totalElements} users)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pageData.last}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Manager Modal */}
      <Modal
        open={showCreateMgr}
        onClose={() => setShowCreateMgr(false)}
        title="Create Operations Manager"
        subtitle="Provision a new regional manager account"
      >
        <form onSubmit={handleCreateManager} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={mgrForm.fullName}
              onChange={(e) => setMgrForm({ ...mgrForm, fullName: e.target.value })}
              className="input-field"
              placeholder="Vikram Malhotra"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={mgrForm.email}
              onChange={(e) => setMgrForm({ ...mgrForm, email: e.target.value })}
              className="input-field"
              placeholder="ops.manager@logitrack.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="tel"
              required
              value={mgrForm.phone}
              onChange={(e) => setMgrForm({ ...mgrForm, phone: e.target.value })}
              className="input-field"
              placeholder="+91-9810020099"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={mgrForm.password}
              onChange={(e) => setMgrForm({ ...mgrForm, password: e.target.value })}
              className="input-field"
              placeholder="Minimum 8 characters"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreateMgr(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Saving...' : 'Create Manager'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title="Edit User Account"
        subtitle={editUser?.email}
      >
        {editUser && (
          <form onSubmit={handleUpdateUser} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editUser.fullName}
                onChange={(e) => setEditUser({ ...editUser, fullName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                required
                value={editUser.phone}
                onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })}
                className="input-field"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(editUser.isActive)}
                onChange={(e) => setEditUser({ ...editUser, isActive: e.target.checked })}
              />
              Account Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditUser(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}


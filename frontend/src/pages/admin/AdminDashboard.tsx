import { useMemo, useState } from "react";
import { teamsApi, usersApi } from "../../api";
import { errorMessage } from "../../api/client";
import { IconEdit, IconPlus, IconSearch, IconShield, IconTasks, IconTeam, IconTrash, IconUsers } from "../../components/Icons";
import { ConfirmDialog } from "../../components/Modal";
import UserFormModal from "../../components/UserFormModal";
import { EmptyState, ErrorAlert, PageHeader, Spinner, StatCard, formatDate } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { ROLE_LABELS, roleLabel, type Role, type User } from "../../types";

const ROLE_BADGE: Record<Role, string> = {
  admin: "bg-ink text-white",
  lead: "bg-brand-50 text-brand",
  member: "bg-gray-100 text-gray-700",
};

export default function AdminDashboard() {
  const { user: me } = useAuth();
  const stats = useAsync(() => usersApi.stats(), []);
  const users = useAsync(() => usersApi.list(), []);
  const teams = useAsync(() => teamsApi.list(), []);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const refresh = () => {
    stats.reload();
    users.reload();
    teams.reload();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users.data ?? []).filter(
      (u) =>
        (!roleFilter || u.role === roleFilter) &&
        (!statusFilter || u.is_active === (statusFilter === "active")) &&
        (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.team?.name.toLowerCase().includes(q)),
    );
  }, [users.data, query, roleFilter, statusFilter]);

  // Mirrors the backend rules: only the Super Admin manages admin accounts (a regular admin can't edit
  // their own either); the Super Admin's own account is set from .env only (no edit, no delete).
  const isSuper = !!me?.is_super_admin;
  const canEdit = (u: User) => !u.is_super_admin && (u.role !== "admin" || isSuper);
  const canDelete = (u: User) => u.id !== me?.id && !u.is_super_admin && (u.role !== "admin" || isSuper);

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await usersApi.remove(deleting.id);
      setDeleting(null);
      refresh();
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const s = stats.data;

  return (
    <div className="space-y-8">
      {/* Summary */}
      {stats.error ? (
        <ErrorAlert message={stats.error} onRetry={stats.reload} />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
          <StatCard label="Total Users" value={s?.total_users ?? "-"} icon={<IconUsers />} />
          <StatCard label="Total Teams" value={s?.total_teams ?? "-"} icon={<IconTeam />} tone="blue" />
          <StatCard label="Admins" value={s?.total_admins ?? "-"} icon={<IconShield />} tone="gray" />
          <StatCard label="Team Leads" value={s?.total_leads ?? "-"} icon={<IconUsers />} tone="amber" />
          <StatCard label="Members" value={s?.total_members ?? "-"} icon={<IconUsers />} tone="green" />
          <StatCard label="Total Tasks" value={s?.total_tasks ?? "-"} icon={<IconTasks />} />
        </div>
      )}


      {/* User management */}
      <section>
        <PageHeader
          title="User Management"
          subtitle="Create accounts, assign roles and teams, or deactivate users."
          actions={
            <button className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}>
              <IconPlus /> Add User
            </button>
          }
        />
        <div className="card">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
            <div className="relative flex-1">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input className="input pl-9" placeholder="Search by name, email or team..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
            </div>
            <select className="input sm:w-44" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as Role | "")} aria-label="Filter by role">
              <option value="">All roles</option>
              {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <select className="input sm:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {users.error ? (
            <div className="p-4"><ErrorAlert message={users.error} onRetry={users.reload} /></div>
          ) : users.loading && !users.data ? (
            <Spinner label="Loading users..." />
          ) : filtered.length === 0 ? (
            <EmptyState title="No users found" description={query || roleFilter || statusFilter ? "Try a different search or filter." : "Add your first user to get started."} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-cream text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Team</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((u) => (
                    <tr key={u.id} className="hover:bg-cream/60">
                      <td className="px-4 py-3 font-medium">{u.name}{u.id === me?.id && <span className="ml-1 text-xs text-ink-muted">(you)</span>}</td>
                      <td className="px-4 py-3 text-ink-muted">{u.email}</td>
                      <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${u.is_super_admin ? "bg-brand text-white" : ROLE_BADGE[u.role]}`}>{roleLabel(u)}</span></td>
                      <td className="px-4 py-3">{u.team?.name ?? <span className="text-ink-muted">-</span>}</td>
                      <td className="px-4 py-3">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${u.is_active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{formatDate(u.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex min-h-8 items-center justify-end gap-1">
                          {canEdit(u) && (
                            <button className="icon-btn" onClick={() => { setEditing(u); setFormOpen(true); }} aria-label={`Edit ${u.name}`} title="Edit"><IconEdit /></button>
                          )}
                          {canDelete(u) && (
                            <button className="icon-btn hover:bg-red-50! hover:text-red-600!" onClick={() => { setDeleteError(null); setDeleting(u); }} aria-label={`Delete ${u.name}`} title="Delete"><IconTrash /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <UserFormModal
        open={formOpen}
        user={editing}
        teams={teams.data ?? []}
        currentUser={me}
        onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); refresh(); }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Delete user"
        message={
          <>
            Permanently delete <strong className="text-ink">{deleting?.name}</strong>? Tasks assigned to this user will also be deleted.
            To keep their history, edit the user and mark them inactive instead.
          </>
        }
        busy={busy}
        error={deleteError}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

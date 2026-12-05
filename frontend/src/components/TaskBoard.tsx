import { useCallback, useState } from "react";
import { tasksApi, teamsApi, usersApi } from "../api";
import { errorMessage } from "../api/client";
import { useAsync, useDebounced } from "../hooks/useAsync";
import { STATUS_LABELS, type Task, type TaskFilters, type TaskStatus } from "../types";
import { IconEdit, IconEye, IconPlus, IconSearch, IconSortAsc, IconSortDesc, IconTrash } from "./Icons";
import Modal, { ConfirmDialog } from "./Modal";
import TaskFormModal from "./TaskFormModal";
import { EmptyState, ErrorAlert, PageHeader, Spinner, StatusBadge, formatDate, formatDateTime } from "./ui";

interface Props {
  title: string;
  canEdit?: boolean; // lead: add / full edit / delete
  canUpdateProgress?: boolean; // member: edit status + remarks only
  showTeam?: boolean; // admin: show team column + team filter
  onChanged?: () => void; // e.g. refresh dashboard stats
  onlyAssignedTo?: number; // "My Tasks": lock the list to one assignee (hides the member filter and Add button)
}

/**
 * Task table with search, filters, sort, view details and (for leads) add/edit/delete.
 * Reused by the Lead, Member and Admin views.
 */
export default function TaskBoard({ title, canEdit = false, canUpdateProgress = false, showTeam = false, onChanged, onlyAssignedTo }: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [assignedTo, setAssignedTo] = useState<number | "">("");
  const [teamId, setTeamId] = useState<number | "">("");
  const [sortBy, setSortBy] = useState<NonNullable<TaskFilters["sort_by"]>>("due_date");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const debouncedSearch = useDebounced(search);

  const tasks = useAsync(
    () => tasksApi.list({ search: debouncedSearch, status, assigned_to: onlyAssignedTo ?? assignedTo, team_id: teamId, sort_by: sortBy, order }),
    [debouncedSearch, status, assignedTo, teamId, sortBy, order, onlyAssignedTo],
  );
  const members = useAsync(() => usersApi.list(), []);
  const teams = useAsync(() => (showTeam ? teamsApi.list() : Promise.resolve([])), [showTeam]);

  const [viewing, setViewing] = useState<Task | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const refreshAll = useCallback(() => {
    tasks.reload();
    onChanged?.();
  }, [tasks, onChanged]);

  // Only active, non-admin users (optionally limited to the selected team) can be assignees.
  const memberOptions = (members.data ?? []).filter(
    (u) => u.role !== "admin" && u.is_active && (teamId === "" || u.team_id === teamId),
  );

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await tasksApi.remove(deleting.id);
      setDeleting(null);
      refreshAll();
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setDeleteBusy(false);
    }
  };

  const hasFilters = search || status || assignedTo || teamId;
  const clearFilters = () => {
    setSearch("");
    setStatus("");
    setAssignedTo("");
    setTeamId("");
  };

  const list = tasks.data ?? [];

  return (
    <section>
      <PageHeader
        title={title}
        subtitle={tasks.data ? `${list.length} task${list.length === 1 ? "" : "s"}` : undefined}
        actions={
          canEdit && !onlyAssignedTo && (
            <button
              className="btn-primary"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <IconPlus /> Add Task
            </button>
          )
        }
      />

      <div className="card">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              className="input pl-9"
              placeholder={onlyAssignedTo ? "Search my tasks or remarks..." : "Search tasks, remarks or assignee..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search tasks"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
            {showTeam && (
              <select className="input sm:w-40" value={teamId} onChange={(e) => { setTeamId(e.target.value ? Number(e.target.value) : ""); setAssignedTo(""); }} aria-label="Filter by team">
                <option value="">All teams</option>
                {(teams.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            )}
            <select className="input sm:w-40" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus | "")} aria-label="Filter by status">
              <option value="">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            {!onlyAssignedTo && (
              <select className="input sm:w-44" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value ? Number(e.target.value) : "")} aria-label="Filter by assignee">
                <option value="">All members</option>
                {memberOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            )}
            <div className="col-span-2 flex gap-2 sm:col-span-1">
              <select className="input sm:w-40" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Sort by">
                <option value="due_date">Sort: Due date</option>
                <option value="assigned_date">Sort: Assigned date</option>
                {/* Admin only; leads and members sort by due or assigned date. */}
                {showTeam && <option value="created_at">Sort: Recently added</option>}
              </select>
              <button
                className="btn-secondary px-3"
                onClick={() => setOrder((o) => (o === "asc" ? "desc" : "asc"))}
                title={order === "asc" ? "Ascending (oldest first)" : "Descending (newest first)"}
                aria-label="Toggle sort order"
              >
                {order === "asc" ? <IconSortAsc /> : <IconSortDesc />}
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        {tasks.error ? (
          <div className="p-4"><ErrorAlert message={tasks.error} onRetry={tasks.reload} /></div>
        ) : tasks.loading && !tasks.data ? (
          <Spinner label="Loading tasks..." />
        ) : list.length === 0 ? (
          <EmptyState
            title={hasFilters ? "No tasks match your filters" : onlyAssignedTo ? "Nothing assigned to you" : "No tasks yet"}
            description={hasFilters ? "Try a different search or clear the filters." : onlyAssignedTo ? "Tasks assigned to you will appear here." : canEdit ? "Create the first task for your team." : "Tasks assigned to your team will appear here."}
            action={hasFilters ? <button className="btn-secondary" onClick={clearFilters}>Clear filters</button> : undefined}
          />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${tasks.loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-cream text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Task</th>
                  {showTeam && <th className="px-4 py-3 font-medium">Team</th>}
                  {!onlyAssignedTo && <th className="px-4 py-3 font-medium">Assigned To</th>}
                  <th className="px-4 py-3 font-medium">Assigned By</th>
                  <th className="px-4 py-3 font-medium">Assigned Date</th>
                  <th className="px-4 py-3 font-medium">Due Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Remarks</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((t) => {
                  return (
                    <tr key={t.id} className="hover:bg-cream/60">
                      <td className="max-w-56 px-4 py-3 font-medium text-ink"><span className="line-clamp-2">{t.title}</span></td>
                      {showTeam && <td className="px-4 py-3 text-ink-muted">{t.team.name}</td>}
                      {!onlyAssignedTo && <td className="whitespace-nowrap px-4 py-3">{t.assignee.name}</td>}
                      <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{t.assigner?.name ?? "-"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{formatDate(t.assigned_date)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{formatDate(t.due_date)}</td>
                      <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                      <td className="max-w-48 px-4 py-3 text-ink-muted"><span className="line-clamp-1">{t.remarks || "-"}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button className="icon-btn" onClick={() => setViewing(t)} aria-label={`View task ${t.id}`} title="View details"><IconEye /></button>
                          {(canEdit || canUpdateProgress) && (
                            <button className="icon-btn" onClick={() => { setEditing(t); setFormOpen(true); }} aria-label={`Edit task ${t.id}`} title="Edit"><IconEdit /></button>
                          )}
                          {canEdit && (
                            <>
                              <button className="icon-btn hover:bg-red-50! hover:text-red-600!" onClick={() => { setDeleteError(null); setDeleting(t); }} aria-label={`Delete task ${t.id}`} title="Delete"><IconTrash /></button>
                            </>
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
      </div>

      {/* Details */}
      <Modal open={!!viewing} title={viewing ? `Task #${viewing.id}` : ""} onClose={() => setViewing(null)}>
        {viewing && (
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2"><dt className="text-ink-muted">Task</dt><dd className="mt-0.5 font-medium">{viewing.title}</dd></div>
            <div><dt className="text-ink-muted">Assigned To</dt><dd className="mt-0.5">{viewing.assignee.name}<br /><span className="text-xs text-ink-muted">{viewing.assignee.email}</span></dd></div>
            <div><dt className="text-ink-muted">Assigned By</dt><dd className="mt-0.5">{viewing.assigner?.name ?? "-"}</dd></div>
            <div><dt className="text-ink-muted">Assigned Date</dt><dd className="mt-0.5">{formatDate(viewing.assigned_date)}</dd></div>
            <div><dt className="text-ink-muted">Due Date</dt><dd className="mt-0.5">{formatDate(viewing.due_date)}</dd></div>
            <div><dt className="text-ink-muted">Status</dt><dd className="mt-1"><StatusBadge status={viewing.status} /></dd></div>
            <div><dt className="text-ink-muted">Team</dt><dd className="mt-0.5">{viewing.team.name}</dd></div>
            <div className="sm:col-span-2"><dt className="text-ink-muted">Remarks</dt><dd className="mt-0.5 whitespace-pre-wrap">{viewing.remarks || "-"}</dd></div>
            <div className="text-xs text-ink-muted sm:col-span-2">Last updated {formatDateTime(viewing.updated_at)}</div>
          </dl>
        )}
      </Modal>

      {(canEdit || canUpdateProgress) && (
        <TaskFormModal
          open={formOpen}
          task={editing}
          members={memberOptions}
          progressOnly={!canEdit}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            refreshAll();
          }}
        />
      )}
      {canEdit && (
        <>
          <ConfirmDialog
            open={!!deleting}
            title="Delete task"
            message={<>Delete <strong className="text-ink">{deleting?.title}</strong>? This cannot be undone.</>}
            busy={deleteBusy}
            error={deleteError}
            onConfirm={confirmDelete}
            onClose={() => setDeleting(null)}
          />
        </>
      )}
    </section>
  );
}

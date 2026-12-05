import { useState, type FormEvent } from "react";
import { teamsApi } from "../../api";
import { errorMessage } from "../../api/client";
import { IconEdit, IconPlus, IconTrash } from "../../components/Icons";
import Modal, { ConfirmDialog } from "../../components/Modal";
import { EmptyState, ErrorAlert, Field, PageHeader, Spinner, formatDate } from "../../components/ui";
import { useAsync } from "../../hooks/useAsync";
import type { Team } from "../../types";

export default function TeamsPage() {
  const teams = useAsync(() => teamsApi.list(), []);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Team | null>(null);
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Team | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openForm = (team: Team | null) => {
    setEditing(team);
    setName(team?.name ?? "");
    setFormError(null);
    setFormOpen(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError("Team name must be at least 2 characters");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) await teamsApi.update(editing.id, name.trim());
      else await teamsApi.create(name.trim());
      setFormOpen(false);
      teams.reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    setDeleteError(null);
    try {
      await teamsApi.remove(deleting.id);
      setDeleting(null);
      teams.reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <PageHeader
        title="Teams"
        subtitle="Teams group leads and members. Users are added to teams from the user management screen."
        actions={<button className="btn-primary" onClick={() => openForm(null)}><IconPlus /> Add Team</button>}
      />
      <div className="card">
        {teams.error ? (
          <div className="p-4"><ErrorAlert message={teams.error} onRetry={teams.reload} /></div>
        ) : teams.loading && !teams.data ? (
          <Spinner label="Loading teams..." />
        ) : !teams.data?.length ? (
          <EmptyState title="No teams yet" description="Create a team, or create one while adding a user." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-cream text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Team</th>
                  <th className="px-4 py-3 font-medium">Users</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {teams.data.map((t) => (
                  <tr key={t.id} className="hover:bg-cream/60">
                    <td className="px-4 py-3 font-medium">{t.name}</td>
                    <td className="px-4 py-3 tabular-nums">{t.member_count}</td>
                    <td className="px-4 py-3 text-ink-muted">{formatDate(t.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button className="icon-btn" onClick={() => openForm(t)} aria-label={`Rename ${t.name}`} title="Rename"><IconEdit /></button>
                        <button className="icon-btn hover:bg-red-50! hover:text-red-600!" onClick={() => { setDeleteError(null); setDeleting(t); }} aria-label={`Delete ${t.name}`} title="Delete"><IconTrash /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editing ? "Rename Team" : "Add Team"}
        onClose={() => setFormOpen(false)}
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="team-form" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </>
        }
      >
        <form id="team-form" onSubmit={save} noValidate>
          <Field label="Team Name" htmlFor="team-name" error={formError ?? undefined}>
            <input id="team-name" className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete team"
        message={<>Delete <strong className="text-ink">{deleting?.name}</strong>? Teams that still have users cannot be deleted.</>}
        busy={saving}
        error={deleteError}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </section>
  );
}

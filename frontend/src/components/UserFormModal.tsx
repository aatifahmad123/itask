import { useEffect, useState, type FormEvent } from "react";
import { usersApi } from "../api";
import { errorMessage } from "../api/client";
import { ROLE_LABELS, type Role, type Team, type User, type UserInput } from "../types";
import Modal from "./Modal";
import PasswordInput from "./PasswordInput";
import { ErrorAlert, Field } from "./ui";

interface Props {
  open: boolean;
  user: User | null; // null = create
  teams: Team[];
  currentUser: User | null;
  onClose: () => void;
  onSaved: () => void;
}

const NEW_TEAM = "__new__";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function UserFormModal({ open, user, teams, currentUser, onClose, onSaved }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [teamChoice, setTeamChoice] = useState<string>(""); // team id, "" or NEW_TEAM
  const [newTeamName, setNewTeamName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isSelf = !!user && user.id === currentUser?.id;
  // Your own password is changed on the Profile page. (The Super Admin's account is never edited here.)
  const showPassword = !user || !isSelf;
  // Only the Super Admin can make someone an admin.
  const roleOptions = (Object.keys(ROLE_LABELS) as Role[]).filter(
    (r) => r !== "admin" || currentUser?.is_super_admin || user?.role === "admin",
  );

  useEffect(() => {
    if (!open) return;
    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
    setPassword("");
    setRole(user?.role ?? "member");
    setTeamChoice(user?.team_id ? String(user.team_id) : teams.length ? "" : NEW_TEAM);
    setNewTeamName("");
    setIsActive(user?.is_active ?? true);
    setErrors({});
    setServerError(null);
  }, [open, user, teams.length]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Full name must be at least 2 characters";
    if (!EMAIL_RE.test(email.trim())) e.email = "Enter a valid email address";
    if (!user && password.length < 8) e.password = "Password must be at least 8 characters";
    if (user && password && password.length < 8) e.password = "New password must be at least 8 characters";
    if (role !== "admin") {
      if (teamChoice === NEW_TEAM && newTeamName.trim().length < 2) e.team = "Enter a team name (min 2 characters)";
      if (teamChoice === "") e.team = "Leads and members must belong to a team";
    }
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    const payload: UserInput = { name: name.trim(), email: email.trim(), role };
    if (role === "admin") payload.team_id = null; // admins are not bound to a team
    else if (teamChoice === NEW_TEAM) payload.team_name = newTeamName.trim();
    else payload.team_id = teamChoice ? Number(teamChoice) : null;
    if (password) payload.password = password;
    if (user) payload.is_active = isActive;

    setSaving(true);
    setServerError(null);
    try {
      if (user) await usersApi.update(user.id, payload);
      else await usersApi.create(payload);
      onSaved();
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={user ? "Edit User" : "Add User"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="user-form" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : user ? "Save Changes" : "Create User"}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-4" noValidate>
        {serverError && <ErrorAlert message={serverError} />}
        <Field label="Full Name" htmlFor="u-name" error={errors.name}>
          <input id="u-name" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Email" htmlFor="u-email" error={errors.email}>
          <input id="u-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {showPassword ? (
          <Field label={user ? "New Password (leave blank to keep current)" : "Initial Password"} htmlFor="u-password" error={errors.password}>
            <PasswordInput id="u-password" autoComplete="new-password" value={password} onChange={setPassword} placeholder="At least 8 characters" maxLength={128} />
          </Field>
        ) : (
          <p className="rounded-lg border border-line bg-cream px-3 py-2 text-xs text-ink-muted">
            To change your own password, use your Profile page.
          </p>
        )}
        <Field label="Role" htmlFor="u-role">
          <select id="u-role" className="input" value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as Role)}>
            {roleOptions.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
          {isSelf && <p className="mt-1 text-xs text-ink-muted">You cannot change your own role.</p>}
        </Field>
        {/* Admins are not bound to a team. */}
        {role !== "admin" && (
          <Field label="Team" htmlFor="u-team" error={errors.team}>
            <select id="u-team" className="input" value={teamChoice} onChange={(e) => setTeamChoice(e.target.value)}>
              <option value="">Select a team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
              <option value={NEW_TEAM}>+ Create new team...</option>
            </select>
            {teamChoice === NEW_TEAM && (
              <input className="input mt-2" placeholder="New team name" value={newTeamName} maxLength={100} onChange={(e) => setNewTeamName(e.target.value)} aria-label="New team name" />
            )}
          </Field>
        )}
        {user && !isSelf && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Account active (inactive users cannot log in)
          </label>
        )}
      </form>
    </Modal>
  );
}

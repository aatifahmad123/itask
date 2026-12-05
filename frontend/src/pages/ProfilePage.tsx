import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { meApi } from "../api";
import { errorMessage } from "../api/client";
import PasswordInput from "../components/PasswordInput";
import { Avatar, ErrorAlert, Field, PRESET_AVATARS, formatDate } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { roleLabel, type User } from "../types";

const AVATAR_SIZE = 256; // px, square
const MAX_UPLOAD_MB = 5; // size of the original file the user picks
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];

/** Center-crop an image file to a square and shrink it to a small JPEG data URL. */
function toAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = AVATAR_SIZE;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff"; // JPEG has no transparency
      ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
      ctx.drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        AVATAR_SIZE,
        AVATAR_SIZE,
      );
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image could not be read. Try a different file."));
    };
    img.src = url;
  });
}

function PhotoSection() {
  const { user, setCurrentUser } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  const run = async (action: () => Promise<User>) => {
    setBusy(true);
    setError(null);
    try {
      setCurrentUser(await action());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return setError("Choose a PNG, JPEG or WebP image.");
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return setError(`Image must be smaller than ${MAX_UPLOAD_MB} MB.`);
    run(async () => meApi.setAvatar(await toAvatarDataUrl(file)));
  };

  const onChoosePreset = (src: string) => {
    if (src !== user.avatar) run(() => meApi.setAvatar(src));
  };

  return (
    <section className="p-5">
      <h2 className="font-semibold text-ink">Profile photo</h2>
      <p className="text-sm text-ink-muted">Pick an avatar or upload your own photo. Shown at the top right of every page.</p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <Avatar name={user.name} src={user.avatar} size="lg" />
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => fileInput.current?.click()}>
              {busy ? "Saving..." : "Upload your own"}
            </button>
            {user.avatar && (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(meApi.removeAvatar)}>
                Remove
              </button>
            )}
          </div>
          <p className="text-xs text-ink-muted">PNG, JPEG or WebP, up to {MAX_UPLOAD_MB} MB. It is cropped to a square.</p>
          <input ref={fileInput} type="file" accept={ACCEPTED.join(",")} className="hidden" onChange={onPick} />
        </div>
      </div>

      <p className="mt-5 mb-3 text-sm font-medium text-ink">Or choose an avatar</p>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Built-in avatars">
        {PRESET_AVATARS.map((a) => {
          const selected = user.avatar === a.src;
          return (
            <button
              key={a.name}
              type="button"
              disabled={busy}
              onClick={() => onChoosePreset(a.src)}
              aria-pressed={selected}
              aria-label={`Use the ${a.name} avatar`}
              title={a.name[0]!.toUpperCase() + a.name.slice(1)}
              className={`rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60 ${
                selected ? "ring-2 ring-brand ring-offset-2" : "hover:scale-105"
              }`}
            >
              <Avatar name={a.name} src={a.src} size="md" />
            </button>
          );
        })}
      </div>
      {error && <div className="mt-4"><ErrorAlert message={error} /></div>}
    </section>
  );
}

function AccountCard() {
  const { user } = useAuth();
  if (!user) return null;
  const isAdmin = user.role === "admin"; // admins have no team
  const rows: [string, string][] = [
    ["Name", user.name],
    ["Email", user.email],
    ["Role", roleLabel(user)],
    ...(isAdmin ? [] : ([["Team", user.team?.name ?? "-"]] as [string, string][])),
    ["Member since", formatDate(user.created_at)],
  ];
  return (
    <section className="card p-5">
      <h2 className="font-semibold text-ink">Account details</h2>
      <p className="text-sm text-ink-muted">
        {user.is_super_admin
          ? "As the Super Admin, your name and email can't be changed in the app. You can change your password below."
          : isAdmin
            ? "Managed by the Super Admin. Ask them if anything here needs to change."
            : "Managed by your admin. Ask them if anything here needs to change."}
      </p>
      <dl className={`mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-4" : "lg:grid-cols-5"}`}>
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-ink-muted">{k}</dt>
            <dd className="mt-0.5 text-sm font-medium break-words text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PasswordSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { logout } = useAuth();

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (!current) e.current = "Enter your current password";
    if (next.length < 8) e.next = "New password must be at least 8 characters";
    else if (next === current) e.next = "New password must be different from the current one";
    if (confirm !== next) e.confirm = "Passwords do not match";
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    setServerError(null);
    try {
      await meApi.changePassword(current, next);
      // Every session (this one too) is now logged out: go to the login page (the note above says so).
      logout();
    } catch (err) {
      setServerError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <section className="p-5">
      <h2 className="font-semibold text-ink">Change password</h2>
      <p className="text-sm text-ink-muted">
        After the change, you will be redirected to the login screen to log in with the new password.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        {serverError && <ErrorAlert message={serverError} />}
        <Field label="Current password" htmlFor="pw-current" error={errors.current}>
          <PasswordInput id="pw-current" value={current} onChange={setCurrent} autoComplete="current-password" maxLength={128} />
        </Field>
        <Field label="New password" htmlFor="pw-new" error={errors.next}>
          <PasswordInput id="pw-new" value={next} onChange={setNext} autoComplete="new-password" maxLength={128} />
        </Field>
        <Field label="Confirm new password" htmlFor="pw-confirm" error={errors.confirm}>
          <PasswordInput id="pw-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" maxLength={128} />
        </Field>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving..." : "Change password"}
        </button>
      </form>
    </section>
  );
}

/** My Profile (every role): read-only account details, then one card with photo + change password. */
export default function ProfilePage() {
  return (
    <div className="space-y-6">
      <AccountCard />
      <div className="card grid divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <PhotoSection />
        <PasswordSection />
      </div>
    </div>
  );
}

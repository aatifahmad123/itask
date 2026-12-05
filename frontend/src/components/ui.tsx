/** Small, reusable presentational components. */
import { useState, type ReactNode } from "react";
import { IconAlert } from "./Icons";
import type { TaskStatus } from "../types";
import { STATUS_LABELS } from "../types";

/**
 * iTask logo: the favicon's tick (frontend/public/favicon.svg) without its square.
 * White on orange surfaces (`light`), orange on light surfaces.
 */
export function Logo({ light = false, size = "md", iconOnly = false }: { light?: boolean; size?: "md" | "lg"; iconOnly?: boolean }) {
  const mark = size === "lg" ? "h-9 w-9" : "h-7 w-7";
  const text = size === "lg" ? "text-3xl" : "text-xl";
  return (
    <div className="flex items-center gap-2">
      <svg
        className={`${mark} ${light ? "text-white" : "text-brand"}`}
        viewBox="7 9 18 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M9 16.5l4.5 4.5L23 11.5" />
      </svg>
      {!iconOnly && (
        <span className={`${text} font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
          i<span className={light ? "text-white" : "text-brand"}>Task</span>
        </span>
      )}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/**
 * Built-in avatars in frontend/public/avatars/. `src` is the value stored on the user (the backend accepts
 * exactly these paths); it is the same whatever URL prefix the app runs under; see avatarUrl().
 */
export const PRESET_AVATARS = ["fox", "deer", "koala", "owl", "shark", "cat", "raccoon"].map((name) => ({
  name,
  src: `/avatars/${name}.png`,
}));

/** Browser URL of a stored avatar: built-in "/avatars/x.png" lives under the app's base path (/genai-dev/itask/). */
function avatarUrl(src: string): string {
  return src.startsWith("/avatars/") ? `${import.meta.env.BASE_URL}${src.slice(1)}` : src;
}

const AVATAR_SIZES = { sm: "h-9 w-9 text-sm", base: "h-11 w-11 text-base", md: "h-14 w-14 text-lg", lg: "h-24 w-24 text-3xl" };

/** Profile photo / built-in avatar if the user has one, otherwise their initials. */
export function Avatar({ name, src, size = "sm" }: { name: string; src?: string | null; size?: keyof typeof AVATAR_SIZES }) {
  const box = AVATAR_SIZES[size];
  // If the image cannot be loaded (e.g. a damaged upload), fall back to initials.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && src !== failedSrc) {
    // Built-in avatars are rounded squares with a light edge: zoom in a little so the circle shows only the artwork.
    const preset = src.startsWith("/avatars/");
    return (
      <div className={`${box} shrink-0 overflow-hidden rounded-full bg-brand-50`}>
        <img src={avatarUrl(src)} alt="" onError={() => setFailedSrc(src)} className={`h-full w-full object-cover ${preset ? "scale-[1.18]" : ""}`} />
      </div>
    );
  }
  return (
    <div className={`${box} flex shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand`} aria-hidden>
      {initials(name)}
    </div>
  );
}

export function Spinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-ink-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
      <IconAlert className="mt-0.5 shrink-0" />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button onClick={onRetry} className="font-medium underline hover:no-underline">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
      </div>
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<TaskStatus, string> = {
  not_started: "bg-gray-100 text-gray-700",
  in_progress: "bg-blue-50 text-blue-700",
  completed: "bg-green-50 text-green-700",
  on_hold: "bg-amber-50 text-amber-800",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone = "brand",
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  tone?: "brand" | "green" | "blue" | "amber" | "red" | "gray";
}) {
  const tones = {
    brand: "bg-brand-50 text-brand",
    green: "bg-green-50 text-green-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-600",
    gray: "bg-gray-100 text-gray-600",
  };
  return (
    <div className="card flex items-center gap-3 p-4 sm:gap-4 sm:p-5">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-sm leading-tight text-ink-muted">{label}</p>
        <p className="text-2xl font-semibold tabular-nums text-ink">{value}</p>
      </div>
    </div>
  );
}

export function Field({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Format a YYYY-MM-DD or ISO timestamp as DD/MM/YYYY. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  const d = new Date(value);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Format an ISO timestamp as DD/MM/YYYY HH:MM (local time). */
export function formatDateTime(value: string): string {
  const d = new Date(value);
  return `${formatDate(value)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parse DD/MM/YYYY into YYYY-MM-DD, or return null if it is not a real date. */
export function parseDisplayDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  return `${yyyy}-${mm}-${dd}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

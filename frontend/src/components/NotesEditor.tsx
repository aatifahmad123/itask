import { useEffect, useRef, useState } from "react";
import { meApi } from "../api";
import { errorMessage } from "../api/client";
import { ErrorAlert, Spinner, formatDateTime } from "./ui";

const MAX_LENGTH = 20000; // matches the backend limit
const AUTOSAVE_DELAY = 800; // ms after the last keystroke

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * A single private notes document for the logged-in user.
 * Changes are saved automatically shortly after you stop typing (and when you leave the field).
 */
export default function NotesEditor() {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const savedContent = useRef(""); // what the server currently has
  const latest = useRef(""); // what the textarea currently has
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = () => {
    setLoading(true);
    setLoadError(null);
    meApi
      .getNotes()
      .then((n) => {
        savedContent.current = n.content;
        latest.current = n.content;
        setContent(n.content);
        setUpdatedAt(n.updated_at);
      })
      .catch((e) => setLoadError(errorMessage(e)))
      .finally(() => setLoading(false));
  };

  const save = async () => {
    clearTimeout(timer.current);
    const text = latest.current;
    if (text === savedContent.current) return;
    setSaveState("saving");
    setSaveError(null);
    try {
      const n = await meApi.saveNotes(text);
      savedContent.current = n.content;
      setUpdatedAt(n.updated_at);
      // Only mark as saved if nothing new was typed while the request was in flight.
      setSaveState(latest.current === n.content ? "saved" : "idle");
    } catch (e) {
      setSaveState("error");
      setSaveError(errorMessage(e));
    }
  };

  useEffect(() => {
    load();
    // Warn before closing the tab with unsaved changes; save when leaving the page.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latest.current !== savedContent.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearTimeout(timer.current);
      if (latest.current !== savedContent.current) meApi.saveNotes(latest.current).catch(() => {});
    };
  }, []);

  const onChange = (value: string) => {
    setContent(value);
    latest.current = value;
    setSaveState("idle");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_DELAY);
  };

  const dirty = content !== savedContent.current;
  const status =
    saveState === "saving" ? "Saving..."
    : saveState === "error" ? "Not saved"
    : dirty ? "Unsaved changes"
    : updatedAt ? `Saved ${formatDateTime(updatedAt)}`
    : "Notes are saved automatically";

  return (
    <section className="card flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-ink">My Notes</h2>
          <span className="text-xs text-ink-muted">Private - only you can see these</span>
        </div>
        <span className={`text-xs ${saveState === "error" ? "text-red-600" : "text-ink-muted"}`} aria-live="polite">
          {status}
        </span>
      </div>

      {loading ? (
        <Spinner label="Loading notes..." />
      ) : loadError ? (
        <div className="p-4"><ErrorAlert message={loadError} onRetry={load} /></div>
      ) : (
        <div className="p-4">
          {saveError && (
            <div className="mb-3">
              <ErrorAlert message={saveError} onRetry={save} />
            </div>
          )}
          <textarea
            aria-label="My notes"
            className="input min-h-72 resize-y font-mono text-[13px] leading-relaxed focus:border-line! focus:ring-0!"
            value={content}
            maxLength={MAX_LENGTH}
            onChange={(e) => onChange(e.target.value)}
            onBlur={save}
            placeholder={"Jot down anything useful...\n\n- Meeting notes\n- Things to follow up on\n- Links and reminders"}
          />
          <p className="mt-1 text-right text-xs tabular-nums text-ink-muted">
            {content.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
          </p>
        </div>
      )}
    </section>
  );
}

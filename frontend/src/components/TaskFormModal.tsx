import { useEffect, useState, type FormEvent } from "react";
import { tasksApi } from "../api";
import { errorMessage } from "../api/client";
import { STATUS_LABELS, type Task, type TaskInput, type TaskStatus, type User } from "../types";
import DateInput from "./DateInput";
import Modal from "./Modal";
import { ErrorAlert, Field, formatDate, todayISO } from "./ui";

interface Props {
  open: boolean;
  task: Task | null; // null = create mode
  members: User[];
  /** Member mode: only status and remarks can be changed; other fields are shown read-only. */
  progressOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

type Errors = Partial<Record<keyof TaskInput, string>>;

function emptyForm(): TaskInput {
  const today = todayISO();
  return { title: "", assigned_to: 0, assigned_date: today, due_date: today, status: "not_started", remarks: "" };
}

export default function TaskFormModal({ open, task, members, progressOnly = false, onClose, onSaved }: Props) {
  const [form, setForm] = useState<TaskInput>(emptyForm);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset the form each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    setForm(
      task
        ? {
            title: task.title,
            assigned_to: task.assigned_to,
            assigned_date: task.assigned_date,
            due_date: task.due_date,
            status: task.status,
            remarks: task.remarks ?? "",
          }
        : emptyForm(),
    );
  }, [open, task]);

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): Errors => {
    const e: Errors = {};
    if (form.title.trim().length < 2) e.title = "Task must be at least 2 characters";
    if (!form.assigned_to) e.assigned_to = "Select a team member";
    if (!form.assigned_date) e.assigned_date = "Enter a valid date (DD/MM/YYYY)";
    if (!form.due_date) e.due_date = "Enter a valid date (DD/MM/YYYY)";
    else if (form.assigned_date && form.due_date < form.assigned_date) e.due_date = "Due date cannot be before the assigned date";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = progressOnly ? {} : validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    setServerError(null);
    const payload: TaskInput = { ...form, title: form.title.trim(), remarks: form.remarks?.trim() || null };
    try {
      if (task && progressOnly) await tasksApi.updateProgress(task.id, { status: payload.status, remarks: payload.remarks });
      else if (task) await tasksApi.update(task.id, payload);
      else await tasksApi.create(payload);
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
      title={progressOnly ? "Update Task" : task ? "Edit Task" : "Add Task"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="task-form" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : task ? "Save Changes" : "Create Task"}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4" noValidate>
        {serverError && <ErrorAlert message={serverError} />}
        {progressOnly && task ? (
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-cream p-4 text-sm">
            <div className="col-span-2"><dt className="text-ink-muted">Task</dt><dd className="font-medium">{task.title}</dd></div>
            <div><dt className="text-ink-muted">Assigned To</dt><dd>{task.assignee.name}</dd></div>
            <div><dt className="text-ink-muted">Assigned By</dt><dd>{task.assigner?.name ?? "-"}</dd></div>
            <div><dt className="text-ink-muted">Assigned Date</dt><dd>{formatDate(task.assigned_date)}</dd></div>
            <div><dt className="text-ink-muted">Due Date</dt><dd>{formatDate(task.due_date)}</dd></div>
          </dl>
        ) : (
        <>
        <Field label="Task" htmlFor="title" error={errors.title}>
          <input id="title" className="input" value={form.title} maxLength={255} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Prepare sprint report" autoFocus />
        </Field>
        <Field label="Assigned To" htmlFor="assigned_to" error={errors.assigned_to}>
          <select id="assigned_to" className="input" value={form.assigned_to || ""} onChange={(e) => set("assigned_to", Number(e.target.value))}>
            <option value="">Select a team member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.role === "lead" ? "(Lead)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Assigned Date" htmlFor="assigned_date" error={errors.assigned_date}>
            <DateInput id="assigned_date" value={form.assigned_date} onChange={(v) => set("assigned_date", v)} />
          </Field>
          <Field label="Due Date" htmlFor="due_date" error={errors.due_date}>
            <DateInput id="due_date" value={form.due_date} onChange={(v) => set("due_date", v)} />
          </Field>
        </div>
        </>
        )}
        <Field label="Status" htmlFor="status">
          <select id="status" className="input" value={form.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Remarks" htmlFor="remarks">
          <textarea id="remarks" className="input min-h-24" maxLength={2000} value={form.remarks ?? ""} onChange={(e) => set("remarks", e.target.value)} placeholder="Optional notes" />
        </Field>
      </form>
    </Modal>
  );
}

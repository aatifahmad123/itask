import type { TaskStats } from "../types";
import { STATUS_LABELS } from "../types";
import { IconAlert, IconCheck, IconClock, IconPause, IconTasks } from "./Icons";
import { ErrorAlert, StatCard } from "./ui";

/** Total + one card per task status (exactly as set by the lead). */
export default function TaskStatsRow({
  stats,
  error,
  onRetry,
}: {
  stats: TaskStats | null;
  error: string | null;
  onRetry: () => void;
}) {
  if (error) return <ErrorAlert message={error} onRetry={onRetry} />;
  const v = (n: number | undefined) => n ?? "-";
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      <StatCard label="Total Tasks" value={v(stats?.total)} icon={<IconTasks />} />
      <StatCard label={STATUS_LABELS.not_started} value={v(stats?.not_started)} icon={<IconAlert />} tone="gray" />
      <StatCard label={STATUS_LABELS.in_progress} value={v(stats?.in_progress)} icon={<IconClock />} tone="blue" />
      <StatCard label={STATUS_LABELS.completed} value={v(stats?.completed)} icon={<IconCheck />} tone="green" />
      <StatCard label={STATUS_LABELS.on_hold} value={v(stats?.on_hold)} icon={<IconPause />} tone="amber" />
    </div>
  );
}

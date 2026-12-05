import { tasksApi } from "../../api";
import TaskBoard from "../../components/TaskBoard";
import TaskStatsRow from "../../components/TaskStatsRow";
import { useAsync } from "../../hooks/useAsync";

export default function LeadDashboard() {
  const stats = useAsync(() => tasksApi.stats(), []);
  return (
    <div className="space-y-8">
      <TaskStatsRow stats={stats.data} error={stats.error} onRetry={stats.reload} />
      <TaskBoard title="Task Management" canEdit onChanged={stats.reload} />
    </div>
  );
}

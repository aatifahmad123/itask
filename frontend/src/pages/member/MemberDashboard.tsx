import { tasksApi } from "../../api";
import TaskBoard from "../../components/TaskBoard";
import TaskStatsRow from "../../components/TaskStatsRow";
import { useAsync } from "../../hooks/useAsync";

/** Members can update status and remarks of their team's tasks; no add/delete or full edit (the API enforces this too). */
export default function MemberDashboard() {
  const stats = useAsync(() => tasksApi.stats(), []);
  return (
    <div className="space-y-8">
      <TaskStatsRow stats={stats.data} error={stats.error} onRetry={stats.reload} />
      <TaskBoard title="Team Tasks" canUpdateProgress onChanged={stats.reload} />
    </div>
  );
}

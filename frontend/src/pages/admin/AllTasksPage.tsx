import TaskBoard from "../../components/TaskBoard";

/** Admins can view (but not modify) every team's tasks. */
export default function AllTasksPage() {
  return <TaskBoard title="Tasks across all teams" showTeam />;
}

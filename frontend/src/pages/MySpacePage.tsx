import NotesEditor from "../components/NotesEditor";
import TaskBoard from "../components/TaskBoard";
import { useAuth } from "../context/AuthContext";

/**
 * My Space (leads and members): the tasks assigned to me + my private notes.
 * Editing rights are the same as on the dashboard: leads get full edit, members status/remarks.
 */
export default function MySpacePage() {
  const { user } = useAuth();
  if (!user) return null;
  const isLead = user.role === "lead";

  return (
    <div className="space-y-8">
      <TaskBoard title="My Tasks" onlyAssignedTo={user.id} canEdit={isLead} canUpdateProgress={!isLead} />
      <NotesEditor />
    </div>
  );
}

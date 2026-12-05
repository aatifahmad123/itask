import { usersApi } from "../../api";
import { Avatar, EmptyState, ErrorAlert, PageHeader, Spinner } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { ROLE_LABELS } from "../../types";

export default function TeamMembersPage() {
  const { user } = useAuth();
  const members = useAsync(() => usersApi.teamMembers(), []);

  return (
    <section>
      <PageHeader title={user?.team?.name ?? "My Team"} subtitle={user?.role === "lead" ? "Active members you can assign tasks to." : "Active members of your team."} />
      {members.error ? (
        <ErrorAlert message={members.error} onRetry={members.reload} />
      ) : members.loading && !members.data ? (
        <Spinner />
      ) : !members.data?.length ? (
        <div className="card"><EmptyState title="No team members yet" description="Ask your administrator to add members to your team." /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {members.data.map((m) => (
            <div key={m.id} className="card flex items-center gap-4 p-4">
              <Avatar name={m.name} src={m.avatar} size="base" />
              <div className="min-w-0">
                <p className="truncate font-medium">{m.name}{m.id === user?.id && <span className="ml-1 text-xs text-ink-muted">(you)</span>}</p>
                <p className="truncate text-sm text-ink-muted">{m.email}</p>
                <p className="mt-0.5 text-xs font-medium text-brand">{ROLE_LABELS[m.role]}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

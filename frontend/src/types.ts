export type Role = "admin" | "lead" | "member";
export type TaskStatus = "not_started" | "in_progress" | "completed" | "on_hold";

export interface TeamRef {
  id: number;
  name: string;
}

export interface Team extends TeamRef {
  created_at: string;
  member_count: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  team_id: number | null;
  team: TeamRef | null;
  is_active: boolean;
  /** The one admin who manages other admins (stored flag; created once from SUPER_ADMIN_* on the first start). */
  is_super_admin: boolean;
  created_at: string;
  updated_at: string;
  /** Profile photo: built-in avatar path or uploaded data URL. Only sent by login, /auth/me and /users/team-members. */
  avatar?: string | null;
}

export interface UserBrief {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Task {
  id: number;
  title: string;
  assigned_to: number;
  assigned_by: number | null;
  team_id: number;
  assigned_date: string; // YYYY-MM-DD
  due_date: string;
  status: TaskStatus;
  remarks: string | null;
  created_at: string;
  updated_at: string;
  assignee: UserBrief;
  assigner: UserBrief | null;
  team: TeamRef;
}

export interface TaskInput {
  title: string;
  assigned_to: number;
  assigned_date: string;
  due_date: string;
  status: TaskStatus;
  remarks: string | null;
}

export interface TaskFilters {
  search?: string;
  status?: TaskStatus | "";
  assigned_to?: number | "";
  team_id?: number | "";
  sort_by?: "assigned_date" | "due_date" | "created_at";
  order?: "asc" | "desc";
}

export interface TaskStats {
  total: number;
  not_started: number;
  in_progress: number;
  completed: number;
  on_hold: number;
}

export interface AdminStats {
  total_users: number;
  total_teams: number;
  total_admins: number; // includes the Super Admin
  total_leads: number;
  total_members: number;
  total_tasks: number;
}

export interface Note {
  content: string;
  updated_at: string | null;
}

export interface UserInput {
  name: string;
  email: string;
  password?: string;
  role: Role;
  team_id?: number | null;
  team_name?: string | null;
  is_active?: boolean;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  on_hold: "On Hold",
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  lead: "Team Lead",
  member: "Member",
};

/** Role as shown to people: "Super Admin" for the configured admin, otherwise the role label. */
export function roleLabel(user: Pick<User, "role" | "is_super_admin">): string {
  return user.is_super_admin ? "Super Admin" : ROLE_LABELS[user.role];
}

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  lead: "/lead",
  member: "/member",
};

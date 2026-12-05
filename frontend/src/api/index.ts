import { api } from "./client";
import type {
  AdminStats,
  Note,
  Task,
  TaskFilters,
  TaskInput,
  TaskStats,
  Team,
  User,
  UserInput,
} from "../types";

export const meApi = {
  getNotes: () => api.get<Note>("/api/me/notes").then((r) => r.data),
  saveNotes: (content: string) => api.put<Note>("/api/me/notes", { content }).then((r) => r.data),
  setAvatar: (avatar: string) => api.put<User>("/api/me/avatar", { avatar }).then((r) => r.data),
  removeAvatar: () => api.delete<User>("/api/me/avatar").then((r) => r.data),
  /** Logs out every session, including this one. */
  changePassword: (current_password: string, new_password: string) =>
    api.put("/api/me/password", { current_password, new_password }),
};

export const authApi = {
  login: (email: string, password: string) =>
    api
      .post<{ access_token: string; user: User }>("/api/auth/login", { email, password })
      .then((r) => r.data),
  me: () => api.get<User>("/api/auth/me").then((r) => r.data),
};

export const usersApi = {
  list: () => api.get<User[]>("/api/users").then((r) => r.data),
  /** Leads and members: active users of your own team, including their avatars. */
  teamMembers: () => api.get<User[]>("/api/users/team-members").then((r) => r.data),
  stats: () => api.get<AdminStats>("/api/users/stats").then((r) => r.data),
  create: (data: UserInput) => api.post<User>("/api/users", data).then((r) => r.data),
  update: (id: number, data: Partial<UserInput>) =>
    api.put<User>(`/api/users/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/api/users/${id}`),
};

export const teamsApi = {
  list: () => api.get<Team[]>("/api/teams").then((r) => r.data),
  create: (name: string) => api.post<Team>("/api/teams", { name }).then((r) => r.data),
  update: (id: number, name: string) =>
    api.put<Team>(`/api/teams/${id}`, { name }).then((r) => r.data),
  remove: (id: number) => api.delete(`/api/teams/${id}`),
};

/** Drop empty filter values so they are not sent as query params. */
function cleanParams(filters: TaskFilters) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== "" && v !== undefined && v !== null),
  );
}

export const tasksApi = {
  list: (filters: TaskFilters = {}) =>
    api.get<Task[]>("/api/tasks", { params: cleanParams(filters) }).then((r) => r.data),
  stats: () => api.get<TaskStats>("/api/tasks/stats").then((r) => r.data),
  get: (id: number) => api.get<Task>(`/api/tasks/${id}`).then((r) => r.data),
  create: (data: TaskInput) => api.post<Task>("/api/tasks", data).then((r) => r.data),
  update: (id: number, data: TaskInput) =>
    api.put<Task>(`/api/tasks/${id}`, data).then((r) => r.data),
  updateProgress: (id: number, data: Pick<TaskInput, "status" | "remarks">) =>
    api.patch<Task>(`/api/tasks/${id}/progress`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/api/tasks/${id}`),
};

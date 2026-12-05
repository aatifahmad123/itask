import axios, { AxiosError } from "axios";

export const TOKEN_KEY = "itask_token";

/**
 * Shared Axios instance. Requests go to /genai-dev/itask/api/... on the same origin (the app's base path,
 * import.meta.env.BASE_URL, joined with the "/api/..." paths in api/index.ts):
 * - in dev (npm run dev), Vite proxies /genai-dev/itask/api to the backend
 * - built (npm run build), the backend serves the app itself, so it is the same server
 * Set VITE_API_URL (including the prefix) to call a different origin directly.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? import.meta.env.BASE_URL.replace(/\/$/, ""),
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// When the token is missing/expired, tell the app so it can log out and redirect.
api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const isLogin = error.config?.url?.includes("/api/auth/login");
    if (error.response?.status === 401 && !isLogin) {
      window.dispatchEvent(new CustomEvent("itask:unauthorized", { detail: errorMessage(error) }));
    }
    return Promise.reject(error);
  },
);

/** Extract a human-readable message from any API error. */
export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (!err.response) return "Cannot reach the server. Please check your connection.";
    return `Request failed (${err.response.status})`;
  }
  return err instanceof Error ? err.message : "Something went wrong";
}

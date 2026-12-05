import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ROLE_HOME, type Role } from "../types";
import { Spinner } from "./ui";

/**
 * Guards a group of routes. Not logged in -> /login.
 * Logged in with the wrong role -> that user's own dashboard.
 * (The backend enforces the same rules; this only keeps the UI tidy.)
 */
export default function ProtectedRoute({ roles }: { roles: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner label="Restoring session..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <Outlet />;
}

import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import { Spinner } from "./components/ui";
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AllTasksPage from "./pages/admin/AllTasksPage";
import TeamsPage from "./pages/admin/TeamsPage";
import LeadDashboard from "./pages/lead/LeadDashboard";
import TeamMembersPage from "./pages/lead/TeamMembersPage";
import MemberDashboard from "./pages/member/MemberDashboard";
import MySpacePage from "./pages/MySpacePage";
import ProfilePage from "./pages/ProfilePage";
import { ROLE_HOME } from "./types";

/** "/" sends each user to their own dashboard. */
function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return <Navigate to={user ? ROLE_HOME[user.role] : "/login"} replace />;
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-bold text-brand">404</p>
      <p className="text-ink-muted">This page does not exist.</p>
      <Link to="/" className="btn-primary">Go to dashboard</Link>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute roles={["admin"]} />}>
            <Route element={<Layout />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/teams" element={<TeamsPage />} />
              <Route path="/admin/tasks" element={<AllTasksPage />} />
              <Route path="/admin/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute roles={["lead"]} />}>
            <Route element={<Layout />}>
              <Route path="/lead" element={<LeadDashboard />} />
              <Route path="/lead/my-space" element={<MySpacePage />} />
              <Route path="/lead/team" element={<TeamMembersPage />} />
              <Route path="/lead/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute roles={["member"]} />}>
            <Route element={<Layout />}>
              <Route path="/member" element={<MemberDashboard />} />
              <Route path="/member/my-space" element={<MySpacePage />} />
              <Route path="/member/team" element={<TeamMembersPage />} />
              <Route path="/member/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

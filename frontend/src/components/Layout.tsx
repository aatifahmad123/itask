import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { roleLabel, type Role } from "../types";
import { IconDashboard, IconLogout, IconMenu, IconProfile, IconSpace, IconTasks, IconTeam, IconUsers, IconX } from "./Icons";
import { Avatar, Logo } from "./ui";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  title: string; // shown in the top bar
}

const NAV: Record<Role, NavItem[]> = {
  admin: [
    { to: "/admin", label: "Dashboard", icon: <IconDashboard />, title: "Admin Dashboard" },
    { to: "/admin/teams", label: "Teams", icon: <IconTeam />, title: "Teams" },
    { to: "/admin/tasks", label: "All Tasks", icon: <IconTasks />, title: "All Tasks" },
    { to: "/admin/profile", label: "Profile", icon: <IconProfile />, title: "My Profile" },
  ],
  lead: [
    { to: "/lead", label: "Dashboard", icon: <IconDashboard />, title: "Lead Dashboard" },
    { to: "/lead/my-space", label: "My Space", icon: <IconSpace />, title: "My Space" },
    { to: "/lead/team", label: "Team Members", icon: <IconUsers />, title: "Team Members" },
    { to: "/lead/profile", label: "Profile", icon: <IconProfile />, title: "My Profile" },
  ],
  member: [
    { to: "/member", label: "Dashboard", icon: <IconDashboard />, title: "Member Dashboard" },
    { to: "/member/my-space", label: "My Space", icon: <IconSpace />, title: "My Space" },
    { to: "/member/team", label: "Team Members", icon: <IconUsers />, title: "Team Members" },
    { to: "/member/profile", label: "Profile", icon: <IconProfile />, title: "My Profile" },
  ],
};

const COLLAPSE_KEY = "itask_sidebar_collapsed";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Desktop only: collapsed = narrow icon-only sidebar. Remembered across visits.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  if (!user) return null;
  const items = NAV[user.role];
  const current = items.find((i) => i.to === location.pathname) ?? items[0]!;
  const pageTitle = current.to === "/admin" && user.is_super_admin ? "Super Admin Dashboard" : current.title;
  // The top-right avatar opens the profile page.
  const profilePath = items.find((i) => i.to.endsWith("/profile"))?.to;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  // `compact` = icons only (collapsed desktop sidebar). The mobile drawer is always full width.
  const renderSidebar = (compact: boolean) => (
    <div className="flex h-full flex-col overflow-hidden bg-brand text-white">
      <div className={`flex h-16 items-center ${compact ? "justify-center" : "justify-between px-5"}`}>
        <Logo light iconOnly={compact} />
        <button className="text-white/80 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu">
          <IconX />
        </button>
      </div>
      <nav className={`flex-1 space-y-1 py-4 ${compact ? "px-2" : "px-3"}`}>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end
            onClick={() => setMobileOpen(false)}
            title={compact ? item.label : undefined}
            aria-label={compact ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium transition-colors ${compact ? "justify-center px-0" : "px-3"} ${
                isActive ? "bg-white text-brand shadow-sm" : "text-white/90 hover:bg-white/15"
              }`
            }
          >
            {item.icon}
            {!compact && item.label}
          </NavLink>
        ))}
      </nav>
      <div className={`border-t border-white/20 ${compact ? "p-2" : "p-3"}`}>
        <button
          onClick={handleLogout}
          title={compact ? "Log out" : undefined}
          aria-label={compact ? "Log out" : undefined}
          className={`flex w-full items-center gap-3 rounded-lg py-2.5 text-sm font-medium text-white/90 hover:bg-white/15 ${compact ? "justify-center" : "px-3"}`}
        >
          <IconLogout />
          {!compact && "Log out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen transition-[padding] duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
      {/* Desktop sidebar */}
      <aside className={`fixed inset-y-0 left-0 hidden transition-[width] duration-200 lg:block ${collapsed ? "w-[72px]" : "w-64"}`}>
        {renderSidebar(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{renderSidebar(false)}</aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3">
          {/* Mobile: opens the drawer. Desktop: collapses / expands the sidebar. */}
          <button className="icon-btn lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <IconMenu />
          </button>
          <button
            className="icon-btn hidden lg:inline-flex"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <IconMenu />
          </button>
          <h1 className="text-lg font-semibold text-ink sm:text-xl">{pageTitle}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-ink">{user.name}</p>
            <p className="text-xs text-ink-muted">
              {roleLabel(user)}
              {user.team ? ` · ${user.team.name}` : ""}
            </p>
          </div>
          {profilePath ? (
            <Link
              to={profilePath}
              className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              title="My profile"
              aria-label="My profile"
            >
              <Avatar name={user.name} src={user.avatar} />
            </Link>
          ) : (
            <span title={user.email}>
              <Avatar name={user.name} src={user.avatar} />
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <Outlet />
      </main>
    </div>
  );
}

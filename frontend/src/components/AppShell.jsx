import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";

export default function AppShell() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [navigationOpen, setNavigationOpen] = useState(false);

  function signOut() {
    logout();
    navigate("/login", { replace: true });
  }

  function closeNavigation() {
    setNavigationOpen(false);
  }

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <button
          aria-expanded={navigationOpen}
          aria-label={navigationOpen ? "Close navigation" : "Open navigation"}
          className="navigation-toggle"
          onClick={() => setNavigationOpen((open) => !open)}
          type="button"
        >
          <span aria-hidden="true">{navigationOpen ? "×" : "☰"}</span>
        </button>
        <NavLink className="brand" onClick={closeNavigation} to="/overview">
          CloudOps
        </NavLink>
      </header>
      <aside className={`sidebar${navigationOpen ? " sidebar-open" : ""}`}>
        <NavLink className="brand sidebar-brand" onClick={closeNavigation} to="/overview">
          CloudOps
        </NavLink>
        <p className="sidebar-label">Workspace</p>
        <nav aria-label="Primary navigation" className="sidebar-nav">
          <NavLink onClick={closeNavigation} to="/overview">Overview</NavLink>
          <NavLink onClick={closeNavigation} to="/incidents">Incidents</NavLink>
          <NavLink onClick={closeNavigation} to="/simulator">Simulator</NavLink>
          <NavLink onClick={closeNavigation} to="/profile">My Profile</NavLink>
        </nav>
        <div className="sidebar-account">
          <div className="sidebar-user">
            <span className="sidebar-user-name">{user?.name || "Account"}</span>
            <span className="sidebar-user-email">{user?.email}</span>
          </div>
          <button className="sidebar-signout" onClick={signOut} type="button">Sign out</button>
        </div>
      </aside>
      {navigationOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          onClick={closeNavigation}
          type="button"
        />
      )}
      <main className="main-content" key={location.pathname}>
        <Outlet />
      </main>
    </div>
  );
}

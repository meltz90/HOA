import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useBranding } from '../branding';
import { NAV_GROUPS } from '../nav';
import { NotificationBell } from './NotificationBell';

export function Layout() {
  const { user, logout, can } = useAuth();
  const { config } = useBranding();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const visibleGroups = NAV_GROUPS.map((group) => {
    // Homeowners only see "My Monthly Dues" under Finance
    if (group.title === 'Finance' && user?.role.name === 'Homeowner') {
      return {
        ...group,
        items: group.items.filter((item) => item.to === '/billing/my-billing'),
      };
    }
    return {
      ...group,
      items: group.items.filter((item) => can(item.permission)),
    };
  }).filter((group) => group.items.length > 0);

  const current = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  const initials = user ? `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase() : '?';

  return (
    <div className="app-shell">
      {sidebarOpen ? (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      ) : null}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className={`brand-mark ${config.logoImage ? 'has-logo' : ''}`}>
            {config.logoImage ? (
              <img className="brand-logo" src={config.logoImage} alt={`${config.brandName} logo`} />
            ) : (
              'HOA'
            )}
          </div>
          <div className="brand-text">
            <strong>{config.brandName}</strong>
            <span>{config.brandSubtitle}</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.title}>
              <div className="nav-group-title">{group.title}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="mobile-toggle"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle navigation"
            >
              ☰
            </button>
            <span className="topbar-title">{current?.label ?? config.brandName}</span>
          </div>

          <div className="topbar-user">
            <NotificationBell />
            <div className="avatar">{initials}</div>
            <div className="user-meta">
              <strong>
                {user?.firstName} {user?.lastName}
              </strong>
              <span>{user?.role.name}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
              Sign out
            </button>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

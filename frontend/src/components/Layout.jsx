import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Receipt,
  Package,
  FolderTree,
  Boxes,
  Store,
  BarChart3,
  Users,
  Settings,
  FileSpreadsheet,
  ShieldCheck,
  User,
  ShoppingCart,
  LogOut,
  ExternalLink,
  Menu,
  X,
  ChevronRight,
  Shield,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../auth';
import { useCart } from '../cart';
import logo from '../assets/logo.png';

const ADMIN_GROUPS = [
  {
    title: 'MAIN MENU',
    links: [
      { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: '/orders', icon: Receipt, label: 'Orders & Invoices' },
      { to: '/admin/reports', icon: BarChart3, label: 'Sales Reports' },
    ],
  },
  {
    title: 'CATALOG & INVENTORY',
    links: [
      { to: '/admin/products', icon: Package, label: 'Manage Products' },
      { to: '/admin/categories', icon: FolderTree, label: 'Categories' },
      { to: '/admin/inventory', icon: Boxes, label: 'Inventory History' },
      { to: '/shopkeepers', icon: Store, label: 'Shopkeepers (B2B)' },
    ],
  },
  {
    title: 'MANAGEMENT & SETTINGS',
    links: [
      { to: '/admin/users', icon: Users, label: 'Team & Staff' },
      { to: '/admin/invoice-settings', icon: Settings, label: 'Invoice & WhatsApp' },
      { to: '/admin/export', icon: FileSpreadsheet, label: 'Excel Export' },
      { to: '/admin/audit', icon: ShieldCheck, label: 'Activity Audit Log' },
    ],
  },
];

const TEAM_GROUPS = [
  {
    title: 'SELLER PORTAL',
    links: [
      { to: '/orders', icon: Receipt, label: 'Orders & Invoices', end: true },
      { to: '/shopkeepers', icon: Store, label: 'Shopkeepers' },
      { to: '/cart', icon: ShoppingCart, label: 'Staff Order Cart', badge: true },
      { to: '/profile', icon: User, label: 'My Profile' },
    ],
  },
];

export default function Layout() {
  const { user, isAdmin, logout, info } = useAuth();
  const cart = useCart();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  const groups = isAdmin ? ADMIN_GROUPS : TEAM_GROUPS;

  const bottomNavItems = isAdmin
    ? [
        { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard', end: true },
        { to: '/orders', icon: Receipt, label: 'Orders' },
        { to: '/admin/products', icon: Package, label: 'Products' },
        { to: '/profile', icon: User, label: 'Profile' },
      ]
    : [
        { to: '/orders', icon: Receipt, label: 'Orders', end: true },
        { to: '/cart', icon: ShoppingCart, label: 'Cart', badge: true },
        { to: '/shopkeepers', icon: Store, label: 'Shopkeepers' },
        { to: '/profile', icon: User, label: 'Profile' },
      ];

  return (
    <div className="adm-shell">
      {open && <div className="adm-scrim" onClick={() => setOpen(false)} />}

      {/* Modern Sidebar */}
      <aside className={`adm-sidebar${open ? ' is-open' : ''}`}>
        {/* Brand Header */}
        <div className="adm-brand-box">
          <div className="adm-brand-card">
            <img
              src={logo}
              alt={info?.company_name || 'TechShop'}
              className="adm-brand-logo"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </div>
          <button
            type="button"
            className="adm-sidebar-close"
            onClick={() => setOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="adm-nav">
          {groups.map((group) => (
            <div key={group.title} className="adm-nav-group">
              <span className="adm-nav-heading">{group.title}</span>
              <div className="adm-nav-items">
                {group.links.map(({ to, icon: Icon, label, end, badge }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) => `adm-nav-link${isActive ? ' is-active' : ''}`}
                  >
                    <span className="adm-nav-icon"><Icon size={18} /></span>
                    <span className="adm-nav-label">{label}</span>
                    {badge && cart.count > 0 && (
                      <span className="adm-nav-badge">{cart.count}</span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer User Card */}
        <div className="adm-side-foot">
          {user && (
            <NavLink to="/profile" className="adm-user-card" title="View Profile">
              <div className="adm-avatar">
                {(user.name || 'U').slice(0, 1).toUpperCase()}
                <span className="adm-online-dot" />
              </div>
              <div className="adm-user-info">
                <strong>{user.name}</strong>
                <span className="adm-user-role">
                  {isAdmin ? 'Administrator' : 'Staff Member'}
                </span>
              </div>
              <ChevronRight size={15} className="adm-user-arrow" />
            </NavLink>
          )}

          <button
            type="button"
            className="adm-logout-btn"
            onClick={() => { logout(); nav('/login'); }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="adm-main">
        {/* Topbar */}
        <header className="adm-topbar">
          <button
            type="button"
            className="adm-menu-toggle"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          <div className="adm-topbar-title">
            <span className="adm-portal-badge">
              <Shield size={13} /> TechShop Portal
            </span>
            <span className={`adm-role-badge ${isAdmin ? 'admin' : 'staff'}`}>
              {isAdmin ? '👑 Administrator' : '💼 Staff / Seller'}
            </span>
          </div>

          <div className="adm-topbar-right">
            <Link to="/" className="adm-topbar-store-btn">
              <span>Back to Store</span>
              <ExternalLink size={14} />
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="adm-content">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="adm-bottom-nav">
          {bottomNavItems.map(({ to, icon: Icon, label, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `adm-bottom-link${isActive ? ' is-active' : ''}`}
            >
              <div className="adm-bottom-icon-wrap">
                <Icon size={19} />
                {badge && cart.count > 0 && (
                  <span className="adm-bottom-badge">{cart.count}</span>
                )}
              </div>
              <span>{label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            className="adm-bottom-link"
            onClick={() => setOpen(true)}
          >
            <Menu size={19} />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

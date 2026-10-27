import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart,
  Search,
  Menu,
  X,
  User,
  ChevronRight,
  LogOut,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../auth';
import { useCart } from '../cart';
import logo from "../assets/logo.png";

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/products', label: 'All Products' },
  { to: '/track-order', label: 'Track Order' },
];

export default function StoreNavbar() {
  const { user, isAdmin, logout, info } = useAuth();
  const cart = useCart();
  const nav = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [scrolled, setScrolled] = useState(false);

  const company = info?.company_name || 'TechShop';
  const portalPath = isAdmin ? '/admin/dashboard' : '/orders';

  // Close menus on route change
  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // Subtle shadow once the page is scrolled
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock page scroll while the drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchVal.trim();
    if (!q) return;
    nav(`/products?q=${encodeURIComponent(q)}`);
    setSearchOpen(false);
    setMobileOpen(false);
  };

  const searchForm = (
    <form className="tsn-search" onSubmit={handleSearchSubmit} role="search">
      <Search size={18} className="tsn-search-icon" aria-hidden="true" />
      <input
        type="search"
        value={searchVal}
        onChange={(e) => setSearchVal(e.target.value)}
        placeholder="Search products, brands…"
        aria-label="Search products"
        className="tsn-search-input"
      />
      <button type="submit" className="tsn-search-btn">Search</button>
    </form>
  );

  return (
    <>
      <header className={`tsn-header${scrolled ? ' is-scrolled' : ''}`}>
        <div className="tsn-inner">
          {/* Left: menu toggle (mobile) + brand */}
          <button
            className="tsn-icon-btn tsn-menu-toggle"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>

          <Link to="/" className="tsn-brand" aria-label={`${company} home`}>
            <img
              src={logo}
              alt={company}
              className="tsn-logo"
            />
          </Link>

          {/* Center-left: primary navigation */}
          <nav className="tsn-nav" aria-label="Main">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => `tsn-link${isActive ? ' active' : ''}`}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          {/* Right: search, cart, (account if signed in) */}
          <div className="tsn-right">
            <div className="tsn-search-desktop">{searchForm}</div>

            <button
              className="tsn-icon-btn tsn-search-toggle"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Toggle search"
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X size={20} /> : <Search size={20} />}
            </button>

            <Link to="/cart" className="tsn-cart" aria-label={`Cart, ${cart.count} items`}>
              <ShoppingCart size={19} />
              <span className="tsn-cart-label">Cart</span>
              {cart.count > 0 && <span className="tsn-cart-badge">{cart.count}</span>}
            </Link>

            {/* Only shown when someone is already signed in */}
            {user && (
              <div className="tsn-account">
                <Link to={portalPath} className="tsn-avatar" title={isAdmin ? 'Admin dashboard' : 'Orders portal'}>
                  {user.name.slice(0, 1).toUpperCase()}
                </Link>
                <button onClick={logout} className="tsn-icon-btn" title="Sign out" aria-label="Sign out">
                  <LogOut size={18} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile search row */}
        <div className={`tsn-search-mobile${searchOpen ? ' open' : ''}`}>{searchOpen && searchForm}</div>
      </header>

      {/* Mobile drawer */}
      <div className={`tsn-drawer${mobileOpen ? ' open' : ''}`} aria-hidden={!mobileOpen}>
        <div className="tsn-drawer-backdrop" onClick={() => setMobileOpen(false)} />
        <aside className="tsn-drawer-panel">
          <div className="tsn-drawer-head">
            <span className="tsn-drawer-title">{company}</span>
            <button className="tsn-icon-btn" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={20} />
            </button>
          </div>

          <div className="tsn-drawer-links">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => `tsn-drawer-link${isActive ? ' active' : ''}`}
              >
                <span>{l.label}</span>
                <ChevronRight size={16} />
              </NavLink>
            ))}
            <NavLink to="/cart" className={({ isActive }) => `tsn-drawer-link${isActive ? ' active' : ''}`}>
              <span>Cart ({cart.count})</span>
              <ChevronRight size={16} />
            </NavLink>
          </div>

          {user ? (
            <div className="tsn-drawer-foot">
              <div className="tsn-drawer-user">
                <User size={18} />
                <span>Signed in as <strong>{user.name}</strong></span>
              </div>
              <Link to={portalPath} className="tsn-drawer-btn primary">
                <LayoutDashboard size={16} />
                {isAdmin ? 'Admin dashboard' : 'Orders portal'}
              </Link>
              <button onClick={logout} className="tsn-drawer-btn">Sign out</button>
            </div>
          ) : (
            <div className="tsn-drawer-foot">
              <Link to="/login" className="tsn-drawer-btn primary">
                <User size={16} /> Partner / Seller Sign In
              </Link>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
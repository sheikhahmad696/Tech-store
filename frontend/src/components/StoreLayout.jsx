import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import StoreNavbar from './StoreNavbar';
import StoreFooter from './StoreFooter';

export default function StoreLayout() {
  const loc = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loc.pathname, loc.search]);

  return (
    <div className="store-shell">
      <StoreNavbar />
      <main className="store-main-viewport">
        <Outlet />
      </main>
      <StoreFooter />

      {/* Floating WhatsApp Action Pill */}
      <a 
        href="https://wa.me/923049696806?text=Hi%20TechShop%2C%20I%20have%20an%20inquiry%20about%20your%20products" 
        target="_blank" 
        rel="noopener noreferrer" 
        className="floating-wa-btn" 
        aria-label="Order or Chat on WhatsApp"
      >
        <span className="wa-icon">💬</span>
        <span className="wa-text">Chat & Order</span>
      </a>
    </div>
  );
}

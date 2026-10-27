import { Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Truck, 
  Clock, 
  PhoneCall, 
  CreditCard, 
  Sparkles, 
  Lock, 
  ArrowUpRight 
} from 'lucide-react';
import { useAuth } from '../auth';

export default function StoreFooter() {
  const { info, user } = useAuth();

  return (
    <footer className="store-footer">
      {/* Trust Badges Bar */}
      <div className="store-footer-perks">
        <div className="footer-perks-grid">
          <div className="perk-card">
            <div className="perk-icon-wrap"><Truck size={24} /></div>
            <div className="perk-text">
              <strong>Nationwide Fast Delivery</strong>
              <span>Safe & reliable door-to-door express shipping</span>
            </div>
          </div>
          <div className="perk-card">
            <div className="perk-icon-wrap"><ShieldCheck size={24} /></div>
            <div className="perk-text">
              <strong>100% Genuine Tech</strong>
              <span>Brand-new authentic products with warranty</span>
            </div>
          </div>
          <div className="perk-card">
            <div className="perk-icon-wrap"><Sparkles size={24} /></div>
            <div className="perk-text">
              <strong>Wholesale Tier Pricing</strong>
              <span>Automatic bulk quantity discounts for resellers</span>
            </div>
          </div>
          <div className="perk-card">
            <div className="perk-icon-wrap"><PhoneCall size={24} /></div>
            <div className="perk-text">
              <strong>Direct WhatsApp Support</strong>
              <span>Real-time tracking, inquiries & instant support</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="store-footer-main">
        <div className="footer-columns-grid">
          {/* Brand Info */}
          <div className="footer-col brand-col">
            <h3 className="footer-brand-title">{info?.company_name || 'TechShop'}</h3>
            <p className="footer-brand-desc">
              Your trusted partner for high-performance laptops, electronics, computer hardware, gaming accessories, and wholesale tech supplies across Pakistan.
            </p>
            <div className="footer-contact-items">
              <div className="contact-item">
                <span className="contact-label">Customer Support:</span>
                <span className="contact-val">support@techshop.pk</span>
              </div>
              <div className="contact-item">
                <span className="contact-label">Business Hours:</span>
                <span className="contact-val">Mon - Sat: 10:00 AM - 9:00 PM</span>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="footer-col">
            <h4>Quick Links</h4>
            <ul className="footer-links-list">
              <li><Link to="/">Home Storefront</Link></li>
              <li><Link to="/products">Browse All Products</Link></li>
              <li><Link to="/cart">My Shopping Cart</Link></li>
              <li><Link to="/track-order">Track My Order</Link></li>
            </ul>
          </div>

          {/* Account & Resellers */}
          <div className="footer-col">
            <h4>Reseller &amp; Staff</h4>
            <ul className="footer-links-list">
              {user ? (
                <>
                  <li><Link to="/orders">Order Dashboard</Link></li>
                  <li><Link to="/profile">My Account Settings</Link></li>
                </>
              ) : (
                <>
                  <li><Link to="/login">Seller Portal Sign In</Link></li>
                  <li><Link to="/login">Admin Management</Link></li>
                </>
              )}
            </ul>
          </div>

          {/* Payment & Security */}
          <div className="footer-col">
            <h4>Payment Methods</h4>
            <div className="payment-badges-wrap">
              <span className="pay-badge">Cash on Delivery</span>
              <span className="pay-badge">Bank Transfer</span>
              <span className="pay-badge">Direct Invoice</span>
            </div>
            <p className="secure-checkout-note">
              <Lock size={13} className="inline-icon" /> 256-bit encrypted secure checkout.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="store-footer-bottom">
        <div className="footer-bottom-inner">
          <p className="footer-copyright">
            &copy; {new Date().getFullYear()} {info?.company_name || 'TechShop'}. All rights reserved.
          </p>
          <div className="footer-bottom-links">
            <span>Powered by TechShop Engine</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

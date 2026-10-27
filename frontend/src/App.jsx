import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Loading } from './ui';
import Layout from './components/Layout';
import StoreLayout from './components/StoreLayout';
import Home from './pages/Home';
import { Login, ForgotPassword, ResetPassword } from './pages/Login';
import Catalog from './pages/Catalog';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import OrderConfirmation from './pages/OrderConfirmation';
import TrackOrder from './pages/TrackOrder';
import { OrdersList, OrderDetail } from './pages/Orders';
import Profile from './pages/Profile';
import Dashboard from './pages/Dashboard';
import AdminProducts from './pages/AdminProducts';
import Categories from './pages/Categories';
import Inventory from './pages/Inventory';
import Shopkeepers from './pages/Shopkeepers';
import Users from './pages/Users';
import Reports from './pages/Reports';
import InvoiceSettings from './pages/InvoiceSettings';
import AuditLog from './pages/AuditLog';
import DataExport from './pages/DataExport';

function Protected({ children, admin }) {
  const { user, booting, isAdmin } = useAuth();
  const loc = useLocation();
  if (booting) return <Loading text="Starting portal..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (admin && !isAdmin) return <Navigate to="/orders" replace />;
  return children;
}

export default function App() {
  const { user, isAdmin } = useAuth();

  return (
    <Routes>
      {/* ============================================================ */}
      {/* PUBLIC STOREFRONT (NO LOGIN NEEDED FOR BUYERS & CUSTOMERS)     */}
      {/* ============================================================ */}
      <Route element={<StoreLayout />}>
        {/* Home page: Premium store UI displaying all products, hero & categories */}
        <Route index element={<Home />} />
        <Route path="products" element={<Catalog />} />
        <Route path="product/:id" element={<ProductDetail />} />
        <Route path="cart" element={<Cart />} />
        <Route path="order-confirmation/:id" element={<OrderConfirmation />} />
        <Route path="track-order" element={<TrackOrder />} />
      </Route>

      {/* ============================================================ */}
      {/* STAFF & SELLER PORTAL LOGIN (ONLY FOR SELLERS & ADMIN)        */}
      {/* ============================================================ */}
      <Route 
        path="/login" 
        element={user ? <Navigate to={isAdmin ? "/admin/dashboard" : "/orders"} replace /> : <Login />} 
      />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* ============================================================ */}
      {/* PROTECTED BACKOFFICE / CRM / ADMIN PORTAL                    */}
      {/* ============================================================ */}
      <Route element={<Protected><Layout /></Protected>}>
        {/* Admin Dashboard */}
        <Route path="admin/dashboard" element={<Protected admin><Dashboard /></Protected>} />
        
        {/* Orders & Shopkeepers (Accessible by both Sales/Team & Admin) */}
        <Route path="orders" element={<OrdersList />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="shopkeepers" element={<Shopkeepers />} />
        <Route path="profile" element={<Profile />} />

        {/* Admin Management Routes */}
        <Route path="admin/products" element={<Protected admin><AdminProducts /></Protected>} />
        <Route path="admin/categories" element={<Protected admin><Categories /></Protected>} />
        <Route path="admin/inventory" element={<Protected admin><Inventory /></Protected>} />
        <Route path="admin/users" element={<Protected admin><Users /></Protected>} />
        <Route path="admin/reports" element={<Protected admin><Reports /></Protected>} />
        <Route path="admin/invoice-settings" element={<Protected admin><InvoiceSettings /></Protected>} />
        <Route path="admin/audit" element={<Protected admin><AuditLog /></Protected>} />
        <Route path="admin/export" element={<Protected admin><DataExport /></Protected>} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

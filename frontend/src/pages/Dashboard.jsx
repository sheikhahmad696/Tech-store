import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart
} from 'recharts';
import {
  TrendingUp, DollarSign, Clock, CheckCircle2, Package, FolderTree,
  Store, Users, AlertTriangle, AlertCircle, RefreshCw, ArrowRight,
  ExternalLink, BarChart3, ShoppingBag, Plus, Calendar, ShieldCheck,
  ChevronRight, Sparkles, Boxes, Receipt, FileSpreadsheet
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, ErrorBox, Loading, useFetch } from '../ui';
import { money, plain } from '../utils';

const PIE_COLORS = ['#2563eb', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'];

function StatCard({ label, value, sub, icon: Icon, tone = 'blue', to, badge }) {
  const content = (
    <div className={`dash-stat-card tone-${tone}`}>
      <div className="dash-stat-head">
        <span className="dash-stat-label">{label}</span>
        <span className="dash-stat-ico"><Icon size={20} /></span>
      </div>
      <div className="dash-stat-body">
        <strong className="dash-stat-val">{value}</strong>
        {badge ? (
          <span className="dash-stat-badge">{badge}</span>
        ) : sub ? (
          <span className="dash-stat-sub">{sub}</span>
        ) : null}
      </div>
      {to && (
        <div className="dash-stat-foot">
          <span>View details</span>
          <ArrowRight size={13} className="dash-stat-arrow" />
        </div>
      )}
    </div>
  );

  return to ? (
    <Link to={to} className="dash-stat-link">{content}</Link>
  ) : (
    content
  );
}

function EmptyChart({ icon: Icon = BarChart3, title = 'No data recorded yet', text = 'Analytics will automatically display here once transactions begin.' }) {
  return (
    <div className="dash-chart-empty">
      <div className="dash-chart-empty-icon">
        <Icon size={28} />
      </div>
      <h4>{title}</h4>
      <p>{text}</p>
    </div>
  );
}

function ChartCard({ title, subtitle, icon: Icon, children, empty, action }) {
  return (
    <div className="dash-chart-card">
      <div className="dash-chart-head">
        <div className="dash-chart-title-wrap">
          {Icon && <span className="dash-chart-icon"><Icon size={18} /></span>}
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="dash-chart-body">
        {empty ? <EmptyChart /> : children}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => api.get('/reports/dashboard'), []);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setTimeout(() => setRefreshing(false), 500);
    }
  };

  if (loading && !data) return <Loading text="Loading business insights..." />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const { cards: c, charts: ch, low_stock_items: low = [] } = data;
  const has = (arr) => arr && arr.some((x) => (x.total ?? x.value) > 0);

  const greeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const todayDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
  }).format(new Date());

  const hasStockIssue = c.low_stock > 0 || c.out_of_stock > 0;

  return (
    <div className="dash">
      {/* Welcome Header */}
      <div className="dash-banner">
        <div className="dash-banner-left">
          <div className="dash-banner-greeting">
            <span className="dash-sparkle"><Sparkles size={16} /></span>
            <span>{greeting()}, {user?.name || 'Administrator'}</span>
          </div>
          <h1 className="dash-banner-title">Store Operations &amp; Performance</h1>
          <p className="dash-banner-sub">
            Real-time sales tracking, stock levels, and order fulfillment metrics.
          </p>
        </div>

        <div className="dash-banner-actions">
          <div className="dash-date-pill">
            <Calendar size={14} />
            <span>{todayDate}</span>
          </div>

          <button
            type="button"
            className={`dash-btn dash-btn-ghost${refreshing ? ' is-spinning' : ''}`}
            onClick={handleRefresh}
            title="Refresh dashboard stats"
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            <span>Refresh</span>
          </button>

          <Link to="/orders" className="dash-btn dash-btn-primary">
            <Plus size={16} />
            <span>New Order</span>
          </Link>
        </div>
      </div>

      {/* Primary KPI Row: Revenue & Orders */}
      <section className="dash-section">
        <div className="dash-grid-4">
          <StatCard
            label="Today's Revenue"
            value={money(c.todays_sales)}
            sub={`${c.todays_orders} order${c.todays_orders === 1 ? '' : 's'} recorded today`}
            icon={DollarSign}
            tone="blue"
          />

          <StatCard
            label="Monthly Revenue"
            value={money(c.monthly_sales)}
            sub={`${c.monthly_orders} order${c.monthly_orders === 1 ? '' : 's'} this month`}
            icon={TrendingUp}
            tone="violet"
          />

          <StatCard
            label="Pending Orders"
            value={c.pending_orders}
            sub={c.pending_orders > 0 ? 'Requires fulfillment' : 'All orders processed'}
            icon={Clock}
            tone="amber"
            to="/orders"
          />

          <StatCard
            label="Completed Orders"
            value={c.completed_orders}
            sub="Delivered &amp; completed"
            icon={CheckCircle2}
            tone="emerald"
            to="/orders"
          />
        </div>
      </section>

      {/* Secondary Operational Metrics */}
      <section className="dash-section">
        <div className="dash-grid-4">
          <StatCard
            label="Catalog Products"
            value={c.total_products}
            sub={`${c.active_products} active in storefront`}
            icon={Package}
            tone="slate"
            to="/admin/products"
          />

          <StatCard
            label="Categories"
            value={c.total_categories}
            sub="Product classifications"
            icon={FolderTree}
            tone="slate"
            to="/admin/categories"
          />

          <StatCard
            label="B2B Shopkeepers"
            value={c.total_shopkeepers}
            sub="Registered wholesale partners"
            icon={Store}
            tone="slate"
            to="/shopkeepers"
          />

          <StatCard
            label="Team Members"
            value={c.total_team_members}
            sub="Authorized staff accounts"
            icon={Users}
            tone="slate"
            to="/admin/users"
          />
        </div>
      </section>

      {/* Stock Health Banner / Attention Row */}
      {hasStockIssue ? (
        <section className="dash-section">
          <div className="dash-alert-box">
            <div className="dash-alert-icon">
              <AlertTriangle size={24} />
            </div>
            <div className="dash-alert-content">
              <h4>Inventory Attention Required</h4>
              <p>
                You have {c.low_stock > 0 && <strong>{c.low_stock} low stock</strong>}
                {c.low_stock > 0 && c.out_of_stock > 0 && ' and '}
                {c.out_of_stock > 0 && <strong>{c.out_of_stock} out of stock</strong>} items that need restocking.
              </p>
            </div>
            <div className="dash-alert-actions">
              <Link to="/admin/inventory" className="dash-btn dash-btn-danger">
                <span>Manage Stock</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section className="dash-section">
          <div className="dash-health-pill">
            <span className="dash-health-dot" />
            <span><strong>Inventory Status:</strong> All active products are currently in stock with healthy levels.</span>
            <Link to="/admin/inventory" className="dash-health-link">View inventory &rarr;</Link>
          </div>
        </section>
      )}

      {/* Charts Grid */}
      <section className="dash-section">
        <div className="dash-charts-grid">
          {/* Daily Sales 30 Days */}
          <ChartCard
            title="Daily Sales Trend"
            subtitle="Revenue across the last 30 calendar days"
            icon={TrendingUp}
            empty={!has(ch.daily_sales)}
          >
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={ch.daily_sales} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} interval={4} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={55} />
                <Tooltip formatter={(v) => [money(v), 'Sales']} />
                <Area type="monotone" dataKey="total" stroke="#2563eb" strokeWidth={2.5} fill="url(#salesGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Monthly Sales 12 Months */}
          <ChartCard
            title="Monthly Revenue Performance"
            subtitle="Month-by-month sales trajectory"
            icon={BarChart3}
            empty={!has(ch.monthly_sales)}
          >
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={ch.monthly_sales} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => v.slice(2)} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={55} />
                <Tooltip formatter={(v) => [money(v), 'Revenue']} />
                <Bar dataKey="total" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Orders by Category */}
          <ChartCard
            title="Orders by Category"
            subtitle="Volume distribution by product department"
            icon={FolderTree}
            empty={!ch.orders_by_category?.length}
          >
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={ch.orders_by_category}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {ch.orders_by_category.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => [`${v} items`, 'Sold']} />
              </PieChart>
            </ResponsiveContainer>
            <div className="dash-legend">
              {ch.orders_by_category.map((x, i) => (
                <div key={x.label} className="dash-legend-item">
                  <span className="dash-legend-dot" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="dash-legend-name">{x.label}</span>
                  <strong className="dash-legend-count">{x.value}</strong>
                </div>
              ))}
            </div>
          </ChartCard>

          {/* Top Selling Products */}
          <ChartCard
            title="Top-Selling Products"
            subtitle="Most ordered items by unit quantity"
            icon={Package}
            empty={!ch.top_products?.length}
          >
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={ch.top_products} layout="vertical" margin={{ top: 10, right: 20, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} width={110} />
                <Tooltip formatter={(v) => [`${v} units`, 'Quantity Sold']} />
                <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </section>

      {/* Stock Alerts Table (when low stock items exist) */}
      {low.length > 0 && (
        <section className="dash-section">
          <div className="dash-table-card">
            <div className="dash-table-head">
              <div className="dash-table-title">
                <AlertTriangle size={18} className="text-amber" />
                <h3>Stock Replenishment Alerts ({low.length})</h3>
              </div>
              <Link to="/admin/inventory" className="dash-btn dash-btn-ghost dash-btn-sm">
                <span>View Full Inventory</span>
                <ArrowRight size={14} />
              </Link>
            </div>
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Product Name</th>
                    <th>Code / SKU</th>
                    <th>Remaining Stock</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {low.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td><code>{p.sku}</code></td>
                      <td><b>{plain(p.available)} units</b></td>
                      <td>
                        <Badge tone={p.status === 'out' ? 'red' : 'amber'}>
                          {p.status === 'out' ? 'Out of stock' : 'Low stock'}
                        </Badge>
                      </td>
                      <td className="text-right">
                        <Link to={`/admin/products`} className="dash-table-link">
                          Manage product &rarr;
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Quick Operations Action Bar */}
      <section className="dash-section">
        <div className="dash-actions-card">
          <div className="dash-actions-head">
            <h3>Quick Actions</h3>
            <span>Fast shortcuts to frequent tasks</span>
          </div>
          <div className="dash-actions-grid">
            <Link to="/orders" className="dash-action-btn">
              <span className="dash-action-ico tone-blue"><Receipt size={18} /></span>
              <div className="dash-action-text">
                <b>Create Order</b>
                <small>Issue wholesale invoice</small>
              </div>
            </Link>

            <Link to="/admin/products" className="dash-action-btn">
              <span className="dash-action-ico tone-emerald"><Package size={18} /></span>
              <div className="dash-action-text">
                <b>Add New Product</b>
                <small>Update store catalog</small>
              </div>
            </Link>

            <Link to="/shopkeepers" className="dash-action-btn">
              <span className="dash-action-ico tone-violet"><Store size={18} /></span>
              <div className="dash-action-text">
                <b>Add Shopkeeper</b>
                <small>Register B2B partner</small>
              </div>
            </Link>

            <Link to="/admin/reports" className="dash-action-btn">
              <span className="dash-action-ico tone-amber"><BarChart3 size={18} /></span>
              <div className="dash-action-text">
                <b>Sales Reports</b>
                <small>Audit analytics</small>
              </div>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

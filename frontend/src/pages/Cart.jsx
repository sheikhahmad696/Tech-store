import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  ShoppingCart, 
  Trash2, 
  ArrowRight, 
  ShieldCheck, 
  Truck, 
  Sparkles, 
  User, 
  Phone, 
  MapPin, 
  CreditCard, 
  Building2,
  Lock,
  ArrowLeft,
  ShoppingBag
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, assetUrl } from '../api';
import { useCart } from '../cart';
import { useAuth } from '../auth';
import ShopkeeperSelect from '../components/ShopkeeperSelect';
import { Empty, Img, Modal, PageHead, QtyStepper, useToast } from '../ui';
import { lineTotals, money, plain } from '../utils';

export default function Cart() {
  const cart = useCart();
  const { user, can, info, isAdmin } = useAuth();
  const nav = useNavigate();
  const toast = useToast();

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  
  // Checkout mode: for logged in staff, can toggle between B2B shopkeeper and Direct Buyer
  const [orderMode, setOrderMode] = useState(user ? 'shopkeeper' : 'guest');

  // Customer form state for guest/direct checkout
  const [custName, setCustName] = useState(cart.customer?.name || '');
  const [custPhone, setCustPhone] = useState(cart.customer?.phone || '');
  const [custEmail, setCustEmail] = useState(cart.customer?.email || '');
  const [custAddress, setCustAddress] = useState(cart.customer?.address || '');
  const [custCity, setCustCity] = useState(cart.customer?.city || 'Lahore');
  const [payMethod, setPayMethod] = useState(cart.customer?.payment_method || 'Cash on Delivery');

  // Keep prices / stock in the cart current
  useEffect(() => {
    if (!cart.items.length) return;
    Promise.all(
      cart.items.map((i) =>
        api.get(`/products/${i.product.id}`)
          .then((r) => [i.product.id, r.product])
          .catch((e) => [i.product.id, e.status === 404 ? null : undefined])
      )
    ).then((pairs) => cart.refreshProducts(Object.fromEntries(pairs.filter(([, p]) => p !== undefined))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync customer form to cart state
  useEffect(() => {
    cart.setCustomer({
      name: custName,
      phone: custPhone,
      email: custEmail,
      address: custAddress,
      city: custCity,
      payment_method: payMethod,
    });
  }, [custName, custPhone, custEmail, custAddress, custCity, payMethod]);

  const t = cart.totals;
  const problems = cart.items.filter((i) => i.qty > i.product.stock_qty);
  const canCreateStaffOrder = can('create_orders');

  // Buyer Guest Checkout (Public Order)
  async function handleGuestCheckout(e) {
    e.preventDefault();
    setErr('');

    if (!custName.trim()) return setErr('Please enter your full name');
    if (!custPhone.trim()) return setErr('Please enter your active phone / WhatsApp number');
    if (!custAddress.trim()) return setErr('Please enter your shipping address');
    if (!custCity.trim()) return setErr('Please enter your city');
    if (problems.length > 0) return setErr('Please reduce quantities that exceed available stock');

    setBusy(true);
    try {
      const res = await api.post('/orders/public', {
        customer_name: custName.trim(),
        customer_phone: custPhone.trim(),
        customer_email: custEmail.trim(),
        shipping_address: custAddress.trim(),
        city: custCity.trim(),
        payment_method: payMethod,
        notes: cart.notes,
        items: cart.items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
      });

      cart.clear();
      toast.success(`Order ${res.order.order_no} placed successfully!`);
      nav(`/order-confirmation/${res.order.id}`);
    } catch (e) {
      setErr(e.message || 'Failed to place order. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Staff / Seller B2B Order (For shopkeepers)
  async function handleStaffSubmit(status) {
    setErr('');
    if (!cart.shopkeeper) return setErr('Please select a shopkeeper');
    if (problems.length > 0) return setErr('Reduce quantities that exceed stock');

    setBusy(true);
    try {
      const r = await api.post('/orders', {
        shopkeeper_id: cart.shopkeeper.id,
        items: cart.items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
        notes: cart.notes,
        status,
      });
      cart.clear();
      toast.success(status === 'Draft' ? 'Saved as draft' : `Order ${r.order.order_no} created`);
      nav(`/orders/${r.order.id}`, { state: { justCreated: status !== 'Draft' } });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!cart.items.length) {
    return (
      <div className="cart-page-wrap">
        <PageHead title="Shopping Cart" />
        <Empty icon="🛒" title="Your cart is empty">
          <p>Explore our premium catalog and find the best electronics, hardware and accessories.</p>
          <Link to="/products" className="btn btn-primary" style={{ marginTop: 15 }}>
            <ShoppingBag size={18} />
            <span>Browse Products</span>
          </Link>
        </Empty>
      </div>
    );
  }

  return (
    <div className="cart-page-wrap">
      {/* Header */}
      <div className="cart-head-banner">
        <div>
          <Link to="/products" className="back-link">
            <ArrowLeft size={16} /> Continue Shopping
          </Link>
          <h1 className="cart-title">Your Shopping Cart</h1>
          <p className="cart-subtitle">
            {cart.count} item{cart.count === 1 ? '' : 's'} ({t.qty} units) in your cart
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={cart.clear}>
          <Trash2 size={15} /> Empty Cart
        </button>
      </div>

      {err && <div className="alert error">{err}</div>}

      {/* Staff Mode Switch (Only shown if logged in as staff/admin) */}
      {user && (
        <div className="staff-order-mode-bar">
          <div className="mode-desc">
            <strong>Staff Mode:</strong> Logged in as {user.name} ({user.role})
          </div>
          <div className="mode-toggle-group">
            <button 
              className={`mode-btn${orderMode === 'guest' ? ' active' : ''}`}
              onClick={() => setOrderMode('guest')}
            >
              Direct Customer Checkout
            </button>
            <button 
              className={`mode-btn${orderMode === 'shopkeeper' ? ' active' : ''}`}
              onClick={() => setOrderMode('shopkeeper')}
            >
              B2B Shopkeeper Order
            </button>
          </div>
        </div>
      )}

      {/* Two Column Layout */}
      <div className="cart-grid-layout">
        {/* Left Column: Line Items & Customer Details */}
        <div className="cart-left-col">
          {/* Cart Items List */}
          <div className="card cart-items-card">
            <h3 className="card-section-title">Order Items</h3>
            <div className="cart-lines-wrap">
              {t.lines.map((l) => (
                <div key={l.product.id} className="cart-product-row">
                  <Img className="cart-product-thumb" src={assetUrl(l.product.image_urls?.[0])} alt="" />
                  
                  <div className="cart-item-details">
                    <strong className="cart-item-name">{l.product.name}</strong>
                    <div className="cart-item-sku">SKU: {l.product.sku}</div>
                    
                    <div className="cart-item-price-row">
                      <span className="price-tag">{money(l.unit_final)} ea</span>
                      {l.unit_discount > 0 && <s className="price-orig">{money(l.unit_price)}</s>}
                    </div>

                    {l.qty > l.product.stock_qty && (
                      <div className="stock-alert-text">Only {l.product.stock_qty} in stock</div>
                    )}
                  </div>

                  <div className="cart-item-controls">
                    <QtyStepper 
                      value={l.qty} 
                      onChange={(q) => cart.setQty(l.product.id, q)} 
                      max={Math.max(1, l.product.stock_qty)}
                    />
                    <strong className="cart-line-total">{money(l.total)}</strong>
                    {l.discount > 0 && (
                      <span className="cart-line-savings">Saved {money(l.discount)}</span>
                    )}
                    <button className="cart-remove-link" onClick={() => cart.remove(l.product.id)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Delivery & Checkout Details Form */}
          {orderMode === 'guest' ? (
            <div className="card checkout-details-card">
              <h3 className="card-section-title">Delivery & Contact Information</h3>
              <p className="section-note">
                No account or sign-in required! Enter where you would like your order delivered.
              </p>

              <div className="form-fields-grid">
                <div className="form-field full">
                  <label className="field-label">Full Name *</label>
                  <input 
                    type="text" 
                    value={custName} 
                    onChange={(e) => setCustName(e.target.value)} 
                    placeholder="e.g. Muhammad Ali" 
                    required 
                    className="form-input"
                  />
                </div>

                <div className="form-field">
                  <label className="field-label">Phone / WhatsApp Number *</label>
                  <input 
                    type="tel" 
                    value={custPhone} 
                    onChange={(e) => setCustPhone(e.target.value)} 
                    placeholder="e.g. 0300 1234567" 
                    required 
                    className="form-input"
                  />
                </div>

                <div className="form-field">
                  <label className="field-label">City *</label>
                  <input 
                    type="text" 
                    value={custCity} 
                    onChange={(e) => setCustCity(e.target.value)} 
                    placeholder="e.g. Lahore, Karachi, Islamabad" 
                    required 
                    className="form-input"
                  />
                </div>

                <div className="form-field full">
                  <label className="field-label">Complete Delivery Address *</label>
                  <input 
                    type="text" 
                    value={custAddress} 
                    onChange={(e) => setCustAddress(e.target.value)} 
                    placeholder="House/Office #, Street, Plaza, Area" 
                    required 
                    className="form-input"
                  />
                </div>

                <div className="form-field full">
                  <label className="field-label">Email Address (Optional - for receipt)</label>
                  <input 
                    type="email" 
                    value={custEmail} 
                    onChange={(e) => setCustEmail(e.target.value)} 
                    placeholder="name@example.com" 
                    className="form-input"
                  />
                </div>

                <div className="form-field full">
                  <label className="field-label">Payment Method</label>
                  <div className="payment-options-row">
                    <label className={`pay-choice${payMethod === 'Cash on Delivery' ? ' active' : ''}`}>
                      <input 
                        type="radio" 
                        name="pay" 
                        value="Cash on Delivery" 
                        checked={payMethod === 'Cash on Delivery'} 
                        onChange={() => setPayMethod('Cash on Delivery')} 
                      />
                      <div>
                        <strong>Cash on Delivery (COD)</strong>
                        <span>Pay in cash when your package arrives</span>
                      </div>
                    </label>

                    <label className={`pay-choice${payMethod === 'Bank Transfer' ? ' active' : ''}`}>
                      <input 
                        type="radio" 
                        name="pay" 
                        value="Bank Transfer" 
                        checked={payMethod === 'Bank Transfer'} 
                        onChange={() => setPayMethod('Bank Transfer')} 
                      />
                      <div>
                        <strong>Direct Bank Transfer / EasyPaisa</strong>
                        <span>Transfer directly to store bank account</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="form-field full">
                  <label className="field-label">Order Notes (Optional)</label>
                  <textarea 
                    rows={2} 
                    value={cart.notes} 
                    onChange={(e) => cart.setNotes(e.target.value)} 
                    placeholder="Special delivery instructions, landmarks..." 
                    className="form-textarea"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Staff B2B Shopkeeper selector */
            <div className="card b2b-card">
              <h3 className="card-section-title">Select Shopkeeper / Merchant</h3>
              <ShopkeeperSelect value={cart.shopkeeper} onChange={cart.setShopkeeper} />
              
              <div style={{ marginTop: 15 }}>
                <label className="field-label">Internal Order Notes</label>
                <textarea 
                  rows={2} 
                  value={cart.notes} 
                  onChange={(e) => cart.setNotes(e.target.value)} 
                  placeholder="Sales notes, terms, invoice instructions..." 
                  className="form-textarea"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Order Summary */}
        <aside className="cart-right-col">
          <div className="card cart-summary-card">
            <h3 className="summary-title">Order Summary</h3>

            <div className="summary-line">
              <span>Subtotal ({t.qty} items)</span>
              <strong>{money(t.subtotal)}</strong>
            </div>

            {t.discount > 0 && (
              <div className="summary-line discount-line">
                <span>Discounts & Tier Savings</span>
                <span className="text-green">- {money(t.discount)}</span>
              </div>
            )}

            {info?.tax_percent > 0 && (
              <div className="summary-line">
                <span>{info.tax_label} ({info.tax_percent}%)</span>
                <span>{money(t.tax)}</span>
              </div>
            )}

            <div className="summary-divider" />

            <div className="summary-line total-line">
              <span>Grand Total</span>
              <strong className="grand-total-amount">{money(t.total)}</strong>
            </div>

            {/* Delivery Assurance */}
            <div className="cart-assurances">
              <div className="assurance-item">
                <Truck size={16} className="text-blue" />
                <span>Fast Nationwide Delivery</span>
              </div>
              <div className="assurance-item">
                <ShieldCheck size={16} className="text-green" />
                <span>100% Genuine Tech with Warranty</span>
              </div>
            </div>

            {/* Action Buttons */}
            {orderMode === 'guest' ? (
              <button 
                type="button" 
                className="btn btn-primary btn-block btn-lg place-order-btn"
                disabled={busy || problems.length > 0}
                onClick={handleGuestCheckout}
              >
                {busy ? 'Processing Order...' : `Place Order · ${money(t.total)}`}
              </button>
            ) : (
              <div className="staff-actions-stack">
                <button 
                  className="btn btn-primary btn-block btn-lg" 
                  disabled={!canCreateStaffOrder || !cart.shopkeeper || problems.length > 0 || busy} 
                  onClick={() => handleStaffSubmit('Pending')}
                >
                  {busy ? 'Creating...' : `Confirm B2B Order · ${money(t.total)}`}
                </button>
                <button 
                  className="btn btn-ghost btn-block" 
                  disabled={!canCreateStaffOrder || !cart.shopkeeper || busy} 
                  onClick={() => handleStaffSubmit('Draft')}
                >
                  Save as Draft
                </button>
                {!cart.shopkeeper && (
                  <p className="muted-text center" style={{ marginTop: 8 }}>
                    Select a shopkeeper to continue
                  </p>
                )}
              </div>
            )}

            <p className="cart-security-note">
              🔒 Safe & Secure Checkout. We respect your privacy.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

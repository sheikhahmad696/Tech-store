import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Package, Clock, CheckCircle, Truck, AlertCircle, ArrowLeft, PhoneCall } from 'lucide-react';
import { api } from '../api';
import { money, fmtDateTime, WA_LINK } from '../utils';

const STATUS_STEPS = ['Pending', 'Confirmed', 'Processing', 'Dispatched', 'Delivered'];

export default function TrackOrder() {
  const [orderNo, setOrderNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);

  const handleTrack = async (e) => {
    e.preventDefault();
    if (!orderNo.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);

    try {
      const res = await api.get(`/orders/track/${encodeURIComponent(orderNo.trim())}`);
      setOrder(res.order);
    } catch (err) {
      setError(err.message || 'Could not find an order with this number. Please check the spelling.');
    } finally {
      setLoading(false);
    }
  };

  const currentStepIndex = order ? STATUS_STEPS.indexOf(order.status) : -1;

  return (
    <div className="track-order-container">
      <div className="track-head">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} /> Back to Store
        </Link>
        <h1 className="track-title">Track Your Order</h1>
        <p className="track-subtitle">
          Enter your TechShop order reference number (e.g. <strong>TS-10001</strong>) to view real-time delivery status.
        </p>

        {/* Search Bar */}
        <form onSubmit={handleTrack} className="track-search-form">
          <div className="track-input-wrap">
            <Package size={20} className="track-icon" />
            <input 
              type="text" 
              value={orderNo} 
              onChange={(e) => setOrderNo(e.target.value)} 
              placeholder="Enter Order # (e.g. TS-10001)" 
              className="track-input"
              autoFocus
            />
          </div>
          <button type="submit" className="btn btn-primary btn-track" disabled={loading || !orderNo.trim()}>
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </form>
      </div>

      {error && (
        <div className="track-error-card">
          <AlertCircle size={24} className="text-red" />
          <div>
            <strong>Order Not Found</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {order && (
        <div className="track-result-card">
          <div className="track-card-header">
            <div>
              <span className="order-tag">Order Reference</span>
              <h2>{order.order_no}</h2>
              <span className="order-date">Placed on {fmtDateTime(order.created_at)}</span>
            </div>
            <div className="order-status-badge">
              <span className={`status-pill ${order.status.toLowerCase()}`}>
                {order.status}
              </span>
              <span className="payment-pill">
                Payment: {order.payment_status}
              </span>
            </div>
          </div>

          {/* Status Timeline */}
          {order.status !== 'Cancelled' ? (
            <div className="track-timeline">
              {STATUS_STEPS.map((step, idx) => {
                const isPassed = currentStepIndex >= idx;
                const isCurrent = currentStepIndex === idx;
                return (
                  <div key={step} className={`timeline-step${isPassed ? ' step-done' : ''}${isCurrent ? ' step-current' : ''}`}>
                    <div className="step-circle">
                      {isPassed ? <CheckCircle size={16} /> : idx + 1}
                    </div>
                    <span className="step-label">{step}</span>
                    {idx < STATUS_STEPS.length - 1 && <div className="step-line" />}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="cancelled-alert">
              This order was cancelled. If you believe this is a mistake, please reach out on WhatsApp.
            </div>
          )}

          {/* Order Details & Summary */}
          <div className="track-details-grid">
            <div className="track-items-col">
              <h3>Items in this Order ({order.items?.length || 0})</h3>
              <div className="track-items-list">
                {order.items?.map((item, i) => (
                  <div key={i} className="track-item-row">
                    <div>
                      <strong>{item.name}</strong>
                      <div className="item-sku">{item.sku} · Qty: {item.qty}</div>
                    </div>
                    <strong>{money(item.line_total)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="track-summary-col">
              <h3>Delivery & Payment</h3>
              <div className="summary-field">
                <span className="summary-label">Recipient:</span>
                <span className="summary-val">{order.shopkeeper_name}</span>
              </div>
              <div className="summary-field">
                <span className="summary-label">Destination:</span>
                <span className="summary-val">{order.shop_name}</span>
              </div>
              {order.notes && (
                <div className="summary-field">
                  <span className="summary-label">Delivery Note:</span>
                  <span className="summary-val">{order.notes}</span>
                </div>
              )}
              <div className="summary-divider" />
              <div className="summary-totals-row">
                <span>Grand Total:</span>
                <strong className="summary-total-amt">{money(order.grand_total)}</strong>
              </div>

              {/* WhatsApp Support Button */}
              <a 
                href={WA_LINK('923000000000', `Hi, I need assistance regarding my TechShop order ${order.order_no}`)}
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn btn-outline btn-block mt-3"
              >
                <PhoneCall size={16} />
                <span>Need Help? Contact on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

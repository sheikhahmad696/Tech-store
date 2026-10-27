import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, ShoppingBag, ArrowRight, Package, PhoneCall, FileText } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api';
import { Loading, ErrorBox } from '../ui';
import { money, fmtDateTime, WA_LINK } from '../utils';

export default function OrderConfirmation() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // Launch celebratory confetti burst on mount!
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899']
      });
    } catch {}

    api.get(`/orders/${id}/public-summary`)
      .then((res) => setOrder(res.order))
      .catch((err) => setError(err.message || 'Failed to load order receipt'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-center-wrap"><Loading text="Retrieving your order details..." /></div>;
  if (error) return <div className="page-center-wrap"><ErrorBox message={error} /></div>;
  if (!order) return null;

  const waMessage = `Hello TechShop! I just placed order ${order.order_no} for Rs. ${order.grand_total}. Please confirm my shipment to ${order.shopkeeper_name}.`;

  return (
    <div className="order-confirm-container">
      <div className="confirm-card">
        {/* Success Icon */}
        <div className="confirm-icon-wrap">
          <CheckCircle2 size={48} className="text-emerald" />
        </div>

        <span className="confirm-badge">ORDER SUCCESSFULLY PLACED</span>
        <h1 className="confirm-headline">Thank you for your purchase!</h1>
        <p className="confirm-subheadline">
          We have received your order <strong>{order.order_no}</strong>. Our team will verify and dispatch your package shortly.
        </p>

        {/* Reference Box */}
        <div className="confirm-ref-box">
          <div className="ref-cell">
            <span className="ref-label">Order Number</span>
            <strong className="ref-val highlight">{order.order_no}</strong>
          </div>
          <div className="ref-cell">
            <span className="ref-label">Order Date</span>
            <strong className="ref-val">{fmtDateTime(order.created_at)}</strong>
          </div>
          <div className="ref-cell">
            <span className="ref-label">Payment Mode</span>
            <strong className="ref-val">Cash on Delivery</strong>
          </div>
          <div className="ref-cell">
            <span className="ref-label">Total Amount</span>
            <strong className="ref-val highlight text-emerald">{money(order.grand_total)}</strong>
          </div>
        </div>

        {/* Customer Details & Items Summary */}
        <div className="confirm-details-grid">
          <div className="confirm-shipping-info">
            <h3>Delivery Details</h3>
            <div className="info-row">
              <span className="label">Customer Name:</span>
              <span className="val">{order.shopkeeper_name}</span>
            </div>
            <div className="info-row">
              <span className="label">Destination:</span>
              <span className="val">{order.shop_name}</span>
            </div>
            {order.notes && (
              <div className="info-row">
                <span className="label">Address / Instructions:</span>
                <span className="val">{order.notes}</span>
              </div>
            )}
          </div>

          <div className="confirm-items-summary">
            <h3>Items Ordered ({order.items?.length || 0})</h3>
            <div className="confirm-items-list">
              {order.items?.map((it, idx) => (
                <div key={idx} className="confirm-item-line">
                  <div>
                    <strong>{it.name}</strong>
                    <div className="item-qty">Qty: {it.qty} × {money(it.unit_price)}</div>
                  </div>
                  <strong>{money(it.line_total)}</strong>
                </div>
              ))}
            </div>
            <div className="confirm-total-row">
              <span>Grand Total:</span>
              <strong>{money(order.grand_total)}</strong>
            </div>
          </div>
        </div>

        {/* Actions Bar */}
        <div className="confirm-actions-bar">
          <a 
            href={WA_LINK('923000000000', waMessage)}
            target="_blank" 
            rel="noopener noreferrer" 
            className="btn btn-emerald btn-lg"
          >
            <PhoneCall size={18} />
            <span>Confirm Order via WhatsApp</span>
          </a>

          <Link to="/track-order" className="btn btn-outline btn-lg">
            <Package size={18} />
            <span>Track Order Status</span>
          </Link>

          <Link to="/" className="btn btn-primary btn-lg">
            <ShoppingBag size={18} />
            <span>Continue Shopping</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

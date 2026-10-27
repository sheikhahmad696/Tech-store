import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Package, CheckCircle, ShoppingCart, Tag, Minus, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useCart } from '../cart';
import { api, assetUrl } from '../api';
import { ErrorBox, Img, Loading, useFetch, useToast } from '../ui';
import { discountLabel, lineTotals, money, unitPricing } from '../utils';

/* ---------- Sub-components ---------- */

function StockStatus({ p }) {
  if (p.stock_qty <= 0)
    return <span className="pdp-avail pdp-avail-out">Out of stock</span>;
  if (p.stock_qty <= p.min_stock)
    return <span className="pdp-avail pdp-avail-low">Only {p.stock_qty} left — order soon!</span>;
  return <span className="pdp-avail pdp-avail-in">Available</span>;
}

function QuantityStepper({ value, onChange, max }) {
  return (
    <div className="pdp-stepper">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        aria-label="Decrease quantity"
      >
        <Minus size={16} />
      </button>
      <span className="pdp-stepper-val">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Increase quantity"
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

/* Hover-to-zoom image: the picture enlarges and follows the cursor */
function ZoomImage({ src, alt, children }) {
  const [zoom, setZoom] = useState(false);
  const [pos, setPos] = useState({ x: 50, y: 50 });

  const track = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    const x = Math.min(100, Math.max(0, ((pt.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((pt.clientY - rect.top) / rect.height) * 100));
    setPos({ x, y });
  };

  return (
    <div
      className={`pdp-zoom${zoom ? ' is-zoom' : ''}`}
      onMouseEnter={() => setZoom(true)}
      onMouseLeave={() => setZoom(false)}
      onMouseMove={track}
      onTouchStart={(e) => { setZoom(true); track(e); }}
      onTouchMove={track}
      onTouchEnd={() => setZoom(false)}
    >
      <div
        className="pdp-zoom-inner"
        style={{
          transformOrigin: `${pos.x}% ${pos.y}%`,
          transform: zoom ? 'scale(2.4)' : 'scale(1)',
        }}
      >
        <Img src={src} alt={alt} className="pdp-zoom-img" />
      </div>
      {children}
    </div>
  );
}

/* ---------- Main page ---------- */

export default function ProductDetail() {
  const { id } = useParams();
  const cart = useCart();
  const toast = useToast();

  const { data, loading, error, reload } = useFetch(() => api.get(`/products/${id}`), [id]);
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  const [tab, setTab] = useState('description');

  const p = data?.product;

  // Reset state when product changes
  useEffect(() => { setQty(1); setActiveImg(0); setTab('description'); }, [id]);

  if (loading) return <div className="pd-loading"><Loading /></div>;
  if (error) return <div className="pd-error"><ErrorBox message={error} onRetry={reload} /></div>;
  if (!p) return null;

  const totals = lineTotals(p, qty);
  const u = unitPricing(p, qty);
  const isOut = p.stock_qty <= 0;
  const images = p.image_urls?.length ? p.image_urls : [];
  const inCart = cart.qtyOf(p.id);

  const handleAdd = () => {
    if (isOut) return;
    cart.add(p, qty);
    toast.success(`Added ${qty} × ${p.name} to cart`);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const specs = [
    p.brand && ['Brand', p.brand],
    p.category_name && ['Category', p.category_name],
    p.subcategory_name && ['Subcategory', p.subcategory_name],
    p.sku && ['SKU', p.sku],
  ].filter(Boolean);

  return (
    <div className="pdp">
      {/* Title banner + breadcrumb */}
      <div className="pdp-banner">
        <h1 className="pdp-banner-title">{p.name}</h1>
        <nav className="pdp-banner-crumbs">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>{p.name}</span>
        </nav>
      </div>

      <div className="pdp-wrap">
        <div className="pdp-main">
          {/* ==================== Gallery ==================== */}
          <div className="pdp-gallery">
            <ZoomImage src={assetUrl(images[activeImg])} alt={p.name}>
              {p.has_discount && (
                <span className="pdp-badge-sale">{discountLabel(p)}</span>
              )}
            </ZoomImage>

            {images.length > 1 && (
              <div className="pdp-thumbs">
                {images.map((img, i) => (
                  <button
                    type="button"
                    key={img}
                    className={`pdp-thumb${i === activeImg ? ' active' : ''}`}
                    onClick={() => setActiveImg(i)}
                  >
                    <img src={assetUrl(img)} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ==================== Info ==================== */}
          <div className="pdp-info">
            <div className="pdp-meta">
              <div>SKU: {p.sku}</div>
              <div>Availability: <StockStatus p={p} /></div>
            </div>

            <h2 className="pdp-title">{p.name}</h2>

            <div className="pdp-price">
              {u.unit_discount > 0 && <s className="pdp-price-was">{money(u.unit_price)}</s>}
              <span className="pdp-price-now">{money(u.unit_final)}</span>
              {u.unit_discount > 0 && (
                <span className="pdp-price-save">Save {money(u.unit_discount)}</span>
              )}
            </div>

            {p.description && <p className="pdp-short">{p.description}</p>}

            {/* Optional variants (shown only if the product has them) */}
            {p.colors?.length > 0 && (
              <div className="pdp-opt">
                <div className="pdp-opt-label">Color:</div>
                <div className="pdp-swatches">
                  {p.colors.map((c) => (
                    <span key={c} className="pdp-swatch" style={{ background: c }} title={c} />
                  ))}
                </div>
              </div>
            )}
            {p.sizes?.length > 0 && (
              <div className="pdp-opt">
                <div className="pdp-opt-label">Size</div>
                <div className="pdp-sizes">
                  {p.sizes.map((s) => (
                    <span key={s} className="pdp-size">{s}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Tier pricing */}
            {p.discount_type === 'quantity' && p.tiers?.length > 0 && (
              <div className="pdp-tiers">
                <div className="pdp-opt-label"><Tag size={14} /> Quantity Pricing</div>
                <div className="pdp-tiers-grid">
                  {p.tiers.map((t) => {
                    const active = qty >= t.min && (t.max == null || qty <= t.max);
                    return (
                      <div key={t.min} className={`pdp-tier${active ? ' active' : ''}`}>
                        <span className="pdp-tier-range">
                          {t.max ? `${t.min}–${t.max}` : `${t.min}+`} units
                        </span>
                        <span className="pdp-tier-price">{money(t.price)} / each</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Add to cart (same row) */}
            <div className="pdp-buy">
              <QuantityStepper
                value={qty}
                onChange={setQty}
                max={Math.max(1, p.stock_qty)}
              />
              <button
                type="button"
                className={`pdp-add${justAdded ? ' is-added' : ''}`}
                disabled={isOut}
                onClick={handleAdd}
              >
                {justAdded ? <CheckCircle size={16} /> : isOut ? <Package size={16} /> : <ShoppingCart size={16} />}
                <span>
                  {isOut
                    ? 'OUT OF STOCK'
                    : justAdded
                    ? 'ADDED!'
                    : inCart
                    ? `ADD MORE (${inCart} IN CART)`
                    : 'ADD TO CART'}
                </span>
              </button>
            </div>

            <div className="pdp-total">
              <span>Total ({qty} item{qty > 1 ? 's' : ''})</span>
              <strong>{money(totals.total)}</strong>
              {totals.discount > 0 && <em>You save {money(totals.discount)}</em>}
              <small>{p.stock_qty} available</small>
            </div>

            {inCart > 0 && !justAdded && (
              <Link to="/cart" className="pdp-view-cart">
                View Cart ({inCart} item{inCart > 1 ? 's' : ''}) →
              </Link>
            )}

            {/* Trust badges */}
            <div className="pdp-trust">
              <div className="pdp-trust-item"><ShieldCheck size={18} /><span>Genuine Product</span></div>
              <div className="pdp-trust-item"><Truck size={18} /><span>Fast Delivery</span></div>
              <div className="pdp-trust-item"><Tag size={18} /><span>Best Price</span></div>
            </div>

        {/* ==================== Tabs (inside the right column) ==================== */}
        <div className="pdp-tabs" role="tablist">
          {[
            ['description', 'Description'],
            ['returns', 'Returns & Refund'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`pdp-tab${tab === key ? ' active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="pdp-panel">
          {tab === 'description' && (
            <>
              {specs.length > 0 && (
                <>
                  <h3 className="pdp-panel-h">Specifications:</h3>
                  <table className="pdp-specs">
                    <tbody>
                      {specs.map(([k, v]) => (
                        <tr key={k}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              <h3 className="pdp-panel-h">Description:</h3>
              <p className="pdp-panel-p">{p.description || 'No description available.'}</p>
            </>
          )}
          {tab === 'returns' && (
            <p className="pdp-panel-p">
              For returns or refunds, please contact us with your order number.
            </p>
          )}
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}
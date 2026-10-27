import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, ShoppingCart, Search, Truck, ShieldCheck, Zap, Sparkles, ArrowRight, Lock, Package, CheckCircle, Phone, Layers, Tag, Eye, ArrowUp, X, ChevronLeft, ChevronRight, Star, } from 'lucide-react';
import { useAuth } from '../auth';
import { useCart } from '../cart';
import { api, assetUrl } from '../api';
import { Empty, ErrorBox, Img, Modal, Pagination, QtyStepper, useFetch, useToast } from '../ui';
import { discountLabel, lineTotals, money, unitPricing, useDebounce } from '../utils';
import heroSlide1 from '../assets/heroSlide1.png';
import heroSlide2 from '../assets/heroSlide2.png';
import heroSlide3 from '../assets/heroSlide3.png';

const PAGE_SIZE = 12;
const SLIDE_INTERVAL = 4000;

/* ---------- Small helpers ---------- */

function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setShown(true); return; }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setShown(true); io.disconnect(); }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`hm-reveal${shown ? ' is-in' : ''} ${className}`}
      style={{ '--delay': `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function useScrollState() {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setShowTop(window.scrollY > 600));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  return { showTop };
}

/* ---------- Shared product pieces (exports kept for other pages) ---------- */

export function PriceDisplay({ p, qty = 1 }) {
  const u = unitPricing(p, qty);
  return (
    <div className="hm-price">
      <span className="hm-price-now">{money(u.unit_final)}</span>
      {u.unit_discount > 0 && <span className="hm-price-was">{money(u.unit_price)}</span>}
    </div>
  );
}

export function StockStatusPill({ p }) {
  if (p.stock_qty <= 0) return <span className="hm-stock out">Out of stock</span>;
  if (p.stock_qty <= p.min_stock) return <span className="hm-stock low">Only {p.stock_qty} left</span>;
  return (
    <span className="hm-stock in">
      <CheckCircle size={12} /> In stock
    </span>
  );
}

// Original card, kept unchanged because other pages import it.
export function HomeProductCard({ p, onQuickView, index = 0 }) {
  const cart = useCart();
  const toast = useToast();
  const [justAdded, setJustAdded] = useState(false);
  const inCart = cart.qtyOf(p.id);
  const isOut = p.stock_qty <= 0;

  const handleAdd = (e) => {
    e.stopPropagation();
    if (isOut) return;
    cart.add(p, 1);
    toast.success(`${p.name} added to cart`);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <Reveal as="article" delay={(index % 4) * 70} className={`hm-card${isOut ? ' is-out' : ''}`}>
      <div className="hm-card-media" onClick={() => onQuickView(p)}>
        {p.has_discount ? (
          <span className="hm-tag hm-tag-sale">{discountLabel(p)}</span>
        ) : p.discount_type === 'quantity' ? (
          <span className="hm-tag hm-tag-tier">Bulk savings</span>
        ) : null}
        <Img src={assetUrl(p.image_urls?.[0])} alt={p.name} className="hm-card-img" />
        <button
          type="button"
          className="hm-quick"
          onClick={(e) => { e.stopPropagation(); onQuickView(p); }}
        >
          <Eye size={15} /> Quick view
        </button>
      </div>

      <div className="hm-card-body">
        <div className="hm-card-meta">
          <span>{p.brand || 'TechShop'}</span>
          <StockStatusPill p={p} />
        </div>

        <h3 className="hm-card-title" onClick={() => onQuickView(p)} title={p.name}>
          {p.name}
        </h3>

        <p className="hm-card-cat">
          {p.category_name || 'Electronics'}
          {p.subcategory_name ? ` › ${p.subcategory_name}` : ''}
        </p>

        <div className="hm-card-foot">
          <PriceDisplay p={p} />
          {p.discount_type === 'quantity' && (
            <span className="hm-hint"><Tag size={12} /> Tier pricing</span>
          )}
        </div>

        <button
          type="button"
          className={`hm-btn hm-btn-block${inCart ? ' hm-btn-soft' : ' hm-btn-primary'}${justAdded ? ' is-added' : ''}`}
          disabled={isOut}
          onClick={handleAdd}
        >
          {justAdded ? <CheckCircle size={16} /> : <ShoppingCart size={16} />}
          <span>
            {isOut ? 'Sold out' : justAdded ? 'Added' : inCart ? `In cart (${inCart}) · Add more` : 'Add to cart'}
          </span>
        </button>
      </div>
    </Reveal>
  );
}

export function QuickViewModal({ product, onClose }) {
  const cart = useCart();
  const toast = useToast();
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);

  if (!product) return null;

  const totals = lineTotals(product, qty);
  const isOut = product.stock_qty <= 0;

  const handleAdd = () => {
    cart.add(product, qty);
    toast.success(`Added ${qty} × ${product.name} to cart`);
    onClose();
  };

  return (
    <Modal
      title={product.name}
      onClose={onClose}
      wide
      footer={
        <div className="hm-qv-footer">
          <div className="hm-qv-total">
            <span>Total ({qty} item{qty > 1 ? 's' : ''})</span>
            <strong>{money(totals.total)}</strong>
            {totals.discount > 0 && <em>You save {money(totals.discount)}</em>}
          </div>
          <button type="button" className="hm-btn hm-btn-primary hm-btn-lg" disabled={isOut} onClick={handleAdd}>
            <ShoppingCart size={18} /> Add to cart
          </button>
        </div>
      }
    >
      <div className="hm-qv">
        <div className="hm-qv-gallery">
          <div className="hm-qv-main">
            <Img src={assetUrl(product.image_urls?.[activeImg])} alt={product.name} className="hm-qv-img" />
            {product.has_discount && <span className="hm-tag hm-tag-sale">{discountLabel(product)}</span>}
          </div>
          {product.image_urls?.length > 1 && (
            <div className="hm-qv-thumbs">
              {product.image_urls.map((img, i) => (
                <button
                  type="button"
                  key={img}
                  className={`hm-qv-thumb${i === activeImg ? ' active' : ''}`}
                  onClick={() => setActiveImg(i)}
                >
                  <img src={assetUrl(img)} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hm-qv-info">
          <p className="hm-qv-brand">
            {product.brand || 'TechShop'} <span>SKU {product.sku}</span>
          </p>
          <p className="hm-card-cat">
            {product.category_name}
            {product.subcategory_name ? ` › ${product.subcategory_name}` : ''}
          </p>

          <PriceDisplay p={product} qty={qty} />

          <div className="hm-qv-row">
            <StockStatusPill p={product} />
            <span className="hm-qv-warranty"><ShieldCheck size={14} /> Warranty included</span>
          </div>

          {product.description && <p className="hm-qv-desc">{product.description}</p>}

          {product.discount_type === 'quantity' && product.tiers?.length > 0 && (
            <div className="hm-tiers">
              <strong><Tag size={14} /> Quantity pricing</strong>
              <div className="hm-tiers-grid">
                {product.tiers.map((t) => {
                  const active = qty >= t.min && (t.max == null || qty <= t.max);
                  return (
                    <div key={t.min} className={`hm-tier${active ? ' active' : ''}`}>
                      <span>{t.max ? `${t.min}–${t.max} units` : `${t.min}+ units`}</span>
                      <b>{money(t.price)} each</b>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="hm-qv-qty">
            <span>Quantity</span>
            <QtyStepper value={qty} onChange={setQty} max={Math.max(1, product.stock_qty)} />
            <small>{product.stock_qty} available</small>
          </div>
        </div>
      </div>
    </Modal>
  );
}
function ShelfCard({ p, badge }) {
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const isOut = p.stock_qty <= 0;
  const inCart = cart.qtyOf(p.id);
  const [justAdded, setJustAdded] = useState(false);
  const u = unitPricing(p, 1);

  const handleAdd = (e) => {
    e.stopPropagation();
    if (isOut) return;
    cart.add(p, 1);
    toast.success(`${p.name} added to cart`);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const goToProduct = () => navigate(`/product/${p.id}`);

  return (
    <article className={`cs-pc${isOut ? ' is-out' : ''}`}>
      <div className="cs-pc-media" onClick={goToProduct}>
        {p.has_discount ? (
          <span className="cs-pc-badge cs-pc-badge-sale">{discountLabel(p)}</span>
        ) : badge ? (
          <span className="cs-pc-badge">{badge}</span>
        ) : null}

        <Img src={assetUrl(p.image_urls?.[0])} alt={p.name} className="cs-pc-img" />

        {/* Eye icon (opens the product page) */}
        <button
          type="button"
          className="cs-pc-eye"
          aria-label={`View ${p.name}`}
          onClick={(e) => { e.stopPropagation(); goToProduct(); }}
        >
          <Eye size={16} />
        </button>

        {/* Add to cart bar, appears on hover */}
        <button
          type="button"
          className={`cs-pc-add${justAdded ? ' is-added' : ''}`}
          disabled={isOut}
          onClick={handleAdd}
        >
          {justAdded ? <CheckCircle size={16} /> : <ShoppingCart size={16} />}
          <span>
            {isOut ? 'Sold Out' : justAdded ? 'Added!' : inCart ? `In Cart (${inCart})` : 'Add to Cart'}
          </span>
        </button>
      </div>

      <div className="cs-pc-body">
        <h3 className="cs-pc-title" onClick={goToProduct} title={p.name}>
          {p.name}
        </h3>
        <div className="cs-pc-price">
          <strong>{money(u.unit_final)}</strong>
          {u.unit_discount > 0 && <s className="cs-pc-old">{money(u.unit_price)}</s>}
        </div>
      </div>
    </article>
  );
}

function Shelf({ title, subtitle, products, badge, viewAllLink = '/products' }) {
  if (!products.length) return null;
  return (
    <section className="cs-section cs-shelf">
      <h2 className="cs-title">{title}</h2>
      {subtitle && <p className="cs-sub-title">{subtitle}</p>}
      <div className="cs-grid2">
        {products.map((p) => (
          <ShelfCard key={p.id} p={p} badge={badge} />
        ))}
      </div>
      <div className="cs-viewall">
        <Link to={viewAllLink} className="cs-viewall-btn">
          View All Products <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}

// Hero slider: auto-scrolls, supports arrows, dots, swipe. Each slide has text overlay.
function HeroSlider({ slides }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);
  const touchStartY = useRef(null);
  const count = slides.length;

  const go = useCallback((n) => setIdx(((n % count) + count) % count), [count]);

  useEffect(() => {
    if (paused || count < 2) return undefined;
    const t = setTimeout(() => setIdx((i) => (i + 1) % count), SLIDE_INTERVAL);
    return () => clearTimeout(t);
  }, [idx, paused, count]);

  const onTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchEnd = (e) => {
    if (touchStartX.current == null || touchStartY.current == null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    // Only trigger slide transition if horizontal swipe is dominant and significant
    if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      go(idx + (dx < 0 ? 1 : -1));
    }
  };

  return (
    <div
      className="cs-hero"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured"
    >
      <div className="cs-hero-track" style={{ transform: `translateX(-${idx * 100}%)` }}>
        {slides.map((s, i) => (
          <div className="cs-slide" key={s.key} aria-hidden={i !== idx}>
            <img
              className="cs-slide-img"
              src={s.image}
              alt={s.alt}
              loading={i === 0 ? 'eager' : 'lazy'}
              draggable="false"
            />
            {/* Dark overlay gradient */}
            <div className="cs-slide-overlay" />
            {/* Text content */}
            <div className={`cs-slide-content${i === idx ? ' is-active' : ''}`}>
              {s.eyebrow && (
                <span className="cs-slide-eyebrow">
                  <Sparkles size={14} /> {s.eyebrow}
                </span>
              )}
              <h2 className="cs-slide-title">{s.title}</h2>
              <p className="cs-slide-subtitle">{s.subtitle}</p>
              <div className="cs-slide-btns">
                <Link to={s.link || '/products'} className="cs-slide-btn cs-slide-btn-primary">
                  {s.btnText || 'View All'} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button type="button" className="cs-arrow cs-arrow-l" onClick={() => go(idx - 1)} aria-label="Previous slide">
            <ChevronLeft size={22} />
          </button>
          <button type="button" className="cs-arrow cs-arrow-r" onClick={() => go(idx + 1)} aria-label="Next slide">
            <ChevronRight size={22} />
          </button>
          <div className="cs-dots">
            {slides.map((s, i) => (
              <button
                type="button"
                key={s.key}
                className={i === idx ? 'active' : ''}
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="cs-grid" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div className="cs-card cs-skel" key={i}>
          <div className="cs-skel-media" />
          <div className="cs-card-body">
            <div className="hm-skel-line w90" />
            <div className="hm-skel-line w40" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Page ---------- */

const PERKS = [
  { icon: Truck, title: 'Nationwide delivery', text: 'Reliable courier service to Karachi, Lahore, Islamabad and everywhere in between.', tone: 'blue' },
  { icon: ShieldCheck, title: 'Genuine products', text: 'Brand-new, authentic hardware backed by warranty replacement support.', tone: 'green' },
  { icon: Tag, title: 'Automatic bulk pricing', text: 'Order more and save more. Tier prices apply in your cart automatically.', tone: 'amber' },
  { icon: Phone, title: 'WhatsApp support', text: 'Talk to a real person and confirm your order in one tap.', tone: 'violet' },
];

export default function Home() {
  const { user } = useAuth();
  const catStripRef = useRef(null);
  const { showTop } = useScrollState();

  const catsReq = useFetch(() => api.get('/categories'), []);

  // One request feeds the shelves
  const shelfReq = useFetch(
    () => api.get('/products', { sort: 'newest', page: 1, pageSize: 24 }),
    []
  );

  const allCats = (catsReq.data?.categories || []).filter((c) => c.active);
  const categories = allCats.filter((c) => !c.parent_id);

  // Real data for shelves
  const pool = shelfReq.data?.items || [];
  const newArrivals = pool.slice(0, 4);
  const hotDeals = pool.filter((p) => p.has_discount || p.discount_type === 'quantity').slice(0, 4);

  const slides = [
    {
      key: 'slide-1',
      image: heroSlide1,
      alt: 'Featured audio, power and charging gear',
      eyebrow: 'PREMIUM COLLECTION',
      title: 'Next-Gen Technology, Built for Performance.',
      subtitle: 'Premium audio, fast chargers & computing gear. 100% genuine hardware with warranty replacement support across Pakistan.',
      link: '/products',
      btnText: 'View All',
    },
    {
      key: 'slide-2',
      image: heroSlide2,
      alt: 'Chargers, cables and earbuds',
      eyebrow: 'NEW ARRIVALS 2026',
      title: 'Fast Chargers & High-Speed Data Hubs.',
      subtitle: 'Charge smarter and work faster. High-performance adapters, braided cables, and true wireless audio.',
      link: '/products?sort=newest',
      btnText: 'View All',
    },
    {
      key: 'slide-3',
      image: heroSlide3,
      alt: 'Phone accessories and wireless charging',
      eyebrow: 'EXCLUSIVE DEALS',
      title: 'Smart Accessories with Wholesale Pricing.',
      subtitle: 'Order individual units or unlock automatic bulk savings. Cash on delivery and direct WhatsApp support.',
      link: '/products?discount=yes',
      btnText: 'View All',
    },
  ];

  const scrollCats = (dir) => {
    const el = catStripRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <div className="cs">
      {/* HERO SLIDER WITH LEFT-ALIGNED TEXT OVERLAY */}
      <HeroSlider slides={slides} />

      {/* SHOP BY CATEGORIES (round carousel) */}
      {categories.length > 0 && (
        <section className="cs-band">
          <div className="cs-section">
            <h2 className="cs-title">Shop By Categories</h2>
            <p className="cs-sub-title">Browse our wide selection of products by category</p>

            <div className="cs-circles-wrap">
              <button type="button" className="cs-circ-arrow" onClick={() => scrollCats(-1)} aria-label="Scroll left">
                <ChevronLeft size={20} />
              </button>
              <div className="cs-circles" ref={catStripRef}>
                {categories.map((c) => (
                  <Link
                    to={`/products?category_id=${c.id}`}
                    key={c.id}
                    className="cs-circle"
                  >
                    <span className="cs-circle-img">
                      {c.image_url ? <img src={assetUrl(c.image_url)} alt="" /> : <Package size={30} />}
                    </span>
                    <b>{c.name}</b>
                    <small>{c.product_count} items</small>
                  </Link>
                ))}
              </div>
              <button type="button" className="cs-circ-arrow" onClick={() => scrollCats(1)} aria-label="Scroll right">
                <ChevronRight size={20} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* SHELVES */}
      {shelfReq.loading && !shelfReq.data && (
        <section className="cs-section"><SkeletonGrid /></section>
      )}
      <Shelf
        title="New Arrival Products"
        subtitle="Explore our freshest tech gear, premium gadgets, and accessories"
        products={newArrivals}
        badge="NEW"
        viewAllLink="/products?sort=newest"
      />

      <Shelf
        title="Hot Deals & Bulk Savings"
        subtitle="Unbeatable discounts and automatic quantity tiers for retailers and buyers"
        products={hotDeals}
        badge="HOT"
        viewAllLink="/products?discount=yes"
      />

      <section className="cs-section cs-promo-section">
        <div className="cs-promo">
          <Reveal className="cs-promo-card cs-promo-a">
            <span className="cs-promo-deco" aria-hidden="true"><Zap size={190} strokeWidth={1.2} /></span>
            <div className="cs-promo-content">
              <span className="cs-promo-icon"><Zap size={22} /></span>
              <span className="cs-promo-eyebrow">Wholesale Deals</span>
              <h3 className="cs-promo-title">Automatic bulk pricing</h3>
              <p className="cs-promo-text">
                Order more and save more. Tier prices apply in your cart automatically.
              </p>
              <ul className="cs-promo-list">
                <li><CheckCircle size={16} /> Tier prices applied automatically</li>
                <li><CheckCircle size={16} /> No coupons needed</li>
                <li><CheckCircle size={16} /> Bigger quantity, lower price each</li>
              </ul>
            </div>
            <Link to="/products?discount=yes" className="cs-promo-btn cs-promo-btn-light">
              <ShoppingBag size={17} /> Shop now
            </Link>
          </Reveal>
          {/* Card 2 – seller portal */}
          <Reveal className="cs-promo-card cs-promo-b" delay={80}>
            <span className="cs-promo-deco" aria-hidden="true"><Lock size={170} strokeWidth={1.2} /></span>
            <div className="cs-promo-content">
              <span className="cs-promo-icon"><Lock size={22} /></span>
              <span className="cs-promo-eyebrow">For retailers &amp; resellers</span>
              <h3 className="cs-promo-title">Running a shop? Order in bulk.</h3>
              <p className="cs-promo-text">
                Sign in to the seller portal. Regular customers don’t need an account.
              </p>
              <ul className="cs-promo-list">
                <li><CheckCircle size={16} /> Wholesale pricing tiers</li>
                <li><CheckCircle size={16} /> Order management</li>
                <li><CheckCircle size={16} /> PDF invoices</li>
              </ul>
            </div>
            <Link to={user ? '/orders' : '/login'} className="cs-promo-btn cs-promo-btn-outline">
              {user ? 'Go to orders' : 'Seller sign in'} <ArrowRight size={17} />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* PERKS */}
      <section className="cs-section">
        <div className="hm-perks">
          {PERKS.map(({ icon: Icon, title, text, tone }, i) => (
            <Reveal key={title} delay={i * 80} className="hm-perk">
              <span className={`hm-perk-ico tone-${tone}`}><Icon size={24} /></span>
              <h4>{title}</h4>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <button
        type="button"
        className={`hm-top${showTop ? ' show' : ''}`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
      >
        <ArrowUp size={20} />
      </button>
    </div>
  );
}
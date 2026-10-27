import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, ShoppingCart, CheckCircle, Search, SlidersHorizontal, X, Package, ChevronRight } from 'lucide-react';
import { api, assetUrl } from '../api';
import { useCart } from '../cart';
import { Badge, Empty, ErrorBox, Img, Loading, Modal, Pagination, QtyStepper, useFetch, useToast } from '../ui';
import { discountLabel, lineTotals, money, unitPricing, useDebounce } from '../utils';

const PAGE = 24;

const STOCK_OPTIONS = [
  ['in', 'In stock'],
  ['low', 'Low stock'],
  ['out', 'Out of stock'],
];

/* ---------- Shared pieces (exports kept because other pages import them) ---------- */

export function PriceTag({ p, qty = 1 }) {
  const u = unitPricing(p, qty);
  return (
    <div className="price">
      <strong>{money(u.unit_final)}</strong>
      {u.unit_discount > 0 && <s>{money(u.unit_price)}</s>}
    </div>
  );
}

export function StockBadge({ p }) {
  if (p.stock_qty <= 0) return <Badge tone="red">Out of stock</Badge>;
  if (p.stock_qty <= p.min_stock) return <Badge tone="amber">Low: {p.stock_qty} left</Badge>;
  return <Badge tone="green">{p.stock_qty} in stock</Badge>;
}

/* Quick-view modal (opened with the eye icon on a card) */
export function ProductDetail({ id, onClose }) {
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error } = useFetch(() => api.get(`/products/${id}`), [id]);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const p = data?.product;
  const l = p ? lineTotals(p, qty) : null;
  return (
    <Modal title={p ? p.name : 'Product'} onClose={onClose} wide
      footer={p && <>
        <div className="foot-total"><small>Total</small><strong>{money(l.total)}</strong></div>
        <button className="btn btn-ghost" onClick={() => { onClose(); navigate(`/product/${p.id}`); }}>Full details</button>
        <button className="btn btn-primary" disabled={p.stock_qty <= 0}
          onClick={() => { cart.add(p, qty); toast.success('Added to cart'); onClose(); }}>Add {qty} to cart</button>
      </>}>
      {loading && <Loading />}
      {error && <ErrorBox message={error} />}
      {p && (
        <div className="detail">
          <div className="gallery">
            <Img className="gallery-main" src={assetUrl(p.image_urls[img])} alt={p.name} />
            {p.image_urls.length > 1 && (
              <div className="thumbs">
                {p.image_urls.map((u, i) => <button key={u} className={i === img ? 'on' : ''} onClick={() => setImg(i)}><img src={assetUrl(u)} alt="" /></button>)}
              </div>
            )}
          </div>
          <div className="detail-info">
            <div className="pmeta">{p.sku}{p.brand ? ` · ${p.brand}` : ''}</div>
            <div className="pmeta">{p.category_name}{p.subcategory_name ? ` › ${p.subcategory_name}` : ''}</div>
            <PriceTag p={p} qty={qty} />
            {p.has_discount && <Badge tone="blue">{discountLabel(p)}</Badge>}
            <StockBadge p={p} />
            {p.description && <p>{p.description}</p>}
            {p.discount_type === 'quantity' && (
              <table className="mini-table">
                <thead><tr><th>Quantity</th><th>Price each</th></tr></thead>
                <tbody>{p.tiers.map((t) => (
                  <tr key={t.min} className={qty >= t.min && (t.max == null || qty <= t.max) ? 'hl' : ''}>
                    <td>{t.max ? `${t.min}-${t.max}` : `${t.min}+`}</td><td>{money(t.price)}</td>
                  </tr>))}</tbody>
              </table>
            )}
            <div className="row-gap">
              <span className="field-label">Quantity</span>
              <QtyStepper value={qty} onChange={setQty} max={Math.max(1, p.stock_qty)} />
            </div>
            {l.discount > 0 && <div className="muted-text">You save {money(l.discount)} on this quantity.</div>}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ---------- Product card (same design as the home page) ---------- */

function CatalogCard({ p, onQuickView }) {
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [justAdded, setJustAdded] = useState(false);
  const inCart = cart.qtyOf(p.id);
  const isOut = p.stock_qty <= 0;
  const u = unitPricing(p, 1);
  const goToProduct = () => navigate(`/product/${p.id}`);

  const handleAdd = (e) => {
    e.stopPropagation();
    if (isOut) return;
    cart.add(p, 1);
    toast.success(`${p.name} added to cart`);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className={`cs-pc${isOut ? ' is-out' : ''}`}>
      <div className="cs-pc-media" onClick={goToProduct}>
        {p.has_discount ? (
          <span className="cs-pc-badge cs-pc-badge-sale">{discountLabel(p)}</span>
        ) : p.discount_type === 'quantity' ? (
          <span className="cs-pc-badge">Bulk</span>
        ) : null}

        <Img src={assetUrl(p.image_urls?.[0])} alt={p.name} className="cs-pc-img" />

        <button
          type="button"
          className="cs-pc-eye"
          aria-label={`Quick view ${p.name}`}
          onClick={(e) => { e.stopPropagation(); onQuickView(p); }}
        >
          <Eye size={16} />
        </button>

        <button
          type="button"
          className={`cs-pc-add${justAdded ? ' is-added' : ''}`}
          disabled={isOut}
          onClick={handleAdd}
        >
          {justAdded ? <CheckCircle size={16} /> : <ShoppingCart size={16} />}
          <span>{isOut ? 'Sold Out' : justAdded ? 'Added!' : inCart ? `In Cart (${inCart})` : 'Add to Cart'}</span>
        </button>
      </div>

      <div className="cs-pc-body">
        <h3 className="cs-pc-title" onClick={goToProduct} title={p.name}>{p.name}</h3>
        <div className="cs-pc-price">
          <strong>{money(u.unit_final)}</strong>
          {u.unit_discount > 0 && <s className="cs-pc-old">{money(u.unit_price)}</s>}
        </div>
      </div>
    </article>
  );
}

function SkeletonGrid() {
  return (
    <div className="cat-grid" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div className="cs-pc cat-skel" key={i}>
          <div className="cat-skel-media" />
          <div className="cs-pc-body">
            <div className="hm-skel-line w90" />
            <div className="hm-skel-line w40" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Page ---------- */

export default function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read filter state directly from URL search params
  const qParam = searchParams.get('q') || '';
  const categoryIdParam = searchParams.get('category_id') || '';
  const subcategoryIdParam = searchParams.get('subcategory_id') || '';
  const brandParam = searchParams.get('brand') || '';
  const stockParam = searchParams.get('stock') || '';
  const discountParam = searchParams.get('discount') || '';
  const minPriceParam = searchParams.get('min_price') || '';
  const maxPriceParam = searchParams.get('max_price') || '';
  const sortParam = searchParams.get('sort') || 'name';
  const pageParam = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  // Local state for typed search and price inputs
  const [searchInput, setSearchInput] = useState(qParam);
  const debouncedSearch = useDebounce(searchInput, 350);
  const [price, setPrice] = useState({ min: minPriceParam, max: maxPriceParam });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [open, setOpen] = useState(null);

  const cats = useFetch(() => api.get('/categories'), []);
  const brands = useFetch(() => api.get('/products/meta/brands'), []);

  // Sync search input if URL changes externally (e.g. navbar search or browser back/forward)
  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  // Sync price input if URL price params change externally
  useEffect(() => {
    setPrice({ min: minPriceParam, max: maxPriceParam });
  }, [minPriceParam, maxPriceParam]);

  // Helper to update query parameters cleanly
  const updateParams = (newEntries) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(newEntries).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    });
    setSearchParams(next, { replace: true });
  };

  // Sync debounced search input to URL
  useEffect(() => {
    if (debouncedSearch !== qParam) {
      updateParams({ q: debouncedSearch || undefined, page: undefined });
    }
  }, [debouncedSearch]);

  const list = useFetch(
    () => api.get('/products', {
      q: qParam || undefined,
      category_id: categoryIdParam || undefined,
      subcategory_id: subcategoryIdParam || undefined,
      brand: brandParam || undefined,
      stock: stockParam || undefined,
      discount: discountParam || undefined,
      min_price: minPriceParam || undefined,
      max_price: maxPriceParam || undefined,
      sort: sortParam,
      page: pageParam,
      pageSize: PAGE,
    }),
    [qParam, categoryIdParam, subcategoryIdParam, brandParam, stockParam, discountParam, minPriceParam, maxPriceParam, sortParam, pageParam]
  );

  const all = cats.data?.categories || [];
  const top = all.filter((c) => !c.parent_id && c.active);
  const subs = all.filter((c) => c.parent_id === Number(categoryIdParam) && c.active);
  const currentCat = all.find((c) => c.id === Number(categoryIdParam));
  const currentSub = all.find((c) => c.id === Number(subcategoryIdParam));
  const brandList = brands.data?.brands || [];

  const pickCategory = (id) => {
    const nextId = String(id) === categoryIdParam ? undefined : (id || undefined);
    updateParams({ category_id: nextId, subcategory_id: undefined, page: undefined });
  };

  const pickSubcategory = (id) => {
    const nextId = String(id) === subcategoryIdParam ? undefined : (id || undefined);
    updateParams({ subcategory_id: nextId, page: undefined });
  };

  const applyPrice = () => {
    updateParams({
      min_price: price.min || undefined,
      max_price: price.max || undefined,
      page: undefined,
    });
  };

  const reset = () => {
    setSearchParams({}, { replace: true });
    setSearchInput('');
    setPrice({ min: '', max: '' });
  };

  const activeCount = [
    categoryIdParam,
    subcategoryIdParam,
    brandParam,
    stockParam,
    discountParam,
    minPriceParam,
    maxPriceParam,
    qParam,
  ].filter(Boolean).length;

  const data = list.data;

  // Dynamic banner title based on context
  const pageTitle = currentCat
    ? (currentSub ? `${currentCat.name} › ${currentSub.name}` : currentCat.name)
    : discountParam === 'yes'
    ? 'Hot Deals & Bulk Savings'
    : sortParam === 'newest'
    ? 'New Arrival Products'
    : 'All Products';

  return (
    <div className="cat">
      {/* Title banner */}
      <div className="cat-banner">
        <h1 className="cat-banner-title">{pageTitle}</h1>
        <nav className="cat-banner-crumbs">
          <Link to="/">Home</Link>
          <span>/</span>
          {currentCat ? (
            <>
              <button type="button" onClick={() => pickCategory('')}>Products</button>
              <span>/</span>
              {currentSub ? (
                <>
                  <button type="button" onClick={() => pickSubcategory('')}>{currentCat.name}</button>
                  <span>/</span>
                  <span>{currentSub.name}</span>
                </>
              ) : (
                <span>{currentCat.name}</span>
              )}
            </>
          ) : (
            <span>Products</span>
          )}
        </nav>
      </div>

      <div className="cat-wrap">
        {/* Top bar: Search + Filter button (mobile) + Sort dropdown */}
        <div className="cat-top">
          <div className="cat-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search products by name, brand or code..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateParams({ q: undefined, page: undefined });
                }}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="cat-top-right">
            <button type="button" className="cat-filter-btn" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal size={16} /> Filters{activeCount ? ` (${activeCount})` : ''}
            </button>
            <div className="cat-sortbox">
              <label htmlFor="cat-sort">Sort By:</label>
              <select
                id="cat-sort"
                value={sortParam}
                onChange={(e) => updateParams({ sort: e.target.value === 'name' ? undefined : e.target.value, page: undefined })}
              >
                <option value="name">Name</option>
                <option value="newest">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Active Filters Bar */}
        {activeCount > 0 && (
          <div className="cat-active-bar">
            <span className="cat-active-label">Active filters:</span>
            <div className="cat-chips">
              {currentCat && (
                <span className="cat-pill">
                  Category: <strong>{currentCat.name}</strong>
                  <button type="button" onClick={() => pickCategory('')} aria-label="Remove category filter">
                    <X size={12} />
                  </button>
                </span>
              )}
              {currentSub && (
                <span className="cat-pill">
                  Subcategory: <strong>{currentSub.name}</strong>
                  <button type="button" onClick={() => pickSubcategory('')} aria-label="Remove subcategory filter">
                    <X size={12} />
                  </button>
                </span>
              )}
              {brandParam && (
                <span className="cat-pill">
                  Brand: <strong>{brandParam}</strong>
                  <button type="button" onClick={() => updateParams({ brand: undefined, page: undefined })} aria-label="Remove brand filter">
                    <X size={12} />
                  </button>
                </span>
              )}
              {discountParam === 'yes' && (
                <span className="cat-pill">
                  <strong>Deals &amp; Bulk Savings</strong>
                  <button type="button" onClick={() => updateParams({ discount: undefined, page: undefined })} aria-label="Remove discount filter">
                    <X size={12} />
                  </button>
                </span>
              )}
              {stockParam && (
                <span className="cat-pill">
                  Availability: <strong>{STOCK_OPTIONS.find(([v]) => v === stockParam)?.[1] || stockParam}</strong>
                  <button type="button" onClick={() => updateParams({ stock: undefined, page: undefined })} aria-label="Remove stock filter">
                    <X size={12} />
                  </button>
                </span>
              )}
              {(minPriceParam || maxPriceParam) && (
                <span className="cat-pill">
                  Price: <strong>Rs {minPriceParam || '0'} – {maxPriceParam || 'Any'}</strong>
                  <button
                    type="button"
                    onClick={() => {
                      setPrice({ min: '', max: '' });
                      updateParams({ min_price: undefined, max_price: undefined, page: undefined });
                    }}
                    aria-label="Remove price filter"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {qParam && (
                <span className="cat-pill">
                  Search: &quot;<strong>{qParam}</strong>&quot;
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      updateParams({ q: undefined, page: undefined });
                    }}
                    aria-label="Remove search filter"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              <button type="button" className="cat-pill-clear" onClick={reset}>
                Clear all filters
              </button>
            </div>
          </div>
        )}

        <div className="cat-layout">
          {/* Filters (slides in as a drawer on mobile) */}
          <div className={`cat-side-wrap${filtersOpen ? ' open' : ''}`}>
            <div className="cat-side-backdrop" onClick={() => setFiltersOpen(false)} />
            <aside className="cat-side">
              <div className="cat-side-head">
                <h2>Filters</h2>
                <div className="cat-side-head-actions">
                  {activeCount > 0 && <button type="button" className="cat-clear" onClick={reset}>Clear all</button>}
                  <SlidersHorizontal size={18} className="cat-side-icon" />
                  <button type="button" className="cat-side-close" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="cat-side-body">
                {/* Categories */}
                <section className="cat-block">
                  <h3>Categories</h3>
                  <ul className="cat-list">
                    {top.map((c) => {
                      const on = Number(categoryIdParam) === c.id;
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            className={on ? 'on' : ''}
                            onClick={() => pickCategory(String(c.id))}
                            aria-expanded={on}
                          >
                            <span>{c.name}</span>
                            <ChevronRight size={16} className={`cat-chev${on ? ' open' : ''}`} />
                          </button>
                          {on && subs.length > 0 && (
                            <ul className="cat-sublist">
                              {subs.map((s) => (
                                <li key={s.id}>
                                  <button
                                    type="button"
                                    className={Number(subcategoryIdParam) === s.id ? 'on' : ''}
                                    onClick={() => pickSubcategory(String(s.id))}
                                  >
                                    {s.name}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {/* Price range */}
                <section className="cat-block">
                  <h3>Price Range</h3>
                  <div className="cat-price">
                    <label className="cat-price-input">
                      <span>Rs</span>
                      <input
                        type="number" inputMode="decimal" min="0" placeholder="0"
                        value={price.min}
                        onChange={(e) => setPrice({ ...price, min: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && applyPrice()}
                      />
                    </label>
                    <i>-</i>
                    <label className="cat-price-input">
                      <span>Rs</span>
                      <input
                        type="number" inputMode="decimal" min="0" placeholder="Max"
                        value={price.max}
                        onChange={(e) => setPrice({ ...price, max: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && applyPrice()}
                      />
                    </label>
                  </div>
                  <button type="button" className="cat-apply" onClick={applyPrice}>Apply Price</button>
                </section>

                {/* Availability */}
                <section className="cat-block">
                  <h3>Availability</h3>
                  <ul className="cat-checks">
                    {STOCK_OPTIONS.map(([val, label]) => (
                      <li key={val}>
                        <label className="cat-check">
                          <input
                            type="checkbox"
                            checked={stockParam === val}
                            onChange={() => updateParams({ stock: stockParam === val ? undefined : val, page: undefined })}
                          />
                          <span>{label}</span>
                        </label>
                      </li>
                    ))}
                    <li>
                      <label className="cat-check">
                        <input
                          type="checkbox"
                          checked={discountParam === 'yes'}
                          onChange={() => updateParams({ discount: discountParam === 'yes' ? undefined : 'yes', page: undefined })}
                        />
                        <span>Discounted only</span>
                      </label>
                    </li>
                  </ul>
                </section>

                {/* Brands */}
                {brandList.length > 0 && (
                  <section className="cat-block">
                    <h3>Brands</h3>
                    <ul className="cat-checks cat-brands">
                      {brandList.map((b) => (
                        <li key={b}>
                          <label className="cat-check">
                            <input
                              type="checkbox"
                              checked={brandParam === b}
                              onChange={() => updateParams({ brand: brandParam === b ? undefined : b, page: undefined })}
                            />
                            <span>{b}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              <div className="cat-side-foot">
                <button type="button" className="cat-apply" onClick={() => setFiltersOpen(false)}>
                  Show {data ? data.total : ''} products
                </button>
              </div>
            </aside>
          </div>

          {/* Results */}
          <section className="cat-results">
            <div className="cat-count">
              {data
                ? <>Showing {data.items.length} of {data.total} products</>
                : '\u00A0'}
            </div>

            {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
            {list.loading && !data && <SkeletonGrid />}

            {data && (data.items.length === 0 ? (
              <Empty icon={<Package size={40} />} title="No products found">
                Try a different search or clear the filters.
                {activeCount > 0 && (
                  <div><button type="button" className="cat-apply cat-apply-inline" onClick={reset}>Clear all filters</button></div>
                )}
              </Empty>
            ) : (
              <>
                <div className={`cat-grid${list.loading ? ' is-loading' : ''}`}>
                  {data.items.map((p) => (
                    <CatalogCard key={p.id} p={p} onQuickView={(x) => setOpen(x.id)} />
                  ))}
                </div>
                <Pagination
                  page={data.page}
                  pageSize={data.pageSize}
                  total={data.total}
                  onChange={(p) => updateParams({ page: p > 1 ? p : undefined })}
                />
              </>
            ))}
          </section>
        </div>
      </div>

      {open && <ProductDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

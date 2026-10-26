import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Cross, Minus, Plus, Search, Shirt, ShoppingBag, ShoppingBasket, Store, X } from 'lucide-react';
import { supabase, customerSupabase } from '../lib/supabase';
import { starterProducts, starterShops, type InventIQCategory } from '../data/inventiqStarterCatalog';

interface ShopBusiness { id: string; name: string; slug: string; business_type: InventIQCategory; logo_url: string; address: string }
interface ShopProduct { id: string; name: string; description: string; category: string; image: string; price: number; stock: number; unit: string; attributes: Record<string, unknown>; requiresPrescription: boolean }
interface UnifiedProduct extends ShopProduct { key: string; businessId: string; businessName: string; businessType: InventIQCategory; slug: string; preview: boolean }
interface BasketLine { product: UnifiedProduct; quantity: number }
interface PlacedOrder { order_number: string; status: string; estimated_total: number }
const types: InventIQCategory[] = ['medical'];
const sections = {
  medical: { label: 'Medical & Pharmacy', icon: Cross, description: 'Medicines and everyday healthcare' },
  grocery: { label: 'Groceries', icon: ShoppingBasket, description: 'Food and home essentials' },
  clothing: { label: 'Clothing', icon: Shirt, description: 'Clothes, footwear and accessories' },
} as const;
const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const InventIQHome: React.FC = () => {
  const [products, setProducts] = useState<UnifiedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | InventIQCategory>('all');
  const [search, setSearch] = useState('');
  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [phone, setPhone] = useState(''); const [otp, setOtp] = useState(''); const [otpSent, setOtpSent] = useState(false); const [verified, setVerified] = useState(false);
  const [name, setName] = useState(''); const [address, setAddress] = useState(''); const [city, setCity] = useState(''); const [pincode, setPincode] = useState('');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [placedOrders, setPlacedOrders] = useState<PlacedOrder[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const customerClient = customerSupabase;
      if (!supabase || !customerClient) { setLoading(false); setMessage('Connect Supabase to load the live combined catalogue.'); return; }
      const { data, error } = await supabase.from('businesses').select('id, name, slug, business_type, logo_url, address').eq('active', true).eq('shop_enabled', true).in('business_type', types);
      if (!alive) return;
      if (error) { setMessage(error.message); setLoading(false); return; }
      const liveShops = (data || []) as ShopBusiness[];
      const catalogs = await Promise.all(liveShops.map(async (shop) => {
        const { data: catalog, error: catalogError } = await customerClient.rpc('get_public_business_catalog', { slug_input: shop.slug });
        if (catalogError || !catalog) return [];
        const rows = catalog as { products?: ShopProduct[] };
        return (rows.products || []).map((product) => ({ ...product, key: `${shop.id}:${product.id}`, businessId: shop.id, businessName: shop.name, businessType: shop.business_type, slug: shop.slug, preview: false } satisfies UnifiedProduct));
      }));
      if (!alive) return;
      const liveProducts = catalogs.flat();
      if (liveProducts.length) setProducts(liveProducts);
      else if (!liveShops.length) setProducts(types.flatMap((type) => starterProducts[type].map((product) => ({ ...product, key: `preview:${type}:${product.id}`, businessId: `preview:${type}`, businessName: starterShops[type].name, businessType: type, slug: starterShops[type].slug, preview: true }))));
      setLoading(false);
    };
    void load();
    return () => { alive = false; };
  }, []);

  const visibleProducts = useMemo(() => products.filter((product) => product.stock > 0 && (category === 'all' || product.businessType === category) && `${product.name} ${product.description} ${product.category} ${product.businessName}`.toLowerCase().includes(search.trim().toLowerCase())), [products, category, search]);
  const total = basket.reduce((sum, line) => sum + Number(line.product.price) * line.quantity, 0);
  const itemCount = basket.reduce((sum, line) => sum + line.quantity, 0);
  const changeQuantity = (product: UnifiedProduct, change: number) => setBasket((old) => {
    const existing = old.find((line) => line.product.key === product.key);
    if (!existing && change > 0) return [...old, { product, quantity: 1 }];
    return old.map((line) => line.product.key === product.key ? { ...line, quantity: Math.min(product.stock, line.quantity + change) } : line).filter((line) => line.quantity > 0);
  });
  const requestOtp = async (event: React.FormEvent) => {
    event.preventDefault(); if (!customerSupabase) { setMessage('Customer phone login is not configured.'); return; }
    setBusy(true); setMessage(''); const { error } = await customerSupabase.auth.signInWithOtp({ phone: phone.trim(), options: { shouldCreateUser: true, data: { account_type: 'customer' } } }); setBusy(false);
    if (error) setMessage(error.message); else { setOtpSent(true); setMessage('OTP sent by SMS.'); }
  };
  const verifyOtp = async (event: React.FormEvent) => {
    event.preventDefault(); if (!customerSupabase) return;
    setBusy(true); setMessage(''); const { error } = await customerSupabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: 'sms' }); setBusy(false);
    if (error) setMessage(error.message); else { setVerified(true); setMessage('Mobile number verified.'); }
  };
  const submitOrder = async (event: React.FormEvent) => {
    event.preventDefault(); if (!customerSupabase || !verified) return;
    const groups = [...basket.reduce((map, line) => { const group = map.get(line.product.slug) || []; group.push({ product_id: line.product.id, quantity: line.quantity }); map.set(line.product.slug, group); return map; }, new Map<string, Array<{ product_id: string; quantity: number }>>())].map(([shop_slug, items]) => ({ shop_slug, items }));
    setBusy(true); setMessage('');
    const { data, error } = await customerSupabase.rpc('submit_unified_customer_order', { customer_name_input: name, customer_phone_input: phone.trim(), delivery_address_input: address, delivery_city_input: city, delivery_pincode_input: pincode, order_groups_input: groups });
    setBusy(false); if (error) { setMessage(error.message); return; }
    setPlacedOrders((data || []) as PlacedOrder[]); setBasket([]); setShowCheckout(false); setMessage('');
  };

  return <div className="inventiq-store min-h-screen bg-[#f4f5ef] text-slate-900">
    <header className="inventiq-topbar sticky top-0 z-30"><div className="inventiq-topbar-inner mx-auto grid max-w-7xl items-center gap-3 px-4 py-3 sm:px-6"><a href="/" className="flex items-center gap-2"><span className="rounded-xl bg-lime-300 p-2 text-green-950"><Store size={21}/></span><span><strong className="block text-lg">InventIQ</strong><small className="block text-xs text-green-100/70">Shop all in one place</small></span></a><label className="inventiq-header-search flex items-center gap-2 rounded-xl px-3 py-2.5"><Search size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search medicines and healthcare" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-green-100/60"/></label><div className="flex items-center gap-2"><button onClick={() => setShowCheckout(true)} className="rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">Login</button><button onClick={() => { if (itemCount) setShowCheckout(true); }} className="inline-flex items-center gap-2 rounded-xl bg-lime-300 px-3 py-2 text-sm font-bold text-green-950"><ShoppingBag size={17}/><span>Basket · {itemCount}</span></button></div></div></header>
    <main className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6">
      <section className="inventiq-departments"><div className="inventiq-department-chips">{types.map((type) => { const section = sections[type]; const Icon = section.icon; return <button key={type} onClick={() => setCategory(type)} className="inventiq-department-chip is-active"><Icon size={16}/>{section.label}</button>; })}</div><p className="inventiq-delivery-note">Free delivery · Staff confirms your order</p></section>
      <section className="mt-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-green-700">Picked for you</p><h1 className="mt-1 text-2xl font-bold">{category === 'all' ? 'You might need' : sections[category].label}</h1></div></div>
        {loading ? <p className="py-16 text-center text-slate-500">Loading products…</p> : <div className="inventiq-product-grid mt-5">{visibleProducts.map((product, index) => <article key={product.key} className="inventiq-product-card" style={{ '--item-index': index } as React.CSSProperties}><div className="inventiq-product-photo">{product.image ? <img src={product.image} alt={product.name} loading="lazy"/> : <Store size={32} className="text-slate-300"/>}<span className="inventiq-product-department">{sections[product.businessType].label}</span></div><div className="inventiq-product-info"><p className="text-xs font-semibold text-green-700">{product.category}</p><h2>{product.name}</h2><p className="inventiq-product-unit">{product.unit} · {product.businessName}</p><div className="inventiq-product-buy"><strong>{money(product.price)}</strong>{product.preview ? <span className="inventiq-preview">Preview</span> : product.requiresPrescription ? <span className="text-xs font-semibold text-amber-700">Ask pharmacist</span> : <div className="inventiq-product-actions">{basket.find((line) => line.product.key === product.key) && <><button aria-label={`Remove one ${product.name}`} onClick={() => changeQuantity(product, -1)} className="inventiq-quantity-button"><Minus size={15}/></button><span className="text-sm font-bold">{basket.find((line) => line.product.key === product.key)?.quantity}</span></>}<button onClick={() => changeQuantity(product, 1)} disabled={basket.find((line) => line.product.key === product.key)?.quantity === product.stock} className="inventiq-add-button"><Plus size={16}/><span>Add</span></button></div>}</div></div></article>)}{!visibleProducts.length && <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{products.length ? 'No products match this search.' : 'No live products are available yet. Enable the online shop for each department in its staff workspace.'}</p>}</div>}
      </section>
    </main>
    {basket.length > 0 && <div className="fixed bottom-3 left-1/2 z-20 w-[min(94vw,560px)] -translate-x-1/2 rounded-2xl bg-slate-950 p-3 text-white shadow-xl"><div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold">{itemCount} items · {money(total)}</span><button onClick={() => setShowCheckout(true)} className="inline-flex items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-sm font-bold text-slate-950">View basket <ArrowRight size={16}/></button></div></div>}
    {message && <div role="status" className="fixed bottom-20 left-1/2 z-40 w-[min(92vw,460px)] -translate-x-1/2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 shadow-lg">{message}</div>}
    {showCheckout && <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="unified-checkout-title" className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-green-700">{basket.length ? `One basket · ${new Set(basket.map((line) => line.product.businessId)).size} department(s)` : 'Customer account'}</p><h2 id="unified-checkout-title" className="mt-1 text-xl font-bold">{verified ? basket.length ? 'Delivery details' : 'Customer login' : 'Customer login'}</h2></div><button onClick={() => setShowCheckout(false)} aria-label="Close checkout" className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div>
      {!verified ? <><form onSubmit={requestOtp} className="space-y-3"><label className="block text-sm font-medium text-slate-700">Mobile number<input type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><button disabled={busy} className="w-full rounded-lg bg-green-700 px-4 py-2.5 font-semibold text-white">{busy ? 'Sending…' : otpSent ? 'Resend OTP' : 'Send OTP'}</button></form>{otpSent && <form onSubmit={verifyOtp} className="flex gap-2"><input required inputMode="numeric" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" className="min-w-0 flex-1 rounded-lg border px-3 py-2.5 text-black"/><button disabled={busy} className="rounded-lg border px-4 font-semibold">Verify</button></form>}</> : basket.length === 0 ? <div className="space-y-3"><p className="text-sm text-green-700">Customer mobile verified: {phone}</p><p className="text-sm text-slate-600">You’re signed in. Add items to your basket whenever you’re ready to order.</p><button onClick={() => setShowCheckout(false)} className="w-full rounded-lg bg-green-700 px-4 py-2.5 font-semibold text-white">Continue shopping</button></div> : <form onSubmit={submitOrder} className="space-y-3"><p className="text-sm text-green-700">Verified: {phone}</p><label className="block text-sm font-medium text-slate-700">Full name<input required value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700">Delivery address<input required value={address} onChange={(event) => setAddress(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium text-slate-700">City<input required value={city} onChange={(event) => setCity(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700">PIN code<input required inputMode="numeric" maxLength={6} value={pincode} onChange={(event) => setPincode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label></div><div className="space-y-2 border-y py-3 text-sm">{[...basket.reduce((map, line) => { const group = map.get(line.product.businessName) || []; group.push(line); map.set(line.product.businessName, group); return map; }, new Map<string, BasketLine[]>())].map(([shop, lines]) => <div key={shop}><p className="mt-2 font-semibold text-slate-600">{shop}</p>{lines.map((line) => <p key={line.product.key} className="flex justify-between py-1"><span>{line.product.name} × {line.quantity}</span><strong>{money(line.product.price * line.quantity)}</strong></p>)}</div>)}<p className="flex justify-between border-t pt-3 font-bold"><span>Estimated total</span><span>{money(total)}</span></p></div><p className="text-xs leading-5 text-slate-500">Free delivery. Each department receives its own order request; staff will confirm availability and final details. No payment is collected here.</p>{message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{message}</p>}<button disabled={busy} className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white">{busy ? 'Placing order…' : 'Place order request'}</button></form>}{message && !verified && <p role="status" className="text-sm text-amber-800">{message}</p>}</section></div>}
    {placedOrders.length > 0 && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4"><section className="w-full max-w-md rounded-2xl bg-white p-7 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-800"><Check/></span><h2 className="mt-4 text-xl font-bold">Order request received</h2><p className="mt-2 text-sm text-slate-600">Your basket was sent to the right departments:</p><div className="mt-4 space-y-2">{placedOrders.map((order) => <p key={order.order_number} className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{order.order_number}</strong> · {money(order.estimated_total)} · {order.status}</p>)}</div><button onClick={() => setPlacedOrders([])} className="mt-5 rounded-lg bg-green-700 px-5 py-2.5 font-semibold text-white">Continue shopping</button></section></div>}
  </div>;
};

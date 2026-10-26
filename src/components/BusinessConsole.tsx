import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, ArrowRight, Dna, Package, PackagePlus, Plus, RefreshCw, Search, Trash2, TrendingUp, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CustomerOrderRequests } from './CustomerOrderRequests';
import { BusinessSuppliers } from './BusinessSuppliers';
import type { WorkspaceMembership } from '../lib/workspaceState';
import { Sidebar, TabType } from './Sidebar';

type BusinessType = 'clothing' | 'grocery' | 'electronics';
type Page = TabType | 'billing' | 'orders';
type PayMethod = 'Cash' | 'Card' | 'UPI / QR' | 'Digital Wallet';

interface BusinessProduct {
  business_id: string;
  product_id: string;
  name: string;
  description: string;
  sku: string;
  category: string;
  image_url: string;
  purchase_cost: number;
  selling_price: number;
  stock_quantity: number;
  minimum_stock: number;
  unit: string;
  supplier_name: string;
  attributes: Record<string, unknown>;
  active: boolean;
}

interface BusinessSale {
  id: string;
  sale_number: string;
  payment_method: PayMethod;
  total: number;
  estimated_cost: number;
  created_at: string;
}
interface BusinessSaleItem {
  sale_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
}
interface BusinessProfile { name: string; logo_url: string; contact_phone: string; address: string; active: boolean; shop_enabled: boolean }

interface BusinessConsoleProps {
  businessId: string;
  workspaceId: string;
  businessName: string;
  businessType: BusinessType;
  role: string;
  slug?: string;
  businesses?: WorkspaceMembership[];
  onSelectBusiness?: (business: WorkspaceMembership) => void;
}

const money = (value: number) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const exportCsv = (filename: string, rows: Array<Array<string | number>>) => {
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const emptyProduct = (type: BusinessType): BusinessProduct => ({
  business_id: '', product_id: '', name: '', description: '', sku: '', category: type === 'clothing' ? 'Clothing' : type === 'grocery' ? 'Grocery' : 'Electronics',
  image_url: '', purchase_cost: 0, selling_price: 0, stock_quantity: 0, minimum_stock: 0,
  unit: 'piece', supplier_name: '', attributes: {}, active: true,
});

export const BusinessConsole: React.FC<BusinessConsoleProps> = ({ businessId, workspaceId, businessName, businessType, role, slug, businesses = [], onSelectBusiness }) => {
  const [page, setPage] = useState<Page>('dashboard');
  const [products, setProducts] = useState<BusinessProduct[]>([]);
  const [sales, setSales] = useState<BusinessSale[]>([]);
  const [saleItems, setSaleItems] = useState<BusinessSaleItem[]>([]);
  const [search, setSearch] = useState('');
  const [dashboardSearch, setDashboardSearch] = useState('');
  const [dashboardRange, setDashboardRange] = useState<'today' | '7' | '30' | 'all'>('7');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<BusinessProduct | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [profile, setProfile] = useState<BusinessProfile>({ name: businessName, logo_url: '', contact_phone: '', address: '', active: true, shop_enabled: false });
  const [productForm, setProductForm] = useState<BusinessProduct>(emptyProduct(businessType));
  const [cart, setCart] = useState<Array<{ product: BusinessProduct; quantity: number }>>([]);
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>('Cash');
  const [qr, setQr] = useState('');
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [lastSale, setLastSale] = useState<{ sale_number: string; total: number; estimated_profit: number } | null>(null);
  const canManage = ['owner', 'manager'].includes(role);
  const canViewProfit = ['owner', 'manager'].includes(role);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [productResult, saleResult, profileResult, saleItemResult] = await Promise.all([
      supabase.from('business_products').select('*').eq('business_id', businessId).order('name'),
      supabase.from('business_sales').select('id, sale_number, payment_method, total, estimated_cost, created_at').eq('business_id', businessId).order('created_at', { ascending: false }).limit(1000),
      supabase.from('businesses').select('name, logo_url, contact_phone, address, active, shop_enabled').eq('id', businessId).maybeSingle(),
      supabase.from('business_sale_items').select('sale_id, product_id, product_name, quantity, unit_price').eq('business_id', businessId),
    ]);
    if (productResult.error) setMessage(/business_products|schema cache/i.test(productResult.error.message)
      ? 'Run SUPABASE_INVENTIQ_MIGRATION.sql in Supabase to enable this business inventory.' : productResult.error.message);
    else setProducts((productResult.data || []) as BusinessProduct[]);
    if (!saleResult.error) setSales((saleResult.data || []) as BusinessSale[]);
    if (!saleItemResult.error) setSaleItems((saleItemResult.data || []) as BusinessSaleItem[]);
    if (!profileResult.error && profileResult.data) setProfile(profileResult.data as BusinessProfile);
    setLoading(false);
  }, [businessId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filteredProducts = useMemo(() => products.filter((product) =>
    `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(search.toLowerCase())
  ), [products, search]);
  const activeProducts = products.filter((product) => product.active);
  const lowStock = activeProducts.filter((product) => product.stock_quantity <= product.minimum_stock);
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todaySales = sales.filter((sale) => new Date(sale.created_at) >= todayStart);
  const todayRevenue = todaySales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const todayProfit = todaySales.reduce((sum, sale) => sum + Number(sale.total) - Number(sale.estimated_cost), 0);
  const cartTotal = cart.reduce((sum, item) => sum + Number(item.product.selling_price) * item.quantity, 0);
  const rangeStart = new Date(); rangeStart.setHours(0, 0, 0, 0);
  if (dashboardRange === '7') rangeStart.setDate(rangeStart.getDate() - 6);
  if (dashboardRange === '30') rangeStart.setDate(rangeStart.getDate() - 29);
  const dashboardSales = sales.filter((sale) => dashboardRange === 'all' || new Date(sale.created_at) >= rangeStart);
  const dashboardRevenue = dashboardSales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const dashboardProfit = dashboardSales.reduce((sum, sale) => sum + Number(sale.total) - Number(sale.estimated_cost), 0);
  const dashboardSaleIds = new Set(dashboardSales.map((sale) => sale.id));
  const topProducts = [...saleItems.reduce((totals, item) => {
    if (!dashboardSaleIds.has(item.sale_id)) return totals;
    const current = totals.get(item.product_id) || { id: item.product_id, name: item.product_name, quantity: 0, revenue: 0 };
    current.quantity += Number(item.quantity);
    current.revenue += Number(item.unit_price) * Number(item.quantity);
    totals.set(item.product_id, current);
    return totals;
  }, new Map<string, { id: string; name: string; quantity: number; revenue: number }>()).values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  const revenueByDay = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - (6 - index));
    const revenue = dashboardSales.filter((sale) => { const date = new Date(sale.created_at); return date.getFullYear() === day.getFullYear() && date.getMonth() === day.getMonth() && date.getDate() === day.getDate(); }).reduce((sum, sale) => sum + Number(sale.total), 0);
    return { label: day.toLocaleDateString('en-IN', { weekday: 'short' }), revenue };
  });
  const maxDailyRevenue = Math.max(...revenueByDay.map((day) => day.revenue), 1);
  const dashboardResults = dashboardSearch.trim() ? products.filter((product) => `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(dashboardSearch.trim().toLowerCase())).slice(0, 5) : [];
  const thisWeekStart = new Date(); thisWeekStart.setHours(0, 0, 0, 0); thisWeekStart.setDate(thisWeekStart.getDate() - ((thisWeekStart.getDay() + 6) % 7));
  const lastWeekStart = new Date(thisWeekStart); lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const thisWeekRevenue = sales.filter((sale) => new Date(sale.created_at) >= thisWeekStart).reduce((sum, sale) => sum + Number(sale.total), 0);
  const lastWeekRevenue = sales.filter((sale) => { const created = new Date(sale.created_at); return created >= lastWeekStart && created < thisWeekStart; }).reduce((sum, sale) => sum + Number(sale.total), 0);
  const weekChange = lastWeekRevenue ? ((thisWeekRevenue - lastWeekRevenue) / lastWeekRevenue) * 100 : thisWeekRevenue ? 100 : 0;
  const soldUnits = new Map<string, number>();
  saleItems.filter((item) => dashboardSaleIds.has(item.sale_id)).forEach((item) => soldUnits.set(item.product_id, (soldUnits.get(item.product_id) || 0) + Number(item.quantity)));
  const slowProducts = activeProducts.map((product) => ({ ...product, sold: soldUnits.get(product.product_id) || 0 })).sort((a, b) => a.sold - b.sold).slice(0, 5);
  const expiringProducts = businessType === 'grocery' ? activeProducts.flatMap((product) => {
    const expiry = String(product.attributes?.expiry_date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return [];
    const days = Math.ceil((new Date(`${expiry}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
    return days <= 30 ? [{ product, expiry, days }] : [];
  }).sort((a, b) => a.days - b.days) : [];
  const downloadSalesCsv = () => exportCsv(`${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-sales.csv`, [
    ['Sale number', 'Date', 'Payment method', 'Revenue', 'Estimated profit'],
    ...sales.map((sale) => [sale.sale_number, new Date(sale.created_at).toLocaleString(), sale.payment_method, sale.total, Number(sale.total) - Number(sale.estimated_cost)]),
  ]);
  const downloadInventoryCsv = () => exportCsv(`${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-inventory.csv`, [
    ['Product', 'SKU', 'Category', 'Stock', 'Unit', 'Reorder to', 'Cost', 'Price', 'Size', 'Colour', 'Expiry date'],
    ...products.map((product) => [product.name, product.sku, product.category, product.stock_quantity, product.unit, Math.max(product.minimum_stock * 2, 1), product.purchase_cost, product.selling_price, String(product.attributes?.size || ''), String(product.attributes?.colour || ''), String(product.attributes?.expiry_date || '')]),
  ]);

  useEffect(() => {
    if (paymentMethod !== 'UPI / QR' || cart.length === 0) { setQr(''); return; }
    let cancelled = false;
    const uri = `upi://pay?${new URLSearchParams({ pa: 'musthakmustha786@oksbi', pn: 'MAHAMMAD MUSTHAK', am: cartTotal.toFixed(2), cu: 'INR', tn: `${businessName} bill` }).toString()}`;
    QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 2, width: 320 }).then((value) => { if (!cancelled) setQr(value); }).catch(() => { if (!cancelled) setQr(''); });
    return () => { cancelled = true; };
  }, [paymentMethod, cart.length, cartTotal, businessName]);

  const beginAdd = () => { setEditing(null); setProductForm(emptyProduct(businessType)); setShowProductForm(true); setMessage(''); };
  const beginEdit = (product: BusinessProduct) => { setEditing(product); setProductForm({ ...product, attributes: product.attributes || {} }); setShowProductForm(true); setMessage(''); };
  const saveProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !canManage) return;
    setBusy(true); setMessage('');
    const id = editing?.product_id || `inv-${crypto.randomUUID()}`;
    const attributes = businessType === 'clothing'
      ? { size: String(productForm.attributes.size || ''), colour: String(productForm.attributes.colour || ''), style: String(productForm.attributes.style || ''), variants: productForm.attributes.variants || [] }
      : businessType === 'grocery'
        ? { weight_or_volume: String(productForm.attributes.weight_or_volume || ''), expiry_date: String(productForm.attributes.expiry_date || ''), batch: String(productForm.attributes.batch || ''), packaging: String(productForm.attributes.packaging || '') }
        : { brand: String(productForm.attributes.brand || ''), model: String(productForm.attributes.model || ''), serial_number: String(productForm.attributes.serial_number || ''), warranty_period: String(productForm.attributes.warranty_period || ''), variants: productForm.attributes.variants || [] };
    const payload = { ...productForm, product_id: id, business_id: businessId, attributes, updated_at: new Date().toISOString() };
    const { error } = await supabase.from('business_products').upsert(payload, { onConflict: 'business_id,product_id' });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage(editing ? 'Product updated.' : 'Product added.');
    setEditing(null); setProductForm(emptyProduct(businessType)); setShowProductForm(false); await refresh();
  };
  const deactivateProduct = async (product: BusinessProduct) => {
    if (!supabase || !canManage || !window.confirm(`Deactivate ${product.name}?`)) return;
    const { error } = await supabase.from('business_products').update({ active: false, updated_at: new Date().toISOString() }).eq('business_id', businessId).eq('product_id', product.product_id);
    setMessage(error ? error.message : `${product.name} was deactivated.`);
    if (!error) await refresh();
  };
  const addToCart = (product: BusinessProduct) => setCart((current) => {
    const existing = current.find((line) => line.product.product_id === product.product_id);
    if (existing) return current.map((line) => line.product.product_id === product.product_id ? { ...line, quantity: Math.min(line.quantity + 1, Number(product.stock_quantity)) } : line);
    return [...current, { product, quantity: 1 }];
  });
  const completeSale = async () => {
    if (!supabase || cart.length === 0) return;
    if (paymentMethod === 'UPI / QR' && !upiConfirmed) { setMessage('Confirm that the payment was received in your UPI app before completing the sale.'); return; }
    setBusy(true); setMessage('');
    const { data, error } = await supabase.rpc('complete_business_sale', {
      business_id_input: businessId,
      items_input: cart.map(({ product, quantity }) => ({ product_id: product.product_id, quantity })),
      payment_method_input: paymentMethod,
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setLastSale(data as { sale_number: string; total: number; estimated_profit: number });
    setCart([]); setUpiConfirmed(false); await refresh();
  };

  const field = (label: string, value: string | number, onChange: (value: string) => void, type = 'text', required = false) => <label className="block text-sm font-medium text-slate-700">{label}<input required={required} type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100" /></label>;

  return <div className="inventiq-console min-h-[calc(100vh-42px)] bg-[#0b0d0e] text-slate-100">
    <style>{`.inventiq-console .bg-white{background-color:#15191a!important;color:#e2e8f0}.inventiq-console .bg-slate-50{background-color:#101314!important}.inventiq-console .text-slate-900{color:#f8fafc}.inventiq-console .text-slate-800{color:#e2e8f0}.inventiq-console .text-slate-700{color:#cbd5e1}.inventiq-console .text-slate-600,.inventiq-console .text-slate-500{color:#94a3b8}.inventiq-console .border-slate-200,.inventiq-console .border-slate-300{border-color:rgba(255,255,255,.12)}.inventiq-console input,.inventiq-console textarea,.inventiq-console select{background-color:#101314;color:#f8fafc;border-color:rgba(255,255,255,.16)}.inventiq-console input::placeholder,.inventiq-console textarea::placeholder{color:#74808b}.inventiq-console table tbody tr{border-color:rgba(255,255,255,.1)}.inventiq-console .divide-slate-100>:not([hidden])~:not([hidden]){border-color:rgba(255,255,255,.1)}.inventiq-console .hover\\:bg-slate-50:hover{background-color:rgba(255,255,255,.07)}.inventiq-console .inventiq-dashboard{color:#0f172a}.inventiq-console .inventiq-dashboard .bg-white{background-color:#fff!important;color:#334155!important}.inventiq-console .inventiq-dashboard .bg-slate-50{background-color:#f8fafc!important}.inventiq-console .inventiq-dashboard .text-white{color:#0f172a!important}.inventiq-console .inventiq-dashboard .inventiq-dashboard-hero .text-white{color:#fff!important}.inventiq-console .inventiq-dashboard .text-slate-950{color:#fff!important}.inventiq-console .inventiq-dashboard .text-slate-900{color:#0f172a!important}.inventiq-console .inventiq-dashboard .text-slate-800{color:#1e293b!important}.inventiq-console .inventiq-dashboard .text-slate-700{color:#334155!important}.inventiq-console .inventiq-dashboard .text-slate-600{color:#475569!important}.inventiq-console .inventiq-dashboard .text-slate-500{color:#64748b!important}.inventiq-console .inventiq-dashboard .text-slate-400{color:#94a3b8!important}.inventiq-console .inventiq-dashboard .text-lime-300{color:#15803d!important}.inventiq-console .inventiq-dashboard .text-amber-300{color:#b45309!important}.inventiq-console .inventiq-dashboard .bg-lime-300{background-color:#16a34a!important}.inventiq-console .inventiq-dashboard .border-white\\/10{border-color:#e2e8f0!important}.inventiq-console .inventiq-dashboard .divide-white\\/10>:not([hidden])~:not([hidden]){border-color:#f1f5f9!important}.inventiq-console .inventiq-dashboard .bg-\\[\\#15191a\\]{background-color:#fff!important}.inventiq-console .inventiq-dashboard .bg-\\[\\#101314\\]{background-color:#fff!important}.inventiq-console .inventiq-dashboard input{background:#fff!important;color:#0f172a!important;border-color:#cbd5e1!important}.inventiq-console .inventiq-dashboard input::placeholder{color:#94a3b8!important}.inventiq-console .inventiq-dashboard .hover\\:bg-white\\/5:hover{background-color:#f0fdf4!important}.inventiq-console .inventiq-dashboard .bg-white\\/5{background-color:#f0fdf4!important}.inventiq-console .inventiq-dashboard .border-white\\/15{border-color:#cbd5e1!important}`}</style>
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#111415] px-5 py-4 sm:px-8">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-lime-300">InventIQ · {businessType}</p><h1 className="mt-1 text-xl font-bold text-white">{businessName}</h1></div>
      <div className="flex items-center gap-3"><a href={slug ? `/shop/${slug}` : '/marketplace'} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5">Open customer shop</a><button onClick={() => void refresh()} className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/5" aria-label="Refresh"><RefreshCw size={17}/></button></div>
    </header>
    <div className="mx-auto grid max-w-[1500px] gap-5 p-4 sm:p-6 lg:grid-cols-[240px_1fr]">
      <Sidebar mode="business" activeTab={page === 'billing' ? 'pos' : page === 'orders' ? 'customer-orders' : page} setActiveTab={(tab) => { setPage(tab === 'pos' ? 'billing' : tab === 'customer-orders' ? 'orders' : tab); setMessage(''); }} lowStockCount={lowStock.length} expiringCount={0} permittedTabs={role === 'owner' || role === 'manager' ? undefined : ['dashboard', 'inventory', 'categories', 'pos', 'sales', 'purchases', 'suppliers', 'customer-orders', 'customers', 'reports']} />
      <main className="min-w-0 space-y-5">
        {message && <p role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{message}</p>}
        {page === 'dashboard' && <div className="inventiq-dashboard mx-auto w-full max-w-7xl space-y-6 pb-8">
          <div className="dashboard-entrance inventiq-dashboard-hero relative flex min-h-[190px] flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl bg-gradient-to-br from-green-800 to-green-700 px-7 py-7 text-white shadow-md shadow-green-900/10 lg:px-9"><div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full bg-lime-300/15 blur-2xl"/><div className="relative z-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-green-100">{businessType} workspace</p><h2 className="mt-1 text-3xl font-semibold tracking-tight text-white">{businessName} dashboard</h2><p className="mt-2 text-sm text-green-100">Sales, products and stock performance for your business.</p></div><button onClick={() => setPage('billing')} className="group relative z-10 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-green-900 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-green-50"><Plus size={17}/>New sale <ArrowRight size={16}/></button></div>
          <section className="rounded-2xl border border-white/10 bg-[#15191a] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold text-white">Sales insights</h3><p className="mt-1 text-xs text-slate-400">Performance for {businessName}</p></div><div className="flex flex-wrap gap-2">{([['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All time']] as const).map(([value, label]) => <button key={value} onClick={() => setDashboardRange(value)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${dashboardRange === value ? 'bg-lime-300 text-slate-950' : 'border border-white/10 text-slate-300 hover:bg-white/5'}`}>{label}</button>)}</div></div></section>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
            ['Sales', dashboardSales.length.toString()], ['Revenue', money(dashboardRevenue)], ['Estimated profit', money(dashboardProfit)], ['Products in stock', activeProducts.length.toString()],
          ].map(([label, value]) => <article key={label} className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold text-white">{value}</p><p className="mt-1 text-xs text-slate-500">{dashboardRange === 'today' ? 'Today' : dashboardRange === '7' ? 'Last 7 days' : dashboardRange === '30' ? 'Last 30 days' : 'All time'}</p></article>)}</div>
          <section className="grid gap-5 rounded-2xl border border-white/10 bg-[#15191a] p-5 sm:grid-cols-2"><div><h3 className="font-bold text-white">Week-over-week sales</h3><p className="mt-1 text-sm text-slate-400">{money(thisWeekRevenue)} this week · {money(lastWeekRevenue)} last week</p><p className={`mt-2 text-sm font-semibold ${weekChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{weekChange >= 0 ? '↑' : '↓'} {Math.abs(weekChange).toFixed(1)}% {weekChange >= 0 ? 'up' : 'down'} compared with last week</p></div><div><h3 className="font-bold text-white">Slow-moving products</h3><p className="mt-1 text-xs text-slate-400">Fewest units sold in the selected period</p><div className="mt-2 flex flex-wrap gap-2">{slowProducts.length ? slowProducts.slice(0, 3).map((product) => <span key={product.product_id} className="rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-200">{product.name} · {product.sold} sold</span>) : <span className="text-sm text-slate-400">Add products to see sales movement.</span>}</div></div></section>
          <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]"><section className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div className="flex items-start justify-between"><div><h3 className="font-bold text-white">Revenue trend</h3><p className="mt-1 text-xs text-slate-400">Daily sales over the last 7 days</p></div><TrendingUp size={18} className="text-lime-300"/></div><div className="mt-6 flex h-44 items-end gap-2 sm:gap-4">{revenueByDay.map((day) => <div key={day.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><div title={money(day.revenue)} className="w-full max-w-12 rounded-t-md bg-gradient-to-t from-green-700 to-lime-400" style={{ height: `${Math.max(day.revenue ? 8 : 2, (day.revenue / maxDailyRevenue) * 100)}%` }}/><span className="text-[10px] text-slate-500">{day.label}</span></div>)}</div></section>
            <section className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div className="flex items-center justify-between"><div><h3 className="font-bold text-white">Top products</h3><p className="mt-1 text-xs text-slate-400">Most units sold in this period</p></div><Package size={18} className="text-lime-300"/></div>{topProducts.length ? <div className="mt-3 divide-y divide-white/10">{topProducts.map((product, index) => <div key={product.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-xs font-bold text-lime-300">{index + 1}</span><span className="truncate text-sm font-medium text-slate-200">{product.name}</span></div><div className="text-right"><p className="text-sm font-bold text-white">{product.quantity} sold</p><p className="text-xs text-slate-500">{money(product.revenue)}</p></div></div>)}</div> : <p className="py-8 text-center text-sm text-slate-400">Sales will appear here when recorded.</p>}</section></div>
          <div className="grid gap-5 xl:grid-cols-2"><section className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div className="flex items-center justify-between"><div><h3 className="font-bold text-white">Low-stock alerts</h3><p className="mt-1 text-xs text-slate-400">Products that need restocking</p></div><button onClick={() => setPage('inventory')} className="text-sm font-semibold text-lime-300">Open inventory <ArrowRight size={14} className="ml-1 inline"/></button></div>{lowStock.length ? <div className="mt-3 divide-y divide-white/10">{lowStock.slice(0, 6).map((product) => <div key={product.product_id} className="flex justify-between gap-3 py-2 text-sm"><span className="text-slate-200">{product.name}<small className="block text-xs text-slate-500">Suggested restock: {Math.max(product.minimum_stock * 2 - product.stock_quantity, 1)} {product.unit}</small></span><span className="shrink-0 font-semibold text-amber-300">{product.stock_quantity} {product.unit} left</span></div>)}</div> : <p className="mt-4 flex items-center gap-2 text-sm text-slate-400"><Package size={16}/>No low-stock products.</p>}</section>
            <section className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div><h3 className="font-bold text-white">Find a product</h3><p className="mt-1 text-xs text-slate-400">Search your active {businessType} inventory</p></div><label className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#101314] px-3 py-2.5"><Search size={16} className="text-slate-500"/><input value={dashboardSearch} onChange={(event) => setDashboardSearch(event.target.value)} placeholder="Search products…" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"/></label>{dashboardSearch && <div className="mt-2 divide-y divide-white/10">{dashboardResults.length ? dashboardResults.map((product) => <button key={product.product_id} onClick={() => { setSearch(dashboardSearch); setPage('inventory'); }} className="flex w-full justify-between gap-3 py-2 text-left text-sm hover:bg-white/5"><span className="text-slate-200">{product.name}</span><span className="text-slate-400">{product.stock_quantity} {product.unit}</span></button>) : <p className="py-3 text-sm text-slate-500">No matching products.</p>}{dashboardResults.length >= 5 && <button onClick={() => { setSearch(dashboardSearch); setPage('inventory'); }} className="pt-2 text-sm font-semibold text-lime-300">View all results <ArrowRight size={14} className="ml-1 inline"/></button>}</div>}</section></div>
          {businessType === 'grocery' && <section className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div className="flex items-center justify-between"><div><h3 className="font-bold text-white">Expiry alerts</h3><p className="mt-1 text-xs text-slate-400">Grocery products expired or expiring within 30 days</p></div><AlertTriangle size={18} className="text-amber-300"/></div>{expiringProducts.length ? <div className="mt-3 divide-y divide-white/10">{expiringProducts.slice(0, 8).map(({ product, expiry, days }) => <div key={product.product_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="text-slate-200">{product.name}<small className="ml-2 text-xs text-slate-500">Batch {String(product.attributes?.batch || '—')}</small></span><span className={`font-semibold ${days < 0 ? 'text-rose-700' : 'text-amber-700'}`}>{days < 0 ? 'Expired' : `Expires in ${days} days`} · {new Date(`${expiry}T00:00:00`).toLocaleDateString()}</span></div>)}</div> : <p className="mt-4 text-sm text-slate-400">No dated products expiring in the next 30 days.</p>}</section>}
        </div>}

        {page === 'categories' && <section className="space-y-4"><div><h2 className="text-2xl font-bold text-white">Product categories</h2><p className="mt-1 text-sm text-slate-400">Categories are shared across the active business inventory.</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from(new Set(products.map((product) => product.category).filter(Boolean))).map((category) => { const items = products.filter((product) => product.category === category && product.active); return <article key={category} className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><p className="text-xs font-semibold uppercase tracking-wider text-lime-300">{businessType}</p><h3 className="mt-2 text-lg font-bold text-white">{category}</h3><p className="mt-1 text-sm text-slate-400">{items.length} active products</p><button onClick={() => { setSearch(category); setPage('inventory'); }} className="mt-4 text-sm font-semibold text-lime-300">View products →</button></article>; })}{products.length === 0 && <p className="rounded-xl border border-white/10 bg-[#15191a] p-5 text-sm text-slate-400">Add products to see their categories here.</p>}</div></section>}

        {page === 'reports' && <section className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold text-white">Reports & analytics</h2><p className="mt-1 text-sm text-slate-400">Sales and inventory reports for {businessName}.</p></div><div className="flex flex-wrap gap-2"><button onClick={downloadSalesCsv} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-lime-200">Export sales CSV</button><button onClick={downloadInventoryCsv} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-lime-200">Export inventory CSV</button></div></div><div className="grid gap-3 sm:grid-cols-3">{[['Sales today', todaySales.length.toString()], ['Revenue today', money(todayRevenue)], ['Estimated profit', money(todayProfit)]].map(([label, value]) => <article key={label} className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><p className="text-sm text-slate-400">{label}</p><strong className="mt-2 block text-2xl text-white">{value}</strong></article>)}</div><button onClick={() => setPage('sales')} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-lime-200">View sales history</button></section>}

        {page === 'suppliers' && <BusinessSuppliers businessId={businessId} workspaceId={workspaceId} role={role}/>}
        {(['purchases', 'customers', 'salesmen', 'operations'] as Page[]).includes(page) && <section className="rounded-2xl border border-white/10 bg-[#15191a] p-6"><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-300">Module not connected</p><h2 className="mt-2 text-xl font-bold text-white">{page === 'salesmen' ? 'Staff management' : page[0].toUpperCase() + page.slice(1)}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">This navigation area is ready in the shared workspace. Its business-specific Supabase tables, access policies and forms still need to be added before it can store records.</p></section>}

        {page === 'inventory' && <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">{businessType === 'clothing' ? 'Clothing inventory' : 'Grocery inventory'}</h2><p className="mt-1 text-sm text-slate-500">Products, prices and stock for {businessName}.</p></div>{canManage && <button onClick={beginAdd} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white"><PackagePlus size={17}/>Add product</button>}</div>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"><Search size={17} className="text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, SKU or category" className="w-full bg-transparent text-sm text-slate-900 outline-none"/></label>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category / SKU</th><th className="px-4 py-3">{businessType === 'clothing' ? 'Size / colour' : businessType === 'grocery' ? 'Pack / expiry' : 'Details'}</th><th className="px-4 py-3">Cost</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredProducts.map((product) => { const expiry = String(product.attributes?.expiry_date || ''); const variantDetails = businessType === 'clothing' ? [product.attributes?.size, product.attributes?.colour, product.attributes?.style].filter(Boolean).join(' · ') : businessType === 'grocery' ? [product.attributes?.weight_or_volume, expiry && expiry !== 'Check pack' ? `Exp ${expiry}` : '', product.attributes?.batch].filter(Boolean).join(' · ') : ''; return <tr key={product.product_id}><td className="px-4 py-3"><strong>{product.name}</strong><span className="block max-w-56 truncate text-xs text-slate-500">{product.description}</span></td><td className="px-4 py-3">{product.category}<span className="block text-xs text-slate-500">{product.sku || 'No SKU'}</span></td><td className="max-w-52 px-4 py-3 text-xs text-slate-600">{variantDetails || '—'}</td><td className="px-4 py-3">{money(Number(product.purchase_cost))}</td><td className="px-4 py-3 font-semibold">{money(Number(product.selling_price))}</td><td className="px-4 py-3">{product.stock_quantity} {product.unit}<span className="block text-xs text-slate-500">Alert at {product.minimum_stock}</span></td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${product.active ? product.stock_quantity <= product.minimum_stock ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>{product.active ? product.stock_quantity <= product.minimum_stock ? 'Low stock' : 'Active' : 'Inactive'}</span></td><td className="px-4 py-3"><div className="flex gap-2">{canManage && <><button onClick={() => beginEdit(product)} className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50">Edit</button>{product.active && <button onClick={() => void deactivateProduct(product)} className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50" aria-label={`Deactivate ${product.name}`}><Trash2 size={14}/></button>}</>}</div></td></tr>; })}</tbody></table>{!loading && filteredProducts.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No products yet. Add a product to build this business inventory.</p>}</div>
        </section>}

        {page === 'billing' && <section className="grid gap-5 xl:grid-cols-[1fr_360px]"><div className="space-y-4"><div><h2 className="text-2xl font-bold">Billing</h2><p className="mt-1 text-sm text-slate-500">Prices and stock are rechecked securely before a sale is recorded.</p></div><div className="grid gap-3 sm:grid-cols-2">{activeProducts.map((product) => <article key={product.product_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"><div className="min-w-0"><strong className="block truncate">{product.name}</strong><span className="text-xs text-slate-500">{money(Number(product.selling_price))} · {product.stock_quantity} {product.unit}</span></div><button disabled={!product.stock_quantity} onClick={() => addToCart(product)} className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-bold text-teal-800 disabled:opacity-40"><Plus size={16}/></button></article>)}</div></div><aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-bold">Sale basket</h3>{cart.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Add products to start a sale.</p> : cart.map(({ product, quantity }) => <div key={product.product_id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{product.name} × {quantity}</span><button onClick={() => setCart((old) => old.filter((line) => line.product.product_id !== product.product_id))} className="text-rose-600"><X size={15}/></button></div>)}<div className="flex justify-between border-t pt-3 font-bold"><span>Total</span><span>{money(cartTotal)}</span></div><label className="block text-sm font-semibold">Payment method<select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value as PayMethod); setUpiConfirmed(false); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">{(['Cash', 'Card', 'UPI / QR', 'Digital Wallet'] as PayMethod[]).map((item) => <option key={item}>{item}</option>)}</select></label>{paymentMethod === 'UPI / QR' && <div className="rounded-xl bg-emerald-50 p-3 text-center"><p className="text-xs font-semibold text-emerald-900">Scan to pay {money(cartTotal)}</p>{qr && <img src={qr} alt="UPI QR code" className="mx-auto my-2 h-48 w-48 rounded-lg bg-white p-2"/>}<p className="text-[11px] text-slate-600">UPI ID: musthakmustha786@oksbi</p><label className="mt-2 flex items-start gap-2 text-left text-xs"><input type="checkbox" checked={upiConfirmed} onChange={(event) => setUpiConfirmed(event.target.checked)}/>I confirmed the payment was received.</label><p className="mt-2 text-[10px] text-slate-500">Verify the payment in your UPI app before completing the sale.</p></div>}<button onClick={() => void completeSale()} disabled={busy || cart.length === 0} className="w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Saving sale…' : 'Complete sale'}</button>{lastSale && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><strong>{lastSale.sale_number}</strong> saved for {money(lastSale.total)}. Estimated profit {money(lastSale.estimated_profit)}.</p>}</aside></section>}

        {page === 'sales' && <section className="space-y-4"><h2 className="text-2xl font-bold">Sales & reports</h2><div className="grid gap-3 sm:grid-cols-3">{[['Sales today', todaySales.length], ['Revenue today', money(todayRevenue)], ['Estimated profit', money(todayProfit)]].map(([label, value]) => <article key={String(label)} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">{label}</p><strong className="mt-2 block text-xl">{value}</strong></article>)}</div><div className="overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Sale</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Revenue</th><th className="px-4 py-3">Est. profit</th></tr></thead><tbody className="divide-y">{sales.map((sale) => <tr key={sale.id}><td className="px-4 py-3 font-semibold">{sale.sale_number}</td><td className="px-4 py-3">{new Date(sale.created_at).toLocaleString()}</td><td className="px-4 py-3">{sale.payment_method}</td><td className="px-4 py-3">{money(Number(sale.total))}</td><td className="px-4 py-3">{money(Number(sale.total) - Number(sale.estimated_cost))}</td></tr>)}</tbody></table>{sales.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No completed sales yet.</p>}</div></section>}

        {page === 'orders' && <CustomerOrderRequests workspaceId={workspaceId} role={role} businessName={businessName} />}
        {page === 'settings' && <section className="max-w-3xl space-y-5"><div><h2 className="text-2xl font-bold">Business settings</h2><p className="mt-1 text-sm text-slate-500">Manage how {businessName} appears to customers.</p></div>{role === 'owner' ? <form onSubmit={async (event) => { event.preventDefault(); if (!supabase) return; setBusy(true); const { error } = await supabase.from('businesses').update({ name: profile.name, logo_url: profile.logo_url, contact_phone: profile.contact_phone, address: profile.address, active: profile.active, updated_at: new Date().toISOString() }).eq('id', businessId); setBusy(false); setMessage(error ? error.message : 'Business settings saved.'); if (!error) await refresh(); }} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-700">Business name<input required maxLength={120} value={profile.name} onChange={(event) => setProfile((old) => ({ ...old, name: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700">Contact phone<input value={profile.contact_phone} onChange={(event) => setProfile((old) => ({ ...old, contact_phone: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700 sm:col-span-2">Logo image URL<input type="url" value={profile.logo_url} onChange={(event) => setProfile((old) => ({ ...old, logo_url: event.target.value }))} placeholder="https://…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700 sm:col-span-2">Shop address<textarea rows={3} value={profile.address} onChange={(event) => setProfile((old) => ({ ...old, address: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2"><input type="checkbox" checked={profile.active} onChange={(event) => setProfile((old) => ({ ...old, active: event.target.checked }))}/>Business is active and visible for normal operations</label><div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2"><span className="text-xs text-slate-500">Online shop: {profile.shop_enabled ? 'Enabled' : 'Paused'} (change this in Customer orders)</span><button disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white">{busy ? 'Saving…' : 'Save settings'}</button></div></form> : <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Only the business owner can edit its profile settings.</p>}</section>}
        {loading && <p className="text-sm text-slate-500">Loading business data…</p>}
      </main>
    </div>

    {showProductForm && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditing(null); setShowProductForm(false); setProductForm(emptyProduct(businessType)); } }}>
      <form onSubmit={saveProduct} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">{businessType} catalog</p><h2 className="mt-1 text-xl font-bold">{editing ? 'Edit product' : 'Add product'}</h2></div><button type="button" onClick={() => { setEditing(null); setShowProductForm(false); setProductForm(emptyProduct(businessType)); }} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('Product name', productForm.name, (value) => setProductForm((old) => ({ ...old, name: value })), 'text', true)}
          {field('SKU / barcode', productForm.sku, (value) => setProductForm((old) => ({ ...old, sku: value })))}
          {field('Category', productForm.category, (value) => setProductForm((old) => ({ ...old, category: value })), 'text', true)}
          {field('Image URL', productForm.image_url, (value) => setProductForm((old) => ({ ...old, image_url: value })))}
          {field('Purchase cost', productForm.purchase_cost, (value) => setProductForm((old) => ({ ...old, purchase_cost: Number(value) })), 'number', true)}
          {field('Selling price', productForm.selling_price, (value) => setProductForm((old) => ({ ...old, selling_price: Number(value) })), 'number', true)}
          {field('Stock quantity', productForm.stock_quantity, (value) => setProductForm((old) => ({ ...old, stock_quantity: Number(value) })), 'number', true)}
          {field('Low-stock alert at', productForm.minimum_stock, (value) => setProductForm((old) => ({ ...old, minimum_stock: Number(value) })), 'number')}
          {field('Supplier', productForm.supplier_name, (value) => setProductForm((old) => ({ ...old, supplier_name: value })))}
          <label className="block text-sm font-medium text-slate-700">Unit<select value={productForm.unit} onChange={(event) => setProductForm((old) => ({ ...old, unit: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">{(businessType === 'clothing' ? ['piece', 'pair', 'set'] : ['piece', 'packet', 'kg', 'g', 'litre', 'ml']).map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          {businessType === 'clothing' ? <>
            {field('Size / sizes', String(productForm.attributes.size || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, size: value } })))}
            {field('Colour', String(productForm.attributes.colour || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, colour: value } })))}
            {field('Design / style', String(productForm.attributes.style || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, style: value } })))}
            <p className="text-xs leading-5 text-slate-500 sm:col-span-2">To track quantity by size or colour, add each variant as its own product with a distinct SKU and stock quantity.</p>
          </> : <>
            {businessType === 'grocery' ? <>
              {field('Weight / volume', String(productForm.attributes.weight_or_volume || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, weight_or_volume: value } })))}
              {field('Expiry date', String(productForm.attributes.expiry_date || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, expiry_date: value } })), 'date')}
              <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Add the printed expiry date to show this item in the 30-day expiry alerts.</p>
              {field('Batch', String(productForm.attributes.batch || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, batch: value } })))}
              {field('Packaging', String(productForm.attributes.packaging || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, packaging: value } })))}
            </> : <>
              {field('Brand', String(productForm.attributes.brand || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, brand: value } })))}
              {field('Model', String(productForm.attributes.model || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, model: value } })))}
              {field('Serial number', String(productForm.attributes.serial_number || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, serial_number: value } })))}
              {field('Warranty period', String(productForm.attributes.warranty_period || ''), (value) => setProductForm((old) => ({ ...old, attributes: { ...old.attributes, warranty_period: value } })))}
            </>}
          </>}
          <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Description<textarea value={productForm.description} onChange={(event) => setProductForm((old) => ({ ...old, description: event.target.value }))} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black" /></label>
        </div>
        <div className="flex justify-end gap-2"><button type="button" onClick={() => { setEditing(null); setShowProductForm(false); setProductForm(emptyProduct(businessType)); }} className="rounded-lg border px-4 py-2.5 text-sm font-semibold">Cancel</button><button disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white">{busy ? 'Saving…' : 'Save product'}</button></div>
      </form>
    </div>}
  </div>;
};

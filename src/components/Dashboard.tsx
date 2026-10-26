import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Bell, Package, Plus, Search, TrendingUp, Users, Activity } from 'lucide-react';
import { Medicine, Order, InventoryLog, PharmacyBranch, Salesman } from '../types';
import { PHARMACY_ADDRESS } from '../data/mockData';

interface DashboardProps {
  medicines: Medicine[];
  orders: Order[];
  logs: InventoryLog[];
  salesmen: Salesman[];
  currentBranch: PharmacyBranch;
  branches: PharmacyBranch[];
  onNavigateToPOS: () => void;
  onNavigateToInventory: () => void;
  onNavigateToShelfFinder: () => void;
  onNavigateToSalesmen: () => void;
  onAddToCart?: (medicine: Medicine) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  medicines,
  orders,
  currentBranch,
  branches,
  salesmen,
  onNavigateToPOS,
  onNavigateToInventory,
  onNavigateToSalesmen,
  onAddToCart,
}) => {
  const [quickSearch, setQuickSearch] = useState('');
  const [range, setRange] = useState<'today' | '7' | '30' | 'all'>('7');
  const [branchFilter, setBranchFilter] = useState('all');
  const [salesmanFilter, setSalesmanFilter] = useState('all');
  const now = new Date();
  const completedOrders = orders.filter((order) => {
    if (order.status !== 'Completed') return false;
    if (branchFilter !== 'all' && order.branchId !== branchFilter) return false;
    if (salesmanFilter !== 'all' && order.salesmanId !== salesmanFilter) return false;
    if (range === 'all') return true;
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === 'today') return new Date(order.timestamp) >= dayStart;
    const start = new Date(dayStart);
    start.setDate(start.getDate() - (Number(range) - 1));
    return new Date(order.timestamp) >= start;
  });
  const totalRevenue = completedOrders.reduce((sum, order) => sum + order.total, 0);
  const totalProfit = completedOrders.reduce((sum, order) => sum + order.profit, 0);
  const lowStockCount = medicines.filter((medicine) => medicine.stock <= medicine.minStockThreshold).length;
  const expiringCount = medicines.reduce((count, medicine) => count + (medicine.batches || [{ expiryDate: medicine.expiryDate, quantity: medicine.stock }]).filter((batch) => {
    const daysLeft = (new Date(`${batch.expiryDate}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000;
    return batch.quantity > 0 && daysLeft >= 0 && daysLeft <= 60;
  }).length, 0);
  const results = quickSearch.trim()
    ? medicines.filter((medicine) =>
        [medicine.name, medicine.genericName, medicine.code, medicine.boxNumber]
          .some((value) => value.toLowerCase().includes(quickSearch.toLowerCase()))
      ).slice(0, 5)
    : [];

  const metrics = [
    { label: 'Sales', value: `₹${totalRevenue.toLocaleString('en-IN')}`, note: `${completedOrders.length} completed orders`, icon: TrendingUp, color: 'teal' },
    { label: 'Profit', value: `₹${totalProfit.toLocaleString('en-IN')}`, note: 'From completed orders', icon: TrendingUp, color: 'emerald' },
    { label: 'Medicines', value: medicines.length.toLocaleString('en-IN'), note: 'In inventory', icon: Package, color: 'sky' },
    { label: 'Stock alerts', value: (lowStockCount + expiringCount).toLocaleString('en-IN'), note: `${lowStockCount} low stock · ${expiringCount} expiring`, icon: AlertTriangle, color: 'amber' },
  ];
  const revenueByDay = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
    const revenue = completedOrders.filter((order) => {
      const date = new Date(order.timestamp);
      return date.getFullYear() === day.getFullYear() && date.getMonth() === day.getMonth() && date.getDate() === day.getDate();
    }).reduce((sum, order) => sum + order.total, 0);
    return { label: day.toLocaleDateString('en-IN', { weekday: 'short' }), revenue };
  }), [completedOrders]);
  const profitByDay = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
    const profit = completedOrders.filter((order) => {
      const date = new Date(order.timestamp);
      return date.getFullYear() === day.getFullYear() && date.getMonth() === day.getMonth() && date.getDate() === day.getDate();
    }).reduce((sum, order) => sum + order.profit, 0);
    return { label: day.toLocaleDateString('en-IN', { weekday: 'short' }), profit };
  }), [completedOrders]);
  const bestSellers = useMemo(() => {
    const totals = new Map<string, { name: string; quantity: number; revenue: number }>();
    completedOrders.forEach((order) => order.items.forEach((item) => {
      const current = totals.get(item.medicine.id) || { name: item.medicine.name, quantity: 0, revenue: 0 };
      current.quantity += item.quantity;
      current.revenue += item.quantity * item.medicine.price;
      totals.set(item.medicine.id, current);
    }));
    return [...totals.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  }, [completedOrders]);
  const maxDailyRevenue = Math.max(...revenueByDay.map((day) => day.revenue), 1);
  const profitValues = profitByDay.map((day) => day.profit);
  const minDailyProfit = Math.min(...profitValues, 0);
  const maxDailyProfit = Math.max(...profitValues, 1);
  const profitLinePoints = profitByDay.map((day, index) => `${(index / (profitByDay.length - 1)) * 100},${68 - ((day.profit - minDailyProfit) / Math.max(maxDailyProfit - minDailyProfit, 1)) * 54}`).join(' ');
  const profitAreaPath = `M ${profitLinePoints.split(' ').join(' L ')} L 100,80 L 0,80 Z`;
  const lowStockItems = medicines.filter((medicine) => medicine.stock <= medicine.minStockThreshold).slice(0, 5);
  const recentOrders = [...orders].filter((order) => order.status === 'Completed').sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp)).slice(0, 5);

  return (
    <div className="finance-dashboard mx-auto max-w-[1600px] pb-8">
      <header className="finance-dashboard-heading">
        <div><p className="finance-eyebrow">OVERVIEW <span>›</span> DASHBOARD</p><h2>Good day, {currentBranch.name}</h2><p>{PHARMACY_ADDRESS}</p></div>
        <div className="finance-heading-actions"><span>{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span><button aria-label="Notifications" onClick={onNavigateToInventory}><Bell size={17}/><i>{lowStockCount + expiringCount}</i></button><button className="finance-primary-action" onClick={onNavigateToPOS}>＋ New sale <ArrowRight size={15}/></button></div>
      </header>
      <div className="finance-dashboard-layout">
        <div className="finance-dashboard-main">
          <section className="finance-filters"><div><h3>Business overview</h3><p>Track sales, profit and stock at a glance</p></div><label>Period<select value={range} onChange={(event) => setRange(event.target.value as typeof range)}><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option></select></label>{branches.length > 1 && <label>Branch<select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="all">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}<label>Staff<select value={salesmanFilter} onChange={(event) => setSalesmanFilter(event.target.value)}><option value="all">All staff</option>{salesmen.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label></section>
          <div className="finance-metrics">{metrics.map(({ label, value, note, icon: Icon }) => <article className="finance-card finance-metric-card" key={label}><div className="finance-metric-top"><span>{label}</span><Icon size={17}/></div><strong>{value}</strong><small>{note}</small></article>)}</div>
          <div className="finance-content-grid">
            <section className="finance-card finance-chart-card"><div className="finance-card-heading"><div><h3>Sales overview</h3><p>Daily revenue for the last 7 days</p></div><span>{branches.length === 1 ? currentBranch.city : 'All branches'}</span></div><div className="finance-chart"><div className="finance-donut"><div><strong>{completedOrders.length}</strong><span>Sales</span></div></div><div className="finance-chart-bars">{revenueByDay.map((day) => <div className="finance-bar-column" key={day.label}><span>{day.revenue ? `₹${Math.round(day.revenue).toLocaleString('en-IN')}` : ''}</span><div><i style={{height:`${Math.max(day.revenue ? (day.revenue/maxDailyRevenue)*100 : 0, day.revenue ? 8 : 2)}%`}}/></div><small>{day.label}</small></div>)}</div></div><div className="finance-chart-legend"><span><i className="legend-green"/> Sales revenue</span><strong>₹{totalRevenue.toLocaleString('en-IN')}</strong></div></section>
            <section className="finance-card finance-mini-profit"><div className="finance-card-heading"><div><h3>Total profit</h3><p>Daily profit · last 7 days</p></div><TrendingUp size={16}/></div><strong className="finance-profit-total">₹{Math.round(totalProfit).toLocaleString('en-IN')}</strong><div className="finance-mini-chart"><svg viewBox="0 0 100 80" preserveAspectRatio="none" role="img" aria-label="Daily profit trend for the last seven days"><defs><linearGradient id="profitAreaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#c8f169" stopOpacity=".5"/><stop offset="100%" stopColor="#7bb84b" stopOpacity="0"/></linearGradient></defs><path d={profitAreaPath} fill="url(#profitAreaFill)"/><polyline points={profitLinePoints} fill="none" stroke="#c8f169" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/></svg></div><div className="finance-mini-chart-labels">{profitByDay.map((day) => <span key={day.label}>{day.label}</span>)}</div></section>
          </div>
          <section className="finance-card finance-bestsellers finance-wide-bestsellers"><div className="finance-card-heading"><div><h3>Top medicines</h3><p>Best sellers this period</p></div><Package size={17}/></div>{bestSellers.length === 0 ? <p className="finance-empty">No sales in this period yet.</p> : bestSellers.slice(0,4).map((medicine,index) => <div className="finance-list-row" key={medicine.name}><span className="finance-rank">{index+1}</span><div><strong>{medicine.name}</strong><small>{medicine.quantity} units sold</small></div><b>₹{medicine.revenue.toLocaleString('en-IN')}</b></div>)}</section>
          <section className="finance-card finance-search-card">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-900">Find a medicine</h3>
          <p className="mt-1 text-sm text-slate-500">Search by name, generic name, code, or box number.</p>
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search medicines"
            value={quickSearch}
            onChange={(event) => setQuickSearch(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
        </div>
        {quickSearch.trim() && (
          <div className="mt-3 divide-y divide-slate-100">
            {results.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No medicines found.</p>
            ) : results.map((medicine) => (
              <div key={medicine.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{medicine.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{medicine.genericName} · {medicine.rackNumber}, {medicine.boxNumber}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-slate-800">₹{medicine.price.toFixed(2)}</span>
                  {onAddToCart && (
                    <button
                      onClick={() => onAddToCart(medicine)}
                      disabled={medicine.stock <= 0}
                      className="inline-flex items-center gap-1 rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size={15} /> Add
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          <button onClick={onNavigateToInventory} className="text-sm font-medium text-teal-800 hover:underline">View inventory</button>
          <button onClick={onNavigateToPOS} className="text-sm font-medium text-teal-800 hover:underline">Open billing</button>
        </div>
          </section>
        </div>
        <aside className="finance-dashboard-rail">
          <section className="finance-rail-card"><div className="finance-rail-title"><h3>Notifications</h3><Bell size={16}/></div><p className="finance-rail-date">Stock activity</p>{lowStockItems.length || expiringCount ? <>{lowStockItems.slice(0,3).map((medicine) => <div className="finance-notice" key={medicine.id}><span className="notice-dot warning"/><div><strong>Low stock: {medicine.name}</strong><small>{medicine.stock} left · minimum {medicine.minStockThreshold}</small></div></div>)}{expiringCount > 0 && <div className="finance-notice"><span className="notice-dot lime"/><div><strong>Expiry reminders</strong><small>{expiringCount} batch{expiringCount === 1 ? '' : 'es'} expiring within 60 days</small></div></div>}</> : <div className="finance-notice"><span className="notice-dot lime"/><div><strong>All clear</strong><small>No low stock or expiry alerts.</small></div></div>}<button className="finance-rail-link" onClick={onNavigateToInventory}>Review inventory <ArrowRight size={13}/></button></section>
          <section className="finance-rail-card"><div className="finance-rail-title"><h3>Recent activity</h3><Activity size={16}/></div><p className="finance-rail-date">Completed sales</p>{recentOrders.length ? recentOrders.map((order) => <div className="finance-activity" key={order.id}><span className="activity-avatar">{(order.customerName || 'C').slice(0,1).toUpperCase()}</span><div><strong>{order.customerName || 'Walk-in customer'}</strong><small>{new Date(order.timestamp).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})} · {order.items.length} item{order.items.length===1?'':'s'}</small></div><b>₹{order.total.toLocaleString('en-IN')}</b></div>) : <p className="finance-empty">Completed sales will appear here.</p>}<button className="finance-rail-link" onClick={onNavigateToPOS}>Start a sale <ArrowRight size={13}/></button></section>
          <section className="finance-rail-card finance-team-card"><div className="finance-rail-title"><h3>Team</h3><Users size={16}/></div><p className="finance-rail-date">Sales staff</p>{salesmen.slice(0,4).map((person,index)=><div className="finance-team-row" key={person.id}><span className={`team-avatar avatar-${index%4}`}>{person.name.slice(0,1)}</span><div><strong>{person.name}</strong><small>{person.role}</small></div><span className="team-status">Active</span></div>)}{salesmen.length === 0 && <p className="finance-empty">Add staff to see your team here.</p>}<button className="finance-rail-link" onClick={onNavigateToSalesmen}>Manage team <ArrowRight size={13}/></button></section>
        </aside>
      </div>
    </div>
  );
};

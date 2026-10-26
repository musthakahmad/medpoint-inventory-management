import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Mail, MapPin, Phone, Plus, Search, RotateCcw, Truck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface BusinessSupplier {
  id: string;
  business_id: string;
  workspace_id: string;
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

type SupplierForm = Pick<BusinessSupplier, 'name' | 'contact_person' | 'phone' | 'email' | 'address' | 'notes'>;
const emptySupplier: SupplierForm = { name: '', contact_person: '', phone: '', email: '', address: '', notes: '' };

export const BusinessSuppliers: React.FC<{ businessId: string; workspaceId: string; role: string }> = ({ businessId, workspaceId, role }) => {
  const [suppliers, setSuppliers] = useState<BusinessSupplier[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<BusinessSupplier | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SupplierForm>(emptySupplier);
  const [showArchived, setShowArchived] = useState(false);
  const canManage = ['owner', 'manager', 'pharmacist'].includes(role);

  const refresh = useCallback(async () => {
    if (!supabase) { setLoading(false); setMessage('Supabase is not configured.'); return; }
    setLoading(true);
    const { data, error } = await supabase.from('business_suppliers').select('*').eq('business_id', businessId).order('name');
    if (error) {
      setMessage(/business_suppliers|schema cache|relation/i.test(error.message)
        ? 'Suppliers are not set up in Supabase yet. Apply SUPABASE_SUPPLIERS_MIGRATION.sql, then refresh this page.'
        : error.message);
      setSuppliers([]);
    } else {
      setMessage('');
      setSuppliers((data || []) as BusinessSupplier[]);
    }
    setLoading(false);
  }, [businessId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const visibleSuppliers = useMemo(() => suppliers.filter((supplier) =>
    supplier.active !== showArchived && `${supplier.name} ${supplier.contact_person} ${supplier.phone} ${supplier.email}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [suppliers, showArchived, search]);

  const startAdd = () => { setEditing(null); setForm(emptySupplier); setShowForm(true); setMessage(''); };
  const startEdit = (supplier: BusinessSupplier) => {
    setEditing(supplier);
    setShowForm(true);
    setForm({ name: supplier.name, contact_person: supplier.contact_person, phone: supplier.phone, email: supplier.email, address: supplier.address, notes: supplier.notes });
    setMessage('');
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !canManage) return;
    setBusy(true); setMessage('');
    const payload = { ...form, business_id: businessId, workspace_id: workspaceId, updated_at: new Date().toISOString() };
    const result = editing
      ? await supabase.from('business_suppliers').update(payload).eq('id', editing.id).eq('business_id', businessId)
      : await supabase.from('business_suppliers').insert(payload);
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    setEditing(null); setForm(emptySupplier); setShowForm(false);
    await refresh();
    setMessage(editing ? 'Supplier details updated.' : 'Supplier added.');
  };
  const toggleActive = async (supplier: BusinessSupplier) => {
    if (!supabase || !canManage) return;
    setBusy(true); setMessage('');
    const active = !supplier.active;
    const { error } = await supabase.from('business_suppliers').update({ active, updated_at: new Date().toISOString() }).eq('id', supplier.id).eq('business_id', businessId);
    setBusy(false);
    if (error) setMessage(error.message);
    else { setMessage(active ? 'Supplier restored.' : 'Supplier archived.'); await refresh(); }
  };
  const field = (label: string, key: keyof SupplierForm, type = 'text') => <label className="block text-sm font-medium text-slate-700">{label}<input type={type} required={key === 'name'} maxLength={key === 'name' ? 140 : 300} value={form[key]} onChange={(event) => setForm((old) => ({ ...old, [key]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100" /></label>;

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-lime-300">Business directory</p><h2 className="mt-1 text-2xl font-bold text-white">Suppliers</h2><p className="mt-1 text-sm text-slate-400">Keep supplier contacts organized for this business.</p></div><div className="flex gap-2">{canManage && <button onClick={startAdd} className="inline-flex items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-sm font-semibold text-slate-950"><Plus size={17}/>Add supplier</button>}<button onClick={() => void refresh()} aria-label="Refresh suppliers" className="rounded-xl border border-white/15 p-2.5 text-slate-300 hover:bg-white/5"><RotateCcw size={17}/></button></div></div>
    {message && <p role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{message}</p>}
    <div className="flex flex-wrap gap-3"><label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-[#15191a] px-3 py-2.5"><Search size={17} className="text-slate-400"/><input aria-label="Search suppliers" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search suppliers or contact details" className="w-full bg-transparent text-sm text-white outline-none"/></label><button onClick={() => setShowArchived((old) => !old)} className="rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-300">{showArchived ? 'Show active' : 'Show archived'}</button></div>
    {loading ? <p className="rounded-2xl border border-white/10 bg-[#15191a] p-8 text-center text-sm text-slate-400">Loading suppliers…</p> : visibleSuppliers.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visibleSuppliers.map((supplier) => <article key={supplier.id} className="rounded-2xl border border-white/10 bg-[#15191a] p-5"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-400/10 text-teal-300"><Building2 size={20}/></span><div className="min-w-0"><h3 className="truncate font-bold text-white">{supplier.name}</h3><p className="mt-0.5 text-xs text-slate-400">{supplier.contact_person || 'Supplier contact'}</p></div></div><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${supplier.active ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>{supplier.active ? 'Active' : 'Archived'}</span></div><div className="mt-4 space-y-2 text-sm text-slate-300">{supplier.phone && <p className="flex items-center gap-2"><Phone size={14} className="text-slate-500"/>{supplier.phone}</p>}{supplier.email && <p className="flex min-w-0 items-center gap-2"><Mail size={14} className="shrink-0 text-slate-500"/><span className="truncate">{supplier.email}</span></p>}{supplier.address && <p className="flex items-start gap-2"><MapPin size={14} className="mt-0.5 shrink-0 text-slate-500"/><span>{supplier.address}</span></p>}{supplier.notes && <p className="border-t border-white/10 pt-2 text-xs leading-5 text-slate-400">{supplier.notes}</p>}</div>{canManage && <div className="mt-4 flex gap-2 border-t border-white/10 pt-3"><button onClick={() => startEdit(supplier)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-lime-200">Edit</button><button disabled={busy} onClick={() => void toggleActive(supplier)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 disabled:opacity-50">{supplier.active ? 'Archive' : 'Restore'}</button></div>}</article>)}</div> : <div className="rounded-2xl border border-dashed border-white/15 bg-[#111415] px-5 py-12 text-center"><Truck size={28} className="mx-auto text-slate-500"/><h3 className="mt-3 font-semibold text-white">{showArchived ? 'No archived suppliers' : 'No suppliers yet'}</h3><p className="mt-1 text-sm text-slate-400">{search ? 'Try another search.' : canManage && !showArchived ? 'Add your first supplier to keep their contact details here.' : 'Supplier records will appear here when available.'}</p>{canManage && !showArchived && !search && <button onClick={startAdd} className="mt-4 rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-slate-950">Add supplier</button>}</div>}
    {showForm && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditing(null); setForm(emptySupplier); setShowForm(false); } }}><form onSubmit={save} className="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Supplier details</p><h3 className="mt-1 text-xl font-bold text-slate-900">{editing ? 'Edit supplier' : 'Add supplier'}</h3></div><button type="button" aria-label="Close" onClick={() => { setEditing(null); setForm(emptySupplier); setShowForm(false); }} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2">{field('Supplier / company name', 'name')}{field('Contact person', 'contact_person')}{field('Phone', 'phone', 'tel')}{field('Email', 'email', 'email')}<label className="block text-sm font-medium text-slate-700 sm:col-span-2">Address<textarea rows={2} maxLength={500} value={form.address} onChange={(event) => setForm((old) => ({ ...old, address: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label><label className="block text-sm font-medium text-slate-700 sm:col-span-2">Notes<textarea rows={3} maxLength={1000} value={form.notes} onChange={(event) => setForm((old) => ({ ...old, notes: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-black"/></label></div>{message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{message}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={() => { setEditing(null); setForm(emptySupplier); setShowForm(false); }} className="rounded-lg border px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white">{busy ? 'Saving…' : 'Save supplier'}</button></div></form></div>}
  </section>;
};

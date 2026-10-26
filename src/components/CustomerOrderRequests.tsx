import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface OrderLine {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  availability?: 'available' | 'unavailable' | 'alternative_offered';
  alternative_name?: string;
  alternative_unit_price?: number;
  customer_decision?: 'pending' | 'accepted' | 'declined' | 'not_required';
}

type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready_for_pickup' | 'out_for_delivery' | 'completed' | 'rejected';

interface CustomerOrderRequest {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_city: string;
  delivery_pincode: string;
  fulfillment_method?: 'pickup' | 'delivery';
  prescription_path?: string | null;
  items: OrderLine[];
  estimated_total: number;
  status: OrderStatus;
  pharmacy_note: string;
  created_at: string;
  updated_at: string;
}

interface CustomerOrderRequestsProps {
  workspaceId: string;
  role: string;
  businessName?: string;
}

const friendlyError = (message: string) => message.includes('customer_store_enabled') || message.includes('customer_order_requests')
  ? 'Apply SUPABASE_CUSTOMER_ORDERS.sql in the Supabase SQL Editor, then refresh this page.'
  : message.includes('update_customer_order_item') || message.includes('update_customer_order_status') || message.includes('function public.update_customer_order')
    ? 'Apply SUPABASE_ORDER_TRACKING_MIGRATION.sql in the Supabase SQL Editor, then refresh this page.'
    : message;

const orderStatusLabel: Record<OrderStatus, string> = {
  pending: 'Awaiting review', confirmed: 'Confirmed', preparing: 'Preparing',
  ready_for_pickup: 'Ready for pickup', out_for_delivery: 'Out for delivery',
  completed: 'Completed', rejected: 'Declined',
};

const orderStatusStyle = (status: OrderStatus) => status === 'completed' || status === 'ready_for_pickup'
  ? 'bg-emerald-100 text-emerald-800'
  : status === 'rejected' ? 'bg-rose-100 text-rose-800'
    : status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-800';

export const CustomerOrderRequests: React.FC<CustomerOrderRequestsProps> = ({ workspaceId, role, businessName = 'pharmacy' }) => {
  const [requests, setRequests] = useState<CustomerOrderRequest[]>([]);
  const [storeEnabled, setStoreEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [prescriptionLinks, setPrescriptionLinks] = useState<Record<string, string>>({});
  const canManageStore = role === 'owner' || role === 'manager';
  const canReviewOrders = canManageStore || role === 'pharmacist';

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setMessage('');
    const [ordersResult, storeResult] = await Promise.all([
      supabase.from('customer_order_requests')
        .select('id, order_number, customer_name, customer_phone, delivery_address, delivery_city, delivery_pincode, fulfillment_method, prescription_path, items, estimated_total, status, pharmacy_note, created_at, updated_at')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('workspaces').select('customer_store_enabled').eq('id', workspaceId).maybeSingle(),
    ]);
    if (ordersResult.error) setMessage(friendlyError(ordersResult.error.message));
    else setRequests((ordersResult.data || []) as CustomerOrderRequest[]);
    if (storeResult.error) setMessage(friendlyError(storeResult.error.message));
    else setStoreEnabled(Boolean(storeResult.data?.customer_store_enabled));
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const toggleStore = async () => {
    if (!supabase || !canManageStore) return;
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase.rpc('set_customer_store_enabled', {
      target_workspace: workspaceId,
      enabled_input: !storeEnabled,
    });
    if (error) setMessage(friendlyError(error.message));
    else {
      setStoreEnabled(Boolean(data));
      setMessage(data ? 'Customer order requests are enabled.' : 'Customer order requests are paused.');
    }
    setBusy(false);
  };

  const updateStatus = async (request: CustomerOrderRequest, status: OrderStatus) => {
    if (!supabase || !canReviewOrders) return;
    const note = status === 'rejected'
      ? window.prompt('Tell the customer why the pharmacy cannot accept this request:', '')
      : window.prompt('Add or update a note for the customer (for example, pickup or delivery timing):', request.pharmacy_note || '');
    if (note === null) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.rpc('update_customer_order_status', {
      order_id_input: request.id,
      status_input: status,
      pharmacy_note_input: note,
    });
    if (error) setMessage(error.message);
    else {
      setMessage(`${request.order_number} ${status}.`);
      await refresh();
    }
    setBusy(false);
  };

  const updateItem = async (request: CustomerOrderRequest, item: OrderLine, availability: 'available' | 'unavailable' | 'alternative_offered') => {
    if (!supabase || !canReviewOrders || request.status !== 'pending') return;
    let alternativeName: string | null = null;
    let alternativePrice: number | null = null;
    if (availability === 'alternative_offered') {
      alternativeName = window.prompt(`Replacement product for ${item.name}:`, '');
      if (alternativeName === null || !alternativeName.trim()) return;
      const price = window.prompt('Replacement price per item (₹):', String(item.unit_price));
      if (price === null) return;
      alternativePrice = Number(price);
      if (!Number.isFinite(alternativePrice) || alternativePrice < 0) {
        setMessage('Enter a valid replacement price.');
        return;
      }
    }
    setBusy(true);
    setMessage('');
    const { error } = await supabase.rpc('update_customer_order_item', {
      order_id_input: request.id,
      product_id_input: item.product_id,
      availability_input: availability,
      alternative_name_input: alternativeName,
      alternative_price_input: alternativePrice,
    });
    if (error) setMessage(error.message);
    else {
      setMessage(availability === 'alternative_offered' ? `Replacement sent to the customer for ${item.name}.` : availability === 'unavailable' ? `${item.name} marked unavailable.` : `${item.name} marked available.`);
      await refresh();
    }
    setBusy(false);
  };

  const openPrescription = async (request: CustomerOrderRequest) => {
    if (!supabase || !request.prescription_path) return;
    const { data, error } = await supabase.storage.from('customer-prescriptions').createSignedUrl(request.prescription_path, 60);
    if (error || !data?.signedUrl) setMessage('Could not open the prescription. Check that the prescription migration has been applied.');
    else setPrescriptionLinks((current) => ({ ...current, [request.id]: data.signedUrl }));
  };

  const nextStatuses = (status: OrderStatus): Array<{ status: OrderStatus; label: string }> => {
    if (status === 'pending') return [{ status: 'confirmed', label: 'Confirm request' }, { status: 'rejected', label: 'Decline' }];
    if (status === 'confirmed') return [{ status: 'preparing', label: 'Start preparing' }];
    if (status === 'preparing') return [{ status: 'ready_for_pickup', label: 'Ready for pickup' }, { status: 'out_for_delivery', label: 'Out for delivery' }];
    if (status === 'ready_for_pickup' || status === 'out_for_delivery') return [{ status: 'completed', label: status === 'ready_for_pickup' ? 'Mark picked up' : 'Mark delivered' }];
    return [];
  };

  return <section className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white sm:p-6">
      <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-600 p-2.5"><ShoppingBag size={21}/></span><div><h1 className="text-xl font-bold">Customer orders</h1><p className="mt-1 text-sm text-slate-300">Review customer requests for {businessName}.</p></div></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => void refresh()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-60"><RefreshCw size={16}/>Refresh</button>
        {canManageStore && <button onClick={() => void toggleStore()} disabled={busy} className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60 ${storeEnabled ? 'bg-rose-600 hover:bg-rose-500' : 'bg-teal-500 text-slate-950 hover:bg-teal-400'}`}>{busy ? 'Saving…' : storeEnabled ? 'Pause online orders' : 'Enable online orders'}</button>}
      </div>
    </header>
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950"><strong>Review before confirming.</strong> Check live availability and the final price with the customer. Confirming this request does not collect payment or reserve stock.</div>
    {message && <p role="status" className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{message}</p>}
    {loading ? <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500">Loading customer requests…</div>
      : requests.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white p-10 text-center"><Clock3 className="mx-auto text-slate-400" size={30}/><h2 className="mt-3 font-semibold text-slate-800">No customer requests yet</h2><p className="mt-1 text-sm text-slate-500">New requests will appear here after you enable online orders.</p></div>
        : <div className="space-y-4">{requests.map((request) => <article key={request.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900">{request.order_number}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${orderStatusStyle(request.status)}`}>{orderStatusLabel[request.status]}</span></div><p className="mt-1 text-xs text-slate-500">{new Date(request.created_at).toLocaleString()}</p></div>
            <strong className="text-lg text-teal-800">Est. ₹{Number(request.estimated_total).toFixed(2)}</strong>
          </div>
          <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div><h3 className="font-semibold text-slate-800">Customer · {request.fulfillment_method === 'pickup' ? 'Pickup' : 'Delivery'}</h3><p className="mt-1 text-slate-600">{request.customer_name} · {request.customer_phone}</p><p className="mt-1 text-slate-600">{request.delivery_address}, {request.delivery_city} – {request.delivery_pincode}</p>{request.prescription_path && (prescriptionLinks[request.id] ? <a className="mt-2 inline-block text-sm font-semibold text-teal-700 underline" href={prescriptionLinks[request.id]} target="_blank" rel="noreferrer">Open prescription (secure link)</a> : <button onClick={() => void openPrescription(request)} className="mt-2 text-sm font-semibold text-teal-700 underline">View prescription</button>)}</div>
            <div><h3 className="font-semibold text-slate-800">Requested items</h3><ul className="mt-2 space-y-3">{(Array.isArray(request.items) ? request.items : []).map((item, index) => <li key={`${item.product_id}-${index}`} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-slate-800">{item.name} × {item.quantity}</span><span className="text-sm text-slate-500">{item.availability === 'unavailable' || item.customer_decision === 'declined' ? 'Unavailable' : `₹${(Number(item.unit_price) * Number(item.quantity)).toFixed(2)}`}</span></div>{item.availability === 'alternative_offered' && <div className="mt-2 rounded-md bg-blue-50 p-2 text-sm text-blue-900">Suggested: <strong>{item.alternative_name}</strong> · ₹{Number(item.alternative_unit_price || 0).toFixed(2)} each · {item.customer_decision === 'pending' ? 'Waiting for customer' : item.customer_decision}</div>}{item.customer_decision === 'accepted' && <p className="mt-1 text-xs font-medium text-emerald-700">Customer accepted the replacement.</p>}{item.customer_decision === 'declined' && <p className="mt-1 text-xs font-medium text-rose-700">Customer declined the replacement; this item is excluded from the estimate.</p>}{request.status === 'pending' && canReviewOrders && <div className="mt-2 flex flex-wrap gap-2">{item.availability === 'alternative_offered' && item.customer_decision === 'pending' ? <span className="text-xs text-slate-500">Waiting for the customer’s decision</span> : item.availability === 'unavailable' || item.customer_decision === 'declined' ? <button disabled={busy} onClick={() => void updateItem(request, item, 'available')} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Restore availability</button> : <><button disabled={busy} onClick={() => void updateItem(request, item, 'alternative_offered')} className="rounded-md border border-blue-200 px-2.5 py-1.5 text-xs font-semibold text-blue-700 disabled:opacity-50">Suggest replacement</button><button disabled={busy} onClick={() => void updateItem(request, item, 'unavailable')} className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50">Mark unavailable</button></>}</div>}</li>)}</ul></div>
          </div>
          {request.pharmacy_note && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><strong>{businessName === 'pharmacy' ? 'Pharmacy note' : 'Business note'}:</strong> {request.pharmacy_note}</p>}
          {canReviewOrders && nextStatuses(request.status).length > 0 && <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">{nextStatuses(request.status).map(({ status, label }) => { const waitingOnCustomer = status === 'confirmed' && request.items.some((item) => item.customer_decision === 'pending'); return <button key={status} disabled={busy || waitingOnCustomer} title={waitingOnCustomer ? 'Wait for the customer to decide on suggested replacements.' : undefined} onClick={() => void updateStatus(request, status)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${status === 'rejected' ? 'border border-rose-200 text-rose-700 hover:bg-rose-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>{status === 'rejected' ? <X size={16}/> : <Check size={16}/>} {label}</button>; })}</div>}
        </article>)}</div>}
  </section>;
};

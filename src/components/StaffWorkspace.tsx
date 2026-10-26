import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import App, { loadLocalWorkspaceData } from '../App';
import { AuthGate } from './AuthGate';
import { supabase } from '../lib/supabase';
import { createEmptyWorkspaceData, isWorkspaceData, WorkspaceData, WorkspaceMembership } from '../lib/workspaceState';
import { BusinessConsole } from './BusinessConsole';
import { UnifiedStaffStock } from './UnifiedStaffStock';

interface WorkspaceRow {
  id: string;
  name: string;
  invite_code: string;
}

interface BusinessRow {
  id: string;
  workspace_id: string;
  name: string;
  slug: string;
  business_type: 'clothing' | 'grocery' | 'medical' | 'electronics';
}

interface MembershipRow {
  workspace_id: string;
  role: string;
}

const ACTIVE_BUSINESS_KEY = 'inventiq_active_business_v1';

const Panel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
    <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xl">{children}</section>
  </main>
);

export const StaffWorkspace: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [memberships, setMemberships] = useState<WorkspaceMembership[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceMembership | null>(null);
  const [workspaceData, setWorkspaceData] = useState<WorkspaceData | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [message, setMessage] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffInviteRole, setStaffInviteRole] = useState<'manager' | 'pharmacist' | 'cashier'>('cashier');
  const [showEmailInvite, setShowEmailInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showJoinForm, setShowJoinForm] = useState(false);
  const [showAllStock, setShowAllStock] = useState(false);
  const [showCreateBusiness, setShowCreateBusiness] = useState(false);
  const [newBusinessName, setNewBusinessName] = useState('');
  const [newBusinessType, setNewBusinessType] = useState<'clothing' | 'grocery' | 'medical'>('clothing');
  const autoOpenedBusiness = useRef(false);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let live = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      if (error) setMessage(error.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setMemberships([]);
        setActiveWorkspace(null);
        setWorkspaceData(null);
        setNeedsSetup(false);
      }
      setMessage('');
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshMemberships = useCallback(async (userId: string) => {
    if (!supabase) return;
    setLoading(true);
    setMessage('');
    const { data: memberRows, error: memberError } = await supabase
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', userId);
    if (memberError) {
      setMessage(memberError.message);
      setLoading(false);
      return;
    }
    const rows = (memberRows || []) as MembershipRow[];
    if (!rows.length) {
      setMemberships([]);
      setLoading(false);
      return;
    }
    const ids = rows.map((row) => row.workspace_id);
    const { data: workspaceRows, error: workspaceError } = await supabase
      .from('workspaces')
      .select('id, name, invite_code')
      .in('id', ids);
    if (workspaceError) {
      setMessage(workspaceError.message);
      setLoading(false);
      return;
    }
    const businessResult = await supabase.from('businesses')
      .select('id, workspace_id, name, slug, business_type').in('workspace_id', ids);
    const businessRows = businessResult.error ? [] : (businessResult.data || []) as BusinessRow[];
    const nextMemberships = ((workspaceRows || []) as WorkspaceRow[]).map((workspace) => {
      const business = businessRows.find((row) => row.workspace_id === workspace.id);
      return {
        id: workspace.id,
        name: business?.name || workspace.name,
        inviteCode: workspace.invite_code,
        role: rows.find((row) => row.workspace_id === workspace.id)?.role || 'pharmacist',
        businessId: business?.id,
        businessType: business?.business_type || 'medical',
        businessSlug: business?.slug,
      };
    });
    setMemberships(nextMemberships);
    setLoading(false);
    if (nextMemberships.length === 1) void selectWorkspace(nextMemberships[0]);
  }, []);

  const selectWorkspace = useCallback(async (workspace: WorkspaceMembership) => {
    if (!supabase) return;
    try { window.localStorage.setItem(ACTIVE_BUSINESS_KEY, workspace.id); } catch { /* Workspace still opens when browser storage is unavailable. */ }
    setLoading(true);
    setMessage('');
    const { data, error } = await supabase
      .from('workspace_state')
      .select('payload')
      .eq('workspace_id', workspace.id)
      .maybeSingle();
    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }
    setActiveWorkspace(workspace);
    if (workspace.businessType !== 'medical') {
      setWorkspaceData(null);
      setNeedsSetup(false);
    } else if (!data || !isWorkspaceData(data.payload)) {
      setWorkspaceData(null);
      setNeedsSetup(true);
    } else {
      setWorkspaceData(data.payload);
      setNeedsSetup(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!memberships.length) { autoOpenedBusiness.current = false; return; }
    if (activeWorkspace || autoOpenedBusiness.current) return;
    let preferredId = '';
    try { preferredId = window.localStorage.getItem(ACTIVE_BUSINESS_KEY) || ''; } catch { /* Storage may be unavailable in private browsing. */ }
    const preferred = memberships.find((item) => item.id === preferredId)
      || memberships.find((item) => item.businessType === 'medical')
      || memberships[0];
    if (preferred) {
      autoOpenedBusiness.current = true;
      void selectWorkspace(preferred);
    }
  }, [activeWorkspace, memberships, selectWorkspace]);

  useEffect(() => {
    if (!session?.user.id) return;
    const client = supabase;
    const invitationToken = new URLSearchParams(window.location.search).get('invite');
    if (!invitationToken || !client) {
      void refreshMemberships(session.user.id);
      return;
    }
    let live = true;
    const acceptInvitation = async () => {
      setLoading(true);
      const { data: joinedWorkspaceId, error } = await client.rpc('accept_workspace_invitation', { token_input: invitationToken });
      if (!live) return;
      if (error) {
        setMessage(/accept_workspace_invitation|function .* does not exist|schema cache/i.test(error.message)
          ? 'Email invitations need the Supabase setup file SUPABASE_EMAIL_INVITES_MIGRATION.sql. Ask the workspace owner to apply it, then reopen the invitation link.'
          : error.message);
        setLoading(false);
        return;
      }
      if (typeof joinedWorkspaceId === 'string') {
        try { window.localStorage.setItem(ACTIVE_BUSINESS_KEY, joinedWorkspaceId); } catch { /* The workspace will still appear in the business list. */ }
      }
      window.history.replaceState({}, '', window.location.pathname);
      await refreshMemberships(session.user.id);
      if (live) setMessage('You joined the workspace. Welcome!');
    };
    void acceptInvitation();
    return () => { live = false; };
  }, [session?.user.id, refreshMemberships]);

  const joinWorkspace = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !session || !inviteCode.trim()) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.rpc('join_medpoint_workspace', { invite_code_input: inviteCode.trim() });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setInviteCode('');
    setActiveWorkspace(null);
    setWorkspaceData(null);
    setNeedsSetup(false);
    setShowJoinForm(false);
    await refreshMemberships(session.user.id);
    setMessage('You joined the business workspace. Choose it below to open its shared records.');
  };

  const initializeWorkspace = async (data: WorkspaceData) => {
    if (!supabase || !activeWorkspace || !session) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.from('workspace_state').upsert({
      workspace_id: activeWorkspace.id,
      payload: data,
      updated_by: session.user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'workspace_id' });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setWorkspaceData(data);
    setNeedsSetup(false);
  };

  const createBusiness = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !newBusinessName.trim()) return;
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase.rpc('create_inventiq_business', {
      name_input: newBusinessName.trim(),
      type_input: newBusinessType,
    });
    setBusy(false);
    if (error) {
      const missingMigration = /create_inventiq_business|function .* does not exist|schema cache/i.test(error.message);
      setMessage(missingMigration
        ? 'Run SUPABASE_INVENTIQ_MIGRATION.sql in the Supabase SQL Editor, then refresh to add businesses.'
        : error.message);
      return;
    }
    const created = data as { workspace_id?: string; id?: string; name?: string; slug?: string; business_type?: 'clothing' | 'grocery' | 'medical' | 'electronics' };
    if (!created.workspace_id) {
      setMessage('Business created. Refresh the page to open it.');
      return;
    }
    const { data: workspaceRow, error: workspaceError } = await supabase
      .from('workspaces').select('id, name, invite_code').eq('id', created.workspace_id).single();
    if (workspaceError || !workspaceRow) {
      setMessage('Business created. Refresh the page to open it.');
      return;
    }
    const nextWorkspace: WorkspaceMembership = {
      id: workspaceRow.id,
      name: created.name || workspaceRow.name,
      inviteCode: workspaceRow.invite_code,
      role: 'owner',
      businessId: created.id,
      businessType: created.business_type || 'medical',
      businessSlug: created.slug,
    };
    setMemberships((previous) => [...previous.filter((item) => item.id !== nextWorkspace.id), nextWorkspace]);
    setNewBusinessName('');
    setShowCreateBusiness(false);
    await selectWorkspace(nextWorkspace);
    setMessage(`${nextWorkspace.name} is ready.`);
  };

  const setupSampleBusinesses = async () => {
    if (!supabase || !session || activeWorkspace?.role !== 'owner') return;
    setBusy(true);
    setMessage('');
    const samples: Array<{ type: 'clothing' | 'grocery'; name: string }> = [
      { type: 'clothing', name: 'StyleHub Clothing' },
      { type: 'grocery', name: 'FreshMart Grocery' },
    ];
    for (const sample of samples) {
      const existing = memberships.find((business) => business.businessType === sample.type);
      const { error } = existing?.businessId
        ? await supabase.rpc('refresh_inventiq_starter_products', { business_id_input: existing.businessId })
        : await supabase.rpc('create_inventiq_business', { name_input: sample.name, type_input: sample.type });
      if (error) {
        setBusy(false);
        const missingMigration = /create_inventiq_business|refresh_inventiq_starter_products|function .* does not exist|schema cache/i.test(error.message);
        setMessage(missingMigration
          ? 'Apply the latest SUPABASE_INVENTIQ_MIGRATION.sql in Supabase first. Then use this button to create the Clothing and Grocery stores and add their 15 starter products.'
          : error.message);
        await refreshMemberships(session.user.id);
        return;
      }
    }
    await refreshMemberships(session.user.id);
    setBusy(false);
    setShowCreateBusiness(false);
    setMessage('Your business set is ready: Medical / Pharmacy, StyleHub Clothing and FreshMart Grocery. Clothing and Grocery include starter products and photos. Review the catalog and update stock and prices before opening either shop.');
  };

  const supabaseClient = supabase;
  if (!supabaseClient) {
    if (!import.meta.env.PROD) return <App />;
    return <Panel>
      <h1 className="text-xl font-bold text-slate-900">Staff access is not configured</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">The staff workspace needs its Supabase connection before it can show login, invitations, or stock records. Add <strong>VITE_SUPABASE_URL</strong> and <strong>VITE_SUPABASE_PUBLISHABLE_KEY</strong> in the Vercel project’s Environment Variables, then redeploy.</p>
      <a href="/" className="mt-5 inline-flex rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white">Return to customer shop</a>
    </Panel>;
  }
  if (loading) return <Panel><p className="text-sm text-slate-600">Connecting to your InventIQ workspace…</p></Panel>;
  if (!session) return <AuthGate />;
  if (!memberships.length) return <Panel>
    <h1 className="text-xl font-bold text-slate-900">Start your InventIQ workspace</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Create your first business, or join a workspace using an invite code from its owner.</p>
    <form onSubmit={createBusiness} className="mt-5 space-y-3 rounded-xl border border-slate-200 p-4">
      <label className="block text-sm font-medium text-slate-700">Business name<input required value={newBusinessName} onChange={(event) => setNewBusinessName(event.target.value)} placeholder="e.g. FreshMart Grocery" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
      <label className="block text-sm font-medium text-slate-700">Business type<select value={newBusinessType} onChange={(event) => setNewBusinessType(event.target.value as 'clothing' | 'grocery' | 'medical')} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"><option value="clothing">Clothing</option><option value="grocery">Grocery</option><option value="medical">Medical / Pharmacy</option></select></label>
      <button disabled={busy} className="w-full rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? 'Creating…' : 'Create business'}</button>
    </form>
    <form onSubmit={joinWorkspace} className="mt-5 flex flex-col gap-3 sm:flex-row">
      <input required value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Workspace invite code" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5" />
      <button disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? 'Joining…' : 'Join workspace'}</button>
    </form>
    {message && <p role="status" className="mt-3 text-sm text-rose-700">{message}</p>}
    <button onClick={() => { void supabaseClient.auth.signOut(); }} className="mt-5 text-sm font-medium text-teal-800 hover:underline">Sign out</button>
  </Panel>;
  if (!activeWorkspace) return <Panel>
    <h1 className="text-xl font-bold text-slate-900">Choose a business</h1>
    {(session.user.app_metadata?.role === 'owner' || memberships.some((item) => item.role === 'owner')) && <button onClick={() => setShowCreateBusiness((open) => !open)} className="mt-3 rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white">Create another business</button>}
    {showCreateBusiness && <form onSubmit={createBusiness} className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4"><input required value={newBusinessName} onChange={(event) => setNewBusinessName(event.target.value)} placeholder="Business name" className="w-full rounded-lg border border-slate-300 px-3 py-2.5"/><select value={newBusinessType} onChange={(event) => setNewBusinessType(event.target.value as 'clothing' | 'grocery' | 'medical')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"><option value="clothing">Clothing</option><option value="grocery">Grocery</option><option value="medical">Medical / Pharmacy</option></select><button disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white">{busy ? 'Creating…' : 'Create business'}</button></form>}
    <div className="mt-4 space-y-2">{memberships.map((workspace) => <button key={workspace.id} onClick={() => void selectWorkspace(workspace)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50"><span className="font-semibold text-slate-800">{workspace.name}</span><span className="text-xs capitalize text-slate-500">{workspace.role}</span></button>)}</div>
    <form onSubmit={joinWorkspace} className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row">
      <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Join another workspace with invite code" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5" />
      <button disabled={busy || !inviteCode.trim()} className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? 'Joining…' : 'Join'}</button>
    </form>
    {message && <p role="status" className="mt-3 text-sm text-rose-700">{message}</p>}
    <button onClick={() => { void supabaseClient.auth.signOut(); }} className="mt-5 text-sm font-medium text-teal-800 hover:underline">Sign out</button>
  </Panel>;
  if (needsSetup && activeWorkspace.businessType === 'medical') return <Panel>
    <h1 className="text-xl font-bold text-slate-900">Set up {activeWorkspace.name}</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">This shared workspace is empty. Choose whether to copy the records from this browser to Supabase. Your browser copy will remain unchanged.</p>
    <form onSubmit={joinWorkspace} className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row">
      <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Have a staff invite code? Enter it here" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
      <button disabled={busy || !inviteCode.trim()} className="rounded-lg border border-teal-700 px-4 py-2.5 text-sm font-semibold text-teal-800 disabled:opacity-60">{busy ? 'Joining…' : 'Join that workspace'}</button>
    </form>
    {message && <p role="status" className="mt-3 text-sm text-rose-700">{message}</p>}
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <button disabled={busy} onClick={() => void initializeWorkspace(createEmptyWorkspaceData(activeWorkspace.id, activeWorkspace.name))} className="rounded-xl border border-slate-300 p-4 text-left hover:border-teal-500 disabled:opacity-60"><strong className="block text-sm text-slate-900">Start with an empty workspace</strong><span className="mt-1 block text-xs leading-5 text-slate-600">No local products, sales, staff, or expenses are copied.</span></button>
      <button disabled={busy} onClick={() => void initializeWorkspace(loadLocalWorkspaceData())} className="rounded-xl border border-teal-700 bg-teal-50 p-4 text-left hover:bg-teal-100 disabled:opacity-60"><strong className="block text-sm text-teal-900">Copy this browser’s records</strong><span className="mt-1 block text-xs leading-5 text-teal-800">Uploads current medicines, sales, staff, suppliers, and operations data to this workspace.</span></button>
    </div>
    <button onClick={() => { setActiveWorkspace(null); setWorkspaceData(null); setNeedsSetup(false); }} className="mt-5 text-sm font-medium text-teal-800 hover:underline">Back to workspace list</button>
  </Panel>;
  if (!activeWorkspace || (activeWorkspace.businessType === 'medical' && !workspaceData)) return null;

  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(activeWorkspace.inviteCode);
      setMessage('Invite code copied. Share it only with staff you want to add.');
    } catch {
      setMessage(`Invite code: ${activeWorkspace.inviteCode}`);
    }
  };

  const inviteStaffByEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !activeWorkspace || !staffEmail.trim()) return;
    setBusy(true);
    setMessage('');
    const { data: token, error: inviteError } = await supabase.rpc('create_workspace_invitation', {
      workspace_id_input: activeWorkspace.id,
      email_input: staffEmail.trim().toLowerCase(),
      role_input: staffInviteRole,
    });
    if (inviteError || typeof token !== 'string') {
      setBusy(false);
      setMessage(inviteError && /create_workspace_invitation|function .* does not exist|schema cache/i.test(inviteError.message)
        ? 'Apply SUPABASE_EMAIL_INVITES_MIGRATION.sql in the Supabase SQL Editor before sending email invitations.'
        : inviteError?.message || 'Could not create the invitation. Please try again.');
      return;
    }
    const invitationUrl = new URL('/staff', window.location.origin);
    invitationUrl.searchParams.set('invite', token);
    const { error: emailError } = await supabase.auth.signInWithOtp({
      email: staffEmail.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        data: { account_type: 'staff' },
        emailRedirectTo: invitationUrl.toString(),
      },
    });
    setBusy(false);
    if (emailError) {
      setMessage(`Invitation was created, but Supabase could not send the email: ${emailError.message}`);
      return;
    }
    setMessage(`Invitation email sent to ${staffEmail.trim().toLowerCase()}. They can open the link once; after that, they sign in normally.`);
    setStaffEmail('');
    setShowEmailInvite(false);
  };

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-2 text-xs text-white sm:px-6">
      <span>{activeWorkspace.name} · {activeWorkspace.role} · {session.user.email}</span>
      <div className="flex items-center gap-3">
        {(activeWorkspace.role === 'owner' || activeWorkspace.role === 'manager') && <button onClick={() => void copyInviteCode()} className="rounded-md bg-white/10 px-2.5 py-1.5 hover:bg-white/20">Copy staff invite code</button>}
        {(activeWorkspace.role === 'owner' || activeWorkspace.role === 'manager') && <button onClick={() => setShowEmailInvite((open) => !open)} className="rounded-md bg-white/10 px-2.5 py-1.5 hover:bg-white/20">Invite by email</button>}
        <button onClick={() => setShowJoinForm((open) => !open)} className="rounded-md bg-white/10 px-2.5 py-1.5 hover:bg-white/20">Join another workspace</button>
        <button onClick={() => setShowAllStock((current) => !current)} className={`rounded-md px-3 py-1.5 font-semibold ${activeWorkspace.businessType === 'medical' ? 'bg-blue-500 text-white hover:bg-blue-600' : 'bg-lime-300 text-slate-950'}`}>{showAllStock ? 'Back to workspace' : 'All stock'}</button>
        <button onClick={() => { void supabaseClient.auth.signOut(); }} className="font-semibold hover:underline">Sign out</button>
      </div>
    </div>
    {showEmailInvite && <form onSubmit={inviteStaffByEmail} className="flex flex-wrap items-end gap-3 border-b border-white/10 bg-[#111415] px-4 py-3 sm:px-6">
      <label className="min-w-52 flex-1 text-xs font-semibold text-slate-300">Staff email<input required type="email" autoComplete="email" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} placeholder="staff@example.com" className="mt-1 w-full rounded-lg border border-white/15 bg-[#15191a] px-3 py-2 text-sm text-white placeholder:text-slate-500" /></label>
      <label className="text-xs font-semibold text-slate-300">Access role<select value={staffInviteRole} onChange={(event) => setStaffInviteRole(event.target.value as 'manager' | 'pharmacist' | 'cashier')} className="mt-1 block rounded-lg border border-white/15 bg-[#15191a] px-3 py-2 text-sm text-white"><option value="cashier">Cashier</option><option value="pharmacist">Pharmacist</option>{activeWorkspace.role === 'owner' && <option value="manager">Manager</option>}</select></label>
      <button disabled={busy || !staffEmail.trim()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Sending…' : 'Send invite'}</button>
      <p className="basis-full text-xs leading-5 text-slate-400">Supabase sends a sign-in link to this email. The invite expires after 7 days and can only be used by the invited email address. Email sign-in must be enabled, and the /staff redirect URL must be allowed in Supabase Auth settings.</p>
    </form>}
    {showCreateBusiness && <div className="flex flex-wrap items-center justify-center gap-2 border-b border-white/10 bg-[#111415] px-4 py-3"><form onSubmit={createBusiness} className="flex flex-wrap items-center justify-center gap-2"><input required value={newBusinessName} onChange={(event) => setNewBusinessName(event.target.value)} placeholder="New business name" className="w-56 max-w-full rounded-lg border border-white/15 bg-[#15191a] px-3 py-2 text-sm text-white"/><select value={newBusinessType} onChange={(event) => setNewBusinessType(event.target.value as 'clothing' | 'grocery' | 'medical')} className="rounded-lg border border-white/15 bg-[#15191a] px-3 py-2 text-sm text-white"><option value="clothing">Clothing</option><option value="grocery">Grocery</option><option value="medical">Medical / Pharmacy</option></select><button disabled={busy} className="rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-slate-950">{busy ? 'Creating…' : 'Create'}</button></form>{activeWorkspace.role === 'owner' && <button disabled={busy} onClick={() => void setupSampleBusinesses()} className="rounded-lg border border-lime-300/40 px-3 py-2 text-sm font-semibold text-lime-200 disabled:opacity-50">{busy ? 'Setting up…' : 'Set up all 3 sample categories'}</button>}</div>}
    {activeWorkspace.businessType !== 'medical' && <section aria-label="Business categories" className="border-b border-white/10 bg-[#0b0d0e] px-4 py-4 sm:px-6"><div className="mx-auto max-w-[1500px]"><p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Business categories</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{([
      { type: 'medical', title: 'Medical & Pharmacy', mark: '✚', tone: 'text-cyan-300' },
      { type: 'grocery', title: 'Grocery', mark: '◈', tone: 'text-emerald-300' },
      { type: 'clothing', title: 'Clothing', mark: '◇', tone: 'text-fuchsia-300' },
    ] as const).map((category) => { const business = memberships.find((item) => item.businessType === category.type); const current = activeWorkspace.businessType === category.type; const canCreate = !business && activeWorkspace.role === 'owner'; return <button key={category.type} type="button" disabled={!business && !canCreate} onClick={() => { if (business) { setMessage(''); void selectWorkspace(business); } else { setNewBusinessType(category.type); setNewBusinessName(category.type === 'grocery' ? 'FreshMart Grocery' : category.type === 'clothing' ? 'StyleHub Clothing' : 'My Pharmacy'); setShowCreateBusiness(true); setMessage(`${category.title} does not have a workspace yet. Review the suggested name above and choose Create business to set it up.`); } }} className={`flex min-w-0 items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${current ? 'border-lime-300/50 bg-[#182018] ring-1 ring-lime-300/15' : 'border-white/10 bg-[#111415] hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-55'}`}><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.06] text-2xl ${category.tone}`}>{category.mark}</span><span className="min-w-0"><strong className="block truncate text-sm text-white">{category.title}</strong><small className={`mt-1 block text-xs ${current ? 'text-lime-200' : business ? 'text-slate-400' : 'text-slate-500'}`}>{current ? 'Currently open' : business ? 'Open workspace' : canCreate ? 'Create workspace' : 'Ask the owner for access'}</small></span></button>; })}</div></div></section>}
    {showJoinForm && <form onSubmit={joinWorkspace} className="flex flex-wrap items-center justify-center gap-2 border-b border-white/10 bg-[#111415] px-4 py-3">
      <label className="sr-only" htmlFor="join-workspace-code">Workspace invite code</label>
      <input id="join-workspace-code" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Workspace invite code" className="w-64 max-w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <button disabled={busy || !inviteCode.trim()} className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Joining…' : 'Join'}</button>
    </form>}
    {message && <p role="status" className="bg-emerald-50 px-4 py-2 text-center text-xs text-emerald-900">{message}</p>}
    {showAllStock ? <UnifiedStaffStock memberships={memberships} onBack={() => setShowAllStock(false)} onOpenBusiness={(business) => { setShowAllStock(false); void selectWorkspace(business); }} /> : activeWorkspace.businessType && activeWorkspace.businessType !== 'medical' && activeWorkspace.businessId ? <BusinessConsole businessId={activeWorkspace.businessId} workspaceId={activeWorkspace.id} businessName={activeWorkspace.name} businessType={activeWorkspace.businessType} role={activeWorkspace.role} slug={activeWorkspace.businessSlug} businesses={memberships} onSelectBusiness={(business) => void selectWorkspace(business)}/> : <App
      initialWorkspaceData={workspaceData || undefined}
      workspace={{ id: activeWorkspace.id, userId: session.user.id, name: activeWorkspace.name, role: activeWorkspace.role, businessId: activeWorkspace.businessId, businessType: activeWorkspace.businessType, businessSlug: activeWorkspace.businessSlug }}
    />}
  </>;
};

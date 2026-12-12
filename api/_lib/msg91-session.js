import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const json = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
};

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 12000) throw new Error('Request too large');
  }
  return text ? JSON.parse(text) : {};
}

const normalizePhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
};

// Supabase's phone/password endpoint is gated by its phone SMS provider. MSG91
// already verified this number, so use a non-deliverable internal email alias
// for the Supabase password exchange and keep the verified phone on the user.
const phoneSessionEmail = (phone) => {
  const digits = normalizePhone(phone).replace(/\D/g, '');
  return `customer-${digits}@phone.medpoint.invalid`;
};

function customerAuthIdentity(identifier, user) {
  if (identifier.includes('@')) {
    return { loginEmail: identifier, attributes: { email: identifier, email_confirm: true } };
  }

  const confirmedEmail = user?.email_confirmed_at && user.email ? user.email.toLowerCase() : '';
  const loginEmail = confirmedEmail || phoneSessionEmail(identifier);
  return {
    loginEmail,
    attributes: {
      phone: identifier,
      phone_confirm: true,
      ...(!confirmedEmail ? { email: loginEmail, email_confirm: true } : {}),
    },
  };
}

async function findAuthUser(admin, identifier) {
  const normalized = identifier.includes('@') ? identifier.toLowerCase() : normalizePhone(identifier);
  const targetPhoneDigits = normalized.includes('@') ? '' : normalized.replace(/\D/g, '');
  const phoneAlias = normalized.includes('@') ? '' : phoneSessionEmail(normalized);
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error('Could not look up the customer account.');
    const match = data.users.find((user) => normalized.includes('@')
      ? user.email?.toLowerCase() === normalized
      : user.phone?.replace(/\D/g, '') === targetPhoneDigits
        || user.email?.toLowerCase() === phoneAlias
        || String(user.user_metadata?.verified_phone || '').replace(/\D/g, '') === targetPhoneDigits);
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
  throw new Error('Customer directory is too large to search safely.');
}

async function readVerifiedIdentifier(accessToken, authkey) {
  const response = await fetch('https://api.msg91.com/api/v5/widget/verifyAccessToken', {
    method: 'POST',
    headers: { authkey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ 'access-token': accessToken }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.type !== 'success') {
    throw new Error('MSG91 could not validate this verification. Please try again.');
  }
  const identifier = String(result.message || result.data?.identifier || result.data?.mobile || result.data?.email || '').trim();
  if (!identifier || (!identifier.includes('@') && !/^\+?\d{8,15}$/.test(identifier))) {
    throw new Error('MSG91 returned an invalid verified contact.');
  }
  return identifier.includes('@') ? identifier.toLowerCase() : normalizePhone(identifier);
}

async function findOrCreateCustomer(admin, identifier, password) {
  let user = await findAuthUser(admin, identifier);
  const isEmail = identifier.includes('@');
  if (user) {
    const { data: membership, error: membershipError } = await admin.from('workspace_members')
      .select('user_id').eq('user_id', user.id).limit(1);
    if (membershipError) {
      // Keep the access check fail-closed, but record enough non-secret detail
      // in Vercel Function Logs to identify a missing table, permissions issue,
      // or invalid server key without exposing database internals to customers.
      console.error('MSG91 customer workspace membership check failed', {
        code: membershipError.code || 'unknown',
        status: membershipError.status || null,
        message: membershipError.message || 'No database error message returned',
      });
      throw new Error('Customer access could not be verified. In Supabase, confirm the public.workspace_members table exists (apply SUPABASE_SETUP.sql if needed). In Vercel, confirm SUPABASE_SERVICE_ROLE_KEY is the server service_role key, then redeploy.');
    }
    if (membership?.length || (user.user_metadata?.account_type && user.user_metadata.account_type !== 'customer')) {
      throw new Error('This contact belongs to a staff or owner account. Please use a customer contact number or email.');
    }
  }
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      ...customerAuthIdentity(identifier, null).attributes,
      password,
      user_metadata: {
        account_type: 'customer',
        auth_provider: 'msg91',
        ...(!isEmail ? { verified_phone: identifier } : {}),
      },
    });
    if (error) {
      // A simultaneous sign-up may have won the unique constraint. Re-read, then update only an existing customer.
      user = await findAuthUser(admin, identifier);
      if (!user) throw new Error('Could not create the customer account.');
      const { data: membership, error: membershipError } = await admin.from('workspace_members')
        .select('user_id').eq('user_id', user.id).limit(1);
      if (membershipError) {
        console.error('MSG91 customer workspace membership check failed after account creation race', {
          code: membershipError.code || 'unknown',
          status: membershipError.status || null,
          message: membershipError.message || 'No database error message returned',
        });
        throw new Error('Customer access could not be verified. In Supabase, confirm the public.workspace_members table exists (apply SUPABASE_SETUP.sql if needed). In Vercel, confirm SUPABASE_SERVICE_ROLE_KEY is the server service_role key, then redeploy.');
      }
      if (membership?.length || (user.user_metadata?.account_type && user.user_metadata.account_type !== 'customer')) throw new Error('This contact belongs to a staff or owner account.');
    } else user = data.user;
  }
  if (user) {
    const { data, error } = await admin.auth.admin.updateUserById(user.id, {
      ...customerAuthIdentity(identifier, user).attributes,
      password,
      user_metadata: {
        ...user.user_metadata,
        account_type: 'customer',
        auth_provider: 'msg91',
        ...(!isEmail ? { verified_phone: identifier } : {}),
      },
    });
    if (error) throw new Error('Could not prepare the verified customer session.');
    user = data.user || user;
  }
  return { user, loginEmail: customerAuthIdentity(identifier, user).loginEmail };
}

export async function handleMsg91Session(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
  try {
    const body = await readBody(req);
    const accessToken = String(body.accessToken || '').trim();
    if (!accessToken || accessToken.length > 10000) return json(res, 400, { error: 'A valid MSG91 verification token is required.' });

    const authkey = process.env.MSG91_AUTHKEY;
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
    const bridgeSecret = process.env.MEDPOINT_MSG91_SESSION_SECRET;
    if (!authkey || !supabaseUrl || !serviceRoleKey || !publishableKey || !bridgeSecret) {
      return json(res, 503, { error: 'Customer OTP sign-in is not fully configured on the server yet.' });
    }

    const identifier = await readVerifiedIdentifier(accessToken, authkey);
    const password = createHmac('sha256', bridgeSecret).update(`medpoint-customer-session:${identifier}`).digest('hex');
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const customer = await findOrCreateCustomer(admin, identifier, password);

    const publicClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const credentials = { email: customer.loginEmail, password };
    const { data, error } = await publicClient.auth.signInWithPassword(credentials);
    if (error || !data.session) {
      console.error('MSG91 customer Supabase session exchange failed', {
        code: error?.code || error?.name || 'no-session',
        status: error?.status || null,
        message: error?.message || 'Supabase returned no session and no error message',
      });
      throw new Error('Supabase verified your contact but could not create the customer session. Check the Vercel Function Logs for the Supabase auth error.');
    }
    return json(res, 200, {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      token_type: data.session.token_type,
      user: {
        id: data.user.id,
        phone: data.user.phone || (identifier.includes('@') ? null : identifier),
        email: identifier.includes('@') ? data.user.email || identifier : null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Customer sign-in failed.';
    return json(res, 401, { error: message });
  }
}

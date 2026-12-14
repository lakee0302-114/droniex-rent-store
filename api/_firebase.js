// Server-only access to the Realtime Database, plus the staff login check. Files starting with "_" are not routes on Vercel.
// The functions sign in with a Google service account (env FIREBASE_SERVICE_ACCOUNT: the key file as JSON or base64),
// so the database rules can stay closed to everyone except staff.
const crypto = require('crypto');

const DB_BASE = () => process.env.FIREBASE_DB_URL || 'https://droniex-rent-store-default-rtdb.asia-southeast1.firebasedatabase.app';
const AUTH_BASE = () => process.env.FIREBASE_AUTH_API_BASE || 'https://identitytoolkit.googleapis.com';
const WEB_API_KEY = 'AIzaSyCksMhbBk0wIzXmmx-a1RJSmwRYWAqlPWg'; // public by design, the pages use the same one

let cached = { token: '', expires: 0, forAccount: '' };

function notConfigured() {
  const err = new Error('The server is not configured yet (FIREBASE_SERVICE_ACCOUNT is missing or invalid).');
  err.statusCode = 503;
  return err;
}

function serviceAccount() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) throw notConfigured();
  try {
    const account = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    if (account.client_email && account.private_key) return account;
  } catch {
    // Never log the parse error: it can quote part of the private key
  }
  throw notConfigured();
}

async function accessToken() {
  const account = serviceAccount();
  if (cached.token && cached.forAccount === account.client_email && Date.now() < cached.expires) return cached.token;

  const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: tokenUri,
    iat: now,
    exp: now + 3600
  })}`;
  let signature;
  try {
    signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
  } catch {
    throw notConfigured();
  }
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }).toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Service account sign-in failed (${res.status})`);
  cached = { token: data.access_token, forAccount: account.client_email, expires: Date.now() + (Number(data.expires_in || 3600) - 300) * 1000 };
  return cached.token;
}

async function dbRequest(path, { method = 'GET', body, headers = {} } = {}) {
  return fetch(`${DB_BASE()}/${path}.json`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}`, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

async function db(path, method = 'GET', body) {
  const res = await dbRequest(path, { method, body });
  if (!res.ok) throw new Error(`Database ${method} ${path} failed (${res.status})`);
  return res.json();
}

// Writes `value` only if nothing is stored at `path` yet. Returns false when someone else got there first.
async function createOnce(path, value) {
  const current = await dbRequest(path, { headers: { 'X-Firebase-ETag': 'true' } });
  if (!current.ok) throw new Error(`Database GET ${path} failed (${current.status})`);
  if ((await current.json()) !== null) return false;
  const res = await dbRequest(path, { method: 'PUT', body: value, headers: { 'if-match': current.headers.get('etag') } });
  if (res.status === 412) return false;
  if (!res.ok) throw new Error(`Database PUT ${path} failed (${res.status})`);
  return true;
}

// Returns the signed-in staff member for "Authorization: Bearer <Firebase ID token>", or null.
// Staff are the accounts listed under /admins/<uid>: true (only editable in the Firebase Console).
async function verifyAdmin(req) {
  const match = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || '');
  if (!match) return null;
  const res = await fetch(`${AUTH_BASE()}/v1/accounts:lookup?key=${WEB_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: match[1] })
  });
  if (!res.ok) return null;
  const user = ((await res.json()).users || [])[0];
  if (!user || user.disabled || !/^[\w-]+$/.test(user.localId || '')) return null;
  return (await db(`admins/${user.localId}`)) === true ? user : null;
}

module.exports = { db, createOnce, verifyAdmin };

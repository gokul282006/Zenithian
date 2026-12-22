import crypto from 'crypto';
import { getUserSigningSecret } from './auth.js';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function safeEqualSha256(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function getApprovedDeveloperEmails() {
  const list = [];
  const single = (process.env.DEV_EMAIL || '').trim().toLowerCase();
  if (single) list.push(single);
  const multi = (process.env.DEV_EMAILS || '').trim();
  if (multi) {
    for (const raw of multi.split(',')) {
      const em = raw.trim().toLowerCase();
      if (em && !list.includes(em)) list.push(em);
    }
  }
  return list;
}

export function getSigningSecret(devEmails, devPassword) {
  if (process.env.DEV_SESSION_SECRET) {
    return process.env.DEV_SESSION_SECRET;
  }
  const joined = Array.isArray(devEmails) ? devEmails.join(',') : String(devEmails || '');
  return crypto
    .createHash('sha256')
    .update(`${joined}:${devPassword}:terraciviq-dev-session-v1`)
    .digest('hex');
}

function signToken(email, secret) {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: `dev:${email.toLowerCase()}`,
      email,
      name: email.split('@')[0],
      role: 'developer',
      approved: true,
      iat: now,
      exp: now + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token, secret, expectedEmails) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  if (!safeEqualSha256(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }
    if (parsed.role !== 'developer' || parsed.approved !== true) {
      return null;
    }
    const allowedList = Array.isArray(expectedEmails)
      ? expectedEmails.map((e) => String(e || '').toLowerCase())
      : [String(expectedEmails || '').toLowerCase()];
    const emailMatch = allowedList.some((allowed) => safeEqualSha256(parsed.email.toLowerCase(), allowed));
    if (!emailMatch) {
      return null;
    }
    return {
      id: parsed.sub || `dev:${parsed.email.toLowerCase()}`,
      email: parsed.email,
      name: parsed.name || parsed.email.split('@')[0],
      role: 'developer',
      approved: true,
    };
  } catch {
    return null;
  }
}

function isNormalUserToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getUserSigningSecret())
    .update(payload)
    .digest('base64url');
  if (!safeEqualSha256(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > parsed.exp) return null;
    if (parsed.role === 'user') return { email: parsed.email, role: 'user' };
    return null;
  } catch {
    return null;
  }
}

export function verifyDeveloperRequest(req) {
  const approvedEmails = getApprovedDeveloperEmails();
  const devPassword = process.env.DEV_PASSWORD || '';
  if (!approvedEmails.length || !devPassword) {
    return { ok: false, status: 503, error: 'Developer authentication is not configured on the server.' };
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required — please sign in at /developer/login.' };
  }

  const secret = getSigningSecret(approvedEmails, devPassword);
  const verified = verifyToken(token, secret, approvedEmails);
  if (verified) {
    return { ok: true, user: verified, token };
  }

  const normalUser = isNormalUserToken(token);
  if (normalUser) {
    return {
      ok: false,
      status: 403,
      forbidden: true,
      email: normalUser.email,
      error: 'Access denied — only approved developer accounts may access the Developer Portal.',
    };
  }

  return { ok: false, status: 401, error: 'Invalid or expired developer session.' };
}

export function getBackendBase() {
  const raw = (process.env.VITE_API_URL || process.env.BACKEND_API_URL || 'https://zenithian-backend.onrender.com').replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export function extractClientInfo(req) {
  const fwd = req.headers['x-forwarded-for'] || '';
  const ip =
    (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
    req.headers['x-real-ip'] ||
    'unknown';
  const decode = (v) => {
    try {
      return v ? decodeURIComponent(String(v)) : '';
    } catch {
      return String(v || '');
    }
  };
  const city = decode(req.headers['x-vercel-ip-city']);
  const region = decode(req.headers['x-vercel-ip-country-region']);
  const country = decode(req.headers['x-vercel-ip-country']);
  const location = [city, region, country].filter(Boolean).join(', ') || 'Unknown region';
  const userAgent = String(req.headers['user-agent'] || 'Unknown').slice(0, 240);
  return { ip, location, userAgent };
}

export async function logSecurityEvent({ event, email, req }) {
  const { ip, location, userAgent } = extractClientInfo(req);
  const entry = {
    id: crypto.randomBytes(6).toString('hex'),
    timestamp: new Date().toISOString(),
    event,
    email,
    ip,
    location,
    user_agent: userAgent,
  };
  if (!globalThis.__zenithianAuditStore) globalThis.__zenithianAuditStore = [];
  globalThis.__zenithianAuditStore.unshift(entry);
  if (globalThis.__zenithianAuditStore.length > 200) globalThis.__zenithianAuditStore.pop();

  const backendBase = getBackendBase();
  const monitorKey = (process.env.DEV_MONITOR_SECRET || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    await fetch(`${backendBase}/dev/log-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(monitorKey ? { 'x-dev-monitor-key': monitorKey } : {}),
      },
      body: JSON.stringify(entry),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking audit dispatch
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const approvedEmails = getApprovedDeveloperEmails();
  const devPassword = process.env.DEV_PASSWORD || '';

  if (!approvedEmails.length || !devPassword) {
    return res.status(503).json({
      success: false,
      error: 'Developer authentication is not configured on the server.',
    });
  }

  const secret = getSigningSecret(approvedEmails, devPassword);

  if (req.method === 'GET') {
    const auth = verifyDeveloperRequest(req);
    if (!auth.ok) {
      if (auth.forbidden) {
        await logSecurityEvent({ event: 'DEV_ACCESS_DENIED', email: auth.email || 'user', req });
        return res.status(403).json({ authenticated: false, forbidden: true, error: auth.error });
      }
      return res.status(200).json({ authenticated: false });
    }
    return res.status(200).json({ authenticated: true, user: auth.user });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Developer email and password are required.',
      });
    }

    let matchedEmail = '';
    for (const allowed of approvedEmails) {
      if (safeEqualSha256(email, allowed)) {
        matchedEmail = allowed;
      }
    }
    const passwordMatch = safeEqualSha256(password, devPassword);

    if (!matchedEmail || !passwordMatch) {
      await logSecurityEvent({ event: 'LOGIN_FAILED', email, req });
      return res.status(401).json({
        success: false,
        error: 'Invalid developer credentials or unapproved account.',
      });
    }

    await logSecurityEvent({ event: 'LOGIN_SUCCESS', email: matchedEmail, req });
    const token = signToken(matchedEmail, secret);
    return res.status(200).json({
      success: true,
      token,
      user: {
        id: `dev:${matchedEmail}`,
        email: matchedEmail,
        name: matchedEmail.split('@')[0],
        role: 'developer',
        approved: true,
      },
    });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

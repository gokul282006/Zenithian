import crypto from 'crypto';
import { get, put } from '@vercel/blob';

const USER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Hot lambda cache backed by Private Vercel Blob (persistent across all lambdas & deploys).
const globalStore = globalThis.__zenithianUserStore || { users: new Map() };
globalThis.__zenithianUserStore = globalStore;

function hasBlobStorage() {
  return Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim() || (process.env.BLOB_STORE_ID || '').trim());
}

function userBlobPath(email) {
  const digest = crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex');
  return `auth-users/${digest}.json`;
}

async function loadUserByEmail(email) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail) return null;

  if (hasBlobStorage()) {
    try {
      const result = await get(userBlobPath(normEmail), {
        access: 'private',
        useCache: false,
      });
      if (result && result.statusCode === 200 && result.stream) {
        const parsed = await new Response(result.stream).json().catch(() => null);
        if (parsed && parsed.email) {
          globalStore.users.set(normEmail, parsed);
          return parsed;
        }
      }
      if (result === null) {
        return globalStore.users.get(normEmail) || null;
      }
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (!msg.includes('not found') && !msg.includes('404')) {
        console.error('Blob user read fallback:', err?.message || err);
      }
    }
  }

  return globalStore.users.get(normEmail) || null;
}

async function saveUserRecord(user) {
  const normEmail = String(user?.email || '').trim().toLowerCase();
  if (!normEmail) return;
  const record = { ...user, email: normEmail };
  globalStore.users.set(normEmail, record);

  if (hasBlobStorage()) {
    await put(userBlobPath(normEmail), JSON.stringify(record), {
      access: 'private',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  }
}

function safeEqualSha256(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function getUserSigningSecret() {
  if ((process.env.USER_SESSION_SECRET || '').trim()) {
    return process.env.USER_SESSION_SECRET.trim();
  }
  const base = (
    process.env.DEV_SESSION_SECRET ||
    process.env.DEV_MONITOR_SECRET ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    process.env.DEV_PASSWORD ||
    ''
  ).trim();
  if (base) {
    return crypto.createHash('sha256').update(`${base}:zenithian-user-jwt-v1`).digest('hex');
  }
  if (!globalThis.__zenithianUserFallbackSecret) {
    globalThis.__zenithianUserFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__zenithianUserFallbackSecret;
}

export function getBackendBase() {
  const raw = (process.env.VITE_API_URL || process.env.BACKEND_API_URL || 'https://zenithian-backend.onrender.com').replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  try {
    const [scheme, salt, expectedHex] = String(storedHash || '').split('$');
    if (scheme !== 'scrypt' || !salt || !expectedHex) return false;
    const derived = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signUserToken(user) {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: 'user',
      iat: now,
      exp: now + USER_TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getUserSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUserToken(token) {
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
    if (parsed.role !== 'user') return null;
    return {
      id: parsed.sub,
      email: parsed.email,
      name: parsed.name || parsed.email.split('@')[0],
      role: 'user',
    };
  } catch {
    return null;
  }
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: 'user',
    status: user.status || 'active',
    created_at: user.created_at,
    last_login_at: user.last_login_at,
  };
}

function extractIp(req) {
  const fwd = req.headers['x-forwarded-for'] || '';
  return (
    (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
    req.headers['x-real-ip'] ||
    'unknown'
  );
}

async function tryProxyToBackend(path, method, body, token, timeoutMs = 4000) {
  const backendBase = getBackendBase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${backendBase}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (data && typeof res.status === 'number') {
      return { reached: true, status: res.status, data };
    }
    return { reached: false };
  } catch {
    return { reached: false };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(200).json({ authenticated: false });
    }

    const verified = verifyUserToken(token);
    if (verified) {
      const record = await loadUserByEmail(verified.email);
      if (record && record.status === 'suspended') {
        return res.status(200).json({ authenticated: false });
      }
      return res.status(200).json({
        authenticated: true,
        user: record ? sanitizeUser(record) : verified,
      });
    }

    // Legacy fallback if session token came from Render directly
    const proxied = await tryProxyToBackend('/auth/me', 'GET', null, token, 3500);
    if (proxied.reached && proxied.status === 200 && proxied.data?.authenticated) {
      return res.status(200).json(proxied.data);
    }

    return res.status(200).json({ authenticated: false });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const action = String(body.action || 'login').toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();

    if (action === 'logout') {
      return res.status(200).json({ success: true });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      return res.status(400).json({
        success: false,
        error: 'A valid email address and password are required.',
      });
    }

    if (action === 'register') {
      if (password.length < 8) {
        return res.status(400).json({
          success: false,
          error: 'Password must be at least 8 characters long.',
        });
      }
      if (name.length < 2) {
        return res.status(400).json({
          success: false,
          error: 'Please enter your full name (at least 2 characters).',
        });
      }

      const existing = await loadUserByEmail(email);
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'An account with this email already exists. Please sign in instead.',
        });
      }

      const now = new Date().toISOString();
      const user = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        name,
        email,
        role: 'user',
        status: 'active',
        password_hash: hashPassword(password),
        created_at: now,
        last_login_at: now,
        last_ip: extractIp(req),
      };

      try {
        await saveUserRecord(user);
      } catch (err) {
        console.error('Failed to persist user record:', err?.message || err);
        return res.status(503).json({
          success: false,
          error: 'Unable to save new account right now. Please try again.',
        });
      }

      // Best-effort sync to Render backend telemetry (short timeout so cold starts never block)
      await tryProxyToBackend('/auth/register', 'POST', { name, email, password }, null, 1200).catch(() => {});

      const token = signUserToken(user);
      return res.status(201).json({
        success: true,
        token,
        user: sanitizeUser(user),
      });
    }

    if (action === 'login') {
      // Server-side approved developer credential check (timing-safe, env-var backed only).
      const devEmails = [];
      const singleDev = (process.env.DEV_EMAIL || '').trim().toLowerCase();
      if (singleDev) devEmails.push(singleDev);
      const multiDev = (process.env.DEV_EMAILS || '').trim();
      if (multiDev) {
        for (const part of multiDev.split(',')) {
          const em = part.trim().toLowerCase();
          if (em && !devEmails.includes(em)) devEmails.push(em);
        }
      }
      const devPassword = process.env.DEV_PASSWORD || '';
      if (devEmails.length && devPassword) {
        let matchedDevEmail = '';
        for (const allowed of devEmails) {
          if (safeEqualSha256(email, allowed)) {
            matchedDevEmail = allowed;
          }
        }
        if (matchedDevEmail && safeEqualSha256(password, devPassword)) {
          const devSecret = process.env.DEV_SESSION_SECRET
            ? process.env.DEV_SESSION_SECRET
            : crypto
                .createHash('sha256')
                .update(`${devEmails.join(',')}:${devPassword}:zenithian-dev-session-v1`)
                .digest('hex');
          const now = Date.now();
          const devPayload = Buffer.from(
            JSON.stringify({
              sub: `dev:${matchedDevEmail}`,
              email: matchedDevEmail,
              name: matchedDevEmail.split('@')[0],
              role: 'developer',
              approved: true,
              iat: now,
              exp: now + 12 * 60 * 60 * 1000,
            })
          ).toString('base64url');
          const devSig = crypto
            .createHmac('sha256', devSecret)
            .update(devPayload)
            .digest('base64url');
          const devToken = `${devPayload}.${devSig}`;
          return res.status(200).json({
            success: true,
            token: devToken,
            redirect: '/developer/dashboard',
            user: {
              id: `dev:${matchedDevEmail}`,
              email: matchedDevEmail,
              name: matchedDevEmail.split('@')[0],
              role: 'developer',
              approved: true,
            },
          });
        }
      }

      // 1. Primary persistent store lookup (Private Vercel Blob across all instances & deploys)
      let user = await loadUserByEmail(email);

      // 2. Seamless migration fallback: if user registered earlier on warm Render backend before Blob store existed
      if (!user) {
        const proxied = await tryProxyToBackend('/auth/login', 'POST', { email, password }, null, 4500);
        if (proxied.reached && proxied.status === 200 && proxied.data?.success && proxied.data?.user) {
          const now = new Date().toISOString();
          user = {
            id: proxied.data.user.id || `usr_${crypto.randomBytes(8).toString('hex')}`,
            name: proxied.data.user.name || email.split('@')[0],
            email,
            role: 'user',
            status: proxied.data.user.status || 'active',
            password_hash: hashPassword(password),
            created_at: proxied.data.user.created_at || now,
            last_login_at: now,
            last_ip: extractIp(req),
          };
          await saveUserRecord(user).catch(() => {});
        } else if (proxied.reached && proxied.status === 403) {
          return res.status(403).json({
            success: false,
            error: proxied.data?.detail || 'This account has been suspended by an administrator.',
          });
        }
      }

      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({
          success: false,
          error: 'Invalid email or password.',
        });
      }

      if (user.status === 'suspended') {
        return res.status(403).json({
          success: false,
          error: 'This account has been suspended by an administrator.',
        });
      }

      user.last_login_at = new Date().toISOString();
      user.last_ip = extractIp(req);
      await saveUserRecord(user).catch(() => {});

      const token = signUserToken(user);
      return res.status(200).json({
        success: true,
        token,
        user: sanitizeUser(user),
      });
    }

    return res.status(400).json({ success: false, error: 'Unsupported auth action.' });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

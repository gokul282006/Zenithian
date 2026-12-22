import { extractClientInfo, getBackendBase } from './dev-auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const body = req.body || {};
  const path = String(body.path || '/').slice(0, 200);
  const referrer = String(body.referrer || 'Direct').slice(0, 240);
  const { ip, location, userAgent } = extractClientInfo(req);

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    path,
    referrer,
    ip,
    location,
    user_agent: userAgent,
  };
  if (!globalThis.__zenithianVisitorStore) globalThis.__zenithianVisitorStore = [];
  globalThis.__zenithianVisitorStore.unshift(entry);
  if (globalThis.__zenithianVisitorStore.length > 500) globalThis.__zenithianVisitorStore.pop();

  const backendBase = getBackendBase();
  const monitorKey = (process.env.DEV_MONITOR_SECRET || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    await fetch(`${backendBase}/dev/log-visit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(monitorKey ? { 'x-dev-monitor-key': monitorKey } : {}),
      },
      body: JSON.stringify(entry),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking: visitor access logging should never break navigation
  } finally {
    clearTimeout(timer);
  }

  return res.status(200).json({ ok: true });
}

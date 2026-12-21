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
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        path,
        referrer,
        ip,
        location,
        user_agent: userAgent,
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking: visitor access logging should never break navigation
  } finally {
    clearTimeout(timer);
  }

  return res.status(200).json({ ok: true });
}

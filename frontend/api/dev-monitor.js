import { extractClientInfo, getBackendBase, getSigningSecret, verifyToken } from './dev-auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const devEmail = (process.env.DEV_EMAIL || '').trim();
  const devPassword = process.env.DEV_PASSWORD || '';
  if (!devEmail || !devPassword) {
    return res.status(503).json({ success: false, error: 'Developer authentication not configured.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const secret = getSigningSecret(devEmail, devPassword);
  const verified = verifyToken(token, secret, devEmail);

  if (!verified) {
    return res.status(401).json({ success: false, error: 'Unauthorized — developer sign-in required.' });
  }

  const backendBase = getBackendBase();
  const monitorKey = (process.env.DEV_MONITOR_SECRET || '').trim();
  const currentClient = extractClientInfo(req);

  try {
    const r = await fetch(`${backendBase}/dev/activity`, {
      method: 'GET',
      headers: {
        ...(monitorKey ? { 'x-dev-monitor-key': monitorKey } : {}),
      },
      cache: 'no-store',
    });

    if (!r.ok) {
      return res.status(502).json({
        success: false,
        error: `Backend activity endpoint returned ${r.status}.`,
        current_session: currentClient,
      });
    }

    const data = await r.json();
    return res.status(200).json({
      success: true,
      complaints: Array.isArray(data.complaints) ? data.complaints : [],
      login_logs: Array.isArray(data.login_logs) ? data.login_logs : [],
      visitor_logs: Array.isArray(data.visitor_logs) ? data.visitor_logs : [],
      server_time: data.server_time || new Date().toISOString(),
      current_session: currentClient,
    });
  } catch {
    return res.status(502).json({
      success: false,
      error: 'Activity backend is temporarily unreachable (cold start). Auto-retrying...',
      current_session: currentClient,
    });
  }
}

import {
  extractClientInfo,
  getApprovedDeveloperEmails,
  getBackendBase,
  logSecurityEvent,
  verifyDeveloperRequest,
} from './dev-auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const auth = verifyDeveloperRequest(req);
  if (!auth.ok) {
    if (auth.forbidden) {
      await logSecurityEvent({ event: 'DEV_ACCESS_DENIED', email: auth.email || 'user', req });
    }
    return res.status(auth.status).json({
      success: false,
      forbidden: Boolean(auth.forbidden),
      error: auth.error,
    });
  }

  const backendBase = getBackendBase();
  const monitorKey = (process.env.DEV_MONITOR_SECRET || '').trim();
  const currentClient = extractClientInfo(req);
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${auth.token}`,
    ...(monitorKey ? { 'x-dev-monitor-key': monitorKey } : {}),
  };

  if (req.method === 'PATCH' || req.method === 'POST') {
    const body = req.body || {};
    const action = String(body.action || '');

    if (action === 'update_user_status' && body.user_id && body.status) {
      try {
        const r = await fetch(`${backendBase}/dev/users/${encodeURIComponent(body.user_id)}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ status: body.status }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          return res.status(r.status).json({ success: false, error: data.detail || 'Could not update user status.' });
        }
        await logSecurityEvent({
          event: body.status === 'suspended' ? 'USER_SUSPENDED' : 'USER_ACTIVATED',
          email: `${auth.user.email} -> ${data.user?.email || body.user_id}`,
          req,
        });
        return res.status(200).json({ success: true, user: data.user });
      } catch {
        return res.status(502).json({ success: false, error: 'Backend unreachable while updating user status.' });
      }
    }

    if (action === 'update_ai_config' && body.config) {
      try {
        const r = await fetch(`${backendBase}/dev/ai-config`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(body.config),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          return res.status(r.status).json({ success: false, error: data.detail || 'Could not save AI configuration.' });
        }
        await logSecurityEvent({ event: 'AI_CONFIG_UPDATED', email: auth.user.email, req });
        return res.status(200).json({ success: true, ai_config: data.ai_config });
      } catch {
        return res.status(502).json({ success: false, error: 'Backend unreachable while saving AI config.' });
      }
    }

    if (action === 'update_complaint_status' && body.case_id && body.status) {
      try {
        const r = await fetch(`${backendBase}/dev/complaints/${encodeURIComponent(body.case_id)}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ status: body.status, admin_notes: body.admin_notes || '' }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          return res.status(r.status).json({ success: false, error: data.detail || 'Could not update complaint status.' });
        }
        return res.status(200).json({ success: true, complaint: data.complaint });
      } catch {
        return res.status(502).json({ success: false, error: 'Backend unreachable while updating complaint.' });
      }
    }

    if (action === 'create_backup') {
      try {
        const r = await fetch(`${backendBase}/dev/backup`, {
          method: 'POST',
          headers: authHeaders,
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          return res.status(r.status).json({ success: false, error: data.detail || 'Could not create database backup.' });
        }
        return res.status(200).json({ success: true, backup: data.backup, backups: data.backups });
      } catch {
        return res.status(502).json({ success: false, error: 'Backend unreachable while creating backup.' });
      }
    }

    return res.status(400).json({ success: false, error: 'Unknown developer action.' });
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const fallbackUsers = [];
  if (globalThis.__zenithianUserStore?.users) {
    for (const u of globalThis.__zenithianUserStore.users.values()) {
      fallbackUsers.push({
        id: u.id,
        name: u.name,
        email: u.email,
        role: 'user',
        status: u.status || 'active',
        created_at: u.created_at,
        last_login_at: u.last_login_at,
        last_ip: u.last_ip || 'unknown',
      });
    }
  }
  const fallbackVisitors = Array.isArray(globalThis.__zenithianVisitorStore) ? globalThis.__zenithianVisitorStore : [];
  const fallbackAudit = Array.isArray(globalThis.__zenithianAuditStore) ? globalThis.__zenithianAuditStore : [];

  try {
    const r = await fetch(`${backendBase}/dev/activity`, {
      method: 'GET',
      headers: authHeaders,
      cache: 'no-store',
    });

    if (!r.ok) {
      // Return verified Vercel-edge telemetry instead of failing blank when Render secret isn't synced yet
      const hint =
        r.status === 401
          ? 'Render backend returned 401 — set matching DEV_MONITOR_SECRET (or DEV_EMAIL + DEV_PASSWORD) on both Vercel and Render to sync full SQLite logs. Showing edge logs in the meantime.'
          : `Backend activity endpoint returned ${r.status}. Showing edge logs in the meantime.`;
      return res.status(200).json({
        success: true,
        source: 'edge-fallback',
        sync_warning: hint,
        complaints: [],
        login_logs: fallbackAudit,
        visitor_logs: fallbackVisitors,
        users: fallbackUsers,
        approved_developers: getApprovedDeveloperEmails(),
        ai_config: null,
        telemetry: null,
        database: null,
        backups: [],
        server_time: new Date().toISOString(),
        current_session: currentClient,
      });
    }

    const data = await r.json();
    return res.status(200).json({
      success: true,
      source: 'backend',
      complaints: Array.isArray(data.complaints) ? data.complaints : [],
      login_logs: Array.isArray(data.login_logs) && data.login_logs.length > 0 ? data.login_logs : fallbackAudit,
      visitor_logs: Array.isArray(data.visitor_logs) && data.visitor_logs.length > 0 ? data.visitor_logs : fallbackVisitors,
      users: Array.isArray(data.users) && data.users.length > 0 ? data.users : fallbackUsers,
      approved_developers: getApprovedDeveloperEmails(),
      ai_config: data.ai_config || null,
      telemetry: data.telemetry || null,
      database: data.database || null,
      backups: Array.isArray(data.backups) ? data.backups : [],
      server_time: data.server_time || new Date().toISOString(),
      current_session: currentClient,
    });
  } catch {
    return res.status(200).json({
      success: true,
      source: 'edge-fallback',
      sync_warning: 'Render backend is waking up (cold start). Showing edge logs until it reconnects automatically.',
      complaints: [],
      login_logs: fallbackAudit,
      visitor_logs: fallbackVisitors,
      users: fallbackUsers,
      approved_developers: getApprovedDeveloperEmails(),
      ai_config: null,
      telemetry: null,
      database: null,
      backups: [],
      server_time: new Date().toISOString(),
      current_session: currentClient,
    });
  }
}

import {
  appendAuditEntry,
  createCloudBackup,
  getEdgeTelemetrySummary,
  hasBlobStorage,
  listAuditEntries,
  listBackupsMetadata,
  listComplaintRecords,
  listStoredUsers,
  listVisitEntries,
  loadAiConfig,
  recordEdgeTelemetrySample,
  saveAiConfig,
  updateComplaintRecord,
  updateStoredUserStatus,
} from '../lib/blobStore.js';
import {
  extractClientInfo,
  getApprovedDeveloperEmails,
  getBackendBase,
  logSecurityEvent,
  verifyDeveloperRequest,
} from './dev-auth.js';

function mergeByKey(primary, secondary, keyFn) {
  const map = new Map();
  for (const item of secondary || []) {
    const k = keyFn(item);
    if (k) map.set(k, item);
  }
  for (const item of primary || []) {
    const k = keyFn(item);
    if (k) map.set(k, { ...(map.get(k) || {}), ...item });
  }
  return Array.from(map.values());
}

async function probeBackendLatency(backendBase) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const r = await fetch(`${backendBase}/health`, { signal: controller.signal, cache: 'no-store' });
    const ms = Date.now() - start;
    recordEdgeTelemetrySample(ms, r.status);
    return r.ok ? ms : null;
  } catch {
    recordEdgeTelemetrySample(Date.now() - start, 502);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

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
      const updatedUser = await updateStoredUserStatus(body.user_id, body.status).catch(() => null);
      let backendUser = null;
      try {
        const r = await fetch(`${backendBase}/dev/users/${encodeURIComponent(body.user_id)}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ status: body.status }),
        });
        if (r.ok) {
          const data = await r.json().catch(() => ({}));
          backendUser = data.user || null;
        }
      } catch {
        // Ignore backend error when cloud Blob already persisted the status update
      }

      const finalUser = updatedUser || backendUser;
      if (!finalUser) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }
      await logSecurityEvent({
        event: body.status === 'suspended' ? 'USER_SUSPENDED' : 'USER_ACTIVATED',
        email: `${auth.user.email} -> ${finalUser.email || body.user_id}`,
        req,
      });
      return res.status(200).json({ success: true, user: finalUser });
    }

    if (action === 'update_ai_config' && body.config) {
      const savedBlobConfig = await saveAiConfig(body.config, auth.user.email).catch(() => null);
      let backendConfig = null;
      try {
        const r = await fetch(`${backendBase}/dev/ai-config`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(body.config),
        });
        if (r.ok) {
          const data = await r.json().catch(() => ({}));
          backendConfig = data.ai_config || null;
        }
      } catch {
        // Blob config remains active source of truth
      }

      await logSecurityEvent({ event: 'AI_CONFIG_UPDATED', email: auth.user.email, req });
      return res.status(200).json({ success: true, ai_config: backendConfig || savedBlobConfig || body.config });
    }

    if (action === 'update_complaint_status' && body.case_id && body.status) {
      const updatedBlobComplaint = await updateComplaintRecord(
        body.case_id,
        body.status,
        body.admin_notes || '',
        auth.user.email
      ).catch(() => null);

      let backendComplaint = null;
      try {
        const r = await fetch(`${backendBase}/dev/complaints/${encodeURIComponent(body.case_id)}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ status: body.status, admin_notes: body.admin_notes || '' }),
        });
        if (r.ok) {
          const data = await r.json().catch(() => ({}));
          backendComplaint = data.complaint || null;
        }
      } catch {
        // Blob complaint update already saved
      }

      const finalComplaint = updatedBlobComplaint || backendComplaint;
      if (!finalComplaint) {
        return res.status(404).json({ success: false, error: 'Complaint tracking ID not found.' });
      }
      await appendAuditEntry({
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        event: 'COMPLAINT_REVIEWED',
        email: `${auth.user.email} -> ${body.case_id} (${body.status})`,
        ip: currentClient.ip,
        location: currentClient.location,
        user_agent: currentClient.userAgent,
      }).catch(() => {});
      return res.status(200).json({ success: true, complaint: finalComplaint });
    }

    if (action === 'create_backup') {
      try {
        const result = await createCloudBackup(auth.user.email);
        await logSecurityEvent({ event: 'DB_BACKUP_CREATED', email: auth.user.email, req });
        return res.status(200).json({ success: true, backup: result.backup, backups: result.backups });
      } catch (err) {
        return res.status(502).json({ success: false, error: err?.message || 'Could not create cloud database backup.' });
      }
    }

    return res.status(400).json({ success: false, error: 'Unknown developer action.' });
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // Always load persistent Private Vercel Blob telemetry + records in parallel
  const [usersRes, visitsRes, auditRes, complaintsRes, blobAiConfig, blobBackups, latencyMs] = await Promise.all([
    listStoredUsers(100),
    listVisitEntries(80),
    listAuditEntries(80),
    listComplaintRecords(60),
    loadAiConfig(),
    listBackupsMetadata(20),
    probeBackendLatency(backendBase),
  ]);

  let backendData = null;
  let syncWarning = '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const r = await fetch(`${backendBase}/dev/activity`, {
      method: 'GET',
      headers: authHeaders,
      cache: 'no-store',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (r.ok) {
      backendData = await r.json().catch(() => null);
    } else if (!hasBlobStorage()) {
      syncWarning =
        r.status === 401
          ? 'Render backend returned 401 — showing edge logs only.'
          : `Backend activity endpoint returned ${r.status}.`;
    }
  } catch {
    if (!hasBlobStorage()) {
      syncWarning = 'Render backend is waking up (cold start). Showing edge logs.';
    }
  }

  const users = mergeByKey(usersRes.users, backendData?.users, (u) => (u?.email ? u.email.toLowerCase() : u?.id));
  users.sort((a, b) =>
    String(b.last_login_at || b.created_at || '').localeCompare(String(a.last_login_at || a.created_at || ''))
  );

  const visitorLogs = mergeByKey(visitsRes.visits, backendData?.visitor_logs, (v) => v?.id || `${v?.timestamp}-${v?.path}`);
  visitorLogs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

  const loginLogs = mergeByKey(auditRes.logs, backendData?.login_logs, (l) => l?.id || `${l?.timestamp}-${l?.event}-${l?.email}`);
  loginLogs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

  const complaints = mergeByKey(complaintsRes.complaints, backendData?.complaints, (c) => c?.case_id);
  complaints.sort((a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')));

  const blobBytes =
    Number(usersRes.totalBytes || 0) +
    Number(visitsRes.totalBytes || 0) +
    Number(auditRes.totalBytes || 0) +
    Number(complaintsRes.totalBytes || 0);

  const database = backendData?.database || {
    engine: hasBlobStorage() ? 'Vercel Private Blob' : 'Edge Memory',
    size_bytes: Math.max(blobBytes, (users.length + visitorLogs.length + loginLogs.length + complaints.length) * 320),
    tables: {
      users: users.length,
      visits: visitorLogs.length,
      audit: loginLogs.length,
      complaints: complaints.length,
    },
  };

  const telemetry = backendData?.telemetry || getEdgeTelemetrySummary(latencyMs);
  const backups = Array.isArray(blobBackups) && blobBackups.length > 0 ? blobBackups : (backendData?.backups || []);

  return res.status(200).json({
    success: true,
    source: backendData ? 'hybrid' : (hasBlobStorage() ? 'vercel-blob' : 'edge-fallback'),
    sync_warning: syncWarning,
    complaints,
    login_logs: loginLogs,
    visitor_logs: visitorLogs,
    users,
    approved_developers: getApprovedDeveloperEmails(),
    ai_config: blobAiConfig || backendData?.ai_config || null,
    telemetry,
    database,
    backups,
    server_time: new Date().toISOString(),
    current_session: currentClient,
  });
}

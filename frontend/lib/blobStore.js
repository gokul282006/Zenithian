import crypto from 'crypto';
import { get, list, put } from '@vercel/blob';

const globalCache = globalThis.__zenithianBlobFallback || {
  users: new Map(),
  visits: [],
  audit: [],
  complaints: [],
  aiConfig: null,
  backups: [],
  totalRequests: 0,
  totalLatencyMs: 0,
  error5xx: 0,
  rateLimited: 0,
};
globalThis.__zenithianBlobFallback = globalCache;
// Share user map alias with legacy global store reference
globalThis.__zenithianUserStore = globalThis.__zenithianUserStore || { users: globalCache.users };

export function hasBlobStorage() {
  return Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim() || (process.env.BLOB_STORE_ID || '').trim());
}

function reverseTimestampPrefix(isoOrNow) {
  const ms = isoOrNow ? Date.parse(isoOrNow) || Date.now() : Date.now();
  return String(Math.max(0, 9999999999999 - ms)).padStart(13, '0');
}

export function userBlobPath(email) {
  const digest = crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex');
  return `auth-users/${digest}.json`;
}

export async function readPrivateJson(pathname) {
  if (!hasBlobStorage()) return null;
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (result && result.statusCode === 200 && result.stream) {
      return await new Response(result.stream).json().catch(() => null);
    }
    return null;
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (!msg.includes('not found') && !msg.includes('404')) {
      console.error(`Blob read error (${pathname}):`, err?.message || err);
    }
    return null;
  }
}

export async function writePrivateJson(pathname, data) {
  if (!hasBlobStorage()) return null;
  return put(pathname, JSON.stringify(data), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

async function listJsonCollection(prefix, limit = 60) {
  if (!hasBlobStorage()) return { items: [], totalBytes: 0 };
  try {
    const listing = await list({ prefix, limit });
    const blobs = Array.isArray(listing?.blobs) ? listing.blobs : [];
    const totalBytes = blobs.reduce((sum, b) => sum + Number(b.size || 0), 0);
    const items = await Promise.all(blobs.map((b) => readPrivateJson(b.pathname)));
    return {
      items: items.filter(Boolean),
      totalBytes,
    };
  } catch (err) {
    console.error(`Blob list error (${prefix}):`, err?.message || err);
    return { items: [], totalBytes: 0 };
  }
}

export async function loadUserByEmail(email) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail) return null;
  const fromBlob = await readPrivateJson(userBlobPath(normEmail));
  if (fromBlob?.email) {
    globalCache.users.set(normEmail, fromBlob);
    return fromBlob;
  }
  return globalCache.users.get(normEmail) || null;
}

export async function saveUserRecord(user) {
  const normEmail = String(user?.email || '').trim().toLowerCase();
  if (!normEmail) return;
  const record = { ...user, email: normEmail };
  globalCache.users.set(normEmail, record);
  await writePrivateJson(userBlobPath(normEmail), record);
}

export async function listStoredUsers(limit = 100) {
  const { items, totalBytes } = await listJsonCollection('auth-users/', limit);
  const byEmail = new Map();
  for (const u of globalCache.users.values()) {
    if (u?.email) byEmail.set(u.email.toLowerCase(), u);
  }
  for (const u of items) {
    if (u?.email) byEmail.set(u.email.toLowerCase(), u);
  }
  const safe = Array.from(byEmail.values()).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: 'user',
    status: u.status || 'active',
    created_at: u.created_at,
    last_login_at: u.last_login_at,
    last_ip: u.last_ip || 'unknown',
  }));
  safe.sort((a, b) => String(b.last_login_at || b.created_at || '').localeCompare(String(a.last_login_at || a.created_at || '')));
  return { users: safe, totalBytes };
}

export async function updateStoredUserStatus(userId, status) {
  const { users } = await listStoredUsers(200);
  const match = users.find((u) => u.id === userId);
  if (!match) return null;
  const full = (await loadUserByEmail(match.email)) || match;
  const updated = { ...full, status };
  await saveUserRecord(updated);
  const { password_hash: _ph, ...safe } = updated;
  return safe;
}

export async function appendVisitEntry(entry) {
  globalCache.visits.unshift(entry);
  if (globalCache.visits.length > 200) globalCache.visits.pop();
  globalCache.totalRequests += 1;

  if (hasBlobStorage()) {
    const rev = reverseTimestampPrefix(entry.timestamp);
    await writePrivateJson(`telemetry/visits/${rev}_${entry.id}.json`, entry).catch(() => {});
  }
}

export async function listVisitEntries(limit = 80) {
  const { items, totalBytes } = await listJsonCollection('telemetry/visits/', limit);
  const byId = new Map();
  for (const v of globalCache.visits) {
    if (v?.id) byId.set(v.id, v);
  }
  for (const v of items) {
    if (v?.id) byId.set(v.id, v);
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
  );
  return { visits: merged.slice(0, limit), totalBytes };
}

export async function appendAuditEntry(entry) {
  globalCache.audit.unshift(entry);
  if (globalCache.audit.length > 200) globalCache.audit.pop();

  if (hasBlobStorage()) {
    const rev = reverseTimestampPrefix(entry.timestamp);
    await writePrivateJson(`telemetry/audit/${rev}_${entry.id}.json`, entry).catch(() => {});
  }
}

export async function listAuditEntries(limit = 80) {
  const { items, totalBytes } = await listJsonCollection('telemetry/audit/', limit);
  const byId = new Map();
  for (const e of globalCache.audit) {
    if (e?.id) byId.set(e.id, e);
  }
  for (const e of items) {
    if (e?.id) byId.set(e.id, e);
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
  );
  return { logs: merged.slice(0, limit), totalBytes };
}

export async function saveComplaintRecord(complaint) {
  const record = {
    status: 'Submitted',
    admin_notes: '',
    audit_history: [],
    ...complaint,
  };
  const idx = globalCache.complaints.findIndex((c) => c.case_id === record.case_id);
  if (idx >= 0) globalCache.complaints[idx] = record;
  else globalCache.complaints.unshift(record);

  if (hasBlobStorage()) {
    await writePrivateJson(`complaints/${record.case_id}.json`, record).catch(() => {});
  }
  return record;
}

export async function listComplaintRecords(limit = 60) {
  const { items, totalBytes } = await listJsonCollection('complaints/', limit);
  const byId = new Map();
  for (const c of globalCache.complaints) {
    if (c?.case_id) byId.set(c.case_id, c);
  }
  for (const c of items) {
    if (c?.case_id) byId.set(c.case_id, c);
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    String(b.submitted_at || '').localeCompare(String(a.submitted_at || ''))
  );
  return { complaints: merged.slice(0, limit), totalBytes };
}

export async function updateComplaintRecord(caseId, status, adminNotes, actorEmail) {
  let existing = (await readPrivateJson(`complaints/${caseId}.json`)) ||
    globalCache.complaints.find((c) => c.case_id === caseId);
  if (!existing) return null;

  const auditEntry = {
    timestamp: new Date().toISOString(),
    actor: actorEmail || 'developer',
    status,
    notes: adminNotes || '',
  };
  const updated = {
    ...existing,
    status,
    admin_notes: adminNotes || existing.admin_notes || '',
    audit_history: [auditEntry, ...(Array.isArray(existing.audit_history) ? existing.audit_history : [])],
    updated_at: auditEntry.timestamp,
  };
  await saveComplaintRecord(updated);
  return updated;
}

export async function loadAiConfig() {
  const fromBlob = await readPrivateJson('telemetry/ai-config.json');
  if (fromBlob) {
    globalCache.aiConfig = fromBlob;
    return fromBlob;
  }
  return globalCache.aiConfig;
}

export async function saveAiConfig(config, actorEmail) {
  const next = {
    ...config,
    updated_at: new Date().toISOString(),
    updated_by: actorEmail || 'developer',
  };
  globalCache.aiConfig = next;
  await writePrivateJson('telemetry/ai-config.json', next).catch(() => {});
  return next;
}

export async function listBackupsMetadata(limit = 20) {
  if (!hasBlobStorage()) return globalCache.backups;
  try {
    const listing = await list({ prefix: 'backups/', limit });
    const blobs = Array.isArray(listing?.blobs) ? listing.blobs : [];
    return blobs
      .map((b) => ({
        filename: b.pathname.replace(/^backups\//, ''),
        pathname: b.pathname,
        size_bytes: Number(b.size || 0),
        created_at: b.uploadedAt ? new Date(b.uploadedAt).toISOString() : new Date().toISOString(),
      }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  } catch {
    return globalCache.backups;
  }
}

export async function createCloudBackup(actorEmail) {
  const [usersRes, visitsRes, auditRes, complaintsRes, aiConfig] = await Promise.all([
    listStoredUsers(200),
    listVisitEntries(200),
    listAuditEntries(200),
    listComplaintRecords(200),
    loadAiConfig(),
  ]);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `snapshot-${stamp}.json`;
  const payload = {
    created_at: new Date().toISOString(),
    created_by: actorEmail || 'developer',
    counts: {
      users: usersRes.users.length,
      visits: visitsRes.visits.length,
      audit: auditRes.logs.length,
      complaints: complaintsRes.complaints.length,
    },
    users: usersRes.users,
    visits: visitsRes.visits,
    audit: auditRes.logs,
    complaints: complaintsRes.complaints,
    ai_config: aiConfig,
  };
  await writePrivateJson(`backups/${filename}`, payload);
  const meta = {
    filename,
    size_bytes: Buffer.byteLength(JSON.stringify(payload), 'utf8'),
    created_at: payload.created_at,
  };
  globalCache.backups.unshift(meta);
  const backups = await listBackupsMetadata(20);
  return { backup: meta, backups };
}

export function recordEdgeTelemetrySample(latencyMs, statusCode) {
  globalCache.totalRequests += 1;
  globalCache.totalLatencyMs += Number(latencyMs || 0);
  if (Number(statusCode) >= 500) globalCache.error5xx += 1;
  if (Number(statusCode) === 429) globalCache.rateLimited += 1;
}

export function getEdgeTelemetrySummary(backendHealthLatencyMs = null) {
  const count = Math.max(1, globalCache.totalRequests);
  const avg = backendHealthLatencyMs !== null
    ? Math.round(backendHealthLatencyMs)
    : Math.round(globalCache.totalLatencyMs / count);
  return {
    total_requests: Math.max(1, globalCache.totalRequests),
    avg_latency_ms: avg,
    error_5xx: globalCache.error5xx,
    rate_limited: globalCache.rateLimited,
  };
}

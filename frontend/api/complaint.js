import { saveComplaintRecord } from '../lib/blobStore.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const body = req.body || {};
  const caseId = `ZNT-EMG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;
  const submittedAt = new Date().toISOString();

  const rawRecipients = Array.isArray(body.recipient_emails) ? body.recipient_emails : [];
  const cleanRecipients = [...new Set(rawRecipients.map((e) => String(e || '').trim()).filter((e) => e.includes('@')))];
  if (cleanRecipients.length === 0) cleanRecipients.push('dgpcontrol@tn.gov.in', 'collrtry@nic.in');

  const roles = Array.isArray(body.recipient_roles) ? body.recipient_roles : [];
  const targetHeading = String(body.recipient_name || '').trim() || roles.join(', ') || 'Higher Government Authority';

  const lat = body.latitude != null ? Number(body.latitude) : null;
  const lon = body.longitude != null ? Number(body.longitude) : null;
  const coordsStr = lat != null && lon != null ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : 'Not pinned';
  const mapsLink = lat != null && lon != null ? `https://www.google.com/maps?q=${lat},${lon}` : 'Not available';

  const emailSubject = `[${String(body.severity || 'Critical').toUpperCase()} ESCALATION | ${caseId}] ${body.emergency_type || 'Safety Alert'} reported at ${body.location_name || 'Location'}`;
  const emailBody =
    `OFFICIAL CITIZEN EMERGENCY ESCALATION REPORT\n` +
    `==================================================\n` +
    `Case Reference ID  : ${caseId}\n` +
    `Submitted At (UTC) : ${submittedAt}\n` +
    `Emergency Category : ${body.emergency_type || 'Safety Alert'}\n` +
    `Priority / Severity: ${body.severity || 'Critical'}\n\n` +
    `FORWARDED TO (TARGET AUTHORITY / RECIPIENT)\n` +
    `--------------------------------------------------\n` +
    `Recipient Authority: ${targetHeading}\n` +
    `Target Email(s)    : ${cleanRecipients.join(', ')}\n\n` +
    `COMPLAINANT / USER DETAILS (FROM)\n` +
    `--------------------------------------------------\n` +
    `Full Name          : ${body.reporter_name || 'Not specified'}\n` +
    `Mobile / Phone     : ${body.reporter_phone || 'Not provided'}\n` +
    `Email Address      : ${body.reporter_email || 'Not provided'}\n` +
    `Address / Locality : ${body.reporter_address || 'Not specified'}\n\n` +
    `INCIDENT LOCATION & GPS COORDINATES\n` +
    `--------------------------------------------------\n` +
    `Reported Location  : ${body.location_name || ''}\n` +
    `GPS Verified       : ${body.using_gps ? 'Yes (Device GPS)' : 'Manual / Map Selection'}\n` +
    `Coordinates        : ${coordsStr}\n` +
    `Google Maps Link   : ${mapsLink}\n\n` +
    `TIME & IDENTIFICATION CLUES\n` +
    `--------------------------------------------------\n` +
    `Incident Time      : ${body.incident_time || ''}\n` +
    `Time Window Clues  : ${body.time_clues || 'Not specified'}\n` +
    `Identification Clues (Vehicle / Suspect / Landmarks):\n` +
    `${body.identification_clues || 'Not specified'}\n\n` +
    `INCIDENT DESCRIPTION\n` +
    `--------------------------------------------------\n` +
    `${body.description || ''}\n\n` +
    `Generated via TerraCiviq AI Location Intelligence & Emergency Escalation Portal\n`;

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  let smtpDispatched = false;
  let forwardStatus = `User & Incident Dossier Ready — Forward to ${targetHeading}`;
  let forwardNote = `Click 'Send via Gmail Web' or 'Open Mail App' to forward all user details directly to ${cleanRecipients.join(', ')}.`;

  if (resendKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.RESEND_FROM || 'TerraCiviq AI Alerts <onboarding@resend.dev>',
          to: cleanRecipients,
          reply_to: body.reporter_email && String(body.reporter_email).includes('@') ? body.reporter_email : undefined,
          subject: emailSubject,
          text: emailBody,
        }),
      });
      if (r.ok) {
        smtpDispatched = true;
        forwardStatus = `Forwarded via Email API to ${cleanRecipients.join(', ')}`;
        forwardNote = `User details and complaint dossier automatically sent to ${cleanRecipients.join(', ')}.`;
      }
    } catch {
      // Keep manual dispatch buttons available
    }
  }

  const mailtoUrl = `mailto:${cleanRecipients.join(',')}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(cleanRecipients.join(','))}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  const fwd = req.headers['x-forwarded-for'] || '';
  const clientIp =
    (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
    req.headers['x-real-ip'] ||
    'unknown';
  const decodeHdr = (v) => {
    try {
      return v ? decodeURIComponent(String(v)) : '';
    } catch {
      return String(v || '');
    }
  };
  const approxLocation =
    [
      decodeHdr(req.headers['x-vercel-ip-city']),
      decodeHdr(req.headers['x-vercel-ip-country-region']),
      decodeHdr(req.headers['x-vercel-ip-country']),
    ]
      .filter(Boolean)
      .join(', ') || 'Unknown region';
  const userAgent = String(req.headers['user-agent'] || 'Unknown').slice(0, 240);

  const complaintRecord = {
    case_id: caseId,
    submitted_at: submittedAt,
    emergency_type: body.emergency_type,
    severity: body.severity,
    location_name: body.location_name,
    latitude: lat,
    longitude: lon,
    using_gps: Boolean(body.using_gps),
    incident_time: body.incident_time,
    time_clues: body.time_clues,
    identification_clues: body.identification_clues,
    description: body.description,
    reporter_name: body.reporter_name || 'Not specified',
    reporter_phone: body.reporter_phone || '',
    reporter_email: body.reporter_email || '',
    reporter_address: body.reporter_address || '',
    recipient_name: targetHeading,
    recipient_emails: cleanRecipients,
    recipient_roles: roles,
    smtp_configured: Boolean(resendKey),
    smtp_dispatched: smtpDispatched,
    forward_status: forwardStatus,
    forward_note: forwardNote,
    email_subject: emailSubject,
    email_body: emailBody,
    mailto_url: mailtoUrl,
    gmail_url: gmailUrl,
    client_ip: clientIp,
    approx_location: approxLocation,
    user_agent: userAgent,
  };

  const persistedComplaint = await saveComplaintRecord(complaintRecord).catch(() => complaintRecord);

  try {
    const rawApi = (process.env.VITE_API_URL || process.env.BACKEND_API_URL || 'https://zenithian-backend.onrender.com').replace(/\/+$/, '');
    const apiBase = rawApi.endsWith('/api') ? rawApi : `${rawApi}/api`;
    const monitorKey = (process.env.DEV_MONITOR_SECRET || '').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    await fetch(`${apiBase}/dev/log-complaint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(monitorKey ? { 'x-dev-monitor-key': monitorKey } : {}),
      },
      body: JSON.stringify({ complaint: persistedComplaint }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
  } catch {
    // Non-blocking audit mirror
  }

  return res.status(200).json({
    success: true,
    complaint: persistedComplaint,
  });
}

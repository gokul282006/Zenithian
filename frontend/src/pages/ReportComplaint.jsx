import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldAlert,
  Flame,
  Ambulance,
  Car,
  AlertTriangle,
  Navigation,
  Clock,
  Fingerprint,
  Mail,
  Send,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  Upload,
  Phone,
  Plus,
  User,
  Building2,
} from 'lucide-react';
import { api } from '../services/api';
import LocationMap from '../components/LocationMap';
import { Badge, Button, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

const EMERGENCY_TYPES = [
  {
    id: 'Robbery / Theft',
    label: 'Robbery / Snatching',
    icon: ShieldAlert,
    severity: 'Critical',
    defaultRoles: ['dgp', 'sp', 'collector'],
    helper: 'Reports mugging, chain snatching, burglary, or armed theft with suspect & escape clues.',
  },
  {
    id: 'Fire Engine Needed',
    label: 'Fire Engine Needed',
    icon: Flame,
    severity: 'Critical',
    defaultRoles: ['fire', 'collector', 'seoc'],
    helper: 'Dispatches urgent fire tender request with exact street landmarks and GPS pin.',
  },
  {
    id: 'Hospital / Ambulance Needed',
    label: 'Hospital / Ambulance',
    icon: Ambulance,
    severity: 'Critical',
    defaultRoles: ['health', 'collector', 'sp'],
    helper: 'Escalates trauma, road-injury, or urgent medical rescue needs to health & district control.',
  },
  {
    id: 'Road Accident / Hazard',
    label: 'Road Accident / Block',
    icon: Car,
    severity: 'High',
    defaultRoles: ['sp', 'health', 'collector'],
    helper: 'Reports collision, downed wires, flooding, or dangerous highway blockages.',
  },
  {
    id: 'Other Urgent Safety Issue',
    label: 'Other Safety Alert',
    icon: AlertTriangle,
    severity: 'High',
    defaultRoles: ['collector', 'seoc'],
    helper: 'Escalates any suspicious activity or civic hazard requiring senior official action.',
  },
];

const AUTHORITY_DIRECTORY = [
  {
    id: 'collector',
    role: 'District Collector & Magistrate',
    email: 'collrtry@nic.in',
    desk: 'District Administration & Emergency Response',
  },
  {
    id: 'dgp',
    role: 'DGP / State Police Control Room',
    email: 'dgpcontrol@tn.gov.in',
    desk: 'State Law & Order / Robbery Escalation',
  },
  {
    id: 'sp',
    role: 'Superintendent of Police (District SP)',
    email: 'spoffice@tnpolice.gov.in',
    desk: 'District Highway & Crime Investigation',
  },
  {
    id: 'fire',
    role: 'Directorate of Fire & Rescue Services',
    email: 'firecontrol@tn.gov.in',
    desk: 'Fire Engine & Rescue Dispatch',
  },
  {
    id: 'health',
    role: 'Directorate of Medical & Rural Health',
    email: 'dmrhs@tn.gov.in',
    desk: '108 Ambulance & Government Hospital Coordination',
  },
  {
    id: 'seoc',
    role: 'State Emergency Operations Centre (SEOC)',
    email: 'tnseoc@tn.gov.in',
    desk: '24x7 Hazard & Disaster Escalation',
  },
];

const TIME_CLUE_PRESETS = [
  'Happening right now',
  'Occurred 5–15 mins ago',
  'Occurred 15–45 mins ago',
  'Observed earlier today',
];

function getDefaultLocalDateTime() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export default function ReportComplaint() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const initialLoc = searchParams.get('location') || '';
  const initialLat = searchParams.get('lat') ? Number(searchParams.get('lat')) : 10.955;
  const initialLon = searchParams.get('lon') ? Number(searchParams.get('lon')) : 78.442;

  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0].id);
  const [severity, setSeverity] = useState('Critical');
  const [locationName, setLocationName] = useState(initialLoc || 'Musiri, Tamil Nadu');
  const [coords, setCoords] = useState({ lat: initialLat, lon: initialLon });
  const [usingGps, setUsingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [locatingGps, setLocatingGps] = useState(false);

  const [incidentTime, setIncidentTime] = useState(getDefaultLocalDateTime);
  const [timeClues, setTimeClues] = useState('Occurred 5–15 mins ago');
  const [identificationClues, setIdentificationClues] = useState('');
  const [description, setDescription] = useState('');

  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [reporterAddress, setReporterAddress] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidencePreview, setEvidencePreview] = useState('');

  const [selectedAuthorities, setSelectedAuthorities] = useState(['dgp', 'sp', 'collector']);
  const [customEmails, setCustomEmails] = useState([]);
  const [customEmailInput, setCustomEmailInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [recentComplaints, setRecentComplaints] = useState([]);

  // Other citizens' complaints are restricted to the Developer Console for privacy.
  // Reporters only see dossiers submitted during their own current session.

  const handleSelectEmergencyType = (item) => {
    setEmergencyType(item.id);
    setSeverity(item.severity);
    setSelectedAuthorities(item.defaultRoles);
  };

  const toggleAuthority = (id) => {
    setSelectedAuthorities((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddCustomEmail = () => {
    const email = customEmailInput.trim();
    if (!email || !email.includes('@')) {
      toast({
        title: 'Invalid Email Address',
        description: 'Enter a valid government or official email address (e.g. sp@tn.gov.in).',
        variant: 'error',
      });
      return;
    }
    if (!customEmails.includes(email)) {
      setCustomEmails((prev) => [...prev, email]);
    }
    setCustomEmailInput('');
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast({
        title: 'Geolocation Unsupported',
        description: 'This browser does not support GPS coordinates. Click any point on the map instead.',
        variant: 'error',
      });
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setCoords({ lat: latitude, lon: longitude });
        setUsingGps(true);
        setGpsAccuracy(Math.round(accuracy || 0));

        const geoRes = await api.reverseGeocode(latitude, longitude);
        if (geoRes.success && geoRes.data) {
          const d = geoRes.data;
          setLocationName(d.display_name || `${d.place_name}${d.state ? `, ${d.state}` : ''}`);
          toast({
            title: 'Current GPS Location Captured',
            description: `${d.place_name} (±${Math.round(accuracy || 0)}m)`,
            variant: 'success',
          });
        } else {
          setLocationName(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
          toast({
            title: 'GPS Coordinates Captured',
            description: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
            variant: 'success',
          });
        }
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        toast({
          title: 'GPS Permission Needed',
          description: err.message || 'Allow location access or click directly on the map below to pin the scene.',
          variant: 'error',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEvidenceFile(file.name);
    const reader = new FileReader();
    reader.onload = () => setEvidencePreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const activeRecipients = useMemo(() => {
    const dir = AUTHORITY_DIRECTORY.filter((a) => selectedAuthorities.includes(a.id));
    const pendingTyped = customEmailInput.trim();
    const extraEmails = pendingTyped && pendingTyped.includes('@') && !customEmails.includes(pendingTyped)
      ? [...customEmails, pendingTyped]
      : customEmails;
    const emails = [...new Set([...dir.map((d) => d.email), ...extraEmails])];
    const roles = [
      ...(recipientName.trim() ? [recipientName.trim()] : []),
      ...dir.map((d) => d.role),
      ...extraEmails.map(() => 'Specific Target Official'),
    ];
    return { emails, roles };
  }, [selectedAuthorities, customEmails, customEmailInput, recipientName]);

  const buildClientFallbackRecord = () => {
    const caseId = `ZNT-EMG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
      .toString(36)
      .slice(2, 8)
      .toUpperCase()}`;
    const recipients = activeRecipients.emails.length > 0 ? activeRecipients.emails : ['dgpcontrol@tn.gov.in'];
    const targetHeading = recipientName.trim() || activeRecipients.roles.join(', ') || 'Higher Government Authority';
    const mapsLink = `https://www.google.com/maps?q=${coords.lat},${coords.lon}`;
    const emailSubject = `[${severity.toUpperCase()} ESCALATION | ${caseId}] ${emergencyType} at ${locationName}`;
    const cluesWithPhoto = evidenceFile
      ? `${identificationClues || 'Not specified'} | Attached evidence photo: ${evidenceFile}`
      : identificationClues || 'Not specified';
    const emailBody =
      `OFFICIAL CITIZEN EMERGENCY ESCALATION REPORT\n` +
      `==================================================\n` +
      `Case Reference ID  : ${caseId}\n` +
      `Emergency Category : ${emergencyType}\n` +
      `Priority / Severity: ${severity}\n\n` +
      `FORWARDED TO (TARGET AUTHORITY / RECIPIENT)\n` +
      `--------------------------------------------------\n` +
      `Recipient Authority: ${targetHeading}\n` +
      `Target Email(s)    : ${recipients.join(', ')}\n\n` +
      `COMPLAINANT / USER DETAILS (FROM)\n` +
      `--------------------------------------------------\n` +
      `Full Name          : ${reporterName || 'Not specified'}\n` +
      `Mobile / Phone     : ${reporterPhone || 'Not provided'}\n` +
      `Email Address      : ${reporterEmail || 'Not provided'}\n` +
      `Address / Locality : ${reporterAddress || 'Not specified'}\n\n` +
      `INCIDENT LOCATION & GPS COORDINATES\n` +
      `--------------------------------------------------\n` +
      `Reported Location  : ${locationName}\n` +
      `GPS Verified       : ${usingGps ? 'Yes (Device GPS)' : 'Map Pin / Manual'}\n` +
      `Coordinates        : ${coords.lat.toFixed(6)}, ${coords.lon.toFixed(6)}\n` +
      `Google Maps Link   : ${mapsLink}\n\n` +
      `TIME & IDENTIFICATION CLUES\n` +
      `--------------------------------------------------\n` +
      `Incident Time      : ${incidentTime}\n` +
      `Time Clues         : ${timeClues}\n` +
      `Identification Clues:\n${cluesWithPhoto}\n\n` +
      `INCIDENT DESCRIPTION\n` +
      `--------------------------------------------------\n` +
      `${description}\n`;

    const mailtoUrl = `mailto:${recipients.join(',')}?subject=${encodeURIComponent(
      emailSubject
    )}&body=${encodeURIComponent(emailBody)}`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      recipients.join(',')
    )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

    return {
      case_id: caseId,
      submitted_at: new Date().toISOString(),
      emergency_type: emergencyType,
      severity,
      location_name: locationName,
      latitude: coords.lat,
      longitude: coords.lon,
      using_gps: usingGps,
      incident_time: incidentTime,
      time_clues: timeClues,
      identification_clues: cluesWithPhoto,
      description,
      reporter_name: reporterName || 'Not specified',
      reporter_phone: reporterPhone || '',
      reporter_email: reporterEmail || '',
      reporter_address: reporterAddress || '',
      recipient_name: targetHeading,
      recipient_emails: recipients,
      recipient_roles: activeRecipients.roles,
      smtp_dispatched: false,
      forward_status: `User & Incident Dossier Ready — Forward to ${targetHeading}`,
      forward_note: `Click Send via Gmail Web or Open Mail App below to transmit complainant details to ${recipients.join(', ')}.`,
      email_subject: emailSubject,
      email_body: emailBody,
      mailto_url: mailtoUrl,
      gmail_url: gmailUrl,
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reporterName.trim() || !reporterPhone.trim()) {
      toast({
        title: 'User Details Required',
        description: 'Enter your Name and Mobile Number so the authority can verify and contact you.',
        variant: 'error',
      });
      return;
    }
    if (!locationName.trim() || !description.trim()) {
      toast({
        title: 'Missing Required Details',
        description: 'Enter or pin the incident location and write a brief description.',
        variant: 'error',
      });
      return;
    }
    if (activeRecipients.emails.length === 0) {
      toast({
        title: 'Select or Enter Recipient Email',
        description: 'Choose at least one authority or enter a specific recipient email to forward your complaint to.',
        variant: 'error',
      });
      return;
    }

    setSubmitting(true);
    const cluesWithPhoto = evidenceFile
      ? `${identificationClues ? `${identificationClues}\n` : ''}Evidence Photo File: ${evidenceFile}`
      : identificationClues;

    const payload = {
      emergency_type: emergencyType,
      severity,
      location_name: locationName.trim(),
      latitude: coords.lat,
      longitude: coords.lon,
      using_gps: usingGps,
      incident_time: incidentTime,
      time_clues: timeClues,
      identification_clues: cluesWithPhoto,
      description: description.trim(),
      reporter_name: reporterName.trim(),
      reporter_phone: reporterPhone.trim(),
      reporter_email: reporterEmail.trim(),
      reporter_address: reporterAddress.trim(),
      recipient_name: recipientName.trim(),
      recipient_emails: activeRecipients.emails,
      recipient_roles: activeRecipients.roles,
    };

    const res = await api.submitComplaint(payload);
    setSubmitting(false);

    if (res.success && res.data) {
      setSubmittedRecord(res.data);
      setRecentComplaints((prev) => [res.data, ...prev]);
      toast({
        title: `Case ${res.data.case_id} Logged`,
        description: res.data.forward_status,
        variant: 'success',
      });
    } else {
      const localRecord = buildClientFallbackRecord();
      setSubmittedRecord(localRecord);
      setRecentComplaints((prev) => [localRecord, ...prev]);
      toast({
        title: 'Authority Email Dossier Ready',
        description: 'Backend unreachable right now — click Open Official Email Dispatch to send immediately.',
        variant: 'info',
      });
    }
  };

  const copyDossier = async () => {
    if (!submittedRecord?.email_body) return;
    try {
      await navigator.clipboard.writeText(`${submittedRecord.email_subject}\n\n${submittedRecord.email_body}`);
      toast({ title: 'Dossier Copied', description: 'Complete complaint brief copied to clipboard.', variant: 'success' });
    } catch {
      toast({ title: 'Copy Failed', description: 'Select and copy the dossier text manually.', variant: 'error' });
    }
  };

  // Civic Intelligence Tracking & Community Verification
  const [trackIdInput, setTrackIdInput] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState(null);
  const [trackError, setTrackError] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleTrackComplaint = async (e) => {
    if (e) e.preventDefault();
    const id = trackIdInput.trim();
    if (!id) return;
    setTrackLoading(true);
    setTrackError('');
    setTrackedComplaint(null);
    const res = await api.trackComplaint(id);
    setTrackLoading(false);
    if (res.success && res.data?.complaint) {
      setTrackedComplaint(res.data.complaint);
    } else {
      setTrackError(res.error || 'No complaint found with that tracking ID.');
    }
  };

  const handleCommunityVerify = async () => {
    if (!trackedComplaint?.case_id) return;
    setVerifying(true);
    const res = await api.verifyComplaint(trackedComplaint.case_id, verifyNote);
    setVerifying(false);
    if (res.success && res.data?.complaint) {
      setTrackedComplaint(res.data.complaint);
      setVerifyNote('');
      toast({
        title: res.data.already_verified ? 'Already Verified' : 'Verification Recorded',
        description: res.data.message || 'Community corroboration saved.',
        variant: res.data.already_verified ? 'info' : 'success',
      });
    } else {
      toast({ title: 'Verification Failed', description: res.error, variant: 'warning' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Honest Non-Government Integration Disclaimer */}
      <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex flex-wrap items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          <strong>Independent Civic Platform:</strong> TerraCiviq AI formats incident dossiers and tracks community reports but is <strong>not directly integrated with official government dispatch systems</strong>. For life-threatening emergencies, always dial <strong>112</strong> (Police), <strong>101</strong> (Fire), or <strong>108</strong> (Ambulance).
        </span>
      </div>

      {/* Complaint Status Tracker & Community Verification */}
      <SurfaceCard className="p-4 sm:p-5 space-y-4">
        <form onSubmit={handleTrackComplaint} className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="track-case-id" className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-1">
              Track Complaint Status or Community Verify
            </label>
            <input
              id="track-case-id"
              type="text"
              value={trackIdInput}
              onChange={(e) => setTrackIdInput(e.target.value)}
              placeholder="Enter tracking ID (e.g. ZNT-EMG-20261222-ABC123)"
              className="input-field py-2 text-xs font-mono"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary" loading={trackLoading} className="sm:mt-5 shrink-0">
            <span>Track Status</span>
          </Button>
        </form>

        {trackError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{trackError}</p>
        )}

        {trackedComplaint && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-blue-700 dark:text-cyan-400">{trackedComplaint.case_id}</span>
                <Badge variant="info">{trackedComplaint.status}</Badge>
                <Badge variant="neutral">{trackedComplaint.verification_count || 0} community verifications</Badge>
                {trackedComplaint.duplicate_of && (
                  <Badge variant="warning">Possible duplicate of {trackedComplaint.duplicate_of}</Badge>
                )}
              </div>
              <span className="font-mono text-[11px] text-slate-500">{trackedComplaint.location_name}</span>
            </div>

            {trackedComplaint.admin_notes && (
              <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <strong>Reviewer Note:</strong> {trackedComplaint.admin_notes}
              </p>
            )}

            {Array.isArray(trackedComplaint.audit_history) && trackedComplaint.audit_history.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Audit Timeline</p>
                <ul className="space-y-1 border-l-2 border-cyan-500/30 pl-3">
                  {trackedComplaint.audit_history.map((a, idx) => (
                    <li key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-mono font-semibold text-slate-800 dark:text-white">{a.action}</span>{' '}
                      <span className="text-slate-400">({a.actor})</span>: {a.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Optional note if you witnessed this incident..."
                className="input-field py-1.5 text-xs flex-1"
              />
              <Button type="button" size="sm" loading={verifying} onClick={handleCommunityVerify}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verify This Report</span>
              </Button>
            </div>
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-l-4 border-l-rose-600">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 font-bold">
              Citizen Safety & Senior Authority Escalation
            </span>
            <Badge variant="danger" dot>Priority Escalation Portal</Badge>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Emergency Incident & Complaint Desk
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Report robberies, fire outbreaks, medical emergencies, or road hazards with exact GPS coordinates, time clues, and vehicle/suspect identification to escalate directly to senior government emails.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 font-bold">
            Police: 112 / 100
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold">
            Fire: 101
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold">
            Ambulance: 108
          </span>
        </div>
      </SurfaceCard>

      {/* Emergency Category Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {EMERGENCY_TYPES.map((item) => {
          const Icon = item.icon;
          const active = emergencyType === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectEmergencyType(item)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                active
                  ? 'bg-rose-600 text-white border-rose-600 shadow-lg'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-rose-500/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-rose-500'}`} />
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {item.severity}
                </span>
              </div>
              <p className="text-xs font-extrabold leading-tight">{item.label}</p>
              <p className={`text-[10px] leading-snug ${active ? 'text-rose-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {item.helper}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: Complainant User Details + Location + Time & Identification Clues */}
        <div className="xl:col-span-7 space-y-5">
          {/* Card 1: Complainant User Details (Forwarded with Complaint) */}
          <SurfaceCard className="p-5 space-y-4 border-l-4 border-l-blue-600">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                  1. Your User Details (Forwarded to Recipient Authority)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  These complainant details are bundled and forwarded directly to whomever you are complaining.
                </p>
              </div>
              <Badge variant="blue">Forwarded with Report</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reporter-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Your Full Name *
                </label>
                <input
                  id="reporter-name"
                  type="text"
                  required
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="reporter-phone" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Mobile / Callback Number *
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reporter-phone"
                    type="tel"
                    required
                    value={reporterPhone}
                    onChange={(e) => setReporterPhone(e.target.value)}
                    placeholder="+91 9XXXXXXXXX"
                    className="w-full rounded-xl pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reporter-email" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Your Email Address (For Authority Reply)
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reporter-email"
                    type="email"
                    value={reporterEmail}
                    onChange={(e) => setReporterEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reporter-address" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Your Locality / Home Address (Optional)
                </label>
                <input
                  id="reporter-address"
                  type="text"
                  value={reporterAddress}
                  onChange={(e) => setReporterAddress(e.target.value)}
                  placeholder="Ward, Street, Town"
                  className="w-full rounded-xl px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-rose-500" />
                  2. Incident Location & Live GPS Pin
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap "Use My Current Location" or click any building/road on the 3D map to lock exact coordinates.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={locatingGps}
                onClick={handleUseCurrentLocation}
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Use My Current Location</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="complaint-location" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Exact Place / Street / Landmark *
                </label>
                <input
                  id="complaint-location"
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g. Near Musiri Bus Stand, NH-81"
                  required
                  className="w-full rounded-xl px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="complaint-severity" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Urgency Level
                </label>
                <select
                  id="complaint-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full rounded-xl px-3 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="Critical">Critical (Immediate Dispatch)</option>
                  <option value="High">High Priority</option>
                  <option value="Moderate">Moderate / Hazard</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/70 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800">
              <span>
                Pinned Coordinates: <strong>{coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}</strong>
              </span>
              <span className="flex items-center gap-2">
                {usingGps && (
                  <Badge variant="success" dot>
                    Device GPS Locked {gpsAccuracy ? `(±${gpsAccuracy}m)` : ''}
                  </Badge>
                )}
              </span>
            </div>

            <LocationMap
              lat={coords.lat}
              lon={coords.lon}
              zoom={16}
              locationLabel={locationName}
              displayName="Click anywhere on map to adjust incident pin"
              onInspectPlace={(place) => {
                setCoords({ lat: Number(place.lat), lon: Number(place.lon) });
                setLocationName(place.display_name || place.place_name);
                setUsingGps(false);
              }}
              className="h-64"
              showControls={false}
            />
          </SurfaceCard>

          {/* Time Clues & Suspect/Vehicle Identification Clues */}
          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <Fingerprint className="w-4 h-4 text-cyan-500" />
              3. Time Clues, Identification & Scene Photo
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="incident-time" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Exact Incident Date & Time *
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="incident-time"
                    type="datetime-local"
                    value={incidentTime}
                    onChange={(e) => setIncidentTime(e.target.value)}
                    required
                    className="w-full rounded-xl pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="time-clues" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Timeline / Movement Clue
                </label>
                <input
                  id="time-clues"
                  type="text"
                  value={timeClues}
                  onChange={(e) => setTimeClues(e.target.value)}
                  placeholder="e.g. Happened ~10 mins ago, CCTV cam nearby"
                  className="w-full rounded-xl px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TIME_CLUE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTimeClues(preset)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    timeClues === preset
                      ? 'bg-cyan-500 text-slate-950 border-cyan-500'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="id-clues" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Identification Clues (Vehicle Plate, Dress, Direction Fled, Flame Source, Injury Count)
              </label>
              <textarea
                id="id-clues"
                rows={2}
                value={identificationClues}
                onChange={(e) => setIdentificationClues(e.target.value)}
                placeholder="e.g. Two persons on black bike heading towards Kulithalai bridge, white shirt / helmet, TN-45-XX-1234..."
                className="w-full rounded-xl px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="incident-desc" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Detailed Incident Report & Urgent Support Needed *
              </label>
              <textarea
                id="incident-desc"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe clearly what happened and what urgent assistance (Police patrol / Fire engine / Ambulance) is required..."
                className="w-full rounded-xl px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Scene Photo Evidence */}
            <div className="pt-1 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Attach Scene Photo / Proof (Optional)
              </label>
              <label className="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border border-dashed border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-500 cursor-pointer">
                <Upload className="w-4 h-4 text-cyan-500" />
                <span className="truncate">{evidenceFile || 'Select scene photo (robbery clue / fire / hazard)'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>

            {evidencePreview && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <img src={evidencePreview} alt="Scene evidence" className="w-16 h-16 rounded-lg object-cover" />
                <div className="text-xs">
                  <p className="font-bold text-slate-800 dark:text-slate-200">Scene Evidence Selected</p>
                  <p className="text-[11px] text-slate-500">{evidenceFile} (attach to email if sending externally)</p>
                </div>
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right 5 Cols: Senior Government Email Escalation & Confirmation */}
        <div className="xl:col-span-5 space-y-5">
          <SurfaceCard className="p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-rose-500" />
                4. To Whom You Are Complaining (Forward Recipient)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Specify or choose the authority / officer whose email should receive your full user details and complaint dossier.
              </p>
            </div>

            <div className="space-y-2.5 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div>
                <label htmlFor="recipient-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Recipient Officer / Department Name
                </label>
                <input
                  id="recipient-name"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g. Inspector of Police / District Collector / Fire Station Officer"
                  className="w-full rounded-xl px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="target-email" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Target Recipient Email Address (Direct Forward)
                </label>
                <div className="flex gap-2">
                  <input
                    id="target-email"
                    type="email"
                    value={customEmailInput}
                    onChange={(e) => setCustomEmailInput(e.target.value)}
                    placeholder="e.g. collector@trichy.nic.in or officer@gov.in"
                    className="flex-1 rounded-xl px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                  <Button type="button" variant="secondary" size="sm" onClick={handleAddCustomEmail}>
                    <Plus className="w-3.5 h-3.5" />
                    Add CC
                  </Button>
                </div>
                {customEmails.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {customEmails.map((em) => (
                      <Badge key={em} variant="blue">
                        {em}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
              {AUTHORITY_DIRECTORY.map((auth) => {
                const checked = selectedAuthorities.includes(auth.id);
                return (
                  <label
                    key={auth.id}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      checked
                        ? 'bg-blue-50/70 dark:bg-blue-500/10 border-blue-500/40'
                        : 'bg-slate-50/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAuthority(auth.id)}
                      className="mt-1 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{auth.role}</p>
                      <p className="text-[10px] font-mono text-blue-700 dark:text-cyan-400 truncate">{auth.email}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">{auth.desk}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 px-1">
              <span>Forwarding from: <strong>{reporterName.trim() || 'Enter your name'}</strong></span>
              <span>Recipients: <strong>{activeRecipients.emails.length}</strong></span>
            </div>

            <Button
              type="submit"
              variant="danger"
              loading={submitting}
              className="w-full py-3 font-extrabold text-sm bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Send className="w-4 h-4" />
              <span>Forward User Details & Complaint to Recipients</span>
            </Button>
          </SurfaceCard>

          {/* Confirmation & Instant Email Dispatch Card */}
          {submittedRecord && (
            <SurfaceCard className="p-5 space-y-4 border-emerald-500/40 bg-emerald-500/5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Case Reference: {submittedRecord.case_id}
                  </span>
                  <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {submittedRecord.forward_status}
                  </h3>
                </div>
                <Badge variant={submittedRecord.smtp_dispatched ? 'success' : 'warning'}>
                  {submittedRecord.smtp_dispatched ? 'Sent Automatically' : 'Ready to Dispatch'}
                </Badge>
              </div>

              {/* Explicit User -> Recipient Forwarding Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <p className="font-bold text-blue-700 dark:text-cyan-400 uppercase text-[10px]">From (User Details)</p>
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{submittedRecord.reporter_name}</p>
                  <p className="text-slate-600 dark:text-slate-400 truncate">
                    {submittedRecord.reporter_phone || 'No phone'} {submittedRecord.reporter_email ? `· ${submittedRecord.reporter_email}` : ''}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <p className="font-bold text-rose-600 dark:text-rose-400 uppercase text-[10px]">Forwarded To (Recipient)</p>
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{submittedRecord.recipient_name || 'Higher Authority'}</p>
                  <p className="font-mono text-[10px] text-slate-600 dark:text-slate-400 truncate">
                    {(submittedRecord.recipient_emails || []).join(', ')}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {submittedRecord.forward_note}
              </p>

              <div className="flex flex-wrap gap-2">
                {submittedRecord.gmail_url && (
                  <a
                    href={submittedRecord.gmail_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Send via Gmail Web</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <a
                  href={submittedRecord.mailto_url}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>Open Mail App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <Button type="button" variant="secondary" size="md" onClick={copyDossier}>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Brief</span>
                </Button>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[10px] leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap">
                {submittedRecord.email_subject}
                {'\n\n'}
                {submittedRecord.email_body}
              </div>
            </SurfaceCard>
          )}
        </div>
      </form>

      {/* Submitted Escalations Log */}
      {recentComplaints.length > 0 && (
        <SurfaceCard className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Escalated Incident Reports ({recentComplaints.length})
            </h3>
            <Badge variant="neutral">Session & Dispatch Log</Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentComplaints.slice(0, 6).map((c) => (
              <div
                key={c.case_id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400">
                    {c.case_id} · {c.emergency_type}
                  </span>
                  <Badge variant="danger">{c.severity}</Badge>
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.location_name}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{c.description}</p>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 pt-0.5 truncate">
                  From: <strong>{c.reporter_name || 'Citizen'}</strong> {c.reporter_phone ? `(${c.reporter_phone})` : ''}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                  <span className="truncate">To: {(c.recipient_emails || []).join(', ')}</span>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    {c.gmail_url && (
                      <a
                        href={c.gmail_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                      >
                        Gmail <Mail className="w-3 h-3" />
                      </a>
                    )}
                    <a
                      href={c.mailto_url}
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-400 font-semibold hover:underline"
                    >
                      Mail <Mail className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}
    </div>
  );
}

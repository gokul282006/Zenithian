import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { isSupabaseConfigured } from '../services/supabase';
import { useDeveloper } from '../context/DeveloperContext';
import {
  Settings as SettingsIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Key,
  Database,
  Globe,
  Cpu,
  ShieldCheck,
  ShieldAlert,
  Lock,
  LogOut,
  ArrowLeft,
  Activity,
  MapPin,
  Phone,
  Mail,
  Monitor,
  ExternalLink,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    });
  } catch {
    return ts;
  }
}

export default function Settings({ backendStatus, onRefreshStatus }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    devUser,
    devToken,
    isDeveloper,
    checkingAuth,
    authConfigured,
    signInDeveloper,
    signOutDeveloper,
  } = useDeveloper();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [diagnostics, setDiagnostics] = useState(null);
  const [loading, setLoading] = useState(false);

  // Live Developer Monitor state
  const [monitorTab, setMonitorTab] = useState('visitors');
  const [complaints, setComplaints] = useState([]);
  const [loginLogs, setLoginLogs] = useState([]);
  const [visitorLogs, setVisitorLogs] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const runDiagnostics = async (notify = false) => {
    setLoading(true);
    const res = await api.fetchStatus();
    if (res.success) {
      setDiagnostics(res.data);
      if (notify) {
        toast({ title: 'Diagnostics Refreshed', description: 'All system checks completed.', variant: 'success' });
      }
    } else if (notify) {
      toast({ title: 'Backend Unreachable', description: res.error, variant: 'warning' });
    }
    if (onRefreshStatus) onRefreshStatus();
    setLoading(false);
  };

  const fetchActivityLogs = useCallback(async () => {
    if (!devToken) return;
    setMonitorLoading(true);
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'GET',
        headers: { Authorization: `Bearer ${devToken}` },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (data?.current_session) setCurrentSession(data.current_session);
      if (res.ok && data?.success) {
        setComplaints(Array.isArray(data.complaints) ? data.complaints : []);
        setLoginLogs(Array.isArray(data.login_logs) ? data.login_logs : []);
        setVisitorLogs(Array.isArray(data.visitor_logs) ? data.visitor_logs : []);
        setMonitorError('');
        setLastSyncedAt(new Date());
      } else {
        setMonitorError(data?.error || 'Could not load activity logs.');
      }
    } catch {
      setMonitorError('Unable to reach activity monitor right now.');
    } finally {
      setMonitorLoading(false);
    }
  }, [devToken]);

  useEffect(() => {
    if (isDeveloper) {
      runDiagnostics(false);
      fetchActivityLogs();
    }
  }, [isDeveloper, fetchActivityLogs]);

  // Auto-refresh live monitor every 15 seconds while unlocked
  useEffect(() => {
    if (!isDeveloper || !autoRefresh) return;
    const id = setInterval(() => {
      fetchActivityLogs();
    }, 15000);
    return () => clearInterval(id);
  }, [isDeveloper, autoRefresh, fetchActivityLogs]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setAuthLoading(true);
    setAuthError('');
    const res = await signInDeveloper(email, password);
    setAuthLoading(false);
    if (res.success) {
      setPassword('');
      toast({
        title: 'Developer Mode Unlocked',
        description: `Signed in as ${res.user.email}`,
        variant: 'success',
      });
    } else {
      setAuthError(res.error);
    }
  };

  const handleSignOut = async () => {
    await signOutDeveloper();
    setDiagnostics(null);
    setComplaints([]);
    setLoginLogs([]);
    setVisitorLogs([]);
    setCurrentSession(null);
    toast({ title: 'Developer Mode Locked', description: 'Diagnostics & logs are hidden from public view.', variant: 'info' });
  };

  if (checkingAuth) {
    return (
      <div className="p-8 max-w-md mx-auto text-center text-xs text-slate-500">
        Checking access permissions...
      </div>
    );
  }

  if (!isDeveloper) {
    return (
      <div className="p-6 sm:p-12 max-w-md mx-auto">
        <SurfaceCard className="p-6 sm:p-8 space-y-5 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-blue-600/10 border border-blue-500/25 text-blue-600 dark:text-cyan-400 flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Developer Access Only
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Background services, complaint logs, login activity, and system diagnostics are restricted to the platform developer. Public visitors can use all Zenithian features without signing in.
            </p>
          </div>

          {!authConfigured ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
              Developer authentication is not configured in this deployment.
            </div>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Developer Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="developer@domain.com"
                  autoComplete="email"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="input-field"
                />
              </div>

              {authError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
                  {authError}
                </div>
              )}

              <Button type="submit" loading={authLoading} className="w-full">
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock Developer Panel</span>
              </Button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-center">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:hover:text-cyan-400 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Public Portal</span>
            </button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const isOnline = backendStatus?.status === 'online';
  const apiHostLabel = (() => {
    const raw = (import.meta.env.VITE_API_URL || '').trim();
    if (!raw) return 'Same-origin /api';
    try {
      return new URL(raw).host;
    } catch {
      return raw.replace(/^https?:\/\//, '');
    }
  })();

  const criticalCount = complaints.filter((c) => String(c.severity || '').toLowerCase() === 'critical').length;
  const failedLogins = loginLogs.filter((l) => l.event === 'LOGIN_FAILED').length;
  const uniqueVisitorIps = new Set(visitorLogs.map((v) => v.ip).filter((ip) => ip && ip !== 'unknown')).size;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <SectionHeader
        eyebrow={`Developer Console · ${devUser?.email || ''}`}
        title="Developer Monitor & Diagnostics"
        icon={SettingsIcon}
        description="Private live feed of submitted emergency complaints, login/IP audit logs, and backend service telemetry."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={loading || monitorLoading}
              onClick={() => {
                runDiagnostics(true);
                fetchActivityLogs();
              }}
            >
              {!(loading || monitorLoading) && <RefreshCw className="w-3.5 h-3.5" />}
              <span>Refresh All</span>
            </Button>
            <Button variant="danger" size="sm" onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock View</span>
            </Button>
          </div>
        }
      />

      {/* Current Session Info Banner */}
      {currentSession && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold">Your Active Session:</span>
            <span className="font-mono">{currentSession.ip}</span>
            <span>·</span>
            <span>{currentSession.location}</span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Auto-refresh (15s)</span>
            {lastSyncedAt && (
              <span className="font-mono opacity-75">
                · {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
          </label>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Page Visits</p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{visitorLogs.length}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">Unique IPs</p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{uniqueVisitorIps}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Complaints</p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{complaints.length}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-rose-500">Critical Alerts</p>
          <p className="font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400">{criticalCount}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">Failed Logins</p>
          <p className="font-display text-2xl font-extrabold text-amber-600 dark:text-amber-400">{failedLogins}</p>
        </SurfaceCard>
      </div>

      {/* Live Monitor Panel: Visitors + Complaints + Login/IP Logs */}
      <SurfaceCard className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMonitorTab('visitors')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                monitorTab === 'visitors'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Website Visitors ({visitorLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMonitorTab('complaints')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                monitorTab === 'complaints'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Emergency Complaints ({complaints.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMonitorTab('logins')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                monitorTab === 'logins'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Login &amp; IP Activity ({loginLogs.length})</span>
            </button>
          </div>
          <Badge variant={monitorError ? 'warning' : 'success'} dot>
            {monitorError ? 'Sync Warning' : autoRefresh ? 'Live · 15s Poll' : 'Paused'}
          </Badge>
        </div>

        {monitorError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
            {monitorError}
          </div>
        )}

        {monitorTab === 'visitors' ? (
          visitorLogs.length === 0 ? (
            <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <Globe className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">No visitor access logs yet</p>
              <p>Every website visit logs page path, IP address, approx. city/country, browser, and time automatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3">Page Visited</th>
                    <th className="py-2 pr-3">IP Address</th>
                    <th className="py-2 pr-3">Approx. Location</th>
                    <th className="py-2 pr-3">Referrer</th>
                    <th className="py-2 pr-3">Device / Browser</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {visitorLogs.map((v) => (
                    <tr key={v.id || `${v.timestamp}-${v.ip}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700 dark:text-cyan-400 max-w-[180px] truncate" title={v.path}>
                        {v.path || '/'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {v.ip}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {v.location}
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[160px] truncate" title={v.referrer}>
                        {v.referrer || 'Direct'}
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[240px] truncate" title={v.user_agent}>
                        {v.user_agent}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatTimestamp(v.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : monitorTab === 'complaints' ? (
          complaints.length === 0 ? (
            <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <ShieldAlert className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">No complaints recorded yet</p>
              <p>Any emergency complaint submitted on `/complaint` will appear here automatically.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {complaints.map((c) => {
                const mapsUrl =
                  c.latitude != null && c.longitude != null
                    ? `https://www.google.com/maps?q=${c.latitude},${c.longitude}`
                    : null;
                return (
                  <div
                    key={c.case_id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{c.case_id}</span>
                        <Badge variant="danger">{c.severity || 'High'}</Badge>
                        <span className="font-bold text-slate-900 dark:text-white">{c.emergency_type}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatTimestamp(c.submitted_at)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Complainant Details
                        </p>
                        <p className="font-semibold text-slate-900 dark:text-white">{c.reporter_name || 'Not specified'}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                          {c.reporter_phone && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="w-3 h-3 text-cyan-500" />
                              {c.reporter_phone}
                            </span>
                          )}
                          {c.reporter_email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-cyan-500" />
                              {c.reporter_email}
                            </span>
                          )}
                        </div>
                        {c.reporter_address && (
                          <p className="text-[11px] text-slate-500">{c.reporter_address}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Incident Location &amp; Authority
                        </p>
                        <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{c.location_name}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          To: <strong>{c.recipient_name || 'Authority'}</strong>{' '}
                          <span className="font-mono text-[10px]">
                            ({(c.recipient_emails || []).join(', ')})
                          </span>
                        </p>
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                          >
                            <span>Open Pin ({Number(c.latitude).toFixed(4)}, {Number(c.longitude).toFixed(4)})</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <p className="text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950/60 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                      {c.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-500 pt-0.5">
                      <span>IP: <strong className="text-slate-700 dark:text-slate-300">{c.client_ip || 'unknown'}</strong></span>
                      <span>Region: <strong className="text-slate-700 dark:text-slate-300">{c.approx_location || 'Unknown'}</strong></span>
                      {c.user_agent && (
                        <span className="inline-flex items-center gap-1 truncate max-w-md" title={c.user_agent}>
                          <Monitor className="w-3 h-3 shrink-0" />
                          <span className="truncate">{c.user_agent}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : loginLogs.length === 0 ? (
          <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <Activity className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No login activity recorded yet</p>
            <p>Every sign-in attempt with IP, location, and device details appears here automatically.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 pr-3">Approx. Location</th>
                  <th className="py-2 pr-3">Device / Browser</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loginLogs.map((log) => {
                  const ok = log.event === 'LOGIN_SUCCESS';
                  return (
                    <tr key={log.id || `${log.timestamp}-${log.ip}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <Badge variant={ok ? 'success' : 'danger'}>
                          {ok ? <UserCheck className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                          <span>{ok ? 'Success' : 'Failed'}</span>
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {log.email}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {log.ip}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {log.location}
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[260px] truncate" title={log.user_agent}>
                        {log.user_agent}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatTimestamp(log.timestamp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SurfaceCard className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-5 h-5 text-cyan-500" />
              <h3 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                Python FastAPI Server
              </h3>
            </div>
            <Badge variant={isOnline ? 'success' : 'warning'} dot>
              {isOnline ? `${apiHostLabel} · Online` : 'Offline'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Handles open-data location retrieval, grounded prompt assembly, TF-IDF chunking, and{' '}
            <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">
              python-pptx
            </code>{' '}
            generation.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Key className="w-5 h-5 text-blue-500" />
              <h3 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                AI Model Integration
              </h3>
            </div>
            {backendStatus?.ai_configured ? (
              <Badge variant="success">
                <CheckCircle2 className="w-3 h-3" /> Configured
              </Badge>
            ) : (
              <Badge variant="warning">
                <AlertCircle className="w-3 h-3" /> Key Optional
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Supports <strong>Google Gemini 2.5 Flash</strong>. Configure{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">
              GEMINI_API_KEY
            </code>{' '}
            in{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">
              backend/.env
            </code>
            .
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Globe className="w-5 h-5 text-emerald-500" />
              <h3 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                Open Data Connectors
              </h3>
            </div>
            <Badge variant={isOnline ? 'success' : 'neutral'}>
              {diagnostics?.services?.retrieval_service ? 'Active' : 'Ready'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Live integration with Wikipedia REST API, Wikidata, OpenStreetMap Nominatim, and Google News RSS.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-indigo-400" />
              <h3 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                Database Persistence (Supabase)
              </h3>
            </div>
            {isSupabaseConfigured() ? (
              <Badge variant="success">Configured</Badge>
            ) : (
              <Badge variant="neutral">Session Storage Mode</Badge>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            PostgreSQL archive persistence layer. Configure{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">
              SUPABASE_URL
            </code>{' '}
            for cloud history storage.
          </p>
        </SurfaceCard>
      </div>

      {/* Live Service Diagnostics Payload */}
      {diagnostics?.services && (
        <SurfaceCard className="p-6 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Live Backend Service Matrix
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {Object.entries(diagnostics.services).map(([k, v]) => (
              <div
                key={k}
                className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <span className="font-mono text-slate-500 dark:text-slate-400">{k}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-200 text-right truncate">{v}</span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* Environment Setup Card */}
      <SurfaceCard className="p-6 sm:p-8 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-cyan-500" />
          Environment Setup Guide
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Note: Complaints and login logs persist on the Render backend instance (`/tmp/zenithian_dev_store.json`). Restore Supabase or attach a managed Postgres/Redis database for permanent archival storage.
        </p>
        <pre className="bg-slate-950 p-4 rounded-xl text-xs font-mono text-cyan-400 overflow-x-auto border border-slate-800 select-all">
{`GEMINI_API_KEY=your_gemini_api_key_here
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key
DEV_MONITOR_SECRET=your_shared_internal_secret`}
        </pre>
      </SurfaceCard>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useDeveloper } from '../context/DeveloperContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import {
  Webhook,
  Sparkles,
  Database,
  Users,
  Activity,
  ShieldCheck,
  ShieldAlert,
  UserCog,
  RefreshCw,
  LogOut,
  Terminal,
  Sun,
  Moon,
  Globe,
  MapPin,
  Phone,
  Mail,
  Monitor,
  ExternalLink,
  Search,
  Download,
  UserCheck,
  UserX,
  Lock,
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import {
  DeveloperProfileSection,
  UserManagementSection,
} from '../components/developer/DeveloperProfileAndUsers';
import {
  ApiManagementSection,
  AiConfigurationSection,
  DataSourceManagementSection,
  SecurityPermissionsSection,
} from '../components/developer/DeveloperConfigSections';

const PORTAL_SECTIONS = [
  {
    id: 'apis',
    label: 'API Management',
    desc: 'Endpoint registry & live health checks',
    icon: Webhook,
  },
  {
    id: 'ai',
    label: 'AI Model Configuration',
    desc: 'Models, RAG pipeline & server defaults',
    icon: Sparkles,
  },
  {
    id: 'datasources',
    label: 'Data Source Management',
    desc: 'Open-data connectors & service matrix',
    icon: Database,
  },
  {
    id: 'users',
    label: 'User Management',
    desc: 'Registered accounts & visitor sessions',
    icon: Users,
  },
  {
    id: 'monitoring',
    label: 'System Monitoring',
    desc: 'Live visits, complaints & service telemetry',
    icon: Activity,
  },
  {
    id: 'security',
    label: 'Security & Logs',
    desc: 'RBAC policy, audit feed & auth events',
    icon: ShieldCheck,
  },
  {
    id: 'profile',
    label: 'Developer Profile',
    desc: 'Session identity & maintainer details',
    icon: UserCog,
  },
];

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

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export default function DeveloperDashboard({ backendStatus, onRefreshStatus }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const {
    devUser,
    devToken,
    isDeveloper,
    checkingAuth,
    accessDenied,
    signOutDeveloper,
  } = useDeveloper();

  const initialSection = PORTAL_SECTIONS.some((s) => s.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'monitoring';
  const [activeSection, setActiveSection] = useState(initialSection);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && PORTAL_SECTIONS.some((s) => s.id === tab)) {
      setActiveSection(tab);
    }
  }, [searchParams]);

  const selectSection = (id) => {
    setActiveSection(id);
    setSearchParams({ tab: id }, { replace: true });
  };

  // Diagnostics & Live Monitor state
  const [diagnostics, setDiagnostics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [monitorTab, setMonitorTab] = useState('visitors');
  const [logSearch, setLogSearch] = useState('');
  const [complaints, setComplaints] = useState([]);
  const [loginLogs, setLoginLogs] = useState([]);
  const [visitorLogs, setVisitorLogs] = useState([]);
  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [approvedDevelopers, setApprovedDevelopers] = useState([]);
  const [serverAiConfig, setServerAiConfig] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [dbStats, setDbStats] = useState(null);
  const [backups, setBackups] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  const [complaintDrafts, setComplaintDrafts] = useState({});
  const [currentSession, setCurrentSession] = useState(null);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const runDiagnostics = useCallback(async (notify = false) => {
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
  }, [onRefreshStatus, toast]);

  const fetchActivityLogs = useCallback(async () => {
    if (!devToken) return;
    setMonitorLoading(true);
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'GET',
        headers: { Authorization: `Bearer ${devToken}` },
        cache: 'no-store',
      });

      if (res.status === 401 || res.status === 403) {
        await signOutDeveloper();
        navigate('/developer/login', { replace: true, state: { denied: res.status === 403 } });
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (data?.current_session) setCurrentSession(data.current_session);
      if (res.ok && data?.success) {
        setComplaints(Array.isArray(data.complaints) ? data.complaints : []);
        setLoginLogs(Array.isArray(data.login_logs) ? data.login_logs : []);
        setVisitorLogs(Array.isArray(data.visitor_logs) ? data.visitor_logs : []);
        setRegisteredUsers(Array.isArray(data.users) ? data.users : []);
        setApprovedDevelopers(Array.isArray(data.approved_developers) ? data.approved_developers : []);
        if (data.ai_config) setServerAiConfig(data.ai_config);
        if (data.telemetry) setTelemetry(data.telemetry);
        if (data.database) setDbStats(data.database);
        if (Array.isArray(data.backups)) setBackups(data.backups);
        setMonitorError(data.sync_warning || '');
        setLastSyncedAt(new Date());
      } else {
        setMonitorError(data?.error || data?.detail || 'Could not load activity logs.');
      }
    } catch {
      setMonitorError('Unable to reach developer monitor service right now.');
    } finally {
      setMonitorLoading(false);
    }
  }, [devToken, navigate, signOutDeveloper]);

  useEffect(() => {
    if (isDeveloper) {
      runDiagnostics(false);
      fetchActivityLogs();
    }
  }, [isDeveloper, fetchActivityLogs, runDiagnostics]);

  useEffect(() => {
    if (!isDeveloper || !autoRefresh) return;
    const id = setInterval(() => {
      fetchActivityLogs();
    }, 15000);
    return () => clearInterval(id);
  }, [isDeveloper, autoRefresh, fetchActivityLogs]);

  const handleToggleUserStatus = async (userId, nextStatus) => {
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({
          action: 'update_user_status',
          user_id: userId,
          status: nextStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.user) {
        setRegisteredUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
        toast({
          title: nextStatus === 'suspended' ? 'User Suspended' : 'User Activated',
          description: `${data.user.email} is now ${nextStatus}.`,
          variant: nextStatus === 'suspended' ? 'warning' : 'success',
        });
        fetchActivityLogs();
      } else {
        toast({
          title: 'Action Failed',
          description: data?.error || data?.detail || 'Unable to update user status.',
          variant: 'warning',
        });
      }
    } catch {
      toast({ title: 'Network Error', description: 'Could not reach backend server.', variant: 'warning' });
    }
  };

  const handleSaveAiConfig = async (configPayload) => {
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({
          action: 'update_ai_config',
          config: configPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.ai_config) {
        setServerAiConfig(data.ai_config);
        toast({
          title: 'AI Configuration Saved',
          description: 'Updated server-side model defaults and logged audit event.',
          variant: 'success',
        });
        fetchActivityLogs();
        return true;
      }
      toast({
        title: 'Save Warning',
        description: data?.error || 'Could not sync AI configuration to server.',
        variant: 'warning',
      });
      return false;
    } catch {
      toast({ title: 'Network Error', description: 'Backend unreachable while saving config.', variant: 'warning' });
      return false;
    }
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({ action: 'create_backup' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        if (Array.isArray(data.backups)) setBackups(data.backups);
        toast({
          title: 'Database Backup Created',
          description: `Saved snapshot ${data.backup?.filename || ''}`,
          variant: 'success',
        });
        fetchActivityLogs();
      } else {
        toast({ title: 'Backup Failed', description: data?.error || data?.detail || 'Endpoint unavailable.', variant: 'warning' });
      }
    } catch {
      toast({ title: 'Network Error', description: 'Could not reach backup service.', variant: 'warning' });
    } finally {
      setBackingUp(false);
    }
  };

  const handleReviewComplaint = async (caseId, status, adminNotes) => {
    try {
      const res = await fetch('/api/dev-monitor', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${devToken}`,
        },
        body: JSON.stringify({
          action: 'update_complaint_status',
          case_id: caseId,
          status,
          admin_notes: adminNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.complaint) {
        setComplaints((prev) => prev.map((c) => (c.case_id === caseId ? data.complaint : c)));
        toast({
          title: 'Complaint Updated',
          description: `${caseId} set to "${status}" (audit entry logged).`,
          variant: 'success',
        });
        fetchActivityLogs();
      } else {
        toast({ title: 'Update Failed', description: data?.error || data?.detail || 'Could not update complaint.', variant: 'warning' });
      }
    } catch {
      toast({ title: 'Network Error', description: 'Could not reach backend server.', variant: 'warning' });
    }
  };

  const handleSignOut = async () => {
    await signOutDeveloper();
    toast({
      title: 'Signed Out of Developer Portal',
      description: 'Your developer session token has been revoked.',
      variant: 'info',
    });
    navigate('/developer/login', { replace: true });
  };

  const apiHostLabel = useMemo(() => {
    const raw = (import.meta.env.VITE_API_URL || '').trim();
    if (!raw) return 'Same-origin /api';
    try {
      return new URL(raw).host;
    } catch {
      return raw.replace(/^https?:\/\//, '');
    }
  }, []);

  const criticalCount = complaints.filter((c) => String(c.severity || '').toLowerCase() === 'critical').length;
  const failedLogins = loginLogs.filter((l) => l.event === 'LOGIN_FAILED' || l.event === 'DEV_ACCESS_DENIED').length;
  const uniqueVisitorIps = new Set(visitorLogs.map((v) => v.ip).filter((ip) => ip && ip !== 'unknown')).size;

  const filteredVisitors = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return visitorLogs;
    return visitorLogs.filter((v) =>
      [v.path, v.ip, v.location, v.referrer, v.user_agent].some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [visitorLogs, logSearch]);

  const filteredComplaints = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return complaints;
    return complaints.filter((c) =>
      [c.case_id, c.emergency_type, c.reporter_name, c.location_name, c.description, c.client_ip].some((f) =>
        String(f || '').toLowerCase().includes(q)
      )
    );
  }, [complaints, logSearch]);

  const filteredLogins = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return loginLogs;
    return loginLogs.filter((l) =>
      [l.event, l.email, l.ip, l.location, l.user_agent].some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [loginLogs, logSearch]);

  const handleExportCsv = () => {
    let headers = [];
    let rows = [];
    if (monitorTab === 'visitors') {
      headers = ['Path', 'IP', 'Location', 'Referrer', 'UserAgent', 'Timestamp'];
      rows = filteredVisitors.map((v) => [v.path, v.ip, v.location, v.referrer, v.user_agent, v.timestamp]);
    } else if (monitorTab === 'complaints') {
      headers = ['CaseID', 'Type', 'Severity', 'Reporter', 'Phone', 'Location', 'IP', 'SubmittedAt'];
      rows = filteredComplaints.map((c) => [c.case_id, c.emergency_type, c.severity, c.reporter_name, c.reporter_phone, c.location_name, c.client_ip, c.submitted_at]);
    } else {
      headers = ['Event', 'Email', 'IP', 'Location', 'UserAgent', 'Timestamp'];
      rows = filteredLogins.map((l) => [l.event, l.email, l.ip, l.location, l.user_agent, l.timestamp]);
    }
    const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terraciviq-dev-${monitorTab}-logs.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Logs Exported', description: `Downloaded ${rows.length} rows as CSV.`, variant: 'success' });
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-xs font-mono uppercase tracking-wider">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
          <span>Verifying role-based access...</span>
        </div>
      </div>
    );
  }

  if (!isDeveloper) {
    return <Navigate to="/developer/login" replace state={{ denied: accessDenied }} />;
  }

  const activeMeta = PORTAL_SECTIONS.find((s) => s.id === activeSection) || PORTAL_SECTIONS[0];
  const ActiveIcon = activeMeta.icon;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 dark:text-slate-100">
      {/* Isolated Developer Portal Top Bar */}
      <header className="sticky top-0 z-40 bg-slate-950 text-slate-100 border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-400 flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-white truncate">
                  Developer Portal
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-semibold">
                  <Lock className="w-2.5 h-2.5" />
                  RBAC Verified
                </span>
              </div>
              <p className="font-mono text-[10px] text-slate-400 truncate">
                {devUser?.email} · /developer/dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                runDiagnostics(true);
                fetchActivityLogs();
              }}
              disabled={loading || monitorLoading}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${(loading || monitorLoading) ? 'animate-spin text-cyan-400' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        <SectionHeader
          eyebrow={`Separate Access · Developer Portal`}
          title={activeMeta.label}
          icon={ActiveIcon}
          description={activeMeta.desc}
        />

        {/* Mobile horizontal nav */}
        <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
          {PORTAL_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  active
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-20">
            <SurfaceCard className="p-3 space-y-1">
              <div className="px-3 py-2 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Control Plane
                </span>
                <Badge variant="success" dot>Live</Badge>
              </div>

              {PORTAL_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id)}
                    className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-white' : 'text-cyan-500'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-tight truncate">{sec.label}</p>
                      <p className={`text-[10px] leading-tight mt-0.5 truncate ${active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                        {sec.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </SurfaceCard>
          </aside>

          {/* Active Section Content */}
          <div className="lg:col-span-9 min-w-0 space-y-5">
            {activeSection === 'apis' && (
              <ApiManagementSection apiHostLabel={apiHostLabel} backendStatus={backendStatus} />
            )}

            {activeSection === 'ai' && (
              <AiConfigurationSection
                backendStatus={backendStatus}
                diagnostics={diagnostics}
                serverAiConfig={serverAiConfig}
                onSaveServerConfig={handleSaveAiConfig}
              />
            )}

            {activeSection === 'datasources' && (
              <DataSourceManagementSection
                backendStatus={backendStatus}
                diagnostics={diagnostics}
                onRefreshDiagnostics={() => runDiagnostics(true)}
                loading={loading}
              />
            )}

            {activeSection === 'users' && (
              <UserManagementSection
                visitorLogs={visitorLogs}
                loginLogs={loginLogs}
                devUser={devUser}
                registeredUsers={registeredUsers}
                approvedDevelopers={approvedDevelopers}
                onToggleUserStatus={handleToggleUserStatus}
              />
            )}

            {activeSection === 'profile' && (
              <DeveloperProfileSection
                devUser={devUser}
                currentSession={currentSession}
                lastSyncedAt={lastSyncedAt}
                onSignOut={handleSignOut}
                visitorCount={visitorLogs.length}
                complaintCount={complaints.length}
                loginLogCount={loginLogs.length}
              />
            )}

            {activeSection === 'security' && (
              <SecurityPermissionsSection
                failedLogins={failedLogins}
                loginLogs={loginLogs}
                onSignOut={handleSignOut}
              />
            )}

            {activeSection === 'monitoring' && (
              <div className="space-y-5">
                {currentSession && (
                  <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="font-semibold">Active Dev Session:</span>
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

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
                  <SurfaceCard className="p-4 space-y-1">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Page Visits</p>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{visitorLogs.length}</p>
                  </SurfaceCard>
                  <SurfaceCard className="p-4 space-y-1">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">Registered Users</p>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{registeredUsers.length}</p>
                  </SurfaceCard>
                  <SurfaceCard className="p-4 space-y-1">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Unique IPs</p>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{uniqueVisitorIps}</p>
                  </SurfaceCard>
                  <SurfaceCard className="p-4 space-y-1">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-rose-500">Critical Alerts</p>
                    <p className="font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400">{criticalCount}</p>
                  </SurfaceCard>
                  <SurfaceCard className="p-4 space-y-1 col-span-2 md:col-span-1">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">Security Events</p>
                    <p className="font-display text-2xl font-extrabold text-amber-600 dark:text-amber-400">{failedLogins}</p>
                  </SurfaceCard>
                </div>

                {/* Live API Telemetry & Persistent SQLite Backup Bar */}
                <SurfaceCard className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs flex-1">
                    <div>
                      <p className="text-[10px] font-mono uppercase text-slate-500">API Requests</p>
                      <p className="font-display font-bold text-slate-900 dark:text-white">{telemetry?.total_requests ?? '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono uppercase text-slate-500">Avg Latency</p>
                      <p className="font-display font-bold text-slate-900 dark:text-white">{telemetry ? `${telemetry.avg_latency_ms} ms` : '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono uppercase text-slate-500">5xx / Rate Limited</p>
                      <p className="font-display font-bold text-slate-900 dark:text-white">
                        {telemetry ? `${telemetry.error_5xx} / ${telemetry.rate_limited}` : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono uppercase text-slate-500">{dbStats?.engine || 'Cloud Data Store'}</p>
                      <p className="font-display font-bold text-slate-900 dark:text-white">
                        {dbStats ? `${(dbStats.size_bytes / 1024).toFixed(1)} KB (${backups.length} bkp)` : 'Standby'}
                      </p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" loading={backingUp} onClick={handleCreateBackup} className="shrink-0">
                    <Database className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Create DB Backup</span>
                  </Button>
                </SurfaceCard>

                <SurfaceCard className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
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
                          <span>Visitors ({visitorLogs.length})</span>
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
                          <span>Complaints ({complaints.length})</span>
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
                          <span>Auth &amp; Audit ({loginLogs.length})</span>
                        </button>
                      </div>
                      <Badge variant={monitorError ? 'warning' : 'success'} dot>
                        {monitorError ? 'Sync Warning' : autoRefresh ? 'Live · 15s Poll' : 'Paused'}
                      </Badge>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="search"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder={`Search ${monitorTab} logs...`}
                          aria-label="Search monitor logs"
                          className="input-field py-1.5 pl-8 text-xs"
                        />
                      </div>
                      <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </Button>
                    </div>
                  </div>

                  {monitorError && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                      {monitorError}
                    </div>
                  )}

                  {monitorTab === 'visitors' ? (
                    filteredVisitors.length === 0 ? (
                      <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <Globe className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">No matching visitor access logs</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                              <th className="py-2 pr-3">Page</th>
                              <th className="py-2 pr-3">IP</th>
                              <th className="py-2 pr-3">Location</th>
                              <th className="py-2 pr-3">Referrer</th>
                              <th className="py-2 pr-3">Device</th>
                              <th className="py-2">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {filteredVisitors.map((v) => (
                              <tr key={v.id || `${v.timestamp}-${v.ip}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700 dark:text-cyan-400 max-w-[160px] truncate" title={v.path}>
                                  {v.path || '/'}
                                </td>
                                <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{v.ip}</td>
                                <td className="py-2.5 pr-3 whitespace-nowrap">{v.location}</td>
                                <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[140px] truncate">{v.referrer || 'Direct'}</td>
                                <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[180px] truncate" title={v.user_agent}>{v.user_agent}</td>
                                <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatTimestamp(v.timestamp)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : monitorTab === 'complaints' ? (
                    filteredComplaints.length === 0 ? (
                      <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <ShieldAlert className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">No complaints recorded</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredComplaints.map((c) => {
                          const mapsUrl =
                            c.latitude != null && c.longitude != null
                              ? `https://www.google.com/maps?q=${c.latitude},${c.longitude}`
                              : null;
                          return (
                            <div
                              key={c.case_id}
                              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{c.case_id}</span>
                                  <Badge variant="danger">{c.severity || 'High'}</Badge>
                                  <span className="font-bold text-slate-900 dark:text-white">{c.emergency_type}</span>
                                </div>
                                <span className="font-mono text-[11px] text-slate-500">{formatTimestamp(c.submitted_at)}</span>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                                <div className="space-y-1">
                                  <p className="font-semibold text-slate-800 dark:text-slate-200">{c.reporter_name || 'Not specified'}</p>
                                  <div className="flex flex-wrap gap-3 text-slate-500">
                                    {c.reporter_phone && <span className="inline-flex items-center gap-1 font-mono"><Phone className="w-3 h-3" />{c.reporter_phone}</span>}
                                    {c.reporter_email && <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" />{c.reporter_email}</span>}
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <p className="font-semibold flex items-center gap-1 text-slate-800 dark:text-slate-200">
                                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    {c.location_name}
                                  </p>
                                  {mapsUrl && (
                                    <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-400 hover:underline">
                                      <span>Open Coordinates</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950/60 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                                {c.description}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                <Badge variant="info">Status: {c.status || 'Submitted'}</Badge>
                                <Badge variant="neutral">{c.verification_count || 0} community verifications</Badge>
                                {c.duplicate_of && (
                                  <Badge variant="warning">Duplicate of {c.duplicate_of}</Badge>
                                )}
                              </div>
                              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                                <select
                                  aria-label={`Status for ${c.case_id}`}
                                  value={complaintDrafts[c.case_id]?.status ?? c.status ?? 'Submitted'}
                                  onChange={(e) =>
                                    setComplaintDrafts((prev) => ({
                                      ...prev,
                                      [c.case_id]: {
                                        ...(prev[c.case_id] || {}),
                                        status: e.target.value,
                                      },
                                    }))
                                  }
                                  className="input-field py-1.5 text-xs sm:w-44"
                                >
                                  {['Submitted', 'Under Review', 'Community Verified', 'Escalated', 'Resolved', 'Rejected'].map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={complaintDrafts[c.case_id]?.note ?? c.admin_notes ?? ''}
                                  onChange={(e) =>
                                    setComplaintDrafts((prev) => ({
                                      ...prev,
                                      [c.case_id]: {
                                        ...(prev[c.case_id] || {}),
                                        note: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Reviewer audit note..."
                                  className="input-field py-1.5 text-xs flex-1"
                                />
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() =>
                                    handleReviewComplaint(
                                      c.case_id,
                                      complaintDrafts[c.case_id]?.status ?? c.status ?? 'Submitted',
                                      complaintDrafts[c.case_id]?.note ?? c.admin_notes ?? ''
                                    )
                                  }
                                >
                                  <span>Update Status</span>
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : filteredLogins.length === 0 ? (
                    <div className="py-10 text-center space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <Monitor className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">No authentication events recorded</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                            <th className="py-2 pr-3">Event</th>
                            <th className="py-2 pr-3">Actor / Email</th>
                            <th className="py-2 pr-3">IP</th>
                            <th className="py-2 pr-3">Region</th>
                            <th className="py-2">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {filteredLogins.map((l) => {
                            const ok = l.event === 'LOGIN_SUCCESS' || l.event === 'USER_LOGIN_SUCCESS' || l.event === 'USER_REGISTERED' || l.event === 'USER_ACTIVATED';
                            const bad = l.event === 'LOGIN_FAILED' || l.event === 'DEV_ACCESS_DENIED' || l.event === 'USER_LOGIN_BLOCKED' || l.event === 'USER_SUSPENDED';
                            return (
                              <tr key={l.id || `${l.timestamp}-${l.ip}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 pr-3 whitespace-nowrap">
                                  <Badge variant={bad ? 'danger' : ok ? 'success' : 'info'}>
                                    {bad ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                                    <span>{l.event}</span>
                                  </Badge>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-slate-800 dark:text-slate-200">{l.email}</td>
                                <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{l.ip}</td>
                                <td className="py-2.5 pr-3 whitespace-nowrap">{l.location}</td>
                                <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{formatTimestamp(l.timestamp)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SurfaceCard>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  UserCog,
  Users,
  ShieldCheck,
  Mail,
  Phone,
  Globe,
  Clock,
  Lock,
  LogOut,
  Search,
  MapPin,
  Monitor,
  UserCheck,
  UserX,
  Database,
  Copy,
  Check,
  Activity,
} from 'lucide-react';
import { Badge, Button, SurfaceCard } from '../ui/Primitives';
import { isSupabaseConfigured } from '../../services/supabase';
import { useToast } from '../../context/ToastContext';

function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return ts;
  }
}

export function DeveloperProfileSection({
  devUser,
  currentSession,
  lastSyncedAt,
  onSignOut,
  visitorCount,
  complaintCount,
  loginLogCount,
}) {
  const { toast } = useToast();
  const [copiedField, setCopiedField] = useState('');

  const handleCopy = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      toast({ title: 'Copied', description: `${label} copied to clipboard.`, variant: 'success' });
      setTimeout(() => setCopiedField(''), 1600);
    } catch {
      toast({ title: 'Copy Failed', description: 'Clipboard permission unavailable.', variant: 'warning' });
    }
  };

  const initials = (devUser?.email || 'DV')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-5">
      {/* Identity Card */}
      <SurfaceCard className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white font-display font-extrabold text-xl flex items-center justify-center shadow-md shrink-0">
              {initials}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                  {devUser?.email || 'Developer Admin'}
                </h2>
                <Badge variant="success" dot>
                  Authenticated
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Primary Platform Developer · Full Developer Console Access
              </p>
            </div>
          </div>

          <Button variant="danger" size="sm" onClick={onSignOut} className="shrink-0 self-start sm:self-center">
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Session</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Session IP</p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                {currentSession?.ip || 'Detecting...'}
              </span>
              {currentSession?.ip && (
                <button
                  type="button"
                  onClick={() => handleCopy('Session IP', currentSession.ip)}
                  aria-label="Copy session IP"
                  className="text-slate-400 hover:text-cyan-500 transition-colors"
                >
                  {copiedField === 'Session IP' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Approx. Region</p>
            <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
              <Globe className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span className="truncate">{currentSession?.location || 'Unknown region'}</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Token Policy</p>
            <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>12h HMAC · Session Storage</span>
            </p>
          </div>
        </div>
      </SurfaceCard>

      {/* Platform Owner & Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SurfaceCard className="p-5 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <UserCog className="w-4 h-4 text-blue-500" />
            Platform Maintainer Contact
          </h3>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Owner</span>
              <span className="font-semibold text-slate-900 dark:text-white">GokulNath A</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-cyan-500" /> Email
              </span>
              <a
                href="mailto:nathgokul441@gmail.com"
                className="font-mono text-blue-600 dark:text-cyan-400 hover:underline truncate"
              >
                nathgokul441@gmail.com
              </a>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-cyan-500" /> Phone
              </span>
              <a
                href="tel:6380834717"
                className="font-mono text-slate-900 dark:text-white hover:text-cyan-400 transition-colors"
              >
                6380834717
              </a>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-500" /> Console Route
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                /developer/dashboard · Disallowed in robots.txt
              </span>
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Console Snapshot
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
              <p className="font-display text-xl font-extrabold text-cyan-600 dark:text-cyan-400">{visitorCount}</p>
              <p className="text-[10px] font-mono uppercase text-slate-500">Visits</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
              <p className="font-display text-xl font-extrabold text-rose-600 dark:text-rose-400">{complaintCount}</p>
              <p className="text-[10px] font-mono uppercase text-slate-500">Complaints</p>
            </div>
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
              <p className="font-display text-xl font-extrabold text-blue-600 dark:text-blue-400">{loginLogCount}</p>
              <p className="text-[10px] font-mono uppercase text-slate-500">Auth Logs</p>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Last synced:{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {lastSyncedAt ? lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Pending...'}
            </span>
          </p>
        </SurfaceCard>
      </div>
    </div>
  );
}

export function UserManagementSection({
  visitorLogs,
  loginLogs,
  devUser,
  registeredUsers = [],
  approvedDevelopers = [],
  onToggleUserStatus,
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const aggregatedVisitors = useMemo(() => {
    const map = new Map();
    for (const v of visitorLogs || []) {
      const ip = v.ip || 'unknown';
      const existing = map.get(ip);
      if (!existing) {
        map.set(ip, {
          ip,
          location: v.location || 'Unknown region',
          lastPath: v.path || '/',
          lastSeen: v.timestamp,
          userAgent: v.user_agent || 'Unknown',
          visits: 1,
        });
      } else {
        existing.visits += 1;
        if (v.timestamp && (!existing.lastSeen || new Date(v.timestamp) > new Date(existing.lastSeen))) {
          existing.lastSeen = v.timestamp;
          existing.lastPath = v.path || '/';
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastSeen || 0) - new Date(a.lastSeen || 0)
    );
  }, [visitorLogs]);

  const adminAccounts = useMemo(() => {
    const successCount = (loginLogs || []).filter((l) => l.event === 'LOGIN_SUCCESS').length;
    const failedCount = (loginLogs || []).filter((l) => l.event === 'LOGIN_FAILED').length;
    const lastLogin = (loginLogs || []).find((l) => l.event === 'LOGIN_SUCCESS');
    const emails = approvedDevelopers.length > 0
      ? approvedDevelopers
      : [devUser?.email || 'Configured via DEV_EMAIL'];
    return emails.map((email) => ({
      email,
      role: 'Approved Developer',
      status: 'Active',
      successCount,
      failedCount,
      lastSeen: lastLogin?.timestamp || null,
      lastIp: lastLogin?.ip || '—',
    }));
  }, [devUser, loginLogs, approvedDevelopers]);

  const filteredRegisteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return registeredUsers;
    return registeredUsers.filter(
      (u) =>
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.status || '').toLowerCase().includes(q)
    );
  }, [registeredUsers, search]);

  const filteredVisitors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return aggregatedVisitors;
    return aggregatedVisitors.filter(
      (u) =>
        u.ip.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q) ||
        u.lastPath.toLowerCase().includes(q) ||
        u.userAgent.toLowerCase().includes(q)
    );
  }, [aggregatedVisitors, search]);

  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Developer Accounts
          </p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {adminAccounts.length}
          </p>
          <p className="text-[11px] text-slate-500">Server-verified env credentials</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            Unique Public Visitors
          </p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {aggregatedVisitors.length}
          </p>
          <p className="text-[11px] text-slate-500">Observed in live access logs</p>
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Registered Users
          </p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {registeredUsers.length}
          </p>
          <p className="text-[11px] text-slate-500">
            {supabaseReady ? 'Supabase + server auth directory' : 'Server-backed user accounts (role: user)'}
          </p>
        </SurfaceCard>
      </div>

      {/* Role Filter & Search */}
      <SurfaceCard className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Entries' },
              { id: 'accounts', label: `Registered (${registeredUsers.length})` },
              { id: 'developers', label: `Developers (${adminAccounts.length})` },
              { id: 'visitors', label: `Visitors (${aggregatedVisitors.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  roleFilter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by IP, region, path..."
              aria-label="Filter users and visitors"
              className="input-field py-1.5 pl-8 text-xs"
            />
          </div>
        </div>

        {(roleFilter === 'all' || roleFilter === 'developers') && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
              Privileged Accounts
            </h3>
            {adminAccounts.map((acc) => (
              <div
                key={acc.email}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{acc.email}</span>
                    <Badge variant="info">{acc.role}</Badge>
                    <Badge variant="success" dot>{acc.status}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                    <span>Last IP: <strong className="font-mono text-slate-700 dark:text-slate-300">{acc.lastIp}</strong></span>
                    <span>Last sign-in: <strong className="font-mono text-slate-700 dark:text-slate-300">{formatTimestamp(acc.lastSeen)}</strong></span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="success">
                    <UserCheck className="w-3 h-3" /> {acc.successCount} OK
                  </Badge>
                  <Badge variant={acc.failedCount > 0 ? 'warning' : 'neutral'}>
                    <UserX className="w-3 h-3" /> {acc.failedCount} Failed
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}

        {(roleFilter === 'all' || roleFilter === 'accounts') && (
          <div className="space-y-2.5 pt-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-500" />
              Registered Normal User Accounts
            </h3>
            {filteredRegisteredUsers.length === 0 ? (
              <div className="py-8 text-center space-y-1 text-xs text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <Users className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No registered user accounts yet</p>
                <p>Users signing up at /register appear here with role: &quot;user&quot; (no developer access).</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Last Login</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredRegisteredUsers.map((u) => {
                      const suspended = u.status === 'suspended';
                      return (
                        <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">{u.name}</td>
                          <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300">{u.email}</td>
                          <td className="py-2.5 pr-3"><Badge variant="neutral">user</Badge></td>
                          <td className="py-2.5 pr-3">
                            <Badge variant={suspended ? 'danger' : 'success'} dot>
                              {suspended ? 'Suspended' : 'Active'}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {formatTimestamp(u.last_login_at || u.created_at)}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            {onToggleUserStatus && (
                              <button
                                type="button"
                                onClick={() => onToggleUserStatus(u.id, suspended ? 'active' : 'suspended')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                  suspended
                                    ? 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                                    : 'border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                                }`}
                              >
                                {suspended ? 'Activate' : 'Suspend'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {(roleFilter === 'all' || roleFilter === 'visitors') && (
          <div className="space-y-2.5 pt-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-cyan-500" />
              Unique Normal Users (Observed Sessions)
            </h3>

            {filteredVisitors.length === 0 ? (
              <div className="py-10 text-center space-y-1 text-xs text-slate-500">
                <Activity className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No matching visitor sessions</p>
                <p>Public visitors appear here automatically as they explore TerraCiviq AI pages.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Visitor IP</th>
                      <th className="py-2 pr-3">Region</th>
                      <th className="py-2 pr-3">Last Module</th>
                      <th className="py-2 pr-3">Visits</th>
                      <th className="py-2 pr-3">Device</th>
                      <th className="py-2">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredVisitors.map((u) => (
                      <tr key={u.ip} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {u.ip}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-cyan-500 shrink-0" />
                            {u.location}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-blue-700 dark:text-cyan-400 max-w-[160px] truncate" title={u.lastPath}>
                          {u.lastPath}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant="neutral">{u.visits}</Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-slate-500 max-w-[200px] truncate" title={u.userAgent}>
                          <span className="inline-flex items-center gap-1">
                            <Monitor className="w-3 h-3 shrink-0" />
                            <span className="truncate">{u.userAgent}</span>
                          </span>
                        </td>
                        <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {formatTimestamp(u.lastSeen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/20 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
          <Database className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <span>
            TerraCiviq AI operates in open public portal mode for normal users (no mandatory signup). Configure{' '}
            <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">SUPABASE_URL</code> and{' '}
            <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">SUPABASE_KEY</code> to enable persistent user accounts and RBAC directory management.
          </span>
        </div>
      </SurfaceCard>
    </div>
  );
}

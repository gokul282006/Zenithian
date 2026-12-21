import React, { useEffect, useState } from 'react';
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
  Lock,
  LogOut,
  ArrowLeft,
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

export default function Settings({ backendStatus, onRefreshStatus }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    devUser,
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

  useEffect(() => {
    if (isDeveloper) {
      runDiagnostics(false);
    }
  }, [isDeveloper]);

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
    toast({ title: 'Developer Mode Locked', description: 'Diagnostics are hidden from public view.', variant: 'info' });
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
              Background services, API connectors, and system diagnostics are restricted to the platform developer. Public visitors can continue using all Zenithian features normally without signing in.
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

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <SectionHeader
        eyebrow={`Developer Console · ${devUser?.email || ''}`}
        title="System Configuration & Diagnostics"
        icon={SettingsIcon}
        description="Private telemetry for backend endpoints, AI provider status, RAG pipelines, and database persistence."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => runDiagnostics(true)}>
              {!loading && <RefreshCw className="w-3.5 h-3.5" />}
              <span>Re-run Diagnostics</span>
            </Button>
            <Button variant="danger" size="sm" onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock View</span>
            </Button>
          </div>
        }
      />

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
              <Badge variant="success">Connected</Badge>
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
          Configure live LLM synthesis and cloud persistence by adding a{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-cyan-600 dark:text-cyan-400">
            .env
          </code>{' '}
          file inside{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-cyan-600 dark:text-cyan-400">
            backend/
          </code>
          :
        </p>
        <pre className="bg-slate-950 p-4 rounded-xl text-xs font-mono text-cyan-400 overflow-x-auto border border-slate-800 select-all">
{`GEMINI_API_KEY=your_gemini_api_key_here
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key`}
        </pre>
      </SurfaceCard>
    </div>
  );
}

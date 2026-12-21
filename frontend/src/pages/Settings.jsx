import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { isSupabaseConfigured } from '../services/supabase';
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
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

export default function Settings({ backendStatus, onRefreshStatus }) {
  const { toast } = useToast();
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
    runDiagnostics(false);
  }, []);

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
        eyebrow="Telemetry & Keys"
        title="System Configuration & Diagnostics"
        icon={SettingsIcon}
        description="Monitor live FastAPI endpoints, AI provider credentials, RAG pipelines, and database persistence."
        action={
          <Button variant="secondary" size="sm" loading={loading} onClick={() => runDiagnostics(true)}>
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>Re-run Diagnostics</span>
          </Button>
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

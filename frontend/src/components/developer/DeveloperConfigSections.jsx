import React, { useState } from 'react';
import {
  Webhook,
  Copy,
  Check,
  Play,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Database,
  Globe,
  CloudSun,
  Newspaper,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  Save,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { Badge, Button, SurfaceCard } from '../ui/Primitives';
import { api } from '../../services/api';
import { isSupabaseConfigured } from '../../services/supabase';
import { useToast } from '../../context/ToastContext';

const API_REGISTRY = [
  { group: 'Core & Health', method: 'GET', path: '/api/health', desc: 'System status, AI key check, supported channels & themes', testable: true },
  { group: 'Core & Health', method: 'GET', path: '/api/status', desc: 'Detailed service matrix across retrieval, RAG, social & PPTX', testable: true },
  { group: 'Location Explorer', method: 'POST', path: '/api/location/retrieve', desc: 'Retrieve verified open data, images & regional news for a place' },
  { group: 'Location Explorer', method: 'GET', path: '/api/location/reverse', desc: 'Reverse geocode lat/lon coordinates via Nominatim' },
  { group: 'Location Explorer', method: 'POST', path: '/api/intelligence/profile', desc: 'Live Overpass GIS counts, demographics & problem detection' },
  { group: 'Location Explorer', method: 'GET', path: '/api/intelligence/pois', desc: 'Fetch categorized GIS POI markers for map layers' },
  { group: 'Location Explorer', method: 'POST', path: '/api/intelligence/compare', desc: 'Compare multiple towns or districts side by side' },
  { group: 'Zen AI', method: 'GET', path: '/api/zen-ai', desc: 'Zen AI engine & LLM provider availability check' },
  { group: 'Zen AI', method: 'POST', path: '/api/zen-ai', desc: 'Multi-turn Zen AI chat (Gemini / OpenAI / Open-Data fallback)' },
  { group: 'Zen AI', method: 'POST', path: '/api/zen-ai/chat', desc: 'FastAPI backend Zen AI multi-turn conversation endpoint' },
  { group: 'AI Research Assistant', method: 'POST', path: '/api/rag/process', desc: 'TF-IDF chunking and context relevance scoring' },
  { group: 'AI Research Assistant', method: 'POST', path: '/api/intelligence/assistant', desc: 'Grounded RAG Q&A with clickable source citations' },
  { group: 'Reports & Studios', method: 'POST', path: '/api/content/generate', desc: 'Generate reports, summaries, emails or advisories' },
  { group: 'Reports & Studios', method: 'POST', path: '/api/content/translate', desc: 'Translate outputs into Tamil, Hindi, Malayalam & Kannada' },
  { group: 'Reports & Studios', method: 'POST', path: '/api/content/humanize', desc: 'Reduce robotic phrasing while keeping verified facts' },
  { group: 'Reports & Studios', method: 'POST', path: '/api/content/multi-generate', desc: 'Multi-channel LinkedIn, Facebook, Instagram & PPTX synthesis' },
  { group: 'Reports & Studios', method: 'POST', path: '/api/presentations/storyboard', desc: 'Generate slide-by-slide outline prior to deck build' },
  { group: 'Exports', method: 'POST', path: '/api/export/pptx', desc: 'Export editable PowerPoint (.pptx) presentation' },
  { group: 'Exports', method: 'POST', path: '/api/export/pdf', desc: 'Export formatted PDF document briefing' },
  { group: 'Exports', method: 'POST', path: '/api/export/docx', desc: 'Export editable Word (.docx) document' },
  { group: 'Authentication & RBAC', method: 'POST', path: '/api/auth/register', desc: 'Register a normal user account (server enforces role: user)' },
  { group: 'Authentication & RBAC', method: 'POST', path: '/api/auth/login', desc: 'Authenticate normal user and issue signed bearer token' },
  { group: 'Authentication & RBAC', method: 'GET', path: '/api/auth/me', desc: 'Verify current normal user session token' },
  { group: 'Developer Portal (RBAC)', method: 'POST', path: '/api/dev-auth', desc: 'Server-side approved developer auth & HMAC token issuer' },
  { group: 'Developer Portal (RBAC)', method: 'GET', path: '/api/dev-monitor', desc: 'RBAC-protected monitor: users, complaints, visits & security logs' },
  { group: 'Developer Portal (RBAC)', method: 'PATCH', path: '/api/dev/users/{id}', desc: 'Activate or suspend a registered normal user account' },
  { group: 'Developer Portal (RBAC)', method: 'PUT', path: '/api/dev/ai-config', desc: 'Persist server-side AI model configuration defaults' },
];

const METHOD_STYLE = {
  GET: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  POST: 'bg-blue-500/15 text-blue-700 dark:text-cyan-300 border-blue-500/30',
};

export function ApiManagementSection({ apiHostLabel, backendStatus }) {
  const { toast } = useToast();
  const [copiedKey, setCopiedKey] = useState('');
  const [filter, setFilter] = useState('All');
  const [testResults, setTestResults] = useState({});
  const [testingPath, setTestingPath] = useState('');

  const groups = ['All', ...Array.from(new Set(API_REGISTRY.map((e) => e.group)))];
  const visibleEndpoints = filter === 'All' ? API_REGISTRY : API_REGISTRY.filter((e) => e.group === filter);
  const isOnline = backendStatus?.status === 'online';

  const handleCopy = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      toast({ title: 'Copied', description: `${label} copied.`, variant: 'success' });
      setTimeout(() => setCopiedKey(''), 1500);
    } catch {
      toast({ title: 'Clipboard Error', description: 'Unable to copy value.', variant: 'warning' });
    }
  };

  const runEndpointTest = async (path) => {
    setTestingPath(path);
    const start = performance.now();
    const res = path === '/api/health' ? await api.fetchHealth() : await api.fetchStatus();
    const ms = Math.round(performance.now() - start);
    setTestResults((prev) => ({
      ...prev,
      [path]: {
        ok: res.success,
        ms,
        checkedAt: new Date().toLocaleTimeString(),
        error: res.error || '',
      },
    }));
    setTestingPath('');
    toast({
      title: res.success ? 'Endpoint Healthy' : 'Endpoint Check Failed',
      description: res.success ? `${path} responded in ${ms}ms.` : res.error,
      variant: res.success ? 'success' : 'warning',
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SurfaceCard className="p-4 space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">API Gateway Host</p>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">{apiHostLabel}</span>
            <button
              type="button"
              onClick={() => handleCopy('API Host', apiHostLabel)}
              aria-label="Copy API host"
              className="text-slate-400 hover:text-cyan-500 transition-colors shrink-0"
            >
              {copiedKey === 'API Host' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <Badge variant={isOnline ? 'success' : 'warning'} dot>
            {isOnline ? 'Online' : 'Offline / Cold Start'}
          </Badge>
        </SurfaceCard>

        <SurfaceCard className="p-4 space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Registered Endpoints</p>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{API_REGISTRY.length}</p>
          <p className="text-[11px] text-slate-500">FastAPI + Vercel Serverless</p>
        </SurfaceCard>

        <SurfaceCard className="p-4 space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Live Checks</p>
          <div className="flex flex-wrap gap-2 pt-0.5">
            <Button size="sm" variant="secondary" loading={testingPath === '/api/health'} onClick={() => runEndpointTest('/api/health')}>
              <Play className="w-3 h-3" />
              <span>Ping /health</span>
            </Button>
            <Button size="sm" variant="secondary" loading={testingPath === '/api/status'} onClick={() => runEndpointTest('/api/status')}>
              <Play className="w-3 h-3" />
              <span>Ping /status</span>
            </Button>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
            <Webhook className="w-4 h-4 text-cyan-500" />
            API Endpoint Registry
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setFilter(g)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  filter === g
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {visibleEndpoints.map((ep) => {
            const tr = testResults[ep.path];
            return (
              <div
                key={ep.path}
                className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${METHOD_STYLE[ep.method] || ''}`}>
                      {ep.method}
                    </span>
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">{ep.path}</code>
                    <span className="text-[10px] font-mono text-slate-400">· {ep.group}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{ep.desc}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {tr && (
                    <Badge variant={tr.ok ? 'success' : 'warning'}>
                      {tr.ok ? `${tr.ms}ms OK` : 'Failed'}
                    </Badge>
                  )}
                  {ep.testable && (
                    <button
                      type="button"
                      onClick={() => runEndpointTest(ep.path)}
                      disabled={testingPath === ep.path}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors inline-flex items-center gap-1"
                    >
                      {testingPath === ep.path ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                      <span>Test</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(ep.path, ep.path)}
                    aria-label={`Copy ${ep.path}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-cyan-500 transition-colors"
                  >
                    {copiedKey === ep.path ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>
    </div>
  );
}

const AI_DEFAULTS_KEY = 'zenithian_ai_defaults';
const INITIAL_AI_DEFAULTS = {
  language: 'English',
  tone: 'Informative',
  detailLevel: 'Medium',
  humanizeDefault: true,
  strictGrounding: true,
};

export function AiConfigurationSection({ backendStatus, diagnostics, serverAiConfig, onSaveServerConfig }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(AI_DEFAULTS_KEY);
      const local = saved ? { ...INITIAL_AI_DEFAULTS, ...JSON.parse(saved) } : INITIAL_AI_DEFAULTS;
      return serverAiConfig
        ? {
            language: serverAiConfig.language || local.language,
            tone: serverAiConfig.tone || local.tone,
            detailLevel: serverAiConfig.detail_level || local.detailLevel,
            humanizeDefault: serverAiConfig.humanize_default ?? local.humanizeDefault,
            strictGrounding: serverAiConfig.strict_grounding ?? local.strictGrounding,
          }
        : local;
    } catch {
      return INITIAL_AI_DEFAULTS;
    }
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      localStorage.setItem(AI_DEFAULTS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
    if (onSaveServerConfig) {
      await onSaveServerConfig({
        language: prefs.language,
        tone: prefs.tone,
        detail_level: prefs.detailLevel,
        humanize_default: prefs.humanizeDefault,
        strict_grounding: prefs.strictGrounding,
      });
    } else {
      toast({
        title: 'AI Defaults Saved',
        description: 'Client workspace preferences saved in local storage.',
        variant: 'success',
      });
    }
    setSaving(false);
  };

  const handleReset = () => {
    setPrefs(INITIAL_AI_DEFAULTS);
    try {
      localStorage.removeItem(AI_DEFAULTS_KEY);
    } catch {
      // ignore
    }
    toast({ title: 'Defaults Reset', description: 'Restored standard TerraCiviq AI settings.', variant: 'info' });
  };

  const aiReady = Boolean(backendStatus?.ai_configured);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SurfaceCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-500" />
              Primary LLM Provider
            </h3>
            {aiReady ? (
              <Badge variant="success">
                <CheckCircle2 className="w-3 h-3" /> Configured
              </Badge>
            ) : (
              <Badge variant="warning">
                <AlertCircle className="w-3 h-3" /> Fallback Mode
              </Badge>
            )}
          </div>
          <div className="space-y-2 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-semibold text-slate-800 dark:text-slate-100">Google Gemini 3.5 Flash</span>
              <code className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">gemini-3.5-flash-lite</code>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-semibold text-slate-800 dark:text-slate-100">OpenAI Fallback</span>
              <code className="font-mono text-[10px] text-slate-500">gpt-4o-mini</code>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Keys are read server-side from <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">GEMINI_API_KEY</code> or{' '}
            <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">OPENAI_API_KEY</code> and never exposed to browsers.
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
              RAG &amp; Language Pipeline
            </h3>
            <Badge variant={diagnostics?.services?.rag_service ? 'success' : 'info'}>
              {diagnostics?.services?.rag_service ? 'Active' : 'Ready'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {diagnostics?.services?.rag_service || 'TF-IDF Vector Chunker & Ranker grounding all generated outputs strictly in retrieved public records.'}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {['English', 'Tamil (தமிழ்)', 'Hindi (हिन्दी)', 'Malayalam', 'Kannada'].map((lang) => (
              <Badge key={lang} variant="neutral">{lang}</Badge>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Client Workspace Defaults */}
      <SurfaceCard className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Workspace Default AI Parameters
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Stored locally in this browser for developer testing presets. Server model keys remain managed via backend environment variables.
            </p>
          </div>
          <Badge variant="info">Local Preset</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="ai-def-lang" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Default Language
            </label>
            <select
              id="ai-def-lang"
              value={prefs.language}
              onChange={(e) => setPrefs((p) => ({ ...p, language: e.target.value }))}
              className="input-field text-xs"
            >
              <option value="English">English</option>
              <option value="Tamil">Tamil</option>
              <option value="Hindi">Hindi</option>
              <option value="Malayalam">Malayalam</option>
              <option value="Kannada">Kannada</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-def-tone" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Default Tone
            </label>
            <select
              id="ai-def-tone"
              value={prefs.tone}
              onChange={(e) => setPrefs((p) => ({ ...p, tone: e.target.value }))}
              className="input-field text-xs"
            >
              <option value="Informative">Informative</option>
              <option value="Formal">Formal</option>
              <option value="Professional">Professional</option>
              <option value="Simple">Simple</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-def-detail" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Detail Level
            </label>
            <select
              id="ai-def-detail"
              value={prefs.detailLevel}
              onChange={(e) => setPrefs((p) => ({ ...p, detailLevel: e.target.value }))}
              className="input-field text-xs"
            >
              <option value="Concise">Concise</option>
              <option value="Medium">Medium</option>
              <option value="Detailed">Detailed</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.strictGrounding}
              onChange={(e) => setPrefs((p) => ({ ...p, strictGrounding: e.target.checked }))}
              className="accent-cyan-500"
            />
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">Strict Zero-Hallucination Grounding</p>
              <p className="text-[11px] text-slate-500">Flag missing public records instead of inventing facts</p>
            </div>
          </label>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.humanizeDefault}
              onChange={(e) => setPrefs((p) => ({ ...p, humanizeDefault: e.target.checked }))}
              className="accent-cyan-500"
            />
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">Natural Writing Pass (Humanize)</p>
              <p className="text-[11px] text-slate-500">Reduce repetitive AI clichés while retaining citations</p>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={handleReset}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </Button>
          <Button size="sm" loading={saving} onClick={handleSave}>
            {!saving && <Save className="w-3.5 h-3.5" />}
            <span>Save Configuration</span>
          </Button>
        </div>
      </SurfaceCard>
    </div>
  );
}

export function DataSourceManagementSection({ backendStatus, diagnostics, onRefreshDiagnostics, loading }) {
  const isOnline = backendStatus?.status === 'online';
  const supabaseReady = isSupabaseConfigured();

  const sources = [
    {
      name: 'Wikipedia REST API',
      category: 'Encyclopedic Records',
      icon: Globe,
      color: 'text-blue-500',
      auth: 'Public (No key)',
      status: isOnline ? 'Active' : 'Standby',
      variant: isOnline ? 'success' : 'neutral',
      detail: 'Summaries, history, geography & verified reference extracts.',
    },
    {
      name: 'Wikidata Knowledge Graph',
      category: 'Structured Facts',
      icon: Database,
      color: 'text-emerald-500',
      auth: 'Public (No key)',
      status: isOnline ? 'Active' : 'Standby',
      variant: isOnline ? 'success' : 'neutral',
      detail: 'Population, coordinates, administrative hierarchy & entities.',
    },
    {
      name: 'OpenStreetMap Nominatim & Overpass',
      category: 'Geospatial / GIS',
      icon: MapPin,
      color: 'text-cyan-500',
      auth: 'Public (Rate-limited)',
      status: isOnline ? 'Active' : 'Standby',
      variant: isOnline ? 'success' : 'neutral',
      detail: 'Live geocoding, boundaries, healthcare, schools & safety POIs.',
    },
    {
      name: 'Google News RSS',
      category: 'Regional News Feed',
      icon: Newspaper,
      color: 'text-amber-500',
      auth: 'Public RSS',
      status: isOnline ? 'Active' : 'Standby',
      variant: isOnline ? 'success' : 'neutral',
      detail: 'Recent regional news & incident headlines with photo enrichment.',
    },
    {
      name: 'Open-Meteo Weather & AQI',
      category: 'Environmental Telemetry',
      icon: CloudSun,
      color: 'text-sky-500',
      auth: 'Public (No key)',
      status: 'Client Live',
      variant: 'success',
      detail: 'Real-time temperature, humidity, wind & air-quality strips.',
    },
    {
      name: 'Supabase PostgreSQL',
      category: 'Cloud Persistence',
      icon: Database,
      color: 'text-indigo-400',
      auth: 'SUPABASE_URL / KEY',
      status: supabaseReady ? 'Configured' : 'Session Mode',
      variant: supabaseReady ? 'success' : 'warning',
      detail: supabaseReady
        ? 'Connected for persistent archive & database storage.'
        : 'Using in-memory/file storage fallback until Supabase env vars are set.',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Live open-data connectors powering Location Explorer, AI Research Assistant, Report Generator, and studios.
          </p>
        </div>
        <Button size="sm" variant="secondary" loading={loading} onClick={onRefreshDiagnostics}>
          {!loading && <RefreshCw className="w-3.5 h-3.5" />}
          <span>Refresh Connectors</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sources.map((src) => {
          const Icon = src.icon;
          return (
            <SurfaceCard key={src.name} className="p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${src.color}`} />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">{src.name}</h3>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">{src.category}</p>
                  </div>
                </div>
                <Badge variant={src.variant} dot>{src.status}</Badge>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{src.detail}</p>
              <div className="pt-1 flex items-center justify-between text-[10px] font-mono text-slate-500 border-t border-slate-100 dark:border-slate-800">
                <span>Auth: {src.auth}</span>
                <span>Zero-Hallucination Source</span>
              </div>
            </SurfaceCard>
          );
        })}
      </div>

      {diagnostics?.services && (
        <SurfaceCard className="p-5 space-y-3">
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
    </div>
  );
}

export function SecurityPermissionsSection({ failedLogins, loginLogs, onSignOut }) {
  const permissionMatrix = [
    { feature: 'Home Page (/) & User Dashboard (/dashboard)', user: true, dev: true },
    { feature: 'User Login (/login) & Registration (/register)', user: true, dev: true },
    { feature: 'Zen AI Conversational Chat (/zen-ai)', user: true, dev: true },
    { feature: 'Location Explorer (/map, /intelligence, /compare)', user: true, dev: true },
    { feature: 'Report Generator (/generate, /output, /history)', user: true, dev: true },
    { feature: 'Presentation Studio (/presentation-studio)', user: true, dev: true },
    { feature: 'Developer Login (/developer/login) & Portal (/developer/dashboard)', user: false, dev: true },
    { feature: 'API Management & AI Model Configuration', user: false, dev: true },
    { feature: 'Data Source Management & User Account Control', user: false, dev: true },
    { feature: 'System Monitoring, Complaints, IPs & Security Logs', user: false, dev: true },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Auth Protection
          </p>
          <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-emerald-500" />
            Server HMAC
          </p>
          <p className="text-[11px] text-slate-500">Timing-safe SHA-256 verification</p>
        </SurfaceCard>

        <SurfaceCard className="p-4 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Failed Dev Logins
          </p>
          <p className="font-display text-2xl font-extrabold text-amber-600 dark:text-amber-400">{failedLogins}</p>
          <p className="text-[11px] text-slate-500">Of {(loginLogs || []).length} recorded auth events</p>
        </SurfaceCard>

        <SurfaceCard className="p-4 space-y-1 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Session Control</p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-1">Revoke current browser token</p>
          </div>
          <Button variant="danger" size="sm" onClick={onSignOut} className="mt-2 self-start">
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Developer Console</span>
          </Button>
        </SurfaceCard>
      </div>

      {/* Role & Permission Matrix */}
      <SurfaceCard className="p-5 space-y-4">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <ShieldCheck className="w-4 h-4 text-cyan-500" />
          Role &amp; Permission Matrix
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-4">Capability / Module</th>
                <th className="py-2 px-4 text-center">Normal User</th>
                <th className="py-2 pl-4 text-center">Developer Console</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {permissionMatrix.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">{row.feature}</td>
                  <td className="py-2.5 px-4 text-center">
                    {row.user ? (
                      <Badge variant="success">Allowed</Badge>
                    ) : (
                      <Badge variant="neutral">Restricted</Badge>
                    )}
                  </td>
                  <td className="py-2.5 pl-4 text-center">
                    <Badge variant="info">Allowed</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Environment Secrets Reference */}
      <SurfaceCard className="p-5 space-y-3">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-500" />
          Required Server Secrets &amp; Archival Note
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          All developer credentials stay strictly inside Vercel and Render environment variables. Complaints, visitor logs, and login audit events persist on{' '}
          <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">/tmp/zenithian_dev_store.json</code>{' '}
          until a managed Postgres database is attached.
        </p>
        <pre className="bg-slate-950 p-4 rounded-xl text-xs font-mono text-cyan-400 overflow-x-auto border border-slate-800 select-all">
{`DEV_EMAIL=your_developer_email
DEV_PASSWORD=your_strong_password
DEV_SESSION_SECRET=random_hmac_signing_secret
DEV_MONITOR_SECRET=your_shared_internal_secret
GEMINI_API_KEY=your_gemini_api_key_here
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key`}
        </pre>
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-[11px]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Ensure <code className="font-mono">DEV_MONITOR_SECRET</code> matches across both Vercel and Render so complaint records and visitor logs stay blocked from public callers.
          </span>
        </div>
      </SurfaceCard>
    </div>
  );
}

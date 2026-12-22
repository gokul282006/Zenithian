import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  Factory,
  FileText,
  GitCompare,
  GraduationCap,
  HeartPulse,
  History,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { Badge, Button, EmptyState, Skeleton, SurfaceCard } from '../components/ui/Primitives';
import LocationMap from '../components/LocationMap';
import NewsFeedSection from '../components/NewsFeedSection';
import { useToast } from '../context/ToastContext';

const QUICK_LOCATIONS = ['Gummidipoondi', 'Musiri', 'Chennai', 'Ponneri', 'Coimbatore'];

const HUB_TABS = [
  { id: 'overview', label: 'Live Profile & Timeline', icon: Activity },
  { id: 'problems', label: 'AI Problem Detection', icon: ShieldAlert },
  { id: 'compare', label: 'Location Comparison', icon: GitCompare },
  { id: 'assistant', label: 'AI Research Assistant', icon: Bot },
  { id: 'monitoring', label: 'Monitoring & Alerts', icon: Bell },
];

const LOCAL_WATCHLIST_KEY = 'zenithian_watchlist_v2';

export default function IntelligenceHub({ defaultTab = 'overview', onGenerateSuccess }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const initialTab = searchParams.get('tab') || defaultTab || 'overview';
  const [activeTab, setActiveTab] = useState(initialTab);

  const [locationInput, setLocationInput] = useState(searchParams.get('q') || 'Gummidipoondi');
  const [stateInput, setStateInput] = useState('Tamil Nadu');
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Comparison state
  const [compareInputs, setCompareInputs] = useState(['Gummidipoondi', 'Ponneri', 'Minjur']);
  const [compareResult, setCompareResult] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Assistant state (5 languages + persistent conversation history per location)
  const [assistantLanguage, setAssistantLanguage] = useState('English');
  const [assistantQuery, setAssistantQuery] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [loadingChat, setLoadingChat] = useState(false);

  const chatStorageKey = `zenithian_geo_chat_${(locationInput || 'default').trim().toLowerCase()}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(chatStorageKey);
      setChatHistory(raw ? JSON.parse(raw) : []);
    } catch {
      setChatHistory([]);
    }
  }, [chatStorageKey]);

  const persistChat = (nextHistory) => {
    setChatHistory(nextHistory);
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify(nextHistory.slice(-30)));
    } catch {
      // ignore storage quota
    }
  };

  // Monitoring state
  const [watchlist, setWatchlist] = useState(() => {
    try {
      const saved = localStorage.getItem(LOCAL_WATCHLIST_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [
      { id: 'watch-gummidipoondi', location: 'Gummidipoondi', state: 'Tamil Nadu', country: 'India' },
      { id: 'watch-musiri', location: 'Musiri', state: 'Tamil Nadu', country: 'India' },
    ];
  });
  const [watchInput, setWatchInput] = useState('');
  const [scanResults, setScanResults] = useState([]);
  const [scanningWatchlist, setScanningWatchlist] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && HUB_TABS.some((x) => x.id === t)) {
      setActiveTab(t);
    } else if (defaultTab && HUB_TABS.some((x) => x.id === defaultTab)) {
      setActiveTab(defaultTab);
    }
  }, [searchParams, defaultTab]);

  const loadIntelligenceProfile = async (loc = locationInput, st = stateInput) => {
    if (!loc.trim()) return;
    setLoadingProfile(true);
    const res = await api.getIntelligenceProfile({
      location: loc.trim(),
      state: st.trim(),
      country: 'India',
      timeframe: '7d',
    });
    setLoadingProfile(false);
    if (res.success && res.data) {
      setProfile(res.data);
      if (res.data.geo_baseline?.state) setStateInput(res.data.geo_baseline.state);
    } else {
      toast({ title: 'Intelligence Sync Warning', description: res.error || 'Could not load profile.', variant: 'error' });
    }
  };

  useEffect(() => {
    loadIntelligenceProfile(locationInput, stateInput);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ q: locationInput, tab: tabId });
  };

  const handleRunCompare = async (e) => {
    if (e) e.preventDefault();
    const cleaned = compareInputs.map((c) => c.trim()).filter(Boolean);
    if (cleaned.length < 2) {
      toast({ title: 'Add Locations', description: 'Enter at least 2 places to compare.', variant: 'error' });
      return;
    }
    setLoadingCompare(true);
    const res = await api.compareLocations({ locations: cleaned, state: '', country: 'India' });
    setLoadingCompare(false);
    if (res.success && res.data) {
      setCompareResult(res.data);
    } else {
      toast({ title: 'Comparison Error', description: res.error || 'Could not compare locations.', variant: 'error' });
    }
  };

  useEffect(() => {
    if (activeTab === 'compare' && !compareResult && !loadingCompare) {
      handleRunCompare();
    }
  }, [activeTab]);

  const handleAskAssistant = async (promptText) => {
    const q = (promptText ?? assistantQuery).trim();
    if (!q) return;
    setAssistantQuery('');
    const withUser = [...chatHistory, { role: 'user', text: q, timestamp: new Date().toISOString() }];
    persistChat(withUser);
    setLoadingChat(true);
    const res = await api.askAssistant({
      location: profile?.location_query?.location || locationInput,
      question: q,
      state: stateInput,
      country: 'India',
      language: assistantLanguage,
      conversation_history: chatHistory.slice(-8).map((m) => ({ role: m.role, content: m.text })),
      context_data: profile,
    });
    setLoadingChat(false);
    if (res.success && res.data) {
      persistChat([
        ...withUser,
        {
          role: 'assistant',
          text: res.data.answer,
          citations: res.data.citations || [],
          language: res.data.language || assistantLanguage,
          answeredAt: res.data.answered_at || new Date().toISOString(),
        },
      ]);
    } else {
      persistChat([
        ...withUser,
        { role: 'assistant', text: res.error || 'Unable to answer right now.', citations: [] },
      ]);
    }
  };

  const handleExportComparisonCsv = () => {
    if (!compareResult?.comparison?.length) return;
    const headers = ['Location', 'Population', 'PopulationYear', 'AreaSqKm', 'ElevationM', 'Healthcare', 'Education', 'Roads', 'GovSafety', 'Transport', 'VerifiedIssues', 'MissingData'];
    const rows = compareResult.comparison.map((r) => [
      r.location,
      r.population ?? 'Unavailable',
      r.population_year ?? '',
      r.area_sq_km ?? 'Unavailable',
      r.elevation_m ?? 'Unavailable',
      r.healthcare_count ?? 0,
      r.education_count ?? 0,
      r.roads_count ?? 0,
      r.government_count ?? 0,
      r.transport_count ?? 0,
      r.verified_problems_count ?? 0,
      (r.missing_notes || []).join('; '),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terraciviq-location-comparison.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Comparison Exported', description: 'Downloaded grounded comparison report as CSV.', variant: 'success' });
  };

  const handleAddWatch = async (e) => {
    e.preventDefault();
    const loc = watchInput.trim();
    if (!loc) return;
    if (watchlist.some((w) => w.location.toLowerCase() === loc.toLowerCase())) {
      setWatchInput('');
      return;
    }
    const newItem = { id: `watch-${Date.now()}`, location: loc, state: '', country: 'India' };
    setWatchlist((prev) => [newItem, ...prev]);
    setWatchInput('');
    await api.addMonitoredLocation(newItem);
    toast({ title: `Monitoring ${loc}`, description: 'Added to your alert watchlist.', variant: 'success' });
  };

  const handleRemoveWatch = async (id) => {
    setWatchlist((prev) => prev.filter((w) => w.id !== id));
    await api.removeMonitoredLocation(id);
  };

  const handleScanWatchlist = async () => {
    if (watchlist.length === 0) return;
    setScanningWatchlist(true);
    const res = await api.scanMonitoredLocations(watchlist);
    setScanningWatchlist(false);
    if (res.success) {
      setScanResults(res.scans || []);
      toast({ title: 'Watchlist Scanned', description: `Checked ${res.scans?.length || 0} monitored location(s) for updates.`, variant: 'success' });
    }
  };

  const handleOpenAsReport = () => {
    if (!profile || !onGenerateSuccess) return navigate(`/generate?location=${encodeURIComponent(locationInput)}`);
    const problems = profile.problem_detection || {};
    const ov = profile.overpass?.counts || {};
    const wd = profile.wikidata || {};
    const content = [
      `# ${profile.location_query?.location || locationInput} — Location Intelligence Report`,
      '',
      '## Location Overview & Demographics',
      profile.categories?.overview || 'Not available in retrieved public sources.',
      wd.population ? `- Recorded Population (${wd.population_year || 'Census'}): ${wd.population.toLocaleString()}` : '- Recorded Population: Unavailable in Wikidata registry',
      wd.area_sq_km ? `- Area: ${wd.area_sq_km} sq km` : '',
      '',
      '## Infrastructure Telemetry (OpenStreetMap 5 km Radius)',
      `- Healthcare Facilities: ${ov.healthcare ?? 0}`,
      `- Educational Institutions: ${ov.education ?? 0}`,
      `- Government & Emergency Offices: ${ov.government ?? 0}`,
      `- Transport Nodes: ${ov.transport ?? 0}`,
      `- Industry & Water/Power Utilities: ${ov.industry_utilities ?? 0}`,
      '',
      '## AI Problem Detection (Verified vs Suspected)',
      problems.executive_brief || '',
      ...(problems.verified_problems || []).map((v) => `- [Verified - ${v.severity}] ${v.title}: ${v.recommended_govt_action}`),
      ...(problems.suspected_gaps || []).map((s) => `- [Suspected Coverage Gap] ${s.title}: ${s.recommended_govt_action}`),
    ]
      .filter(Boolean)
      .join('\n');

    onGenerateSuccess({
      title: `Intelligence Report — ${profile.location_query?.location || locationInput}`,
      location: profile.location_query?.location || locationInput,
      content,
      outputFormat: 'Report',
      audience: 'Government / Public Planners',
      language: 'English',
      sources: profile.sources || [],
      unavailable_categories: profile.unavailable_categories || [],
      images: profile.images || [],
      geo_baseline: profile.geo_baseline,
    });
    navigate('/output');
  };

  const counts = profile?.overpass?.counts || {};
  const infraChartData = useMemo(
    () => [
      { name: 'Healthcare', count: counts.healthcare || 0 },
      { name: 'Education', count: counts.education || 0 },
      { name: 'Gov & Safety', count: counts.government || 0 },
      { name: 'Transport', count: counts.transport || 0 },
      { name: 'Industry & Utility', count: counts.industry_utilities || 0 },
      { name: 'Water & Env', count: counts.environment || 0 },
    ],
    [counts]
  );

  const geo = profile?.geo_baseline;
  const lat = geo?.lat ? Number(geo.lat) : 13.407;
  const lon = geo?.lon ? Number(geo.lon) : 80.111;
  const poiMarkers = useMemo(() => {
    return (profile?.overpass?.pois || []).slice(0, 35).map((p) => ({
      lat: p.lat,
      lon: p.lon,
      category: p.category,
      title: p.name,
      subtitle: `${p.subtype} (${p.category.replace('_', ' ')})`,
    }));
  }, [profile]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Hero & Location Query Bar */}
      <SurfaceCard className="p-5 sm:p-6 space-y-4 border-l-4 border-l-blue-600">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blue" dot>TerraCiviq AI 2.0 Decision Support</Badge>
              <Badge variant="success">Overpass GIS + Wikidata + Regional News</Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {activeTab === 'assistant' ? 'AI Research Assistant' : 'Location Explorer & Intelligence Hub'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {activeTab === 'assistant'
                ? 'Ask grounded research questions over verified public records, OpenStreetMap infrastructure, and regional news with source citations.'
                : 'Analyze live infrastructure density, verified vs suspected local problems, multi-town comparisons, historical trajectories, AI research Q&A, and PDF/DOCX reports.'}
            </p>
          </div>
          {profile && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button size="sm" variant="secondary" onClick={handleOpenAsReport}>
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Open in Report Studio (PDF/DOCX/PPTX)</span>
              </Button>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadIntelligenceProfile(locationInput, '');
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Enter any town, village, or city (e.g. Gummidipoondi, Musiri)..."
              className="input-field pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={stateInput}
              onChange={(e) => setStateInput(e.target.value)}
              placeholder="State (optional)"
              className="input-field"
            />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" loading={loadingProfile} className="w-full">
              <Sparkles className="w-4 h-4" />
              <span>Analyze Location</span>
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1">
          <span className="text-[11px] font-mono text-slate-500 mr-1">PRESETS:</span>
          {QUICK_LOCATIONS.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => {
                setLocationInput(loc);
                setStateInput('Tamil Nadu');
                loadIntelligenceProfile(loc, 'Tamil Nadu');
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                locationInput.toLowerCase() === loc.toLowerCase()
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-blue-600'
              }`}
            >
              {loc}
            </button>
          ))}
        </div>
      </SurfaceCard>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
        {HUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all shrink-0 ${
                active
                  ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE LOCATION INTELLIGENCE & HISTORICAL TIMELINE */}
      {activeTab === 'overview' && (
        loadingProfile ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
            </div>
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        ) : !profile ? (
          <EmptyState icon={Compass} title="Search a Location" description="Enter a city, town, or village above to retrieve live GIS infrastructure, demographics, and problems." />
        ) : (
          <div className="space-y-6">
            {/* Phase 1: Data Freshness & Coverage Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" dot>Live Open Data</Badge>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  Updated: {profile.retrieved_at ? new Date(profile.retrieved_at).toLocaleString() : 'Just now'}
                </span>
                {profile.freshness?.coverage_score != null && (
                  <Badge variant="info">Coverage: {profile.freshness.coverage_score}%</Badge>
                )}
                <span className="text-[11px] text-slate-500">
                  · {(profile.sources || []).length} verified sources
                </span>
              </div>
              {profile.unavailable_metrics?.length > 0 && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  {profile.unavailable_metrics.length} metric{profile.unavailable_metrics.length > 1 ? 's' : ''} unavailable in public records
                </span>
              )}
            </div>

            {/* Demographics & Core KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Healthcare POIs', value: counts.healthcare ?? 0, icon: HeartPulse, color: 'text-rose-500' },
                { label: 'Schools & Colleges', value: counts.education ?? 0, icon: GraduationCap, color: 'text-blue-500' },
                { label: 'Roads & Highways', value: counts.roads ?? 0, icon: Compass, color: 'text-cyan-500' },
                { label: 'Gov & Safety', value: counts.government ?? 0, icon: Building2, color: 'text-purple-500' },
                { label: 'Transit Nodes', value: counts.transport ?? 0, icon: Navigation, color: 'text-amber-500' },
                { label: 'Industry & Utility', value: counts.industry_utilities ?? 0, icon: Factory, color: 'text-slate-500' },
                { label: 'Water & Env', value: counts.environment ?? 0, icon: Trees, color: 'text-emerald-500' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <SurfaceCard key={stat.label} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Icon className={`w-4 h-4 ${stat.color}`} />
                      <span className="text-[10px] font-mono text-slate-400">5km OSM</span>
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">{stat.value}</p>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">{stat.label}</p>
                  </SurfaceCard>
                );
              })}
            </div>

            {/* Map + Infrastructure Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <SurfaceCard className="lg:col-span-6 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-cyan-500" />
                    Mapped Infrastructure Pins ({poiMarkers.length} shown)
                  </h2>
                  <Badge variant={profile.overpass?.available ? 'success' : 'warning'}>
                    {profile.overpass?.available ? 'OSM Overpass Live' : 'Map Standby'}
                  </Badge>
                </div>
                <LocationMap
                  lat={lat}
                  lon={lon}
                  zoom={14.5}
                  locationLabel={profile.location_query?.location || locationInput}
                  displayName={geo?.display_name}
                  markers={poiMarkers}
                  className="h-72"
                  showControls={false}
                />
              </SurfaceCard>

              <SurfaceCard className="lg:col-span-6 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" />
                    Public Infrastructure Breakdown (OpenStreetMap 5 km)
                  </h2>
                  {profile.wikidata?.population && (
                    <Badge variant="blue">
                      Pop: {profile.wikidata.population.toLocaleString()} ({profile.wikidata.population_year || 'Census'})
                    </Badge>
                  )}
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={infraChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Wikidata Registry:{' '}
                  {profile.wikidata?.population ? `${profile.wikidata.population.toLocaleString()} residents` : 'Population unavailable'}
                  {profile.wikidata?.area_sq_km ? ` · Area ${profile.wikidata.area_sq_km} sq km` : ''}
                  {profile.wikidata?.elevation_m ? ` · Elevation ${profile.wikidata.elevation_m} m` : ''}
                </p>
              </SurfaceCard>
            </div>

            {/* Historical vs Current Trajectory Timeline */}
            <SurfaceCard className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-500" />
                  Historical vs Current Trajectory (Source-Dated Milestones)
                </h2>
                <Badge variant="neutral">{profile.historical_timeline?.milestones?.length || 0} Dated Records</Badge>
              </div>
              {profile.historical_timeline?.milestones?.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {profile.historical_timeline.milestones.map((m, i) => (
                    <div key={i} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="font-bold text-blue-700 dark:text-cyan-400">{m.year} · {m.era}</span>
                        <span className="text-slate-500">{m.source}</span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">{m.event}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No explicit dated historical milestones found in open public extracts.</p>
              )}
            </SurfaceCard>

            {/* Regional News */}
            {profile.recent_events?.length > 0 && (
              <NewsFeedSection
                events={profile.recent_events}
                location={profile.location_query?.location || locationInput}
                scopeNote={profile.news_scope_note || ''}
              />
            )}
          </div>
        )
      )}

      {/* TAB 2: AI PROBLEM DETECTION ENGINE */}
      {activeTab === 'problems' && (
        loadingProfile ? (
          <Skeleton className="h-72 rounded-2xl" />
        ) : !profile?.problem_detection ? (
          <EmptyState icon={ShieldAlert} title="Run Location Analysis" description="Select a location above to detect verified issues and suspected gaps." />
        ) : (
          <div className="space-y-6">
            <SurfaceCard className="p-5 space-y-2 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  AI Evidence-Grounded Assessment — {profile.problem_detection.location}
                </h2>
                <Badge variant="warning">Verified Separated from Suspected</Badge>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {profile.problem_detection.executive_brief}
              </p>
              <p className="text-[11px] text-slate-500">{profile.problem_detection.strict_grounding_notice}</p>
            </SurfaceCard>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Verified Problems */}
              <SurfaceCard className="p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <h3 className="font-display text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    Verified Problems ({profile.problem_detection.verified_problems?.length || 0})
                  </h3>
                  <Badge variant="danger">Cited Evidence</Badge>
                </div>
                {profile.problem_detection.verified_problems?.length ? (
                  <div className="space-y-3">
                    {profile.problem_detection.verified_problems.map((p) => (
                      <div key={p.id} className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="danger">{p.severity} · {p.domain}</Badge>
                          {p.source_url && (
                            <a href={p.source_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 dark:text-cyan-400 inline-flex items-center gap-1 hover:underline">
                              {p.source_name} <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{p.title}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">{p.evidence}</p>
                        <div className="pt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                          <strong>Recommended Action:</strong> {p.recommended_solution} ({p.recommended_govt_action})
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> No critical verified safety/road problem stories appeared in current retrieved headlines.
                  </div>
                )}
              </SurfaceCard>

              {/* Suspected Coverage Gaps */}
              <SurfaceCard className="p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <h3 className="font-display text-sm font-bold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <Compass className="w-4 h-4" />
                    Suspected Infrastructure Gaps ({profile.problem_detection.suspected_gaps?.length || 0})
                  </h3>
                  <Badge variant="warning">Requires Field Audit</Badge>
                </div>
                {profile.problem_detection.suspected_gaps?.length ? (
                  <div className="space-y-3">
                    {profile.problem_detection.suspected_gaps.map((g) => (
                      <div key={g.id} className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="warning">{g.severity} · {g.domain}</Badge>
                          {g.source_url && (
                            <a href={g.source_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 dark:text-cyan-400 inline-flex items-center gap-1 hover:underline">
                              {g.source_name} <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{g.title}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">{g.evidence}</p>
                        <div className="pt-1 text-[11px] text-blue-700 dark:text-cyan-300">
                          <strong>Suggested Verification:</strong> {g.recommended_govt_action}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">All scanned OSM emergency and healthcare baseline thresholds met within 5 km.</p>
                )}
              </SurfaceCard>
            </div>
          </div>
        )
      )}

      {/* TAB 3: LOCATION COMPARISON ENGINE */}
      {activeTab === 'compare' && (
        <div className="space-y-5">
          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-blue-600" />
              Compare Towns, Villages, or Cities Side-by-Side
            </h2>
            <form onSubmit={handleRunCompare} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {compareInputs.map((val, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={val}
                  onChange={(e) => {
                    const next = [...compareInputs];
                    next[idx] = e.target.value;
                    setCompareInputs(next);
                  }}
                  placeholder={`Location ${idx + 1}${idx === 2 ? ' (optional)' : ''}`}
                  className="input-field"
                />
              ))}
              <Button type="submit" loading={loadingCompare}>
                <GitCompare className="w-4 h-4" />
                <span>Compare Places</span>
              </Button>
            </form>
          </SurfaceCard>

          {loadingCompare ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : compareResult?.comparison ? (
            <div className="space-y-5">
              <SurfaceCard className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Infrastructure &amp; Service Density Comparison (OpenStreetMap 5 km)
                  </h3>
                  <Button variant="secondary" size="sm" onClick={handleExportComparisonCsv}>
                    <FileText className="w-3.5 h-3.5" />
                    <span>Export CSV Report</span>
                  </Button>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareResult.comparison}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="location" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="healthcare_count" name="Healthcare" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="education_count" name="Education" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="roads_count" name="Roads" fill="#0891b2" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="government_count" name="Gov & Safety" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="transport_count" name="Transport" fill="#d97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-4">Location</th>
                      <th className="py-2 pr-4">Population</th>
                      <th className="py-2 pr-4">Healthcare</th>
                      <th className="py-2 pr-4">Education</th>
                      <th className="py-2 pr-4">Roads</th>
                      <th className="py-2 pr-4">Gov/Safety</th>
                      <th className="py-2 pr-4">Transport</th>
                      <th className="py-2 pr-4">Verified Issues</th>
                      <th className="py-2">Missing / Data Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareResult.comparison.map((row) => (
                      <tr key={row.location} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-3 pr-4 font-bold text-slate-900 dark:text-white">{row.location}</td>
                        <td className="py-3 pr-4">{row.population ? row.population.toLocaleString() : 'Unavailable'}</td>
                        <td className="py-3 pr-4">{row.healthcare_count ?? 0}</td>
                        <td className="py-3 pr-4">{row.education_count ?? 0}</td>
                        <td className="py-3 pr-4">{row.roads_count ?? 0}</td>
                        <td className="py-3 pr-4">{row.government_count ?? 0}</td>
                        <td className="py-3 pr-4">{row.transport_count ?? 0}</td>
                        <td className="py-3 pr-4">{row.verified_problems_count ?? 0}</td>
                        <td className="py-3 text-[11px] text-amber-600 dark:text-amber-400">
                          {row.missing_notes?.join('; ') || 'All scanned metrics available'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SurfaceCard>

              <SurfaceCard className="p-5 space-y-2 border-l-4 border-l-cyan-500">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  AI Grounded Comparison Analysis
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  {compareResult.ai_summary}
                </p>
              </SurfaceCard>
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 4: TERRACIVIQ AI LOCATION ASSISTANT */}
      {activeTab === 'assistant' && (
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-blue-600" />
                Geo AI Research Assistant — {profile?.location_query?.location || locationInput}
              </h2>
              <p className="text-[11px] text-slate-500">
                Multi-turn RAG over verified Wikipedia, Wikidata, OpenStreetMap POIs &amp; News with dated citations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Assistant response language"
                value={assistantLanguage}
                onChange={(e) => setAssistantLanguage(e.target.value)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Tamil">Tamil (தமிழ்)</option>
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="Telugu">Telugu (తెలుగు)</option>
                <option value="Malayalam">Malayalam (മലയാളം)</option>
              </select>
              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => persistChat([])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Clear History
                </button>
              )}
              <Badge variant="info">Source-Cited RAG</Badge>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              `What are the major infrastructure gaps in ${locationInput}?`,
              `List nearby hospitals and emergency facilities in ${locationInput}`,
              `Summarize schools and colleges mapped in ${locationInput}`,
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleAskAssistant(prompt)}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-cyan-300 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="space-y-3 min-h-[220px] max-h-96 overflow-y-auto p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {chatHistory.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-12">
                Ask any question below or click a suggested prompt above to query verified records for {locationInput}.
              </p>
            ) : (
              chatHistory.map((msg, i) => (
                <div
                  key={i}
                  className={`p-3.5 rounded-xl text-xs space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white ml-auto max-w-2xl'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 max-w-3xl'
                  }`}
                >
                  <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>
                  {msg.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                      {msg.citations.slice(0, 6).map((c, ci) => (
                        <a
                          key={ci}
                          href={c.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-blue-600 dark:text-cyan-400 hover:underline"
                        >
                          <span className="truncate max-w-[180px]">{c.title}</span>
                          {c.published_at && (
                            <span className="text-slate-400 font-mono">({c.published_at})</span>
                          )}
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {loadingChat && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Consulting location knowledge base...</span>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskAssistant();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={assistantQuery}
              onChange={(e) => setAssistantQuery(e.target.value)}
              placeholder={`Ask about ${locationInput} infrastructure, hospitals, safety, or gaps...`}
              className="input-field flex-1"
            />
            <Button type="submit" loading={loadingChat}>
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </Button>
          </form>
        </SurfaceCard>
      )}

      {/* TAB 5: LOCATION MONITORING & ALERTS */}
      {activeTab === 'monitoring' && (
        <div className="space-y-5">
          <SurfaceCard className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-rose-500" />
                  Location Monitoring Watchlist ({watchlist.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Follow towns and districts to scan for new safety, weather, and infrastructure announcements.
                </p>
              </div>
              <Button size="sm" loading={scanningWatchlist} onClick={handleScanWatchlist}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Scan Watchlist for Live Alerts</span>
              </Button>
            </div>

            <form onSubmit={handleAddWatch} className="flex gap-2 max-w-lg">
              <input
                type="text"
                value={watchInput}
                onChange={(e) => setWatchInput(e.target.value)}
                placeholder="Add city or town to monitor (e.g. Ponneri)..."
                className="input-field flex-1"
              />
              <Button type="submit" variant="secondary" size="md">
                <Plus className="w-4 h-4" />
                <span>Follow</span>
              </Button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {watchlist.map((w) => (
                <div key={w.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{w.location}</p>
                    <p className="text-[10px] text-slate-500">{w.state || 'India'} · Alerts Active</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setLocationInput(w.location);
                        setActiveTab('overview');
                        loadIntelligenceProfile(w.location, w.state || '');
                      }}
                    >
                      Inspect
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleRemoveWatch(w.id)}
                      aria-label={`Unfollow ${w.location}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>

          {scanResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scanResults.map((scan) => (
                <SurfaceCard key={scan.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{scan.location}</h3>
                    <Badge variant={scan.alerts_count > 0 ? 'warning' : 'success'}>
                      {scan.alerts_count} Recent Alert(s)
                    </Badge>
                  </div>
                  {scan.alerts?.length ? (
                    <div className="space-y-2">
                      {scan.alerts.map((al, ai) => (
                        <a
                          key={ai}
                          href={al.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:border-cyan-500/40 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                        >
                          <p className="font-semibold text-slate-900 dark:text-white line-clamp-2">{al.title}</p>
                          <p className="text-[10px] text-slate-500">{al.publisher} · {al.pub_date}</p>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No urgent new items returned in this scan window.</p>
                  )}
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

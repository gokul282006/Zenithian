import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import {
  Sparkles,
  MapPin,
  Globe,
  Layers,
  Users,
  Languages,
  Sliders,
  Target,
  FileCheck,
  AlertCircle,
  Check,
  Radio,
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

const ALL_CATEGORIES = [
  'Trending',
  'History',
  'Geography',
  'Education',
  'Healthcare',
  'Infrastructure',
  'Tourism',
  'Economy',
  'Environment',
];

const REPORT_TEMPLATES = [
  { id: 'executive', label: 'Executive Briefing', format: 'Report', audience: 'Officials', tone: 'Formal', detail: 'Detailed', objective: 'Decision Support' },
  { id: 'civic', label: 'Civic Infrastructure Audit', format: 'Report', audience: 'Officials', tone: 'Professional', detail: 'Detailed', objective: 'Infrastructure Assessment' },
  { id: 'press', label: 'Public Press Release', format: 'Announcement', audience: 'Public', tone: 'Informative', detail: 'Medium', objective: 'Information Sharing' },
  { id: 'advisory', label: 'Safety Advisory Email', format: 'Email', audience: 'Public', tone: 'Formal', detail: 'Concise', objective: 'Public Awareness' },
  { id: 'summary', label: 'Quick Fact Summary', format: 'Summary', audience: 'Public', tone: 'Simple', detail: 'Concise', objective: 'Information Sharing' },
];

export default function GenerateContent({ onGenerateSuccess }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [location, setLocation] = useState(searchParams.get('location') || 'Musiri');
  const [state, setState] = useState(searchParams.get('state') || 'Tamil Nadu');
  const [country, setCountry] = useState('India');
  const [categories, setCategories] = useState([...ALL_CATEGORIES]);
  const [audience, setAudience] = useState('Public');
  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState('Informative');
  const [detailLevel, setDetailLevel] = useState('Medium');
  const [objective, setObjective] = useState('Information Sharing');
  const [outputFormat, setOutputFormat] = useState(searchParams.get('format') || 'Report');
  const [activeTemplate, setActiveTemplate] = useState('');

  const applyTemplate = (tpl) => {
    setActiveTemplate(tpl.id);
    setOutputFormat(tpl.format);
    setAudience(tpl.audience);
    setTone(tpl.tone);
    setDetailLevel(tpl.detail);
    setObjective(tpl.objective);
    toast({ title: `Template Applied: ${tpl.label}`, description: 'Customize any parameter below before generating.', variant: 'info' });
  };

  const [includeRecentEvents, setIncludeRecentEvents] = useState(true);
  const [recentEventsTimeframe, setRecentEventsTimeframe] = useState('7d');

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const locParam = searchParams.get('location');
    const stParam = searchParams.get('state');
    const fmtParam = searchParams.get('format');
    if (locParam) setLocation(locParam);
    if (stParam !== null) setState(stParam);
    if (fmtParam) setOutputFormat(fmtParam);
  }, [searchParams]);

  const handleCategoryToggle = (cat) => {
    if (categories.includes(cat)) {
      if (categories.length === 1) return;
      setCategories(categories.filter((c) => c !== cat));
    } else {
      setCategories([...categories, cat]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!location || !location.trim()) {
      setError('Please enter a location name (e.g. Musiri).');
      return;
    }

    setLoading(true);
    setLoadingStep('Step 1/3 · Querying OpenStreetMap, Wikipedia & News RSS...');

    try {
      const retrievalRes = await api.retrieveLocation({
        location: location.trim(),
        state: state.trim(),
        country: country.trim(),
        categories: categories.map((c) => c.toLowerCase()),
        include_recent_events: includeRecentEvents,
        recent_events_timeframe: recentEventsTimeframe,
      });

      if (!retrievalRes.success) {
        throw new Error(retrievalRes.error || 'Failed to retrieve location data from authorized sources.');
      }

      setLoadingStep('Step 2/3 · Chunking context & applying TF-IDF RAG scoring...');

      const categoryText = Object.values(retrievalRes.data.categories || {}).join('\n\n');

      setLoadingStep('Step 3/3 · Synthesizing grounded output & structured intelligence...');
      const genRes = await api.generateContent({
        location: location.trim(),
        state: state.trim(),
        country: country.trim(),
        categories,
        audience,
        language,
        tone,
        detail_level: detailLevel,
        objective,
        output_format: outputFormat,
        include_recent_events: includeRecentEvents,
        recent_events_timeframe: recentEventsTimeframe,
        retrieved_context: categoryText,
        sources: retrievalRes.data.sources || [],
        unavailable_categories: retrievalRes.data.unavailable_categories || [],
      });

      if (!genRes.success) {
        throw new Error(genRes.error || 'Content generation failed.');
      }

      const outputData = {
        title: genRes.data.generated_title || `${outputFormat} for ${location}`,
        content: genRes.data.generated_content || '',
        location: `${location.trim()}, ${state.trim()}, ${country.trim()}`
          .replace(/,\s*,/g, ',')
          .replace(/^,\s*|\s*,\s*$/g, ''),
        raw_location: location.trim(),
        raw_state: state.trim(),
        raw_country: country.trim(),
        categories,
        audience,
        language,
        tone,
        detailLevel,
        objective,
        outputFormat,
        retrieved_at: retrievalRes.data.retrieved_at,
        sources: retrievalRes.data.sources || [],
        unavailable_categories: retrievalRes.data.unavailable_categories || [],
        categories_content: retrievalRes.data.categories || {},
        images: retrievalRes.data.images || genRes.data.images || [],
        chart_data: genRes.data.chart_data || null,
        tourism_and_culture: genRes.data.tourism_and_culture || null,
        geo_baseline: retrievalRes.data.geo_baseline || null,
        recent_events: retrievalRes.data.recent_events || [],
      };

      if (onGenerateSuccess) {
        onGenerateSuccess(outputData);
      }

      toast({
        title: 'Content Generated',
        description: `Verified intelligence ready for ${location.trim()}.`,
        variant: 'success',
      });
      navigate('/output');
    } catch (err) {
      const msg = err.message || 'An unexpected error occurred during processing.';
      setError(msg);
      toast({
        title: 'Generation Failed',
        description: msg,
        variant: 'error',
      });
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <SectionHeader
        eyebrow="RAG Transformation Pipeline"
        title="Report Generator"
        icon={Sparkles}
        description="Retrieve real-time records from verified public sources and generate grounded reports, summaries, emails, or briefings in 5 languages. No document upload required."
        action={
          <Badge variant="info" dot>
            Authorized Open APIs
          </Badge>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-3"
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">Execution Notice</p>
            <p>{error}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Editable Report Templates */}
        <SurfaceCard className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Editable Report Templates
            </h2>
            <span className="text-[11px] text-slate-500">One-click presets — freely editable below</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {REPORT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  activeTemplate === tpl.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-500/60'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </SurfaceCard>

        {/* 1. Target Location */}
        <SurfaceCard className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-500" />
              1. Target Location Coordinates
            </h2>
            <span className="text-[11px] text-slate-500">Required field marked *</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="gen-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Location Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="gen-loc"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Musiri"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="gen-state" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                State / Province
              </label>
              <input
                id="gen-state"
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="gen-country" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Country
              </label>
              <input
                id="gen-country"
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. India"
                className="input-field"
              />
            </div>
          </div>
        </SurfaceCard>

        {/* 2. Retrieval Categories */}
        <SurfaceCard className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-500" />
              2. Knowledge Categories ({categories.length} selected)
            </h2>
            <button
              type="button"
              onClick={() => setCategories([...ALL_CATEGORIES])}
              className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              Select all
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {ALL_CATEGORIES.map((cat) => {
              const isSelected = categories.includes(cat);
              return (
                <button
                  type="button"
                  key={cat}
                  onClick={() => handleCategoryToggle(cat)}
                  aria-pressed={isSelected}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all ${
                    isSelected
                      ? 'bg-cyan-500/12 border-cyan-500/45 text-cyan-700 dark:text-cyan-300'
                      : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-700'
                  }`}
                >
                  <span>{cat}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-cyan-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        </SurfaceCard>

        {/* 2.5 Recent News & Events */}
        <SurfaceCard className="p-6 border-cyan-500/20 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-500" />
              Real-Time Recent Events & Local News
            </h2>
            <Badge variant="info" dot>Live Feed</Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 cursor-pointer hover:border-cyan-500/40 transition-colors">
              <input
                type="checkbox"
                checked={includeRecentEvents}
                onChange={(e) => setIncludeRecentEvents(e.target.checked)}
                className="w-4 h-4 rounded accent-cyan-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Include Recent Events & Safety Alerts
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pull live regional articles, road incidents & publisher citations
                </span>
              </div>
            </label>

            {includeRecentEvents && (
              <div>
                <label htmlFor="gen-timeframe" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  News Timeframe Window
                </label>
                <select
                  id="gen-timeframe"
                  value={recentEventsTimeframe}
                  onChange={(e) => setRecentEventsTimeframe(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="7d">Last 7 Days (Breaking & Recent)</option>
                  <option value="30d">Last 30 Days (Past Month)</option>
                  <option value="6m">Last 6 Months (Regional Developments)</option>
                </select>
              </div>
            )}
          </div>
        </SurfaceCard>

        {/* 3. Audience & Style Tuning */}
        <SurfaceCard className="p-6 space-y-4">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <Sliders className="w-4 h-4 text-cyan-500" />
            3. Audience, Language & Output Format
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="gen-aud" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-slate-400" /> Target Audience
              </label>
              <select id="gen-aud" value={audience} onChange={(e) => setAudience(e.target.value)} className="input-field">
                <option value="Public">General Public</option>
                <option value="Analyst & Researcher">Analyst & Researcher</option>
                <option value="Student & Educator">Student & Educator</option>
                <option value="Organization">Business & Organization</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-lang" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-slate-400" /> Output Language
              </label>
              <select id="gen-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="input-field">
                <option value="English">English</option>
                <option value="Tamil">Tamil (தமிழ்)</option>
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="Malayalam">Malayalam (മലയാളം)</option>
                <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-tone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Communication Tone
              </label>
              <select id="gen-tone" value={tone} onChange={(e) => setTone(e.target.value)} className="input-field">
                <option value="Formal">Formal</option>
                <option value="Simple">Simple</option>
                <option value="Informative">Informative</option>
                <option value="Professional">Professional</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-detail" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Detail Depth
              </label>
              <select id="gen-detail" value={detailLevel} onChange={(e) => setDetailLevel(e.target.value)} className="input-field">
                <option value="Short">Short</option>
                <option value="Medium">Medium</option>
                <option value="Detailed">Detailed</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-obj" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-slate-400" /> Objective
              </label>
              <select id="gen-obj" value={objective} onChange={(e) => setObjective(e.target.value)} className="input-field">
                <option value="Awareness">Awareness</option>
                <option value="Report">Report</option>
                <option value="Announcement">Announcement</option>
                <option value="Information Sharing">Information Sharing</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-fmt" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-cyan-500" /> Output Format
              </label>
              <select
                id="gen-fmt"
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value)}
                className="input-field border-cyan-500/40 font-semibold"
              >
                <option value="Summary">Summary</option>
                <option value="Report">Report</option>
                <option value="Email">Email</option>
                <option value="Public Announcement">Public Announcement</option>
                <option value="PowerPoint">PowerPoint (.pptx)</option>
              </select>
            </div>
          </div>
        </SurfaceCard>

        {/* Submit */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Globe className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>{loading ? loadingStep : 'All claims are anchored to retrieved public URLs.'}</span>
          </div>
          <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto min-w-[260px]">
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Processing Pipeline...' : 'Retrieve & Generate Output'}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

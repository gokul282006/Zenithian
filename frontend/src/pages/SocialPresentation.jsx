import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import MultiOutputPreview from '../components/MultiOutputPreview';
import {
  Linkedin,
  Facebook,
  Instagram,
  Presentation,
  Share2,
  MapPin,
  Sliders,
  Sparkles,
  Check,
  AlertCircle,
  Palette,
  Eye,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { Badge, Button, SectionHeader, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

const THEMES_LIST = [
  {
    id: 'zenithian_creative_flow',
    name: 'Creative Flow',
    style: 'Modern Dark Tech',
    swatches: ['#0F172A', '#2563EB', '#38BDF8'],
    desc: 'Deep navy cover, electric blue & cyan card containers, crisp white text.',
    badge: 'Recommended',
  },
  {
    id: 'zenithian_minimal_studio',
    name: 'Minimal Studio',
    style: 'Light Editorial',
    swatches: ['#FAFAFA', '#18181B', '#2563EB'],
    desc: 'Off-white canvas, charcoal typography, generous editorial whitespace.',
    badge: 'Editorial',
  },
  {
    id: 'zenithian_future_grid',
    name: 'Future Grid',
    style: 'Systems & Telemetry',
    swatches: ['#030712', '#06B6D4', '#14B8A6'],
    desc: 'Obsidian grid backdrop, cyan headers, teal data node callouts.',
    badge: 'Tech Pitch',
  },
  {
    id: 'zenithian_impact_story',
    name: 'Impact Story',
    style: 'High Contrast',
    swatches: ['#1E293B', '#F59E0B', '#10B981'],
    desc: 'Slate canvas with warm amber highlights and emerald accent blocks.',
    badge: 'Campaigns',
  },
  {
    id: 'zenithian_executive',
    name: 'Executive',
    style: 'Formal Briefing',
    swatches: ['#F8FAFC', '#1E3A8A', '#64748B'],
    desc: 'Structured light slate canvas with deep navy executive typography.',
    badge: 'Government',
  },
];

export default function SocialPresentation({ mode = 'both' }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const isPresentationOnly = mode === 'presentation';
  const isSocialOnly = mode === 'social';
  const defaultPlatforms = isPresentationOnly
    ? ['powerpoint']
    : isSocialOnly
      ? ['linkedin', 'facebook', 'instagram']
      : ['linkedin', 'facebook', 'instagram', 'powerpoint'];

  const [location, setLocation] = useState(searchParams.get('location') || 'Musiri');
  const [state, setState] = useState(searchParams.get('state') || 'Tamil Nadu');
  const [country, setCountry] = useState('India');
  const [categories] = useState(['Trending', 'History', 'Geography', 'Education', 'Healthcare']);
  const [audience, setAudience] = useState('Public');
  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState('Informative');
  const [detailLevel] = useState('Medium');
  const [objective, setObjective] = useState('Information Sharing');

  const [selectedPlatforms, setSelectedPlatforms] = useState(defaultPlatforms);

  useEffect(() => {
    setSelectedPlatforms(defaultPlatforms);
  }, [mode]);

  const [selectedTheme, setSelectedTheme] = useState('zenithian_creative_flow');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [includeSources, setIncludeSources] = useState(true);
  const [includeLimitations, setIncludeLimitations] = useState(true);
  const [includeRecentEvents, setIncludeRecentEvents] = useState(true);
  const [recentEventsTimeframe, setRecentEventsTimeframe] = useState('7d');

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState('');
  const [multiOutputData, setMultiOutputData] = useState(null);
  const [storyboardData, setStoryboardData] = useState(null);

  useEffect(() => {
    const loc = searchParams.get('location');
    const st = searchParams.get('state');
    if (loc) setLocation(loc);
    if (st !== null) setState(st);
  }, [searchParams]);

  const handlePlatformToggle = (plat) => {
    if (selectedPlatforms.includes(plat)) {
      if (selectedPlatforms.length === 1) return;
      setSelectedPlatforms(selectedPlatforms.filter((p) => p !== plat));
    } else {
      setSelectedPlatforms([...selectedPlatforms, plat]);
    }
  };

  const handlePreviewStoryboard = async () => {
    if (!location.trim()) return;
    const res = await api.fetchStoryboard({
      location: location.trim(),
      categories,
      audience,
      objective,
      theme: selectedTheme,
      include_recent_events: includeRecentEvents,
      recent_events_timeframe: recentEventsTimeframe,
    });
    if (res.success) {
      setStoryboardData(res.storyboard);
      toast({
        title: 'Storyboard Ready',
        description: `Loaded ${res.storyboard.length}-slide outline for ${location.trim()}.`,
        variant: 'info',
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!location.trim()) {
      setError('Please enter a location name.');
      return;
    }

    setLoading(true);
    setLoadingStep('Step 1/2 · Retrieving open data & live news records...');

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
        throw new Error(retrievalRes.error || 'Data retrieval failed.');
      }

      setLoadingStep('Step 2/2 · Synthesizing social outputs & building .pptx deck...');

      const categoryText = Object.values(retrievalRes.data.categories || {}).join('\n\n');

      const genRes = await api.multiGenerateContent({
        location: location.trim(),
        state: state.trim(),
        country: country.trim(),
        categories,
        audience,
        language,
        tone,
        detail_level: detailLevel,
        objective,
        platforms: selectedPlatforms,
        theme: selectedTheme,
        aspect_ratio: aspectRatio,
        include_sources: includeSources,
        include_limitations: includeLimitations,
        include_recent_events: includeRecentEvents,
        recent_events_timeframe: recentEventsTimeframe,
        retrieved_context: categoryText,
        sources: retrievalRes.data.sources || [],
        unavailable_categories: retrievalRes.data.unavailable_categories || [],
        images: retrievalRes.data.images || [],
        recent_events: retrievalRes.data.recent_events || [],
        categories_content: retrievalRes.data.categories || {},
        geo_baseline: retrievalRes.data.geo_baseline || null,
      });

      if (!genRes.success) {
        throw new Error(genRes.error || 'Multi-platform content generation failed.');
      }

      setMultiOutputData({
        ...genRes.data,
        categories,
        audience,
        objective,
        recent_events: retrievalRes.data.recent_events || [],
        geo_baseline: genRes.data.geo_baseline || retrievalRes.data.geo_baseline || null,
      });

      toast({
        title: 'Studio Pack Generated',
        description: `${selectedPlatforms.length} channels generated for ${location.trim()}.`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err.message || 'An error occurred during generation.';
      setError(msg);
      toast({
        title: 'Generation Error',
        description: msg,
        variant: 'error',
      });
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  const allPlatformCards = [
    {
      id: 'linkedin',
      name: 'LinkedIn',
      icon: Linkedin,
      color: 'text-sky-500',
      desc: 'Executive communication, bullet highlights & citations.',
    },
    {
      id: 'facebook',
      name: 'Facebook',
      icon: Facebook,
      color: 'text-blue-500',
      desc: 'Community-friendly civic briefings & public notices.',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      icon: Instagram,
      color: 'text-pink-500',
      desc: 'Concise caption, tags & 3-slide carousel outline.',
    },
    {
      id: 'powerpoint',
      name: 'PowerPoint',
      icon: Presentation,
      color: 'text-amber-500',
      desc: 'Editable multi-slide .pptx built via python-pptx.',
    },
  ];

  const platformCards = isSocialOnly
    ? allPlatformCards.filter((c) => c.id !== 'powerpoint')
    : isPresentationOnly
      ? allPlatformCards.filter((c) => c.id === 'powerpoint')
      : allPlatformCards;

  const headerConfig = isPresentationOnly
    ? {
        eyebrow: 'Deck Creation Workspace',
        title: 'Presentation Studio',
        icon: Presentation,
        description:
          'Generate editable PowerPoint (.pptx) decks from verified location data with five visual themes, storyboard outlines, and source citations.',
        badge: '5 Themes · 16:9 / 4:3',
      }
    : isSocialOnly
      ? {
          eyebrow: 'Multi-Channel Publishing',
          title: 'Social Media Studio',
          icon: Share2,
          description:
            'Craft grounded LinkedIn executive briefs, Facebook community updates, and Instagram carousel captions from verified open location records.',
          badge: 'LinkedIn · Facebook · Instagram',
        }
      : {
          eyebrow: 'Multi-Channel Publishing',
          title: 'Presentation & Social Studio',
          icon: Presentation,
          description:
            'Transform verified open location data simultaneously into LinkedIn, Facebook, Instagram posts, and editable PowerPoint decks across five visual themes.',
          badge: '5 Themes · 16:9 / 4:3',
        };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <SectionHeader
        eyebrow={headerConfig.eyebrow}
        title={headerConfig.title}
        icon={headerConfig.icon}
        description={headerConfig.description}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">{headerConfig.badge}</Badge>
            {isPresentationOnly && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/social-studio')}>
                <Share2 className="w-3.5 h-3.5" />
                <span>Social Media Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
            {isSocialOnly && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/presentation-studio')}>
                <Presentation className="w-3.5 h-3.5" />
                <span>Presentation Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-200 text-xs flex items-center gap-3"
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Target Platforms (shown when choosing among multiple channels) */}
        {!isPresentationOnly && (
        <SurfaceCard className="p-6 space-y-4">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-3">
            1. Select Target Channels ({selectedPlatforms.length} active)
          </h2>

          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSocialOnly ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3.5`}>
            {platformCards.map((card) => {
              const Icon = card.icon;
              const active = selectedPlatforms.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handlePlatformToggle(card.id)}
                  aria-pressed={active}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? 'bg-cyan-500/10 border-cyan-500/45 shadow-sm'
                      : 'bg-slate-100/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-65 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                      <Icon className={`w-4 h-4 ${card.color}`} />
                      <span>{card.name}</span>
                    </div>
                    {active && <Check className="w-4 h-4 text-cyan-500" />}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{card.desc}</p>
                </button>
              );
            })}
          </div>
        </SurfaceCard>
        )}

        {/* 2. PowerPoint Themes */}
        {selectedPlatforms.includes('powerpoint') && (
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <Palette className="w-4 h-4 text-amber-500" />
                {isPresentationOnly ? '1. Visual Deck Theme' : '2. Visual Deck Theme'}
              </h2>

              <Button type="button" variant="secondary" size="sm" onClick={handlePreviewStoryboard}>
                <Eye className="w-3.5 h-3.5 text-cyan-500" />
                <span>Preview Storyboard</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {THEMES_LIST.map((th) => {
                const isSelected = selectedTheme === th.id;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedTheme(th.id)}
                    aria-pressed={isSelected}
                    className={`p-3.5 rounded-2xl border text-left transition-all space-y-2 ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-slate-950 text-white border-cyan-500 ring-1 ring-cyan-500/60 shadow-md'
                        : 'bg-slate-100/70 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-xs truncate">{th.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                    </div>

                    {/* Color Palette Swatches */}
                    <div className="flex items-center gap-1.5">
                      {th.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-4 h-4 rounded-md border border-white/20"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>

                    <p className={`text-[11px] leading-snug line-clamp-2 ${isSelected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                      {th.desc}
                    </p>
                    <span className="inline-block px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-500 text-[10px] font-semibold">
                      {th.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* PPTX Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs items-end">
              <div>
                <label htmlFor="sp-aspect" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Aspect Ratio
                </label>
                <select id="sp-aspect" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)} className="input-field text-xs">
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="4:3">4:3 Standard</option>
                </select>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSources}
                  onChange={(e) => setIncludeSources(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span className="font-semibold text-slate-700 dark:text-slate-200">Source Citations Slide</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLimitations}
                  onChange={(e) => setIncludeLimitations(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span className="font-semibold text-slate-700 dark:text-slate-200">Limitations Slide</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRecentEvents}
                  onChange={(e) => setIncludeRecentEvents(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span className="font-semibold text-slate-700 dark:text-slate-200">Recent News Slide</span>
              </label>

              {includeRecentEvents && (
                <div>
                  <label htmlFor="sp-tf" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    News Window
                  </label>
                  <select
                    id="sp-tf"
                    value={recentEventsTimeframe}
                    onChange={(e) => setRecentEventsTimeframe(e.target.value)}
                    className="input-field text-xs"
                  >
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="6m">Last 6 Months</option>
                  </select>
                </div>
              )}
            </div>

            {/* Storyboard Outline */}
            {storyboardData && (
              <div className="p-4 rounded-2xl bg-slate-950 text-slate-200 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4" />
                    Storyboard Outline ({storyboardData.length} Slides)
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  {storyboardData.map((sb) => (
                    <div key={sb.slide_number} className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono text-cyan-400">
                        <span>Slide {sb.slide_number}</span>
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px]">
                          {sb.layout_name}
                        </span>
                      </div>
                      <p className="font-semibold text-white">{sb.title}</p>
                      <p className="text-[11px] text-slate-400">{sb.key_message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SurfaceCard>
        )}

        {/* Location & Parameters */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SurfaceCard className="p-6 space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <MapPin className="w-4 h-4 text-cyan-500" />
              {isSocialOnly || isPresentationOnly ? '2.' : '3.'} Location Scope
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="sp-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Location *
                </label>
                <input
                  id="sp-loc"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Musiri"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="sp-state" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  State
                </label>
                <input
                  id="sp-state"
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g. Tamil Nadu"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="sp-country" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Country
                </label>
                <input
                  id="sp-country"
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. India"
                  className="input-field"
                />
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6 space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <Sliders className="w-4 h-4 text-cyan-500" />
              {isSocialOnly || isPresentationOnly ? '3.' : '4.'} Communication Tuning
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="sp-aud" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Audience
                </label>
                <select id="sp-aud" value={audience} onChange={(e) => setAudience(e.target.value)} className="input-field text-xs">
                  <option value="Public">General Public</option>
                  <option value="Analyst & Researcher">Analyst & Researcher</option>
                  <option value="Student & Educator">Student & Educator</option>
                  <option value="Organization">Business & Organization</option>
                </select>
              </div>
              <div>
                <label htmlFor="sp-tone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tone
                </label>
                <select id="sp-tone" value={tone} onChange={(e) => setTone(e.target.value)} className="input-field text-xs">
                  <option value="Informative">Informative</option>
                  <option value="Formal">Formal</option>
                  <option value="Simple">Simple</option>
                  <option value="Professional">Professional</option>
                </select>
              </div>
              <div>
                <label htmlFor="sp-lang" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Language
                </label>
                <select id="sp-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="input-field text-xs">
                  <option value="English">English</option>
                  <option value="Tamil">Tamil (தமிழ்)</option>
                  <option value="Hindi">Hindi (हिन्दी)</option>
                  <option value="Malayalam">Malayalam (മലയാളം)</option>
                  <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                </select>
              </div>
              <div>
                <label htmlFor="sp-obj" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Objective
                </label>
                <select id="sp-obj" value={objective} onChange={(e) => setObjective(e.target.value)} className="input-field text-xs">
                  <option value="Information Sharing">Sharing</option>
                  <option value="Awareness">Awareness</option>
                  <option value="Report">Report</option>
                  <option value="Announcement">Announcement</option>
                </select>
              </div>
            </div>
          </SurfaceCard>
        </div>

        {/* Submit */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {loading ? loadingStep : isPresentationOnly ? 'Ready to generate editable PowerPoint (.pptx) deck.' : `Ready to synthesize ${selectedPlatforms.length} selected channel(s).`}
          </span>
          <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto min-w-[280px]">
            <Sparkles className="w-4 h-4" />
            <span>
              {loading
                ? isPresentationOnly
                  ? 'Generating Presentation...'
                  : isSocialOnly
                    ? 'Generating Social Posts...'
                    : 'Generating Studio Pack...'
                : isPresentationOnly
                  ? 'Generate Presentation (.pptx)'
                  : isSocialOnly
                    ? `Generate Social Pack (${selectedPlatforms.length} Channels)`
                    : `Generate Outputs (${selectedPlatforms.length} Channels)`}
            </span>
          </Button>
        </div>
      </form>

      {multiOutputData && (
        <div className="pt-4">
          <MultiOutputPreview multiData={multiOutputData} />
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  MapPin,
  FileText,
  Presentation,
  Search,
  ArrowRight,
  Globe,
  ShieldCheck,
  Languages,
  CheckCircle2,
  UserPlus,
  LogIn,
  ChevronRight,
  Lock,
  Layers,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const CORE_MODULES = [
  {
    title: 'Location Explorer',
    to: '/map',
    icon: MapPin,
    accent: 'from-blue-600 to-cyan-500',
    desc: 'Inspect any city, town, or village with interactive 3D maps, verified infrastructure records, weather, and regional news.',
    cta: 'Explore Map',
  },
  {
    title: 'Terra AI',
    to: '/zen-ai',
    icon: Sparkles,
    accent: 'from-cyan-500 to-teal-500',
    desc: 'Conversational AI assistant for research, coding, writing, multilingual Q&A, and live open-data location briefings.',
    cta: 'Launch Terra AI',
  },
  {
    title: 'Report Generator',
    to: '/generate',
    icon: FileText,
    accent: 'from-indigo-600 to-blue-600',
    desc: 'Transform verified Wikipedia, Wikidata, and OpenStreetMap sources into structured reports, briefs, PDFs, and DOCX files.',
    cta: 'Create Report',
  },
  {
    title: 'Presentation Studio',
    to: '/presentation-studio',
    icon: Presentation,
    accent: 'from-violet-600 to-indigo-600',
    desc: 'Generate visual, editable PowerPoint decks (.pptx) with grounded data, custom themes, and ready-to-share layouts.',
    cta: 'Build Deck',
  },
];

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Live Open-Data Collection',
    desc: 'Retrieves real-time Wikipedia summaries, Wikidata facts, OpenStreetMap infrastructure, weather, and verified regional news feeds.',
  },
  {
    step: '02',
    title: 'Zero-Hallucination Gate',
    desc: 'Cross-checks every statistic and civic indicator against retrieved sources, flagging missing records rather than inventing numbers.',
  },
  {
    step: '03',
    title: '3D GIS & Terra AI',
    desc: 'Extrudes interactive 3D terrain, civic boundaries, hospitals, transit layers, and powers citation-backed Q&A across 5 languages.',
  },
  {
    step: '04',
    title: 'Decks, Briefs & Dispatch',
    desc: 'Outputs editable PowerPoint (.pptx) presentations, PDF/DOCX briefings, social visuals, and direct emergency escalation.',
  },
];

const FEATURED_PLACES = ['Chennai', 'Musiri', 'Coimbatore', 'Madurai', 'Kanchipuram', 'Tiruchirappalli'];

const HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Zero-hallucination citations from open data' },
  { icon: Globe, label: 'Wikipedia, Wikidata & OpenStreetMap live retrieval' },
  { icon: Languages, label: 'Multilingual outputs across 5 languages' },
];

export default function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [query, setQuery] = useState('');

  const handleSearch = (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const q = query.trim();
    if (!q) {
      navigate('/map');
      return;
    }
    navigate(`/map?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="bg-white dark:bg-slate-950">
      {/* 1. Hero Split Showcase — Bespoke 3D Location Intelligence Artwork + Auth-First Entry */}
      <section className="bg-[#eaf1f1] dark:bg-slate-900 border-b border-teal-900/10 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left: Bespoke Studio 3D Civic Intelligence Visual */}
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7"
            >
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl shadow-slate-900/10 overflow-hidden">
                <div className="px-4 py-2.5 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <span className="text-[11px] font-mono text-[#606060] dark:text-slate-400 truncate">
                    terraciviq.vercel.app · 3D Civic Intelligence Engine
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0078d7] dark:text-cyan-400 shrink-0">
                    <Layers className="w-3 h-3" />
                    <span>Live GIS</span>
                  </span>
                </div>

                <div className="relative bg-[#eaf1f1] dark:bg-slate-900">
                  <img
                    src="/images/terra-hero-showcase.jpg"
                    alt="TerraCiviq AI 3D architectural city terrain with healthcare, transit, and civic analytics layers"
                    className="w-full h-auto aspect-video object-cover block"
                  />
                </div>

                <div className="px-4 py-3 bg-[#f7f7f7] dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-black dark:text-white tracking-tight">
                    3D Urban Terrain · Infrastructure Pinpoint · Cited Output Stack
                  </span>
                  <span className="font-mono font-semibold text-[#0078d7] dark:text-cyan-400">
                    ZERO STATIC MOCKUPS
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Right: Headline, Summary & Gate (Sign In / Sign Up before unlocking workspace) */}
            <motion.div
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 space-y-5 text-left"
            >
              <span className="inline-block px-3 py-1 bg-white/90 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-[#0078d7] dark:text-cyan-400">
                AI Location Intelligence &amp; Public Content Platform
              </span>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[40px] font-extrabold tracking-tight text-black dark:text-white leading-[1.12]">
                Turn verified public data into{' '}
                <span className="text-[#0078d7] dark:text-cyan-400">
                  answers, reports &amp; decks
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#404040] dark:text-slate-300 leading-relaxed">
                Explore any town or city in 3D, chat with Terra AI, generate citation-backed reports, and export editable PowerPoint presentations — powered cleanly by authorized open sources.
              </p>

              {isAuthenticated ? (
                <>
                  <form onSubmit={handleSearch} className="max-w-xl">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1 flex items-center bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 shadow-xs">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                        <input
                          type="search"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search any city, town, or village..."
                          aria-label="Search any location"
                          className="w-full pl-9 pr-3 py-3 text-sm bg-transparent text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-6 py-3 bg-[#0078d7] hover:bg-[#0066b8] text-white text-sm font-bold shadow-sm transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                      >
                        <span>Explore Now</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      to="/dashboard"
                      className="px-6 py-3 bg-[#0078d7] hover:bg-[#0066b8] text-white text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-2"
                    >
                      <span>Open Dashboard ({user?.name?.split(' ')[0] || 'User'})</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      to="/terra-ai"
                      className="px-5 py-3 bg-white dark:bg-slate-950 hover:bg-slate-50 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold transition-colors inline-flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4 text-[#0078d7]" />
                      <span>Launch Terra AI</span>
                    </Link>
                  </div>
                </>
              ) : (
                <div className="space-y-4 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to="/register"
                      className="px-6 py-3.5 bg-[#ff4419] hover:bg-[#e03812] text-white text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Sign Up Free</span>
                    </Link>
                    <Link
                      to="/login"
                      className="px-6 py-3.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-2"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Sign In to Workspace</span>
                    </Link>
                    <Link
                      to="/download"
                      className="px-5 py-3.5 bg-white dark:bg-slate-950 hover:bg-slate-50 border border-slate-300 dark:border-slate-700 text-black dark:text-white text-sm font-bold transition-colors inline-flex items-center gap-2"
                    >
                      <Download className="w-4 h-4 text-[#0078d7]" />
                      <span>Get Desktop &amp; Mobile App</span>
                    </Link>
                  </div>

                  <div className="p-3.5 bg-white/90 dark:bg-slate-950/90 border border-slate-300/80 dark:border-slate-800 flex items-start gap-2.5 text-xs text-[#404040] dark:text-slate-300">
                    <Lock className="w-4 h-4 text-[#0078d7] dark:text-cyan-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-black dark:text-white">Workspace Access:</strong> Sign in or create a free account first to enter Dashboard, Terra AI, 3D Location Explorer, Reports, and Emergency Desk.
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          </div>

          {/* Trust Highlights Row inside #eaf1f1 strip */}
          <div className="mt-10 pt-6 border-t border-slate-300/60 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <div key={label} className="inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#333333] dark:text-slate-300">
                <Icon className="w-4 h-4 text-[#ff4419] shrink-0" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Hairline Location Quick-Ticker Bar — Unlocked ONLY after Login / Sign Up */}
        {isAuthenticated && (
          <div className="bg-white/45 dark:bg-slate-950/60 border-t border-teal-900/10 dark:border-slate-800 py-3">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs">
              {FEATURED_PLACES.map((place) => (
                <button
                  key={place}
                  type="button"
                  onClick={() => navigate(`/map?q=${encodeURIComponent(place)}`)}
                  className="inline-flex items-center gap-1.5 font-extrabold text-black dark:text-white hover:text-[#0078d7] dark:hover:text-cyan-400 transition-colors"
                >
                  <span className="text-[#0078d7] dark:text-cyan-400">·</span>
                  <span>{place}</span>
                  <span className="font-normal text-[#606060] dark:text-slate-400">Live 3D</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. Signature Visual Section: How Our Project Works (Shown cleanly on Home) */}
      <section className="bg-white dark:bg-slate-950 py-14 sm:py-16 border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0078d7] dark:text-cyan-400">
                System Architecture
              </p>
              <h2 className="font-display text-2xl sm:text-[34px] font-bold text-black dark:text-white leading-tight">
                How TerraCiviq AI works end to end
              </h2>
              <p className="text-sm sm:text-base text-[#606060] dark:text-slate-400 leading-relaxed">
                From multi-source geographic retrieval and zero-hallucination verification to interactive 3D intelligence and structured deliverables.
              </p>
            </div>
            {!isAuthenticated ? (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0078d7] dark:text-cyan-400 border-b border-[#0078d7]/40 hover:border-[#0078d7] pb-0.5 self-start md:self-auto"
              >
                <span>Sign in to run live pipeline</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0078d7] dark:text-cyan-400 border-b border-[#0078d7]/40 hover:border-[#0078d7] pb-0.5 self-start md:self-auto"
              >
                <span>Open Dashboard Pipeline</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            )}
          </div>

          {/* Bespoke 4-Stage Pipeline Diagram Image */}
          <div className="border border-slate-200 dark:border-slate-800 bg-[#f8fafc] dark:bg-slate-900 overflow-hidden shadow-lg shadow-slate-900/5">
            <img
              src="/images/terra-workflow-visual.jpg"
              alt="TerraCiviq AI 4-stage pipeline: multi-source civic retrieval, verification shield, 3D GIS intelligence core, and structured outputs"
              className="w-full h-auto max-h-[460px] object-cover block"
            />
          </div>

          {/* Architectural 4-Column Stage Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
            {WORKFLOW_STAGES.map((item) => (
              <div key={item.step} className="p-6 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-[#ff4419]">
                    STAGE {item.step}
                  </span>
                  <span className="w-2 h-2 bg-[#0078d7]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-black dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#606060] dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Unlocked Workspace Sections (Displayed ONLY after Login / Sign In / Sign Up) */}
      {isAuthenticated && (
        <>
          <section className="bg-white dark:bg-slate-950 py-14 sm:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0078d7] dark:text-cyan-400">
                    Unlocked Workspace
                  </p>
                  <h2 className="font-display text-2xl sm:text-[34px] font-bold text-black dark:text-white leading-tight mt-1">
                    Everything you need in one workspace
                  </h2>
                </div>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#0078d7] dark:text-cyan-400 border-b border-[#0078d7]/40 hover:border-[#0078d7] pb-0.5"
                >
                  <span>Go to User Dashboard</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/50">
                {CORE_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <Link
                      key={mod.title}
                      to={mod.to}
                      className="group p-6 sm:p-7 flex flex-col justify-between space-y-6 hover:bg-[#f7fafa] dark:hover:bg-slate-900 transition-colors focus:outline-none"
                    >
                      <div className="space-y-3.5">
                        <div
                          className={`w-10 h-10 rounded-lg bg-gradient-to-br ${mod.accent} text-white flex items-center justify-center shadow-xs`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-black dark:text-white group-hover:text-[#0078d7] dark:group-hover:text-cyan-400 transition-colors">
                          {mod.title}
                        </h3>
                        <p className="text-sm text-[#606060] dark:text-slate-400 leading-relaxed">
                          {mod.desc}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1 text-sm font-semibold text-[#0078d7] dark:text-cyan-400">
                        <span className="border-b border-[#0078d7]/40 group-hover:border-[#0078d7] pb-0.5">
                          {mod.cta}
                        </span>
                        <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="bg-[#f7f7f7] dark:bg-slate-900 border-y border-slate-200/70 dark:border-slate-800 py-14 sm:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0078d7] dark:text-cyan-400">
                  Jump Right In
                </p>
                <h2 className="font-display text-2xl sm:text-[34px] font-bold text-black dark:text-white leading-tight">
                  Popular locations ready to explore
                </h2>
                <p className="text-sm sm:text-base text-[#606060] dark:text-slate-400 leading-relaxed">
                  Select a location to launch live maps, demographics, regional news, and infrastructure intelligence immediately.
                </p>
                <div className="pt-2">
                  <Link
                    to="/map"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#0078d7] dark:text-cyan-400 border-b border-[#0078d7]/40 hover:border-[#0078d7] pb-0.5"
                  >
                    <span>Open Location Explorer</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {FEATURED_PLACES.map((place, idx) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => navigate(`/map?q=${encodeURIComponent(place)}`)}
                    className="p-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-[#0078d7] text-left transition-colors flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-display text-base font-extrabold text-[#0078d7] dark:text-cyan-400 w-5">
                        {idx + 1}.
                      </span>
                      <div>
                        <p className="text-sm font-bold text-black dark:text-white group-hover:text-[#0078d7] dark:group-hover:text-cyan-400 transition-colors">
                          {place}
                        </p>
                        <p className="text-xs text-[#606060] dark:text-slate-400">
                          3D Map · Live News · Reports
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#0078d7] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* 4. Dark Charcoal Pre-Footer CTA Band */}
      <section className="bg-[#404040] dark:bg-slate-900 text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-[34px] font-bold tracking-tight text-white leading-tight">
              {isAuthenticated ? 'Continue inside your TerraCiviq AI workspace' : 'Sign in or Sign up to unlock TerraCiviq AI'}
            </h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {isAuthenticated
                ? 'Jump straight to your dashboard to inspect live 3D locations, chat with Terra AI, build briefings, and export editable presentations.'
                : 'Create a free public account or sign in to reveal the full workspace navigation, 3D Location Explorer, Terra AI assistant, Report Generator, and Presentation Studio.'}
            </p>
            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#d9f0ec]" /> Free public registration
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#d9f0ec]" /> Authenticated dashboard access
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="px-7 py-3.5 bg-white hover:bg-slate-100 text-black text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-2"
            >
              <span>{isAuthenticated ? 'Go to Dashboard' : 'Sign Up Free'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            {!isAuthenticated && (
              <Link
                to="/login"
                className="px-6 py-3.5 border border-white/50 bg-transparent hover:bg-white/10 text-white text-sm font-bold transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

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
} from 'lucide-react';
import { Badge, Button, SurfaceCard } from '../components/ui/Primitives';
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
    const q = query.trim();
    if (!q) {
      navigate('/map');
      return;
    }
    navigate(`/map?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="bg-grid-pattern">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-gradient-to-r from-cyan-500/15 via-blue-600/15 to-indigo-500/15 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl mx-auto text-center space-y-6"
          >
            <div className="flex justify-center">
              <Badge variant="info" dot>
                AI Location Intelligence &amp; Public Content Platform
              </Badge>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Turn verified public data into{' '}
              <span className="bg-gradient-to-r from-blue-600 via-cyan-500 to-indigo-600 bg-clip-text text-transparent">
                answers, reports &amp; decks
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Explore any town or city in 3D, chat with Terra AI, generate citation-backed reports, and export editable PowerPoint presentations — all powered by authorized public sources.
            </p>

            {/* Quick Location Search */}
            <form onSubmit={handleSearch} className="max-w-xl mx-auto">
              <div className="flex flex-col sm:flex-row gap-2 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl shadow-slate-900/5">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search any city, town, or village (e.g. Musiri, Chennai)..."
                    aria-label="Search any location"
                    className="w-full pl-10 pr-3 py-2.5 text-sm bg-transparent text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                  />
                </div>
                <Button type="submit" size="md" className="shrink-0">
                  <span>Explore Now</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>

            {/* Primary Auth / Workspace CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {isAuthenticated ? (
                <>
                  <Link to="/dashboard">
                    <Button size="lg">
                      <span>Open Dashboard ({user?.name?.split(' ')[0] || 'User'})</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Link to="/zen-ai">
                    <Button size="lg" variant="secondary">
                      <Sparkles className="w-4 h-4 text-cyan-500" />
                      <span>Chat with Terra AI</span>
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="lg">
                      <UserPlus className="w-4 h-4" />
                      <span>Create Free Account</span>
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button size="lg" variant="secondary">
                      <LogIn className="w-4 h-4" />
                      <span>Sign In</span>
                    </Button>
                  </Link>
                </>
              )}
            </div>

            {/* Trust Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-4 text-xs text-slate-500 dark:text-slate-400">
              {HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
          <div>
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
              Public Application
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
              Everything you need in one workspace
            </h2>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
          >
            <span>Go to User Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {CORE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.title} to={mod.to} className="group focus:outline-none">
                <SurfaceCard hover className="h-full p-6 flex flex-col justify-between space-y-5">
                  <div className="space-y-4">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${mod.accent} text-white flex items-center justify-center shadow-md`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors">
                        {mod.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {mod.desc}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-400">
                    <span>{mod.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </SurfaceCard>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Locations Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <SurfaceCard className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-lg">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-cyan-400">
              Jump Right In
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Popular locations ready to explore
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Select a location to launch live maps, demographics, regional news, and infrastructure intelligence immediately.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {FEATURED_PLACES.map((place) => (
              <button
                key={place}
                type="button"
                onClick={() => navigate(`/map?q=${encodeURIComponent(place)}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 opacity-80" />
                <span>{place}</span>
              </button>
            ))}
          </div>
        </SurfaceCard>
      </section>

      {/* Bottom CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-600 text-white p-8 sm:p-12 shadow-xl shadow-blue-900/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Ready to personalize your workspace?
            </h2>
            <p className="text-sm text-blue-100 leading-relaxed">
              Register a free user account to access your personal dashboard, save briefings, and collaborate across Location Explorer, Terra AI, Report Generator, and Presentation Studio.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-cyan-100">
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Free public registration</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Role-isolated accounts</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button variant="amber" size="lg">
                <span>{isAuthenticated ? 'Go to Dashboard' : 'Register Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            {!isAuthenticated && (
              <Link to="/login">
                <button
                  type="button"
                  className="px-5 py-3 rounded-xl text-sm font-semibold border border-white/30 bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  Login
                </button>
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

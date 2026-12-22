import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import Header from './components/Header';
import CommandPalette from './components/CommandPalette';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { LocationProvider } from './context/LocationContext';
import { DeveloperProvider } from './context/DeveloperContext';
import { Lock } from 'lucide-react';
import { Skeleton } from './components/ui/Primitives';
import { api } from './services/api';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const ZenAI = lazy(() => import('./pages/ZenAI'));
const LiveMap = lazy(() => import('./pages/LiveMap'));
const IntelligenceHub = lazy(() => import('./pages/IntelligenceHub'));
const GenerateContent = lazy(() => import('./pages/GenerateContent'));
const ReportComplaint = lazy(() => import('./pages/ReportComplaint'));
const SocialPresentation = lazy(() => import('./pages/SocialPresentation'));
const OutputPreview = lazy(() => import('./pages/OutputPreview'));
const HistoryPage = lazy(() => import('./pages/History'));
const Settings = lazy(() => import('./pages/Settings'));

function PageFallback() {
  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <Skeleton className="h-44 w-full rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    </div>
  );
}

const ROUTE_SEO = {
  '/': {
    title: 'Zenithian — AI Location Intelligence & Public Content Platform',
    description: 'Explore cities, towns, and districts with interactive 3D buildings, verified local news with photos, public briefings, and citizen emergency escalation.',
  },
  '/dashboard': {
    title: 'Zenithian — AI Location Intelligence & Public Content Platform',
    description: 'Official public location intelligence gateway for verified local data, 3D maps, regional news, and emergency escalation.',
  },
  '/zen-ai': {
    title: 'Zen AI — Conversational AI Assistant | Zenithian',
    description: 'Chat with Zen AI — Zenithian’s conversational assistant for coding, research, writing, multilingual Q&A, and live location intelligence.',
  },
  '/map': {
    title: 'Location Explorer — Zenithian',
    description: 'Inspect any village, town, or district in 3D/360° view with verified regional incident news, photos, and OpenStreetMap boundaries.',
  },
  '/intelligence': {
    title: 'Location Explorer & Intelligence Hub — Zenithian',
    description: 'Live OpenStreetMap infrastructure counts, AI verified vs suspected problem detection, location comparison, RAG assistant, and monitoring watchlist.',
  },
  '/compare': {
    title: 'Location Comparison — Zenithian',
    description: 'Compare districts, towns, and cities side by side on infrastructure, population, healthcare, education, and local safety.',
  },
  '/assistant': {
    title: 'AI Research Assistant — Zenithian',
    description: 'Ask grounded research questions over verified public records and OpenStreetMap infrastructure with clickable citations.',
  },
  '/monitoring': {
    title: 'Location Monitoring & Alert Centre — Zenithian',
    description: 'Follow cities and districts to receive updated safety, weather, and regional infrastructure alerts.',
  },
  '/complaint': {
    title: 'Emergency Complaint & Escalation Portal — Zenithian',
    description: 'Submit robbery, fire engine, hospital ambulance, or road safety complaints with GPS coordinates and forward user details directly to senior officials.',
  },
  '/generate': {
    title: 'Report Generator — Zenithian',
    description: 'Generate source-grounded summaries, reports, and briefings from Wikipedia, OpenStreetMap, and regional news.',
  },
  '/presentation-studio': {
    title: 'Presentation Studio (.pptx) — Zenithian',
    description: 'Create visual, editable PowerPoint decks (.pptx) from verified public location data.',
  },
  '/social-studio': {
    title: 'Social Media Studio — Zenithian',
    description: 'Create grounded LinkedIn, Facebook, and Instagram posts from verified public location data.',
  },
  '/social-presentation': {
    title: 'Presentation & Social Media Studio — Zenithian',
    description: 'Create visual PowerPoint decks (.pptx) and social posts from verified public location data.',
  },
  '/output': {
    title: 'Generated Briefing Preview — Zenithian',
    description: 'Review, edit, verify citations, and export presentations or reports.',
  },
  '/history': {
    title: 'Saved Output Archive — Zenithian',
    description: 'Browse previously generated reports and verified briefings.',
  },
  '/settings': {
    title: 'Developer Console — Zenithian',
    description: 'Restricted Developer Console for profile, user management, API management, AI configuration, data sources, monitoring logs, and security.',
  },
  '/developer': {
    title: 'Developer Console — Zenithian',
    description: 'Restricted Developer Console for profile, user management, API management, AI configuration, data sources, monitoring logs, and security.',
  },
};

function MainLayout({
  backendStatus,
  isRefreshing,
  onRefreshStatus,
  currentOutput,
  setCurrentOutput,
}) {
  const location = useLocation();
  const [cmdOpen, setCmdOpen] = useState(false);

  // Record standard website access log (IP, approx. region, page path, browser)
  // Visible strictly inside the authenticated Developer Console (/settings).
  useEffect(() => {
    const visitKey = `${location.pathname}${location.search}`;
    const lastKey = window.__zenithianLastVisitKey;
    if (lastKey === visitKey) return;
    window.__zenithianLastVisitKey = visitKey;

    fetch('/api/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: visitKey || '/',
        referrer: document.referrer || 'Direct',
      }),
      keepalive: true,
    }).catch(() => {});
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const seo = ROUTE_SEO[location.pathname] || ROUTE_SEO['/'];
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) {
      canonEl.setAttribute('href', `https://frontend-seven-mocha-69.vercel.app${location.pathname === '/dashboard' ? '/' : location.pathname}`);
    }
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 dark:text-slate-100">
      <Header
        backendStatus={backendStatus}
        onRefresh={onRefreshStatus}
        isRefreshing={isRefreshing}
        onOpenCommandPalette={() => setCmdOpen(true)}
      />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <Suspense fallback={<PageFallback />}>
              <Routes location={location}>
                <Route path="/" element={<Dashboard backendStatus={backendStatus} />} />
                <Route path="/dashboard" element={<Dashboard backendStatus={backendStatus} />} />
                <Route path="/zen-ai" element={<ZenAI />} />
                <Route
                  path="/map"
                  element={<LiveMap onGenerateFromMap={(loc) => setCurrentOutput((prev) => ({ ...(prev || {}), ...loc }))} />}
                />
                <Route
                  path="/intelligence"
                  element={<IntelligenceHub onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route
                  path="/compare"
                  element={<IntelligenceHub defaultTab="compare" onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route
                  path="/assistant"
                  element={<IntelligenceHub defaultTab="assistant" onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route
                  path="/monitoring"
                  element={<IntelligenceHub defaultTab="monitoring" onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route
                  path="/generate"
                  element={<GenerateContent onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route path="/complaint" element={<ReportComplaint />} />
                <Route path="/presentation-studio" element={<SocialPresentation mode="presentation" />} />
                <Route path="/social-studio" element={<SocialPresentation mode="social" />} />
                <Route path="/social-presentation" element={<SocialPresentation mode="both" />} />
                <Route
                  path="/output"
                  element={
                    <OutputPreview
                      outputData={currentOutput}
                      onUpdateOutput={(updated) => setCurrentOutput(updated)}
                    />
                  }
                />
                <Route
                  path="/history"
                  element={<HistoryPage onViewOutput={(data) => setCurrentOutput(data)} />}
                />
                <Route
                  path="/settings"
                  element={<Settings backendStatus={backendStatus} onRefreshStatus={onRefreshStatus} />}
                />
                <Route
                  path="/developer"
                  element={<Settings backendStatus={backendStatus} onRefreshStatus={onRefreshStatus} />}
                />
                <Route path="/login" element={<Navigate to="/dashboard" replace />} />
                <Route path="/profile" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 text-xs">
          <div className="space-y-2.5">
            <h3 className="font-display font-extrabold text-sm text-white tracking-tight">
              ZENITHIAN PORTAL
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Public AI Location Intelligence &amp; Content Platform providing 3D geographic exploration, verified regional incident news, structured public briefings, and citizen emergency escalation.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-cyan-400">
              Normal User Modules
            </h4>
            <ul className="space-y-1.5 text-slate-400">
              <li><Link to="/zen-ai" className="hover:text-white transition-colors font-semibold text-cyan-300">Zen AI Chat</Link></li>
              <li><Link to="/map" className="hover:text-white transition-colors">Location Explorer</Link></li>
              <li><Link to="/assistant" className="hover:text-white transition-colors">AI Research Assistant</Link></li>
              <li><Link to="/generate" className="hover:text-white transition-colors">Report Generator</Link></li>
              <li><Link to="/presentation-studio" className="hover:text-white transition-colors">Presentation Studio</Link></li>
              <li><Link to="/social-studio" className="hover:text-white transition-colors">Social Media Studio</Link></li>
              <li><Link to="/complaint" className="hover:text-white transition-colors">Emergency Complaint Desk</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-cyan-400">
              Featured Locations
            </h4>
            <ul className="space-y-1.5 text-slate-400">
              <li><Link to="/map?q=Chennai" className="hover:text-white transition-colors">Chennai, Tamil Nadu</Link></li>
              <li><Link to="/map?q=Musiri" className="hover:text-white transition-colors">Musiri, Tiruchirappalli</Link></li>
              <li><Link to="/map?q=Madurai" className="hover:text-white transition-colors">Madurai, Tamil Nadu</Link></li>
              <li><Link to="/map?q=Coimbatore" className="hover:text-white transition-colors">Coimbatore, Tamil Nadu</Link></li>
              <li><Link to="/map?q=Kanchipuram" className="hover:text-white transition-colors">Kanchipuram, Tamil Nadu</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-cyan-400">
              Emergency &amp; Data Policy
            </h4>
            <p className="text-slate-400 leading-relaxed">
              Helplines: <strong className="text-white">Police 112</strong> · <strong className="text-white">Fire 101</strong> · <strong className="text-white">Ambulance 108</strong>
            </p>
            <p className="pt-1">
              <a href="/sitemap.xml" className="text-cyan-400 hover:underline mr-3">Sitemap</a>
              <Link to="/settings" className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-400 transition-colors">
                <Lock className="w-3 h-3" />
                <span>Developer Console</span>
              </Link>
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-cyan-400">
              Contact Us
            </h4>
            <ul className="space-y-1.5 text-slate-400">
              <li className="text-white font-semibold">GokulNath A</li>
              <li>
                <a href="tel:6380834717" className="hover:text-cyan-400 transition-colors font-mono">
                  6380834717
                </a>
              </li>
              <li>
                <a href="mailto:nathgokul441@gmail.com" className="hover:text-cyan-400 transition-colors break-all">
                  nathgokul441@gmail.com
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-900 bg-slate-950/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Zenithian — AI Location Intelligence &amp; Public Content Platform</span>
            <span>Strict Zero-Hallucination Grounding · Accessible Public Portal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const [backendStatus, setBackendStatus] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [currentOutput, setCurrentOutput] = useState(null);

  const checkBackendStatus = async (retryOnColdStart = true) => {
    setIsRefreshing(true);
    const res = await api.fetchHealth();
    if (res.success) {
      setBackendStatus(res.data);
      setIsRefreshing(false);
      return;
    }
    if (retryOnColdStart) {
      setTimeout(async () => {
        const retryRes = await api.fetchHealth();
        setBackendStatus(retryRes.success ? retryRes.data : { status: 'offline', ai_configured: false });
        setIsRefreshing(false);
      }, 3000);
      return;
    }
    setBackendStatus({ status: 'offline', ai_configured: false });
    setIsRefreshing(false);
  };

  useEffect(() => {
    try {
      localStorage.removeItem('zenithian_user');
    } catch {
      // ignore
    }
    checkBackendStatus();
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <DeveloperProvider>
          <LocationProvider>
            <MotionConfig reducedMotion="user">
              <BrowserRouter>
                <MainLayout
                  backendStatus={backendStatus}
                  isRefreshing={isRefreshing}
                  onRefreshStatus={checkBackendStatus}
                  currentOutput={currentOutput}
                  setCurrentOutput={setCurrentOutput}
                />
              </BrowserRouter>
            </MotionConfig>
          </LocationProvider>
        </DeveloperProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

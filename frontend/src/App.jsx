import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import Header from './components/Header';
import CommandPalette from './components/CommandPalette';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { LocationProvider } from './context/LocationContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DeveloperProvider } from './context/DeveloperContext';
import { Skeleton } from './components/ui/Primitives';
import { api } from './services/api';

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ZenAI = lazy(() => import('./pages/ZenAI'));
const LiveMap = lazy(() => import('./pages/LiveMap'));
const IntelligenceHub = lazy(() => import('./pages/IntelligenceHub'));
const GenerateContent = lazy(() => import('./pages/GenerateContent'));
const ReportComplaint = lazy(() => import('./pages/ReportComplaint'));
const SocialPresentation = lazy(() => import('./pages/SocialPresentation'));
const OutputPreview = lazy(() => import('./pages/OutputPreview'));
const HistoryPage = lazy(() => import('./pages/History'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const Contact = lazy(() => import('./pages/Contact'));
const Downloads = lazy(() => import('./pages/Downloads'));
const DeveloperLogin = lazy(() => import('./pages/DeveloperLogin'));
const DeveloperDashboard = lazy(() => import('./pages/DeveloperDashboard'));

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
    title: 'TerraCiviq AI — AI Location Intelligence & Public Content Platform',
    description: 'Explore cities, towns, and districts with interactive 3D buildings, verified local news with photos, public briefings, and citizen emergency escalation.',
  },
  '/dashboard': {
    title: 'User Dashboard — TerraCiviq AI',
    description: 'Your personal TerraCiviq AI workspace for location exploration, Terra AI, reports, and presentations.',
  },
  '/login': {
    title: 'Sign In — TerraCiviq AI',
    description: 'Sign in to your TerraCiviq AI user account.',
  },
  '/download': {
    title: 'Download Apps (Windows, macOS, Android & iOS) — TerraCiviq AI',
    description: 'Download TerraCiviq AI for Windows, macOS, and Android, or install cleanly on mobile (Android & iPhone/iPad).',
  },
  '/register': {
    title: 'Create Account — TerraCiviq AI',
    description: 'Register for free access to TerraCiviq AI Location Explorer, Terra AI, Report Generator, and Presentation Studio.',
  },
  '/zen-ai': {
    title: 'Terra AI — Conversational AI Assistant | TerraCiviq AI',
    description: 'Chat with Terra AI — TerraCiviq AI’s conversational assistant for coding, research, writing, multilingual Q&A, and live location intelligence.',
  },
  '/terra-ai': {
    title: 'Terra AI — Conversational AI Assistant | TerraCiviq AI',
    description: 'Chat with Terra AI — TerraCiviq AI’s conversational assistant for coding, research, writing, multilingual Q&A, and live location intelligence.',
  },
  '/map': {
    title: 'Location Explorer — TerraCiviq AI',
    description: 'Inspect any village, town, or district in 3D/360° view with verified regional incident news, photos, and OpenStreetMap boundaries.',
  },
  '/intelligence': {
    title: 'Location Explorer & Intelligence Hub — TerraCiviq AI',
    description: 'Live OpenStreetMap infrastructure counts, AI verified vs suspected problem detection, location comparison, RAG assistant, and monitoring watchlist.',
  },
  '/compare': {
    title: 'Location Comparison — TerraCiviq AI',
    description: 'Compare districts, towns, and cities side by side on infrastructure, population, healthcare, education, and local safety.',
  },
  '/assistant': {
    title: 'AI Research Assistant — TerraCiviq AI',
    description: 'Ask grounded research questions over verified public records and OpenStreetMap infrastructure with clickable citations.',
  },
  '/monitoring': {
    title: 'Location Monitoring & Alert Centre — TerraCiviq AI',
    description: 'Follow cities and districts to receive updated safety, weather, and regional infrastructure alerts.',
  },
  '/complaint': {
    title: 'Emergency Complaint & Escalation Portal — TerraCiviq AI',
    description: 'Submit robbery, fire engine, hospital ambulance, or road safety complaints with GPS coordinates and forward user details directly to senior officials.',
  },
  '/generate': {
    title: 'Report Generator — TerraCiviq AI',
    description: 'Generate source-grounded summaries, reports, and briefings from Wikipedia, OpenStreetMap, and regional news.',
  },
  '/presentation-studio': {
    title: 'Presentation Studio (.pptx) — TerraCiviq AI',
    description: 'Create visual, editable PowerPoint decks (.pptx) from verified public location data.',
  },
  '/social-studio': {
    title: 'Social Media Studio — TerraCiviq AI',
    description: 'Create grounded LinkedIn, Facebook, and Instagram posts from verified public location data.',
  },
  '/social-presentation': {
    title: 'Presentation & Social Media Studio — TerraCiviq AI',
    description: 'Create visual PowerPoint decks (.pptx) and social posts from verified public location data.',
  },
  '/output': {
    title: 'Generated Briefing Preview — TerraCiviq AI',
    description: 'Review, edit, verify citations, and export presentations or reports.',
  },
  '/history': {
    title: 'Saved Output Archive — TerraCiviq AI',
    description: 'Browse previously generated reports and verified briefings.',
  },
  '/developer/login': {
    title: 'Developer Sign In — TerraCiviq AI',
    description: 'Restricted Developer Portal login.',
  },
  '/developer/dashboard': {
    title: 'Developer Dashboard — TerraCiviq AI',
    description: 'Restricted Developer Portal for APIs, AI model config, data sources, users, monitoring, and security logs.',
  },
};

function RequireAuth({ children }) {
  const { isAuthenticated, checkingAuth } = useAuth();
  const location = useLocation();

  if (checkingAuth) {
    return <PageFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children || <Outlet />;
}

function MainLayout({
  backendStatus,
  isRefreshing,
  onRefreshStatus,
  currentOutput,
  setCurrentOutput,
}) {
  const location = useLocation();
  const { isAuthenticated } = useAuth();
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
    if (!isAuthenticated) {
      setCmdOpen(false);
      return;
    }
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticated]);

  useEffect(() => {
    const seo = ROUTE_SEO[location.pathname] || ROUTE_SEO['/'];
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) {
      canonEl.setAttribute('href', `https://terraciviq.vercel.app${location.pathname === '/dashboard' ? '/' : location.pathname}`);
    }
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 dark:text-slate-100">
      <Header
        backendStatus={backendStatus}
        onRefresh={onRefreshStatus}
        isRefreshing={isRefreshing}
        onOpenCommandPalette={isAuthenticated ? () => setCmdOpen(true) : undefined}
      />
      {isAuthenticated && <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />}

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
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route element={<RequireAuth />}>
                  <Route path="/dashboard" element={<Dashboard backendStatus={backendStatus} />} />
                  <Route path="/zen-ai" element={<ZenAI />} />
                  <Route path="/terra-ai" element={<ZenAI />} />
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
                </Route>
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/download" element={<Downloads />} />
                <Route path="/downloads" element={<Navigate to="/download" replace />} />
                <Route path="/profile" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="bg-white dark:bg-slate-950 text-[#606060] dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 text-xs">
          <div className="space-y-3">
            <h3 className="font-display font-extrabold text-sm uppercase tracking-wide text-black dark:text-white">
              TERRACIVIQ AI PORTAL
            </h3>
            <p className="text-[#606060] dark:text-slate-400 leading-relaxed">
              Public AI Location Intelligence &amp; Content Platform providing 3D geographic exploration, verified regional incident news, structured public briefings, and citizen emergency escalation.
            </p>
          </div>

          <div className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-black dark:text-cyan-400">
              {isAuthenticated ? 'Normal User Modules' : 'How TerraCiviq Works'}
            </h4>
            {isAuthenticated ? (
              <ul className="space-y-1.5 text-[#606060] dark:text-slate-400">
                <li><Link to="/zen-ai" className="hover:text-[#0078d7] dark:hover:text-white transition-colors font-semibold text-[#0078d7] dark:text-cyan-300">Terra AI Chat</Link></li>
                <li><Link to="/map" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Location Explorer</Link></li>
                <li><Link to="/assistant" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">AI Research Assistant</Link></li>
                <li><Link to="/generate" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Report Generator</Link></li>
                <li><Link to="/presentation-studio" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Presentation Studio</Link></li>
                <li><Link to="/social-studio" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Social Media Studio</Link></li>
                <li><Link to="/complaint" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Emergency Complaint Desk</Link></li>
              </ul>
            ) : (
              <ul className="space-y-1.5 text-[#606060] dark:text-slate-400">
                <li>01 · Open-Data Retrieval</li>
                <li>02 · Zero-Hallucination Grounding</li>
                <li>03 · 3D Civic &amp; GIS Explorer</li>
                <li>04 · Report &amp; .pptx Synthesis</li>
                <li>05 · Citizen Emergency Escalation</li>
              </ul>
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-black dark:text-cyan-400">
              {isAuthenticated ? 'Featured Locations' : 'Account Access'}
            </h4>
            {isAuthenticated ? (
              <ul className="space-y-1.5 text-[#606060] dark:text-slate-400">
                <li><Link to="/map?q=Chennai" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Chennai, Tamil Nadu</Link></li>
                <li><Link to="/map?q=Musiri" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Musiri, Tiruchirappalli</Link></li>
                <li><Link to="/map?q=Madurai" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Madurai, Tamil Nadu</Link></li>
                <li><Link to="/map?q=Coimbatore" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Coimbatore, Tamil Nadu</Link></li>
                <li><Link to="/map?q=Kanchipuram" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Kanchipuram, Tamil Nadu</Link></li>
              </ul>
            ) : (
              <ul className="space-y-1.5 text-[#606060] dark:text-slate-400">
                <li><Link to="/" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Public Home</Link></li>
                <li><Link to="/download" className="text-[#0078d7] dark:text-cyan-400 font-semibold hover:underline">Download App (Win/Mac/Mobile)</Link></li>
                <li><Link to="/login" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Sign In</Link></li>
                <li><Link to="/register" className="hover:text-[#0078d7] dark:hover:text-white transition-colors">Create Free Account</Link></li>
                <li><span className="text-xs text-[#606060] dark:text-slate-500">Sign in required for workspace tools</span></li>
              </ul>
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-black dark:text-cyan-400">
              Emergency &amp; Data Policy
            </h4>
            <p className="text-[#606060] dark:text-slate-400 leading-relaxed">
              Helplines: <strong className="text-black dark:text-white">Police 112</strong> · <strong className="text-black dark:text-white">Fire 101</strong> · <strong className="text-black dark:text-white">Ambulance 108</strong>
            </p>
            <p className="pt-1 flex flex-wrap items-center gap-3">
              <Link to="/download" className="text-[#0078d7] dark:text-cyan-400 hover:underline font-semibold">Apps &amp; Mobile</Link>
              <Link to="/login" className="hover:text-[#0078d7] transition-colors">User Login</Link>
              <Link to="/register" className="hover:text-[#0078d7] transition-colors">Register</Link>
              <Link to="/privacy" className="hover:text-[#0078d7] transition-colors">Privacy</Link>
              <Link to="/terms" className="hover:text-[#0078d7] transition-colors">Terms</Link>
              <Link to="/contact" className="hover:text-[#0078d7] transition-colors">Contact</Link>
              <a href="/sitemap.xml" className="hover:text-[#0078d7] transition-colors">Sitemap</a>
            </p>
          </div>

          <div className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-black dark:text-cyan-400">
              Contact Us
            </h4>
            <ul className="space-y-1.5 text-[#606060] dark:text-slate-400">
              <li className="text-black dark:text-white font-semibold">GokulNath A</li>
              <li>
                <a href="tel:6380834717" className="hover:text-[#0078d7] transition-colors font-mono">
                  6380834717
                </a>
              </li>
              <li>
                <a href="mailto:nathgokul441@gmail.com" className="hover:text-[#0078d7] transition-colors break-all">
                  nathgokul441@gmail.com
                </a>
              </li>
            </ul>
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
        <AuthProvider>
          <DeveloperProvider>
            <LocationProvider>
              <MotionConfig reducedMotion="user">
                <BrowserRouter>
                  <Routes>
                    {/* Isolated Developer Portal Routes — No public header, footer, or user navigation */}
                    <Route
                      path="/developer/login"
                      element={
                        <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
                          <DeveloperLogin />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/developer/dashboard"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <DeveloperDashboard
                            backendStatus={backendStatus}
                            onRefreshStatus={checkBackendStatus}
                          />
                        </Suspense>
                      }
                    />
                    <Route path="/developer" element={<Navigate to="/developer/login" replace />} />
                    <Route path="/settings" element={<Navigate to="/developer/login" replace />} />

                    {/* Public Application Routes */}
                    <Route
                      path="/*"
                      element={
                        <MainLayout
                          backendStatus={backendStatus}
                          isRefreshing={isRefreshing}
                          onRefreshStatus={checkBackendStatus}
                          currentOutput={currentOutput}
                          setCurrentOutput={setCurrentOutput}
                        />
                      }
                    />
                  </Routes>
                </BrowserRouter>
              </MotionConfig>
            </LocationProvider>
          </DeveloperProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

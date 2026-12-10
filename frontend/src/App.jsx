import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import Header from './components/Header';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Skeleton } from './components/ui/Primitives';
import { api } from './services/api';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const LiveMap = lazy(() => import('./pages/LiveMap'));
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

function MainLayout({
  backendStatus,
  isRefreshing,
  onRefreshStatus,
  currentOutput,
  setCurrentOutput,
}) {
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 dark:text-slate-100">
      <Header
        backendStatus={backendStatus}
        onRefresh={onRefreshStatus}
        isRefreshing={isRefreshing}
      />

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
                <Route
                  path="/map"
                  element={<LiveMap onGenerateFromMap={(loc) => setCurrentOutput((prev) => ({ ...(prev || {}), ...loc }))} />}
                />
                <Route
                  path="/generate"
                  element={<GenerateContent onGenerateSuccess={(data) => setCurrentOutput(data)} />}
                />
                <Route path="/complaint" element={<ReportComplaint />} />
                <Route path="/social-presentation" element={<SocialPresentation />} />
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
                <Route path="/login" element={<Navigate to="/dashboard" replace />} />
                <Route path="/profile" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-display font-bold text-white">ZENITHIAN</span>
            <span className="mx-2 text-slate-500">|</span>
            <span>Open-Data Location Intelligence & Content Transformation Portal</span>
          </div>
          <div className="text-slate-400">
            Wikipedia REST · OpenStreetMap Nominatim · Wikidata · Strict Source Grounding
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

  const checkBackendStatus = async () => {
    setIsRefreshing(true);
    const res = await api.fetchHealth();
    if (res.success) {
      setBackendStatus(res.data);
    } else {
      setBackendStatus({ status: 'offline', ai_configured: false });
    }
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
      </ToastProvider>
    </ThemeProvider>
  );
}

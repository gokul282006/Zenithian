import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Search,
  Sun,
  Moon,
  RefreshCw,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  MapPin,
  FileText,
  Presentation,
  Globe,
  ShieldAlert,
} from 'lucide-react';
import { BrandMark } from './ui/Primitives';
import { useTheme } from '../context/ThemeContext';

const DISTRICT_LINKS = [
  { label: 'Chennai', state: 'Tamil Nadu' },
  { label: 'Musiri', state: 'Tamil Nadu' },
  { label: 'Tiruchirappalli', state: 'Tamil Nadu' },
  { label: 'Coimbatore', state: 'Tamil Nadu' },
  { label: 'Madurai', state: 'Tamil Nadu' },
  { label: 'Kanchipuram', state: 'Tamil Nadu' },
];

const DOCUMENT_LINKS = [
  { label: 'Executive Reports', to: '/generate?format=Report', icon: FileText },
  { label: 'Location Summaries', to: '/generate?format=Summary', icon: FileText },
  { label: 'Public Announcements', to: '/generate?format=Public%20Announcement', icon: FileText },
  { label: 'PowerPoint Decks (.pptx)', to: '/social-presentation', icon: Presentation },
];

export default function Header({
  backendStatus,
  onRefresh,
  isRefreshing,
}) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  const isOnline = backendStatus?.status === 'online';
  const isLLMActive = backendStatus?.ai_configured;

  useEffect(() => {
    const handleOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/map?q=${encodeURIComponent(q)}`);
    setSearchQuery('');
    setMobileMenuOpen(false);
  };

  return (
    <header ref={navRef} className="sticky top-0 z-40 shadow-sm">
      {/* Top Clean White Institutional Masthead */}
      <div className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          {/* Left: Brand Emblem + Portal Title */}
          <Link to="/dashboard" className="flex items-center gap-3.5 min-w-0 group">
            <BrandMark className="w-11 h-11 rounded-xl shadow-md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-blue-700 dark:text-cyan-400">
                  ZENITHIAN
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/25">
                  {isOnline ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      Live Open Data
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3 h-3 text-amber-500" />
                      Engine Standby
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                AI Location Intelligence & Public Content Platform
              </p>
            </div>
          </Link>

          {/* Center-Right: Quick Search + Utility Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-64 lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search city or town (e.g. Musiri)..."
                aria-label="Search location"
                className="w-full rounded-lg pl-8 pr-16 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="absolute right-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold transition-colors"
              >
                Go
              </button>
            </form>

            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/25 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
              <Globe className="w-3.5 h-3.5" />
              <span>{isLLMActive ? 'Gemini AI Active' : 'Grounded Mode'}</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Refresh Backend Diagnostics"
              aria-label="Refresh Diagnostics"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg bg-blue-600 text-white"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Signature Royal Blue Navigation Bar with Dropdown Panels */}
      <nav
        aria-label="Main Portal Navigation"
        className="hidden lg:block bg-gradient-to-r from-blue-700 via-blue-600 to-blue-700 text-white relative"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center flex-nowrap whitespace-nowrap">
            <NavLink
              to="/dashboard"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Home
            </NavLink>

            <NavLink
              to="/map"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Live Map
            </NavLink>

            <NavLink
              to="/intelligence"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Intelligence Hub
            </NavLink>

            {/* Locations Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'locations' ? null : 'locations')}
                className={`px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'locations'
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <span>Locations</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'locations' && (
                <div className="absolute left-0 top-full w-[420px] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-4 z-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-400 mb-2.5 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    Quick District & Town Lookup
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {DISTRICT_LINKS.map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          navigate(`/map?q=${encodeURIComponent(d.label)}`);
                        }}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors text-left"
                      >
                        <ChevronRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{d.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Briefings & Documents Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'documents' ? null : 'documents')}
                className={`px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'documents'
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <span>Documents</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'documents' && (
                <div className="absolute left-0 top-full w-80 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-3 z-50 space-y-1">
                  {DOCUMENT_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          navigate(item.to);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors text-left"
                      >
                        <Icon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <NavLink
              to="/generate"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Generate Content
            </NavLink>

            <NavLink
              to="/social-presentation"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              PPTX & Social
            </NavLink>

            <NavLink
              to="/output"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Output Preview
            </NavLink>

            <NavLink
              to="/history"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Archive
            </NavLink>

            <NavLink
              to="/settings"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 xl:px-3.5 py-3 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`
              }
            >
              Diagnostics
            </NavLink>

            <NavLink
              to="/complaint"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `ml-2 px-3 py-1.5 my-1 rounded-lg text-xs font-bold tracking-wide transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  isActive
                    ? 'bg-rose-700 text-white ring-2 ring-amber-300'
                    : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                }`
              }
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Emergency Complaint</span>
            </NavLink>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-blue-700 text-white px-4 py-3 space-y-2 border-t border-blue-600">
          <form onSubmit={handleSearch} className="flex gap-2 pb-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city or town..."
              className="flex-1 rounded-lg px-3 py-1.5 text-xs text-slate-900 bg-white focus:outline-none"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold">
              Locate
            </button>
          </form>
          <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
            {[
              { to: '/dashboard', label: 'Home' },
              { to: '/map', label: 'Live Map' },
              { to: '/intelligence', label: 'Intelligence Hub' },
              { to: '/compare', label: 'Compare Places' },
              { to: '/generate', label: 'Generate Content' },
              { to: '/social-presentation', label: 'PPTX Studio' },
              { to: '/output', label: 'Output Preview' },
              { to: '/history', label: 'Saved Archive' },
              { to: '/complaint', label: 'Emergency Complaint' },
              { to: '/settings', label: 'Diagnostics' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg flex items-center gap-1.5 ${
                    isActive ? 'bg-blue-900 text-amber-300' : 'bg-blue-600/60 hover:bg-blue-800'
                  }`
                }
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

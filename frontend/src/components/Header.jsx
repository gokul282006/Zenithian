import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Search,
  Sun,
  Moon,
  RefreshCw,
  Menu,
  X,
  MapPin,
  FileText,
  Presentation,
  Sparkles,
  ShieldAlert,
  LocateFixed,
  Command,
  History,
  Settings,
  Eye,
  Bell,
  GitCompare,
} from 'lucide-react';
import { BrandMark } from './ui/Primitives';
import { useTheme } from '../context/ThemeContext';
import { useUserLocation } from '../context/LocationContext';
import { useDeveloper } from '../context/DeveloperContext';

const DISTRICT_LINKS = [
  { label: 'Chennai', state: 'Tamil Nadu' },
  { label: 'Musiri', state: 'Tamil Nadu' },
  { label: 'Tiruchirappalli', state: 'Tamil Nadu' },
  { label: 'Coimbatore', state: 'Tamil Nadu' },
  { label: 'Madurai', state: 'Tamil Nadu' },
  { label: 'Kanchipuram', state: 'Tamil Nadu' },
];

const CREATE_LINKS = [
  { label: 'Generate Full Report', desc: '5-language grounded briefings', to: '/generate', icon: Sparkles },
  { label: 'Executive Reports', desc: 'Structured policy & civic briefs', to: '/generate?format=Report', icon: FileText },
  { label: 'Location Summaries', desc: 'Quick overview cards', to: '/generate?format=Summary', icon: FileText },
  { label: 'Public Announcements', desc: 'Citizen-ready advisories', to: '/generate?format=Public%20Announcement', icon: FileText },
  { label: 'PPTX & Social Studio', desc: 'Editable decks & posts', to: '/social-presentation', icon: Presentation },
];

const WORKSPACE_LINKS = [
  { label: 'Output Preview', desc: 'Edit, humanize & listen in 5 languages', to: '/output', icon: Eye },
  { label: 'Saved Archive', desc: 'Previously exported reports', to: '/history', icon: History },
  { label: 'Alert Watchlist', desc: 'Monitored cities & updates', to: '/monitoring', icon: Bell },
];

export default function Header({
  onRefresh,
  isRefreshing,
  onOpenCommandPalette,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { userLocation, isTracking } = useUserLocation();
  const { isDeveloper } = useDeveloper();
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  const isCreateActive = location.pathname === '/generate';
  const isWorkspaceActive = ['/output', '/history', '/monitoring', '/settings'].includes(location.pathname);
  const workspaceLinks = isDeveloper
    ? [...WORKSPACE_LINKS, { label: 'Developer Diagnostics', desc: 'Private system health & keys', to: '/settings', icon: Settings }]
    : WORKSPACE_LINKS;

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

  const navLinkClass = ({ isActive }) =>
    `px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors border-b-2 whitespace-nowrap ${
      isActive
        ? 'bg-blue-800/80 border-amber-300 text-white'
        : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
    }`;

  return (
    <header ref={navRef} className="sticky top-0 z-40 shadow-sm">
      {/* Top Clean White Masthead */}
      <div className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 overflow-hidden">
          {/* Left: Brand Emblem + Portal Title */}
          <Link to="/dashboard" className="flex items-center gap-3 min-w-0 shrink group">
            <BrandMark className="w-10 h-10 rounded-xl shadow-md shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-lg tracking-tight text-blue-700 dark:text-cyan-400">
                  ZENITHIAN
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                <span className="xl:hidden">Location Intelligence Portal</span>
                <span className="hidden xl:inline">AI Location Intelligence &amp; Public Content Platform</span>
              </p>
            </div>
          </Link>

          {/* Right: Compact Search + Action Buttons (zero clipping) */}
          <div className="flex items-center gap-2 shrink-0">
            {userLocation?.name && (
              <button
                type="button"
                onClick={() => navigate(`/map?q=${encodeURIComponent(userLocation.name)}`)}
                title={`Live GPS: ${userLocation.displayName || userLocation.name}`}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors max-w-[128px]"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  {isTracking && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <LocateFixed className="w-3 h-3 shrink-0" />
                <span className="truncate">{userLocation.name}</span>
              </button>
            )}

            <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-48 lg:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search city or town..."
                aria-label="Search location"
                className="w-full rounded-lg pl-8 pr-11 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="absolute right-1 px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold transition-colors"
              >
                Go
              </button>
            </form>

            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Quick Command Palette (Ctrl+K)"
                aria-label="Open command palette"
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-mono font-semibold transition-colors shrink-0"
              >
                <Command className="w-3 h-3" />
                <span>K</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isDeveloper && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                title="Refresh Service Status (Developer)"
                aria-label="Refresh Diagnostics"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg bg-blue-600 text-white shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Signature Royal Blue Navigation Bar (Balanced — zero overflow) */}
      <nav
        aria-label="Main Portal Navigation"
        className="hidden lg:block bg-gradient-to-r from-blue-700 via-blue-600 to-blue-700 text-white relative"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center flex-nowrap">
            <NavLink to="/dashboard" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              Home
            </NavLink>

            <NavLink to="/map" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              Live Map
            </NavLink>

            <NavLink to="/intelligence" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              Intelligence Hub
            </NavLink>

            <NavLink to="/compare" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <GitCompare className="w-3.5 h-3.5 opacity-85" />
                <span>Compare</span>
              </span>
            </NavLink>

            <NavLink to="/social-presentation" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <Presentation className="w-3.5 h-3.5 opacity-85" />
                <span>PPTX Studio</span>
              </span>
            </NavLink>

            {/* Locations Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'locations' ? null : 'locations')}
                className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'locations'
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <span>Locations</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'locations' && (
                <div className="absolute left-0 top-full w-[380px] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-4 z-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-400 mb-2.5 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    Quick District &amp; Town Lookup
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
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

            {/* Create & Export Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'create' ? null : 'create')}
                className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'create' || isCreateActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <span>Create</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'create' && (
                <div className="absolute left-0 top-full w-72 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-2.5 z-50 space-y-0.5">
                  {CREATE_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          navigate(item.to);
                        }}
                        className="w-full flex items-start gap-2.5 px-3 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors text-left"
                      >
                        <Icon className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">{item.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Workspace Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'workspace' ? null : 'workspace')}
                className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'workspace' || isWorkspaceActive
                    ? 'bg-blue-800/80 border-amber-300 text-white'
                    : 'border-transparent text-blue-50 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <span>Workspace</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'workspace' && (
                <div className="absolute left-0 top-full w-72 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-2.5 z-50 space-y-0.5">
                  {workspaceLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          navigate(item.to);
                        }}
                        className="w-full flex items-start gap-2.5 px-3 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors text-left"
                      >
                        <Icon className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">{item.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right-Anchored Emergency Button (never clips) */}
          <NavLink
            to="/complaint"
            onClick={() => setOpenMenu(null)}
            className={({ isActive }) =>
              `shrink-0 px-3.5 py-1.5 my-1 rounded-lg text-xs font-bold tracking-wide transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm ${
                isActive
                  ? 'bg-rose-800 text-white ring-2 ring-amber-300'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`
            }
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="xl:hidden">Emergency</span>
            <span className="hidden xl:inline">Emergency Complaint</span>
          </NavLink>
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
              { to: '/assistant', label: 'Ask AI Assistant' },
              { to: '/monitoring', label: 'Alert Watchlist' },
              { to: '/generate', label: 'Generate Report' },
              { to: '/social-presentation', label: 'PPTX Studio' },
              { to: '/output', label: 'Output Preview' },
              { to: '/history', label: 'Saved Archive' },
              { to: '/complaint', label: 'Emergency Desk' },
              ...(isDeveloper ? [{ to: '/settings', label: 'Dev Diagnostics' }] : []),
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

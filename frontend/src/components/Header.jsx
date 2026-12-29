import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  MapPin,
  FileText,
  Presentation,
  Share2,
  Bot,
  Sparkles,
  ShieldAlert,
  LocateFixed,
  Command,
  History,
  Eye,
  Bell,
  GitCompare,
  Compass,
  LogIn,
  UserPlus,
  LogOut,
  LayoutDashboard,
  Download,
} from 'lucide-react';
import { BrandMark } from './ui/Primitives';
import { useTheme } from '../context/ThemeContext';
import { useUserLocation } from '../context/LocationContext';
import { useAuth } from '../context/AuthContext';

const DISTRICT_LINKS = [
  { label: 'Chennai', state: 'Tamil Nadu' },
  { label: 'Musiri', state: 'Tamil Nadu' },
  { label: 'Tiruchirappalli', state: 'Tamil Nadu' },
  { label: 'Coimbatore', state: 'Tamil Nadu' },
  { label: 'Madurai', state: 'Tamil Nadu' },
  { label: 'Kanchipuram', state: 'Tamil Nadu' },
];

const WORKSPACE_LINKS = [
  { label: 'Location Intelligence', desc: 'GIS layers, problem detection & timeline', to: '/intelligence', icon: Compass },
  { label: 'Location Comparison', desc: 'Compare cities & districts side by side', to: '/compare', icon: GitCompare },
  { label: 'Output Preview', desc: 'Edit, humanize & listen in 5 languages', to: '/output', icon: Eye },
  { label: 'Saved Archive', desc: 'Previously exported reports', to: '/history', icon: History },
  { label: 'Alert Watchlist', desc: 'Monitored cities & updates', to: '/monitoring', icon: Bell },
];

export default function Header({
  onOpenCommandPalette,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { userLocation, isTracking } = useUserLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  const isWorkspaceActive = ['/intelligence', '/compare', '/output', '/history', '/monitoring'].includes(location.pathname);
  const workspaceLinks = WORKSPACE_LINKS;

  const handleLogout = async () => {
    setOpenMenu(null);
    setMobileMenuOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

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
    `px-2.5 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap ${
      isActive
        ? 'border-[#0078d7] text-[#0078d7] dark:text-cyan-400 dark:border-cyan-400'
        : 'border-transparent text-[#606060] dark:text-slate-300 hover:text-black dark:hover:text-white hover:border-[#0078d7]/60'
    }`;

  return (
    <header ref={navRef} className="sticky top-0 z-40 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
      {/* Row 1: Clean White Utility Masthead (website.com inspired) */}
      <div className="bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          {/* Left: Crisp Wordmark */}
          <Link to="/" className="flex items-center gap-3 min-w-0 shrink group">
            <BrandMark className="w-9 h-9 rounded-none shadow-sm shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-display font-extrabold text-lg tracking-tight text-black dark:text-white">
                  TERRACIVIQ AI
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff4419] shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[11px] font-semibold text-[#606060] dark:text-slate-400 truncate">
                <span className="xl:hidden">Location Intelligence Portal</span>
                <span className="hidden xl:inline">AI Location Intelligence &amp; Public Content Platform</span>
              </p>
            </div>
          </Link>

          {/* Right: Live GPS, Search & Utility Actions (workspace controls unlock after sign-in) */}
          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated && userLocation?.name && (
              <button
                type="button"
                onClick={() => navigate(`/map?q=${encodeURIComponent(userLocation.name)}`)}
                title={`Live GPS: ${userLocation.displayName || userLocation.name}`}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors max-w-[132px]"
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

            {isAuthenticated && (
              <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-48 lg:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city or town..."
                  aria-label="Search location"
                  className="w-full pl-8 pr-11 py-1.5 text-xs bg-[#f7f7f7] dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-black dark:text-white placeholder-[#606060] focus:outline-none focus:border-[#0078d7]"
                />
                <button
                  type="submit"
                  className="absolute right-1 px-2 py-1 bg-[#0078d7] hover:bg-[#0066b8] text-white text-[10px] font-bold uppercase tracking-wider transition-colors"
                >
                  Go
                </button>
              </form>
            )}

            {isAuthenticated && onOpenCommandPalette && (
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

            <Link
              to="/download"
              title="Download Windows, macOS, Android & iOS Mobile App"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider border border-slate-200 dark:border-slate-700 text-[#0078d7] dark:text-cyan-400 hover:bg-[#eaf1f1] dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Get App</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isAuthenticated ? (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === 'account' ? null : 'account')}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors max-w-[160px]"
                >
                  <span className="w-5 h-5 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {(user?.name || user?.email || 'U').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="truncate">{user?.name?.split(' ')[0] || 'Account'}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>
                {openMenu === 'account' && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{user?.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setOpenMenu(null); navigate('/dashboard'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-cyan-500" />
                      <span>My Dashboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setOpenMenu(null); navigate('/history'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left"
                    >
                      <History className="w-3.5 h-3.5 text-blue-500" />
                      <span>Saved Archive</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left mt-0.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#606060] dark:text-slate-200 hover:text-black dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login</span>
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#ff4419] hover:bg-[#e03812] text-white text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register</span>
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 bg-[#0078d7] text-white shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Crisp White Horizontal Uppercase Navigation — Visible ONLY after Login / Sign Up */}
      {isAuthenticated && (
        <nav
          aria-label="Main Portal Navigation"
          className="hidden lg:block bg-white dark:bg-slate-950 relative"
        >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center flex-nowrap">
            <NavLink to="/" end onClick={() => setOpenMenu(null)} className={navLinkClass}>
              Home
            </NavLink>

            <NavLink to="/dashboard" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              Dashboard
            </NavLink>

            <NavLink
              to="/zen-ai"
              onClick={() => setOpenMenu(null)}
              className={({ isActive }) =>
                `px-2.5 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-[#0078d7] text-[#0078d7] dark:text-cyan-400 dark:border-cyan-400'
                    : 'border-transparent text-black dark:text-cyan-300 hover:text-[#0078d7] dark:hover:text-white hover:border-[#0078d7]/60'
                }`
              }
            >
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#ff4419]" />
                <span>Terra AI</span>
              </span>
            </NavLink>

            <NavLink to="/map" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 opacity-80" />
                <span className="2xl:hidden">Explorer</span>
                <span className="hidden 2xl:inline">Location Explorer</span>
              </span>
            </NavLink>

            <NavLink to="/assistant" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <Bot className="w-3.5 h-3.5 opacity-80" />
                <span className="2xl:hidden">AI Assistant</span>
                <span className="hidden 2xl:inline">AI Research Assistant</span>
              </span>
            </NavLink>

            <NavLink to="/generate" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 opacity-80" />
                <span className="2xl:hidden">Reports</span>
                <span className="hidden 2xl:inline">Report Generator</span>
              </span>
            </NavLink>

            <NavLink to="/presentation-studio" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <Presentation className="w-3.5 h-3.5 opacity-80" />
                <span className="2xl:hidden">Presentations</span>
                <span className="hidden 2xl:inline">Presentation Studio</span>
              </span>
            </NavLink>

            <NavLink to="/social-studio" onClick={() => setOpenMenu(null)} className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <Share2 className="w-3.5 h-3.5 opacity-80" />
                <span className="2xl:hidden">Social</span>
                <span className="hidden 2xl:inline">Social Media Studio</span>
              </span>
            </NavLink>

            {/* Locations Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'locations' ? null : 'locations')}
                className={`px-2.5 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'locations'
                    ? 'border-[#0078d7] text-[#0078d7] dark:text-cyan-400 dark:border-cyan-400'
                    : 'border-transparent text-[#606060] dark:text-slate-300 hover:text-black dark:hover:text-white'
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

            {/* More / Workspace Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'workspace' ? null : 'workspace')}
                className={`px-2.5 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1 border-b-2 whitespace-nowrap ${
                  openMenu === 'workspace' || isWorkspaceActive
                    ? 'border-[#0078d7] text-[#0078d7] dark:text-cyan-400 dark:border-cyan-400'
                    : 'border-transparent text-[#606060] dark:text-slate-300 hover:text-black dark:hover:text-white'
                }`}
              >
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'workspace' && (
                <div className="absolute right-0 top-full w-72 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl rounded-b-xl p-2.5 z-50 space-y-0.5">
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
              `shrink-0 px-3.5 py-1.5 my-1 text-[11px] font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                isActive
                  ? 'bg-rose-800 text-white ring-2 ring-[#ff4419]'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`
            }
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="2xl:hidden">Emergency</span>
            <span className="hidden 2xl:inline">Emergency Complaint</span>
          </NavLink>
        </div>
        </nav>
      )}

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white dark:bg-slate-950 text-black dark:text-white px-4 py-3 space-y-2 border-t border-slate-200 dark:border-slate-800">
          {isAuthenticated && (
            <>
              <form onSubmit={handleSearch} className="flex gap-2 pb-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city or town..."
                  className="flex-1 px-3 py-1.5 text-xs text-black dark:text-white bg-[#f7f7f7] dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-[#0078d7]"
                />
                <button type="submit" className="px-3 py-1.5 bg-[#0078d7] text-white text-xs font-bold uppercase tracking-wider">
                  Locate
                </button>
              </form>
              <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
                {[
                  { to: '/', label: 'Home' },
                  { to: '/dashboard', label: 'Dashboard' },
                  { to: '/zen-ai', label: 'Terra AI' },
                  { to: '/map', label: 'Location Explorer' },
                  { to: '/assistant', label: 'AI Research Assistant' },
                  { to: '/generate', label: 'Report Generator' },
                  { to: '/presentation-studio', label: 'Presentation Studio' },
                  { to: '/social-studio', label: 'Social Media Studio' },
                  { to: '/intelligence', label: 'Intelligence Hub' },
                  { to: '/compare', label: 'Compare Places' },
                  { to: '/output', label: 'Output Preview' },
                  { to: '/history', label: 'Saved Archive' },
                  { to: '/complaint', label: 'Emergency Desk' },
                ].map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `px-3 py-2 border flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-[#0078d7] border-[#0078d7] text-white'
                          : 'bg-[#f7f7f7] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-[#606060] dark:text-slate-200 hover:border-[#0078d7]'
                      }`
                    }
                  >
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </>
          )}
          <div className="pb-2">
            <Link
              to="/download"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#0078d7] text-[#0078d7] dark:text-cyan-400 text-xs font-bold uppercase tracking-wider"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install / Download Mobile &amp; Desktop App</span>
            </Link>
          </div>
          <div className={`${isAuthenticated ? 'pt-2 border-t border-slate-200 dark:border-slate-800' : ''} flex gap-2`}>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wider"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out ({user?.name?.split(' ')[0] || 'User'})</span>
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 text-black dark:text-white text-xs font-bold uppercase tracking-wider"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login</span>
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#ff4419] hover:bg-[#e03812] text-white text-xs font-bold uppercase tracking-wider"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register</span>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  MapPin,
  Sparkles,
  FileText,
  Presentation,
  Share2,
  ShieldAlert,
  Bell,
  Bot,
  GitCompare,
  History,
  Settings,
  Sun,
  Moon,
  LocateFixed,
  ArrowRight,
  Home,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useUserLocation } from '../context/LocationContext';
import { useDeveloper } from '../context/DeveloperContext';

const POPULAR_PLACES = ['Musiri', 'Chennai', 'Madurai', 'Coimbatore', 'Tiruchirappalli', 'Kanchipuram', 'Gummidipoondi'];

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { requestLocationAccess } = useUserLocation();
  const { isDeveloper } = useDeveloper();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  const baseActions = useMemo(
    () => [
      { id: 'home', label: 'Home Portal Gateway', group: 'Navigate', icon: Home, run: () => navigate('/dashboard') },
      { id: 'zen-ai', label: 'Zen AI — Conversational Assistant', group: 'Normal User', icon: Sparkles, run: () => navigate('/zen-ai') },
      { id: 'map', label: 'Location Explorer (3D Map & GIS)', group: 'Normal User', icon: MapPin, run: () => navigate('/map') },
      { id: 'assistant', label: 'AI Research Assistant (RAG Q&A)', group: 'Normal User', icon: Bot, run: () => navigate('/assistant') },
      { id: 'generate', label: 'Report Generator (5 Languages)', group: 'Normal User', icon: FileText, run: () => navigate('/generate') },
      { id: 'pptx', label: 'Presentation Studio (.pptx)', group: 'Normal User', icon: Presentation, run: () => navigate('/presentation-studio') },
      { id: 'social', label: 'Social Media Studio', group: 'Normal User', icon: Share2, run: () => navigate('/social-studio') },
      { id: 'intel', label: 'Intelligence Hub & Problem Detection', group: 'Navigate', icon: Sparkles, run: () => navigate('/intelligence') },
      { id: 'compare', label: 'Compare Locations Side by Side', group: 'Navigate', icon: GitCompare, run: () => navigate('/compare') },
      { id: 'monitor', label: 'Monitoring & Alert Watchlist', group: 'Navigate', icon: Bell, run: () => navigate('/monitoring') },
      { id: 'complaint', label: 'Emergency Complaint & Escalation Desk', group: 'Urgent', icon: ShieldAlert, run: () => navigate('/complaint') },
      { id: 'history', label: 'Saved Output Archive', group: 'Workspace', icon: History, run: () => navigate('/history') },
      ...(isDeveloper
        ? [
            { id: 'dev-profile', label: 'Developer Console · Developer Profile', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=profile') },
            { id: 'dev-users', label: 'Developer Console · User Management', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=users') },
            { id: 'dev-apis', label: 'Developer Console · API Management', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=apis') },
            { id: 'dev-ai', label: 'Developer Console · AI Configuration', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=ai') },
            { id: 'dev-ds', label: 'Developer Console · Data Source Management', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=datasources') },
            { id: 'dev-mon', label: 'Developer Console · Monitoring & Logs', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=monitoring') },
            { id: 'dev-sec', label: 'Developer Console · Security & Permissions', group: 'Developer', icon: Settings, run: () => navigate('/settings?tab=security') },
          ]
        : []),
      { id: 'gps', label: 'Detect My Live GPS Location', group: 'Quick Actions', icon: LocateFixed, run: () => requestLocationAccess() },
      {
        id: 'theme',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        group: 'Quick Actions',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
      ...POPULAR_PLACES.map((place) => ({
        id: `place-${place.toLowerCase()}`,
        label: `Inspect ${place} on 3D Map`,
        group: 'Locations',
        icon: MapPin,
        run: () => navigate(`/map?q=${encodeURIComponent(place)}`),
      })),
    ],
    [navigate, theme, toggleTheme, requestLocationAccess, isDeveloper]
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return baseActions;
    const filtered = baseActions.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    );
    const customSearch = [
      {
        id: 'search-map',
        label: `Search "${query.trim()}" on Live 3D Map`,
        group: 'Search Anywhere',
        icon: MapPin,
        run: () => navigate(`/map?q=${encodeURIComponent(query.trim())}`),
      },
      {
        id: 'search-intel',
        label: `Analyze "${query.trim()}" in Intelligence Hub`,
        group: 'Search Anywhere',
        icon: Sparkles,
        run: () => navigate(`/intelligence?q=${encodeURIComponent(query.trim())}`),
      },
    ];
    return [...customSearch, ...filtered];
  }, [query, baseActions, navigate]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIdx]) {
        e.preventDefault();
        items[activeIdx].run();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Quick command palette"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-cyan-500 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type any town, feature, or command..."
                aria-label="Search commands or locations"
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                ESC
              </kbd>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 custom-scrollbar space-y-0.5">
              {items.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No matching commands found.</p>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        item.run();
                        onClose?.();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-colors ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-cyan-500'}`} />
                        <span className="font-semibold truncate">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono uppercase tracking-wider ${
                            active ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {item.group}
                        </span>
                        {active && <ArrowRight className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>↑↓ Navigate · Enter Select · Esc Close</span>
              <span>Zenithian Quick Command</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

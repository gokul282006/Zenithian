import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  MapPin,
  FileText,
  Presentation,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { BrandMark, Button, SurfaceCard } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useDeveloper } from '../context/DeveloperContext';
import { useToast } from '../context/ToastContext';

const PERKS = [
  { icon: Sparkles, title: 'Terra AI Assistant', desc: 'Chat, research, and synthesize answers from live sources.' },
  { icon: MapPin, title: 'Location Explorer', desc: '3D maps, weather, civic stats, and local news feeds.' },
  { icon: FileText, title: 'Report Generator', desc: 'Grounded briefs and multi-language PDF / DOCX exports.' },
  { icon: Presentation, title: 'Presentation Studio', desc: 'Editable PowerPoint (.pptx) decks built from real records.' },
];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated } = useAuth();
  const { acceptDeveloperSession } = useDeveloper();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fromLoc = location.state?.from;
  const fromPath = fromLoc?.pathname;
  const nextPath =
    fromPath && !['/login', '/register'].includes(fromPath)
      ? `${fromPath}${fromLoc?.search || ''}`
      : '/dashboard';
  const redirectedFromProtected = Boolean(fromPath && !['/login', '/register'].includes(fromPath));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    const res = await login(email, password);
    setLoading(false);

    if (res.success) {
      if (res.user?.role === 'developer' && res.user?.approved && res.token) {
        acceptDeveloperSession(res.token, res.user);
        toast({
          title: 'Developer Portal Unlocked',
          description: `Authorized as ${res.user.email}`,
          variant: 'success',
        });
        navigate('/developer/dashboard', { replace: true });
        return;
      }
      toast({
        title: `Welcome back, ${res.user.name || 'User'}`,
        description: 'Signed in to your TerraCiviq AI workspace.',
        variant: 'success',
      });
      navigate(nextPath, { replace: true });
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-10 sm:py-14 bg-grid-pattern">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl shadow-slate-900/10 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {/* Left Feature Panel */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-8 bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-600 text-white">
          <div className="space-y-6">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <BrandMark className="w-9 h-9" />
              <span className="font-display font-extrabold text-lg tracking-tight">TERRACIVIQ AI</span>
            </Link>
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold leading-tight">
                Sign in to your public intelligence workspace
              </h2>
              <p className="text-xs text-blue-100 leading-relaxed">
                Access your dashboard, explore locations, talk to Terra AI, and generate reports or presentations anytime.
              </p>
            </div>
            <div className="space-y-3 pt-2">
              {PERKS.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-cyan-200" />
                  </div>
                  <div>
                    <p className="text-xs font-bold">{title}</p>
                    <p className="text-[11px] text-blue-100/90">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-blue-100/80 pt-6 border-t border-white/15">
            Strict zero-hallucination grounding · Public User Portal
          </p>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div className="space-y-1.5">
              <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                User Account
              </p>
              <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Welcome back
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter your credentials to open your TerraCiviq AI dashboard.
              </p>
            </div>

            {redirectedFromProtected && !isAuthenticated && (
              <SurfaceCard className="p-3.5 bg-blue-500/10 border-blue-500/25 flex items-center gap-2.5 text-xs text-blue-800 dark:text-blue-200">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#0078d7] dark:text-cyan-400" />
                <span>Please complete Sign In first to move to your dashboard.</span>
              </SurfaceCard>
            )}

            {isAuthenticated && (
              <SurfaceCard className="p-3.5 bg-emerald-500/10 border-emerald-500/25 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>You are already signed in.</span>
                </div>
                <Link to="/dashboard" className="text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap">
                  Go to Dashboard
                </Link>
              </SurfaceCard>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" size="lg" loading={loading} className="w-full">
                <span>Sign In</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </Button>
            </form>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                New to TerraCiviq AI?{' '}
                <Link to="/register" className="font-bold text-blue-600 dark:text-cyan-400 hover:underline">
                  Create a free account
                </Link>
              </p>
              <Link to="/" className="inline-block text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                ← Back to Home
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Shield,
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldAlert,
  Terminal,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useDeveloper } from '../context/DeveloperContext';
import { useToast } from '../context/ToastContext';

export default function DeveloperLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { isDeveloper, checkingAuth, authConfigured, accessDenied, signInDeveloper } = useDeveloper();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const showDeniedBanner = Boolean(accessDenied || location.state?.denied);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-xs font-mono uppercase tracking-wider">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
          <span>Verifying developer authorization...</span>
        </div>
      </div>
    );
  }

  if (isDeveloper) {
    return <Navigate to="/developer/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your approved developer email and password.');
      return;
    }

    setLoading(true);
    const res = await signInDeveloper(email, password);
    setLoading(false);

    if (res.success) {
      setPassword('');
      toast({
        title: 'Developer Portal Unlocked',
        description: `Authorized as ${res.user.email}`,
        variant: 'success',
      });
      navigate('/developer/dashboard', { replace: true });
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 relative flex flex-col justify-between overflow-hidden">
      {/* Subtle Engineering Grid & Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(34,211,238,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.06) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full bg-cyan-500/10 blur-3xl"
      />

      {/* Minimal Isolated Portal Topbar */}
      <header className="relative z-10 px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <p className="font-mono text-xs font-bold tracking-wider text-white uppercase">
              TerraCiviq AI · Developer Portal
            </p>
            <p className="font-mono text-[10px] text-slate-400">
              Restricted Engineering Access · /developer/login
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono text-[10px] font-semibold">
          <Shield className="w-3 h-3" />
          <span>RBAC Protected</span>
        </span>
      </header>

      {/* Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 backdrop-blur-xl shadow-2xl shadow-black/50 p-7 sm:p-8 space-y-6"
        >
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-xl font-extrabold text-white tracking-tight">
                Developer Sign In
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Authorized developer accounts only. Standard user accounts cannot access this portal.
              </p>
            </div>
          </div>

          {showDeniedBanner && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Access denied by backend authorization. Only approved developer accounts can enter{' '}
                <code className="font-mono">/developer/dashboard</code>.
              </span>
            </div>
          )}

          {!authConfigured ? (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-1"
            >
              <p className="font-semibold">Developer Auth Not Configured</p>
              <p className="text-amber-300/90 leading-relaxed">
                Set <code className="font-mono">DEV_EMAIL</code> (or <code className="font-mono">DEV_EMAILS</code>) and{' '}
                <code className="font-mono">DEV_PASSWORD</code> on the backend server to enable portal sign-in.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="dev-email" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Approved Developer Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="dev-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dev@company.com"
                    className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 transition-all"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="dev-password" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="dev-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter developer password"
                    className="w-full rounded-xl pl-10 pr-10 py-2.5 text-sm bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 p-1 text-slate-500 hover:text-slate-200 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 transition-all disabled:opacity-60"
              >
                {loading ? (
                  <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>{loading ? 'Verifying Credentials...' : 'Authenticate & Enter Portal'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-800 space-y-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Timing-safe SHA-256 verification · 12h signed HMAC token</span>
            </div>
            <p className="font-mono text-[10px] text-slate-500">
              All sign-in attempts, IP addresses, and denied access events are logged for security audit.
            </p>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 px-6 py-4 border-t border-slate-800/80 text-center text-[11px] font-mono text-slate-500">
        TerraCiviq AI Developer Portal · Backend Role-Based Authorization Required · No Public Registration
      </footer>
    </div>
  );
}

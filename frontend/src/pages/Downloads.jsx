import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Smartphone,
  Monitor,
  Apple,
  CheckCircle2,
  ExternalLink,
  Share,
  PlusSquare,
  Globe,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { SurfaceCard } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';

const REPO_API = 'https://api.github.com/repos/gokul282006/Zenithian/releases/latest';
const RELEASES_PAGE = 'https://github.com/gokul282006/Zenithian/releases';

function detectUserOs() {
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/windows/.test(ua)) return 'windows';
  return 'web';
}

export default function Downloads() {
  const { isAuthenticated } = useAuth();
  const [detectedOs] = useState(detectUserOs);
  const [canInstallPwa, setCanInstallPwa] = useState(Boolean(window.__pwaInstallPrompt));
  const [pwaInstalled, setPwaInstalled] = useState(
    () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true
  );
  const [releaseInfo, setReleaseInfo] = useState(null);
  const [loadingRelease, setLoadingRelease] = useState(true);

  useEffect(() => {
    const onReady = () => setCanInstallPwa(true);
    const onInstalled = () => {
      setCanInstallPwa(false);
      setPwaInstalled(true);
    };
    window.addEventListener('terraciviq-install-ready', onReady);
    window.addEventListener('terraciviq-app-installed', onInstalled);
    return () => {
      window.removeEventListener('terraciviq-install-ready', onReady);
      window.removeEventListener('terraciviq-app-installed', onInstalled);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch(REPO_API, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (mounted && data && Array.isArray(data.assets)) {
          setReleaseInfo(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingRelease(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleInstallPwa = async () => {
    const promptEvent = window.__pwaInstallPrompt;
    if (!promptEvent) return;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') {
      window.__pwaInstallPrompt = null;
      setCanInstallPwa(false);
      setPwaInstalled(true);
    }
  };

  const findAsset = (matcher) => {
    if (!releaseInfo?.assets) return null;
    return releaseInfo.assets.find((a) => matcher.test(a.name || '')) || null;
  };

  const winSetupAsset = findAsset(/Windows-Setup.*\.exe$/i);
  const winPortableAsset = findAsset(/Windows-Portable.*\.exe$/i) || findAsset(/\.exe$/i);
  const macDmgAsset = findAsset(/macOS.*\.dmg$/i) || findAsset(/\.dmg$/i);
  const macZipAsset = findAsset(/macOS.*\.zip$/i);
  const androidApkAsset = findAsset(/\.apk$/i);
  const iosProjectAsset = findAsset(/iOS.*\.zip$/i);

  return (
    <div className="bg-white dark:bg-slate-950 min-h-[calc(100vh-140px)]">
      {/* Hero Banner */}
      <section className="bg-[#eaf1f1] dark:bg-slate-900 border-b border-teal-900/10 dark:border-slate-800 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <span className="inline-block px-3 py-1 bg-white dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-[#0078d7] dark:text-cyan-400">
              Desktop &amp; Mobile Apps · Multi-Platform
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-black dark:text-white leading-tight">
              Get TerraCiviq AI on{' '}
              <span className="text-[#0078d7] dark:text-cyan-400">Windows, macOS, Android &amp; iOS</span>
            </h1>
            <p className="text-sm sm:text-base text-[#404040] dark:text-slate-300 leading-relaxed">
              Install TerraCiviq AI directly on your mobile phone for instant home-screen access or download native desktop and Android installer packages.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 max-w-sm w-full space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-[#606060] dark:text-slate-400">
                Quick Mobile &amp; App Install
              </span>
              <span className="px-2 py-0.5 bg-[#eaf1f1] dark:bg-slate-800 text-[#0078d7] dark:text-cyan-400 font-mono text-[10px] font-bold uppercase">
                {detectedOs}
              </span>
            </div>

            {pwaInstalled ? (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>TerraCiviq AI is already installed as an app on this device.</span>
              </div>
            ) : canInstallPwa ? (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="w-full py-3 px-4 bg-[#ff4419] hover:bg-[#e03812] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Install TerraCiviq AI App Now</span>
              </button>
            ) : (
              <p className="text-xs text-[#606060] dark:text-slate-400 leading-relaxed">
                On Chrome/Edge (Android, Windows, macOS), click your browser’s <strong>Install App</strong> icon in the address bar — or download an installer package below.
              </p>
            )}

            <div className="pt-1 flex items-center justify-between text-[11px] text-[#606060] dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                {releaseInfo?.tag_name ? `Latest Release ${releaseInfo.tag_name}` : loadingRelease ? 'Checking builds...' : 'Multi-OS Builds'}
              </span>
              <a
                href={RELEASES_PAGE}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0078d7] dark:text-cyan-400 font-semibold hover:underline inline-flex items-center gap-1"
              >
                <span>All Releases</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Platform Download Grid */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 border border-slate-200 dark:border-slate-800 divide-y md:divide-y-0 md:grid-rows-2">
            {/* 1. Android */}
            <div className={`p-7 sm:p-8 border-b md:border-r border-slate-200 dark:border-slate-800 space-y-5 ${detectedOs === 'android' ? 'bg-[#f7fbfb] dark:bg-slate-900/60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-black dark:text-white">Android Mobile</h2>
                    <p className="text-xs text-[#606060] dark:text-slate-400">APK Package &amp; Chrome Instant Install</p>
                  </div>
                </div>
                {detectedOs === 'android' && (
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">Your Device</span>
                )}
              </div>

              <p className="text-sm text-[#606060] dark:text-slate-300 leading-relaxed">
                Use TerraCiviq AI full-screen on Android phones &amp; tablets with GPS support for Location Explorer and Emergency Dispatch.
              </p>

              <div className="flex flex-wrap gap-2.5">
                {canInstallPwa && (
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="px-4 py-2.5 bg-[#ff4419] hover:bg-[#e03812] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Install App on Phone</span>
                  </button>
                )}
                {androidApkAsset ? (
                  <a
                    href={androidApkAsset.browser_download_url}
                    className="px-4 py-2.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .APK ({(androidApkAsset.size / (1024 * 1024)).toFixed(1)} MB)</span>
                  </a>
                ) : (
                  <a
                    href={RELEASES_PAGE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Get Android APK (Releases)</span>
                  </a>
                )}
              </div>

              <p className="text-xs text-[#606060] dark:text-slate-400">
                Quick tip: Open <span className="font-mono">terraciviq.vercel.app</span> in Android Chrome → tap <strong>⋮ Menu → Install app</strong> for zero-APK instant setup.
              </p>
            </div>

            {/* 2. iOS (iPhone & iPad) */}
            <div className={`p-7 sm:p-8 border-b border-slate-200 dark:border-slate-800 space-y-5 ${detectedOs === 'ios' ? 'bg-[#f7fbfb] dark:bg-slate-900/60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center shrink-0">
                    <Apple className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-black dark:text-white">iPhone &amp; iPad (iOS)</h2>
                    <p className="text-xs text-[#606060] dark:text-slate-400">Safari Home Screen App &amp; Capacitor Xcode Project</p>
                  </div>
                </div>
                {detectedOs === 'ios' && (
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold uppercase">Your Device</span>
                )}
              </div>

              <p className="text-sm text-[#606060] dark:text-slate-300 leading-relaxed">
                Install TerraCiviq AI as a full-screen standalone iOS app directly from Safari without needing the App Store:
              </p>

              <ol className="text-xs text-[#404040] dark:text-slate-300 space-y-2 bg-[#f7f7f7] dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800">
                <li className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />
                  <span>1. Open <strong>terraciviq.vercel.app</strong> in Safari on iPhone or iPad.</span>
                </li>
                <li className="flex items-center gap-2">
                  <Share className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />
                  <span>2. Tap the <strong>Share</strong> icon at the bottom of Safari.</span>
                </li>
                <li className="flex items-center gap-2">
                  <PlusSquare className="w-3.5 h-3.5 text-[#ff4419] shrink-0" />
                  <span>3. Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</span>
                </li>
              </ol>

              {iosProjectAsset && (
                <a
                  href={iosProjectAsset.browser_download_url}
                  className="px-4 py-2.5 border border-slate-300 dark:border-slate-700 text-xs font-bold uppercase tracking-wider text-black dark:text-white hover:border-[#0078d7] inline-flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download iOS Xcode Project (.zip)</span>
                </a>
              )}
            </div>

            {/* 3. Windows Desktop */}
            <div className={`p-7 sm:p-8 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-5 ${detectedOs === 'windows' ? 'bg-[#f7fbfb] dark:bg-slate-900/60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-[#0078d7] text-white flex items-center justify-center shrink-0">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-black dark:text-white">Windows Desktop</h2>
                    <p className="text-xs text-[#606060] dark:text-slate-400">Windows 10 / 11 Installer &amp; Portable .exe</p>
                  </div>
                </div>
                {detectedOs === 'windows' && (
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold uppercase">Your Device</span>
                )}
              </div>

              <p className="text-sm text-[#606060] dark:text-slate-300 leading-relaxed">
                Dedicated Windows desktop application with native window controls, geolocation support, and one-click launch from your Desktop or Start Menu.
              </p>

              <div className="flex flex-wrap gap-2.5">
                {winSetupAsset ? (
                  <a
                    href={winSetupAsset.browser_download_url}
                    className="px-4 py-2.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Windows Setup (.exe)</span>
                  </a>
                ) : null}
                {winPortableAsset ? (
                  <a
                    href={winPortableAsset.browser_download_url}
                    className="px-4 py-2.5 border border-[#0078d7] text-[#0078d7] dark:text-cyan-400 hover:bg-[#0078d7] hover:text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Portable .exe</span>
                  </a>
                ) : (
                  <a
                    href={RELEASES_PAGE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Download Windows .exe (Releases)</span>
                  </a>
                )}
              </div>
            </div>

            {/* 4. macOS */}
            <div className={`p-7 sm:p-8 space-y-5 ${detectedOs === 'macos' ? 'bg-[#f7fbfb] dark:bg-slate-900/60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-[#404040] text-white flex items-center justify-center shrink-0">
                    <Apple className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-black dark:text-white">macOS (Apple Silicon &amp; Intel)</h2>
                    <p className="text-xs text-[#606060] dark:text-slate-400">Universal .dmg &amp; .zip Desktop App</p>
                  </div>
                </div>
                {detectedOs === 'macos' && (
                  <span className="px-2 py-0.5 bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">Your Device</span>
                )}
              </div>

              <p className="text-sm text-[#606060] dark:text-slate-300 leading-relaxed">
                Universal macOS desktop app built for both Apple Silicon (M1–M4) and Intel Macs, plus Safari Dock web app support.
              </p>

              <div className="flex flex-wrap gap-2.5">
                {macDmgAsset ? (
                  <a
                    href={macDmgAsset.browser_download_url}
                    className="px-4 py-2.5 bg-black dark:bg-white dark:text-black text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download macOS .dmg</span>
                  </a>
                ) : null}
                {macZipAsset ? (
                  <a
                    href={macZipAsset.browser_download_url}
                    className="px-4 py-2.5 border border-slate-300 dark:border-slate-700 text-black dark:text-white hover:border-[#0078d7] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>macOS .zip</span>
                  </a>
                ) : (
                  <a
                    href={RELEASES_PAGE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 bg-black dark:bg-white dark:text-black text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Download macOS .dmg (Releases)</span>
                  </a>
                )}
              </div>

              <p className="text-xs text-[#606060] dark:text-slate-400">
                Safari Dock option: Open <span className="font-mono">terraciviq.vercel.app</span> in Safari → <strong>File → Add to Dock</strong>.
              </p>
            </div>
          </div>

          <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#f7f7f7] dark:bg-slate-900">
            <div className="space-y-1">
              <p className="text-sm font-bold text-black dark:text-white inline-flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-[#0078d7]" />
                <span>Every app syncs directly with your TerraCiviq AI account</span>
              </p>
              <p className="text-xs text-[#606060] dark:text-slate-400">
                Sign in with the same email &amp; password across Mobile, Windows, macOS, and Web.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  className="px-5 py-2.5 bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-bold uppercase tracking-wider"
                >
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="px-5 py-2.5 bg-[#ff4419] hover:bg-[#e03812] text-white text-xs font-bold uppercase tracking-wider"
                  >
                    Sign Up Free
                  </Link>
                  <Link
                    to="/login"
                    className="px-5 py-2.5 border border-slate-300 dark:border-slate-700 text-black dark:text-white text-xs font-bold uppercase tracking-wider"
                  >
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </SurfaceCard>
        </div>
      </section>
    </div>
  );
}

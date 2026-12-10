import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Zap,
  History as HistoryIcon,
  Settings,
  Menu,
  X,
  FileVideo,
  FileImage,
  FileAudio,
  AlertTriangle,
  ShieldCheck,
  Activity,
  LogOut,
  ChevronRight,
  Search,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { subscribeScans, ScanRecord } from './lib/storage';
import DetectionEngine from './components/DetectionEngine';
import HistoryView from './components/HistoryView';
import type { AnalysisType } from './types/reports';
import { AuthProvider, useAuth } from './context/AuthContext';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import {
  CircuitBackground,
  HudPanel,
  NavyRadarHud,
  HudCursorReticle,
  PanelEntrance,
} from './components/VisualEffects';

type View = 'dashboard' | 'detect' | 'history' | 'settings';

const LOGO_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-10_at_12.11.31_AM_9ac23b12.jpeg';

function AppContent() {
  const {
    user,
    loading,
    preferences,
    updatePreferences,
    logout,
    resendVerificationEmail,
    refreshUser,
  } = useAuth();
  const [unauthView, setUnauthView] = useState<'login' | 'landing'>('landing');
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [scannerTab, setScannerTab] = useState<AnalysisType>('image');
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [history, setHistory] = useState<ScanRecord[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    return subscribeScans(user.uid, (items) => setHistory(items));
  }, [user]);

  const updatePref = (key: 'circuitMotion' | 'cursorReticle', value: boolean) => {
    void updatePreferences({ [key]: value }).catch((err) => {
      console.error('Failed to persist preference:', err);
    });
  };

  const stats = {
    total: history.length,
    flagged: history.filter(
      (h) => h.verdict === 'MANIPULATED' || h.verdict === 'SUSPICIOUS'
    ).length,
    authentic: history.filter((h) => h.verdict === 'SECURE').length,
    avgIntegrity:
      history.length > 0
        ? (
            history.reduce((acc, h) => acc + (Number(h.score) || 0), 0) / history.length
          ).toFixed(1)
        : '—',
  };

  const viewTitles: Record<View, string> = {
    dashboard: 'Command Center',
    detect: 'Media Scanner',
    history: 'Scan Archive',
    settings: 'Preferences',
  };

  if (loading) {
    return (
      <div className="h-screen bg-[#FAF8F2] flex items-center justify-center relative overflow-hidden">
        <CircuitBackground animated={preferences.circuitMotion} />
        <div className="relative z-10 flex flex-col items-center gap-6">
          <NavyRadarHud size={180} scanning>
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#16468A] bg-white shadow-[0_0_24px_rgba(22,70,138,0.3)]">
              <img
                src={LOGO_SRC}
                alt="Vastav AI"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.03]"
              />
            </div>
          </NavyRadarHud>
          <p className="text-sm font-heading uppercase tracking-[0.16em] text-[#123A73]">
            Loading Vastav AI
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return unauthView === 'login' ? (
      <LoginPage onBackToLanding={() => setUnauthView('landing')} />
    ) : (
      <LandingPage onOpenLogin={() => setUnauthView('login')} />
    );
  }

  return (
    <div className="flex h-screen bg-[#FAF8F2] text-[#0A1628] font-sans selection:bg-[#16468A]/20 selection:text-[#0A1628] overflow-hidden">
      <CircuitBackground animated={preferences.circuitMotion} />
      <HudCursorReticle enabled={preferences.cursorReticle} />

      {/* Left Ivory & Navy Liquid-Glass Navigation Sidebar */}
      <aside
        className={`relative z-20 liquid-chrome border-r border-[#16468A]/20 transition-all duration-300 flex flex-col shrink-0 ${
          isSidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        {/* Sidebar Brand Lockup */}
        <div className="h-16 px-4 border-b border-[#16468A]/15 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden border border-[#16468A]/60 bg-white shadow-[0_0_14px_rgba(22,70,138,0.2)] shrink-0">
            <img
              src={LOGO_SRC}
              alt="Vastav AI Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[1.03]"
            />
          </div>
          {isSidebarOpen && (
            <div className="min-w-0">
              <h1 className="text-base font-heading font-bold tracking-[0.12em] uppercase text-[#0A1628] truncate leading-tight">
                Vastav AI
              </h1>
              <p className="text-[10px] font-mono font-semibold uppercase tracking-[0.18em] text-[#123A73] truncate">
                Shield of Truth
              </p>
            </div>
          )}
        </div>

        {/* Liquid-Glass Menu Items */}
        <nav className="flex-1 p-3 space-y-2">
          <NavItem
            icon={<BarChart3 size={18} />}
            label="Command Center"
            isActive={activeView === 'dashboard'}
            onClick={() => setActiveView('dashboard')}
            isOpen={isSidebarOpen}
          />
          <NavItem
            icon={<Zap size={18} />}
            label="Media Scanner"
            isActive={activeView === 'detect'}
            onClick={() => setActiveView('detect')}
            isOpen={isSidebarOpen}
          />
          <NavItem
            icon={<HistoryIcon size={18} />}
            label="Scan Archive"
            isActive={activeView === 'history'}
            onClick={() => setActiveView('history')}
            isOpen={isSidebarOpen}
          />
          <NavItem
            icon={<Settings size={18} />}
            label="Preferences"
            isActive={activeView === 'settings'}
            onClick={() => setActiveView('settings')}
            isOpen={isSidebarOpen}
          />
        </nav>

        {/* Bottom Sidebar Collapse Button */}
        <div className="p-3 border-t border-[#16468A]/15">
          <button
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="w-full h-10 px-3 rounded-xl liquid-btn-glass flex items-center justify-center lg:justify-start gap-3 text-xs font-mono uppercase tracking-wider text-[#2B3E58] hover:text-[#0A1628] cursor-pointer"
            aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {isSidebarOpen ? <X size={16} /> : <Menu size={16} />}
            {isSidebarOpen && <span className="whitespace-nowrap">Collapse Menu</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10 overflow-hidden">
        {/* Top Frosted Liquid-Glass Header */}
        <header className="h-16 px-6 lg:px-8 liquid-chrome border-b border-[#16468A]/20 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-[#123A73] font-heading text-sm uppercase tracking-wider hidden sm:inline">
              Vastav AI
            </span>
            <span aria-hidden="true" className="text-[#16468A] hidden sm:inline">
              /
            </span>
            <span className="font-heading tracking-wide text-[#0A1628] truncate">
              {viewTitles[activeView]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeView !== 'detect' && (
              <button
                onClick={() => setActiveView('detect')}
                className="liquid-btn-primary rounded-xl px-4 py-2 text-sm font-bold tracking-[0.04em] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Zap size={14} />
                New Scan
              </button>
            )}
            <button
              onClick={logout}
              className="liquid-btn-glass rounded-xl px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#0A1628] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut size={14} className="text-[#123A73]" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">
            {Boolean(user.email) && !user.emailVerified && (
              <div className="mb-6 p-4 rounded-2xl liquid-glass-alert flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73]">
                    Verify Your Email Address
                  </p>
                  <p className="text-xs text-[#2B3E58]">
                    {verificationStatus ||
                      `We sent a verification link to ${user.email}. Verify your email to sync forensic scans to your cloud archive.`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await resendVerificationEmail();
                        setVerificationStatus('Verification link resent. Please check your inbox.');
                      } catch {
                        setVerificationStatus('Please wait a moment before requesting another email.');
                      }
                    }}
                    className="liquid-btn-glass rounded-xl px-3.5 py-2 text-xs font-mono font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  >
                    Resend Link
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const verified = await refreshUser();
                      setVerificationStatus(
                        verified
                          ? null
                          : 'Email not yet verified. Open the link in your inbox, then click Refresh.'
                      );
                    }}
                    className="liquid-btn-primary rounded-xl px-3.5 py-2 text-xs font-mono font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  >
                    Refresh Status
                  </button>
                </div>
              </div>
            )}
            <AnimatePresence mode="wait">
              {activeView === 'dashboard' && (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-8"
                >
                  {/* 4-Column Liquid-Glass KPI Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    <StatCard
                      label="Total Scans"
                      value={stats.total.toLocaleString()}
                      sub="Synced to cloud vault"
                      icon={<Activity size={18} />}
                      entrance="bottom-left"
                      delay={0}
                    />
                    <StatCard
                      label="Flagged Media"
                      value={stats.flagged.toLocaleString()}
                      sub="Suspicious or manipulated"
                      highlight
                      icon={<AlertTriangle size={18} />}
                      entrance="bottom-right"
                      delay={0.07}
                    />
                    <StatCard
                      label="Verified Authentic"
                      value={stats.authentic.toLocaleString()}
                      sub="Passed forensic check"
                      icon={<ShieldCheck size={18} />}
                      entrance="bottom-left"
                      delay={0.14}
                    />
                    <StatCard
                      label="Average Integrity"
                      value={stats.avgIntegrity === '—' ? '—' : `${stats.avgIntegrity}%`}
                      sub="Across all records"
                      icon={<Search size={18} />}
                      entrance="bottom-right"
                      delay={0.21}
                    />
                  </div>

                  {/* Main Command Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    {/* Recent Scans Feed */}
                    <HudPanel
                      entrance="bottom-left"
                      delay={0.1}
                      className="lg:col-span-8 flex flex-col"
                    >
                      <div className="px-6 py-4 border-b border-[#16468A]/15 flex items-center justify-between gap-4">
                        <h2 className="text-sm font-heading font-bold uppercase tracking-[0.14em] text-[#0A1628]">
                          Recent Forensic Scans
                        </h2>
                        <button
                          onClick={() => setActiveView('history')}
                          className="liquid-btn-glass rounded-lg px-3 py-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73] hover:text-[#0A1628] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          View Archive
                          <ChevronRight size={14} />
                        </button>
                      </div>

                      <div className="p-6 flex-1">
                        {history.length > 0 ? (
                          <div className="space-y-3">
                            {history.slice(0, 6).map((item) => (
                              <div
                                key={item.id}
                                className="p-3.5 rounded-2xl liquid-glass-inset flex items-center justify-between gap-4 hover:border-[#16468A]/50 transition-colors"
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73] shrink-0">
                                    {item.fileType?.startsWith('video') ? (
                                      <FileVideo size={17} />
                                    ) : item.fileType?.startsWith('audio') ? (
                                      <FileAudio size={17} />
                                    ) : (
                                      <FileImage size={17} />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#0A1628] truncate max-w-[220px] sm:max-w-[300px]">
                                      {item.fileName}
                                    </p>
                                    <p className="text-xs font-mono text-[#536884] tabular-nums">
                                      {new Date(item.createdAt).toLocaleString()}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-5 shrink-0">
                                  <div className="text-right">
                                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#536884]">
                                      Integrity
                                    </p>
                                    <p className="text-sm font-mono font-bold text-[#0A1628] tabular-nums">
                                      {item.score}%
                                    </p>
                                  </div>
                                  <VerdictTag verdict={item.verdict} />
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="py-16 text-center space-y-4">
                            <p className="text-base font-heading font-semibold text-[#0A1628]">
                              No scans recorded yet
                            </p>
                            <p className="text-sm text-[#536884] max-w-sm mx-auto">
                              Upload an image, video, or audio recording in the Media Scanner to
                              generate your first forensic report.
                            </p>
                            <button
                              onClick={() => setActiveView('detect')}
                              className="liquid-btn-primary rounded-xl px-6 py-2.5 text-sm font-bold tracking-[0.04em] inline-flex items-center gap-2 cursor-pointer"
                            >
                              <Zap size={14} />
                              Start First Scan
                            </button>
                          </div>
                        )}
                      </div>
                    </HudPanel>

                    {/* Radar Readiness Card */}
                    <HudPanel
                      entrance="bottom-right"
                      delay={0.16}
                      className="lg:col-span-4 p-6 flex flex-col items-center justify-between gap-6"
                    >
                      <div className="w-full flex items-center justify-between border-b border-[#16468A]/15 pb-3">
                        <h2 className="text-sm font-heading font-bold uppercase tracking-[0.14em] text-[#0A1628]">
                          Scanner Radar
                        </h2>
                        <span className="text-[11px] font-mono font-semibold uppercase text-[#123A73]">
                          Standby
                        </span>
                      </div>

                      <NavyRadarHud size={210} scanning={false}>
                        <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[#16468A] bg-white shadow-[0_0_24px_rgba(22,70,138,0.28)]">
                          <img
                            src={LOGO_SRC}
                            alt="Vastav AI"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover scale-[1.03]"
                          />
                        </div>
                      </NavyRadarHud>

                      <div className="w-full space-y-3">
                        <p className="text-xs text-[#2B3E58] text-center leading-relaxed">
                          Launch an individual scanner module to generate dedicated reports with
                          charts, PDF &amp; JSON export.
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setScannerTab('image');
                              setActiveView('detect');
                            }}
                            className="liquid-btn-glass rounded-xl py-2 px-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#0A1628] flex flex-col items-center gap-1 cursor-pointer"
                          >
                            <FileImage size={14} className="text-[#123A73]" />
                            Image
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScannerTab('audio');
                              setActiveView('detect');
                            }}
                            className="liquid-btn-glass rounded-xl py-2 px-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#0A1628] flex flex-col items-center gap-1 cursor-pointer"
                          >
                            <FileAudio size={14} className="text-[#123A73]" />
                            Audio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScannerTab('video');
                              setActiveView('detect');
                            }}
                            className="liquid-btn-glass rounded-xl py-2 px-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#0A1628] flex flex-col items-center gap-1 cursor-pointer"
                          >
                            <FileVideo size={14} className="text-[#123A73]" />
                            Video
                          </button>
                        </div>
                        <button
                          onClick={() => setActiveView('detect')}
                          className="w-full liquid-btn-primary rounded-xl py-3 text-sm font-bold tracking-[0.04em] flex items-center justify-center gap-2 cursor-pointer"
                        >
                          Launch Media Scanner
                          <Zap size={14} />
                        </button>
                      </div>
                    </HudPanel>
                  </div>
                </motion.div>
              )}

              {activeView === 'detect' && <DetectionEngine initialTab={scannerTab} />}
              {activeView === 'history' && <HistoryView />}

              {activeView === 'settings' && (
                <motion.div
                  key="settings"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="max-w-2xl space-y-6"
                >
                  <div className="space-y-1">
                    <h2 className="text-2xl font-heading font-bold text-[#0A1628]">
                      Console Preferences
                    </h2>
                    <p className="text-sm text-[#536884]">
                      Your preferences and forensic archive are permanently tied to your account and
                      restored whenever you sign back in.
                    </p>
                  </div>

                  <HudPanel className="divide-y divide-[#16468A]/15">
                    <div className="p-6 flex items-center justify-between gap-6">
                      <div>
                        <p className="text-sm font-semibold text-[#0A1628]">
                          Ambient Liquid Orbs & Circuit Trails
                        </p>
                        <p className="text-xs text-[#536884] mt-1">
                          Animate drifting navy refraction orbs and PCB light pulses behind glass surfaces.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences.circuitMotion}
                        onClick={() => updatePref('circuitMotion', !preferences.circuitMotion)}
                        className={`w-12 h-6 rounded-full border transition-colors relative shrink-0 cursor-pointer flex items-center px-1 ${
                          preferences.circuitMotion
                            ? 'bg-[#16468A]/25 border-[#16468A] shadow-[0_0_12px_rgba(22,70,138,0.3)]'
                            : 'bg-[#E4EAF2] border-[#A3B4CA]'
                        }`}
                      >
                        <motion.span
                          layout
                          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                          className={`block w-4 h-4 rounded-full shadow-sm ${
                            preferences.circuitMotion
                              ? 'ml-auto bg-[#16468A]'
                              : 'mr-auto bg-[#536884]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-6 flex items-center justify-between gap-6">
                      <div>
                        <p className="text-sm font-semibold text-[#0A1628]">
                          Luminous Pointer Halo
                        </p>
                        <p className="text-xs text-[#536884] mt-1">
                          Display a soft navy glass halo ring following your desktop pointer.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences.cursorReticle}
                        onClick={() => updatePref('cursorReticle', !preferences.cursorReticle)}
                        className={`w-12 h-6 rounded-full border transition-colors relative shrink-0 cursor-pointer flex items-center px-1 ${
                          preferences.cursorReticle
                            ? 'bg-[#16468A]/25 border-[#16468A] shadow-[0_0_12px_rgba(22,70,138,0.3)]'
                            : 'bg-[#E4EAF2] border-[#A3B4CA]'
                        }`}
                      >
                        <motion.span
                          layout
                          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                          className={`block w-4 h-4 rounded-full shadow-sm ${
                            preferences.cursorReticle
                              ? 'ml-auto bg-[#16468A]'
                              : 'mr-auto bg-[#536884]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0A1628]">
                          Protected Cloud Vault Account
                        </p>
                        <p className="text-xs font-mono text-[#536884]">
                          {user.displayName}
                          {user.email || user.phoneNumber ? ` · ${user.email || user.phoneNumber}` : ''} · {history.length} saved scan
                          {history.length === 1 ? '' : 's'}
                        </p>
                        <p className="text-[11px] font-mono text-[#536884]">
                          Persistent session active ·
                          {user.memberSince
                            ? ` Member since ${new Date(user.memberSince).toLocaleDateString()}`
                            : ' Cloud backup enabled'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => setActiveView('history')}
                          className="liquid-btn-glass rounded-xl px-4 py-2 text-xs font-mono uppercase tracking-wider whitespace-nowrap cursor-pointer"
                        >
                          Manage Archive
                        </button>
                        <button
                          onClick={logout}
                          className="liquid-btn-primary rounded-xl px-4 py-2 text-xs font-mono uppercase tracking-wider whitespace-nowrap cursor-pointer"
                        >
                          Sign Out
                        </button>
                      </div>
                    </div>
                  </HudPanel>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  declare props: { children: React.ReactNode };
  state: { hasError: boolean; message: string } = { hasError: false, message: '' };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F2] text-[#0A1628] flex items-center justify-center p-6">
          <HudPanel title="Application Notice" variant="alert" className="max-w-md w-full p-6 space-y-4">
            <p className="text-sm text-[#2B3E58] leading-relaxed">
              Something went wrong while loading your Vastav AI workspace. Please reload to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="liquid-btn-primary rounded-xl px-5 py-2.5 text-xs font-heading font-bold uppercase tracking-[0.14em] cursor-pointer"
            >
              Reload Workspace
            </button>
          </HudPanel>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppErrorBoundary>
  );
}

function NavItem({
  icon,
  label,
  isActive,
  onClick,
  isOpen,
}: {
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  onClick: () => void;
  isOpen: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-left transition-colors relative cursor-pointer ${
        isActive
          ? 'text-white'
          : 'liquid-btn-glass text-[#2B3E58]'
      }`}
    >
      {isActive && (
        <motion.span
          layoutId="sidebar-nav-slider"
          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
        />
      )}
      <span className={`relative z-10 ${isActive ? 'text-white' : 'text-[#123A73]'}`}>
        {icon}
      </span>
      {isOpen && (
        <span className="relative z-10 text-sm font-semibold tracking-[0.03em] whitespace-nowrap truncate">
          {label}
        </span>
      )}
    </button>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  highlight = false,
  entrance = 'bottom-left',
  delay = 0,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  highlight?: boolean;
  entrance?: PanelEntrance;
  delay?: number;
}) {
  return (
    <HudPanel interactive entrance={entrance} delay={delay} className="p-5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-wider text-[#536884]">
          {label}
        </span>
        <div className="w-8 h-8 rounded-xl liquid-glass-inset flex items-center justify-center text-[#123A73]">
          {icon}
        </div>
      </div>
      <div>
        <p
          className={`text-3xl font-heading font-bold tabular-nums leading-none ${
            highlight ? 'text-[#123A73]' : 'text-[#0A1628]'
          }`}
        >
          {value}
        </p>
        <p className="text-xs text-[#536884] mt-2">{sub}</p>
      </div>
    </HudPanel>
  );
}

function VerdictTag({ verdict }: { verdict: ScanRecord['verdict'] }) {
  if (verdict === 'SECURE') {
    return (
      <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-glass-inset border-[#0A1628]/25 text-[#0A1628] whitespace-nowrap">
        Secure
      </span>
    );
  }
  if (verdict === 'SUSPICIOUS') {
    return (
      <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-glass-inset border-[#16468A]/55 text-[#0B2545] whitespace-nowrap">
        Suspicious
      </span>
    );
  }
  return (
    <span className="px-3 py-1 rounded-xl text-[11px] font-mono font-semibold uppercase tracking-wider liquid-btn-primary text-white whitespace-nowrap">
      Manipulated
    </span>
  );
}

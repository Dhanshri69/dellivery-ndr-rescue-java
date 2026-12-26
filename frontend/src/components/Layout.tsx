import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bot,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  PackageX,
  Settings,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AmbientParticles } from './AmbientParticles';
import { LoginModal } from './LoginModal';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { AiStatus } from '../types';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/ndr', label: 'NDR Management', icon: PackageX },
  { to: '/agent', label: 'AI Agent Console', icon: Bot },
  { to: '/chat', label: 'Customer Chat', icon: MessageSquare },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const { user, logout, setLoginModalOpen } = useAuth();
  const location = useLocation();

  useEffect(() => {
    api
      .health()
      .then((h) => setAiStatus(h.ai))
      .catch(() => setAiStatus(null));
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const currentTitle =
    NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))?.label ||
    'Dellivery NDR Rescue';

  const SidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand mark */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800/70">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-electric-violet via-electric-blue to-electric-cyan shadow-glow">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <div className="font-display text-base font-bold tracking-tight text-white truncate">Dellivery</div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">Dellivery Assist</div>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-1.5 px-3 py-5 overflow-y-auto">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-r from-electric-violet/25 to-electric-cyan/10 text-white border border-electric-violet/35 shadow-glow'
                  : 'text-slate-400 border border-transparent hover:bg-slate-800/55 hover:text-slate-100'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                <span className="truncate">{label}</span>
                {to === '/chat' && (
                  <span className="ml-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                    Live
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Engine Status Footer */}
      <div className="p-3 border-t border-slate-800/70 space-y-2.5">
        <div className="rounded-xl border border-slate-800/80 bg-navy-950/70 p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              AI Engine
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                aiStatus?.geminiConfigured
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
              }`}
            >
              {aiStatus?.geminiConfigured ? 'Gemini Live' : 'Fallback'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">
            {aiStatus?.geminiConfigured
              ? `Connected to ${aiStatus.model}`
              : 'Deterministic EN / HI / MR agent active'}
          </p>
        </div>

        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-200">{user.name}</p>
              <p className="truncate text-[10px] text-slate-500">{user.email}</p>
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setLoginModalOpen(true)}
            className="btn-secondary w-full py-2 text-xs"
          >
            <LogIn className="h-3.5 w-3.5" />
            Operator Sign In
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen flex bg-navy-950 text-slate-100">
      <AmbientParticles />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-navy-900/85 backdrop-blur-xl border-r border-slate-800/70">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 left-0 z-50 w-64 bg-navy-900 border-r border-slate-800 lg:hidden"
            >
              <button
                onClick={() => setSidebarOpen(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
              {SidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0 relative z-10">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-800/60 bg-navy-950/75 px-4 sm:px-6 lg:px-8 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-800 bg-navy-900 p-2 text-slate-300 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold tracking-tight text-white truncate">{currentTitle}</h1>
              <p className="hidden sm:block text-[11px] text-slate-500">
                India AI Open Round 2 · 2,000 D2C Brands · Simulated TMS Connected
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
              <Activity className="h-3 w-3" />
              <span>TMS Sync Active</span>
            </div>
            <NavLink to="/chat" className="btn-primary py-2 px-3.5 text-xs">
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open Customer Chat</span>
              <span className="sm:hidden">Chat</span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <LoginModal />
    </div>
  );
}

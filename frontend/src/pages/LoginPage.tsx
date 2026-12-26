import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AmbientParticles } from '../components/AmbientParticles';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('ops@dellivery.ai');
  const [password, setPassword] = useState('Rescue2026!');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-navy-950 p-4 overflow-hidden grid-overlay">
      <AmbientParticles />

      <div className="pointer-events-none absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-electric-violet/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-electric-cyan/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 glass-card rounded-3xl overflow-hidden border border-slate-700/60">
        {/* Left Branding Panel */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between p-8 bg-gradient-to-br from-navy-900/95 via-navy-950/90 to-navy-900/80 border-r border-slate-800/70">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-electric-violet via-electric-blue to-electric-cyan shadow-glow">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-white">Dellivery</h1>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">
                  NDR Rescue AI
                </p>
              </div>
            </div>

            <h2 className="mt-8 font-display text-3xl font-bold text-white leading-tight">
              AI-Powered <span className="gradient-text">Failed Delivery</span> Recovery Console
            </h2>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              Java 21 Spring Boot 3 · MySQL 8 · Google Gemini AI & EN/HI/MR Deterministic Engine · Simulated TMS Integration.
            </p>
          </div>

          <div className="space-y-3 pt-6">
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs text-slate-300">
              <Truck className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>14-step stateful AI agent workflow with 8 validated backend tools</span>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>JWT stateless auth, BCrypt encryption & explicit cancellation safety gate</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-6">
            <div className="rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 border border-violet-500/40 p-2.5">
              <Lock className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">Admin Sign In</h2>
              <p className="text-xs text-slate-400">Authenticate to access Dellivery Assist operations</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Operator Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="ops@dellivery.ai"
                autoComplete="email"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
                placeholder="Enter password"
                autoComplete="current-password"
              />
            </div>

            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3 text-xs text-cyan-200 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-cyan-300" />
              <div>
                <p className="font-semibold">Demo Admin Credentials</p>
                <p className="font-mono text-[11px] text-cyan-100/90 mt-0.5">
                  ops@dellivery.ai / Rescue2026!
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Authenticating...' : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

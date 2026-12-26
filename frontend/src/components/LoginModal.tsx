import { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginModal() {
  const { loginModalOpen, setLoginModalOpen, login } = useAuth();
  const [email, setEmail] = useState('ops@dellivery.ai');
  const [password, setPassword] = useState('Rescue2026!');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-md rounded-2xl p-6 relative">
        <button
          onClick={() => setLoginModalOpen(false)}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close login dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 border border-violet-500/40 p-2.5">
            <Lock className="h-5 w-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Operator Sign In</h2>
            <p className="text-xs text-slate-400">Required to save settings or reset demo data.</p>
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
            />
          </div>

          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3 text-xs text-cyan-200 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-cyan-300" />
            <div>
              <p className="font-semibold">Demo Operator Credentials</p>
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

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Signing in...' : 'Sign In as Demo Operator'}
          </button>
        </form>
      </div>
    </div>
  );
}

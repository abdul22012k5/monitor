import { Shield, Power, Gauge as GaugeIcon, Activity, Terminal, Car, Settings2, BookOpen, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

const TEST_ACCOUNTS = [
  { label: 'Driver Test', email: 'driver@qnxcockpit.com', password: 'QnxCockpit#2026!' },
  { label: 'GMR Test', email: 'test@gmr.in', password: 'GmrTest#2026!' },
];

export function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillTestCredentials = (acc: (typeof TEST_ACCOUNTS)[number]) => {
    setMode('signin');
    setEmail(acc.email);
    setPassword(acc.password);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    onDone();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#05070b] px-4"
      style={{ backgroundImage: 'radial-gradient(ellipse 60% 50% at 50% 0%, rgba(34,211,238,0.08), transparent)' }}>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10">
            <Shield className="h-7 w-7 text-cyan-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">QNX Cockpit</h1>
          <p className="mt-1 text-sm text-slate-500">Automotive telemetry platform · secure access</p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6 backdrop-blur">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-slate-400">Email</label>
            <input
              id="email" type="email" required value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40"
              placeholder="driver@example.com"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-slate-400">Password</label>
            <input
              id="password" type="password" required minLength={6} value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40"
              placeholder="min 6 characters"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
          )}

          <button
            type="submit" disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            {busy && <Loader2 size={15} className="animate-spin" />}
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>

          <button
            type="button" disabled={busy}
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
            className="w-full text-center text-xs text-slate-500 transition hover:text-cyan-400"
          >
            {mode === 'signin' ? 'No account? Sign up' : 'Have an account? Sign in'}
          </button>

          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-3">
            <div className="grid grid-cols-2 gap-2">
              {TEST_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button" disabled={busy}
                  onClick={() => fillTestCredentials(acc)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-slate-300 transition hover:text-cyan-400 disabled:opacity-50"
                >
                  {acc.label}
                </button>
              ))}
            </div>
            <div className="space-y-2 text-center font-mono text-xs text-slate-400">
              {TEST_ACCOUNTS.map((acc) => (
                <p key={acc.email}>{acc.email} · {acc.password}</p>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export type TabId = 'cluster' | 'telemetry' | 'diagnostics' | 'console' | 'api' | 'vehicles';

const tabs: { id: TabId; label: string; icon: typeof GaugeIcon }[] = [
  { id: 'cluster', label: 'Cluster', icon: GaugeIcon },
  { id: 'telemetry', label: 'Telemetry', icon: Activity },
  { id: 'diagnostics', label: 'Diagnostics', icon: Car },
  { id: 'console', label: 'Console', icon: Terminal },
  { id: 'api', label: 'API', icon: BookOpen },
  { id: 'vehicles', label: 'Garage', icon: Settings2 },
];

export function TopBar({ email, tab, onTab, ignition, onIgnition, onSignOut }: {
  email: string;
  tab: TabId;
  onTab: (t: TabId) => void;
  ignition: 'off' | 'acc' | 'run';
  onIgnition: () => void;
  onSignOut: () => void;
}) {
  return (
    <header className="flex h-12 items-center justify-between border-b border-slate-800 bg-slate-950/80 px-4 backdrop-blur">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <Shield size={16} className="text-cyan-400" />
          <span className="text-sm font-bold tracking-tight text-slate-200">QNX<span className="text-cyan-400">COCKPIT</span></span>
        </div>
        <nav className="hidden gap-1 md:flex">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onTab(t.id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === t.id ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30' : 'text-slate-500 hover:text-slate-300 border border-transparent'
              }`}
            >
              <t.icon size={13} />
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onIgnition}
          className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
            ignition === 'run'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
              : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Power size={13} />
          {ignition === 'run' ? 'ENGINE ON' : 'START'}
        </button>
        <span className="hidden text-xs text-slate-600 sm:block">{email}</span>
        <button onClick={onSignOut} className="text-xs text-slate-500 transition hover:text-red-400">Sign out</button>
      </div>
    </header>
  );
}

export function MobileTabs({ tab, onTab }: { tab: TabId; onTab: (t: TabId) => void }) {
  return (
    <nav className="flex border-t border-slate-800 bg-slate-950/90 md:hidden">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onTab(t.id)}
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] transition ${
            tab === t.id ? 'text-cyan-400' : 'text-slate-600'
          }`}
        >
          <t.icon size={16} />
          {t.label}
        </button>
      ))}
    </nav>
  );
}

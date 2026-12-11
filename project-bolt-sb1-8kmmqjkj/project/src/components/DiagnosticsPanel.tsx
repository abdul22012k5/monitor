import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { Diagnostic } from '@/lib/supabase';

const severityStyle = {
  critical: { icon: XCircle, cls: 'text-red-400 border-red-500/40 bg-red-500/10' },
  warning: { icon: AlertTriangle, cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' },
  info: { icon: Info, cls: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10' },
} as const;

export function DiagnosticsPanel({ codes, onClear }: {
  codes: Diagnostic[];
  onClear: (id: string) => void;
}) {
  const active = codes.filter((d) => d.status === 'active');
  const cleared = codes.filter((d) => d.status === 'cleared');

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Diagnostic trouble codes</h3>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${active.length ? 'bg-red-500/15 text-red-300 border border-red-500/40' : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'}`}>
          {active.length} active
        </span>
      </div>

      {codes.length === 0 && (
        <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-slate-800 p-6 text-center">
          <p className="text-sm text-slate-500">No trouble codes stored.<br />ECU scan is clean.</p>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {[...active, ...cleared].map((d) => {
          const s = severityStyle[d.severity];
          const Icon = d.status === 'cleared' ? CheckCircle2 : s.icon;
          return (
            <div key={d.id} className={`rounded-lg border px-3 py-2 ${s.cls} ${d.status === 'cleared' ? 'opacity-50' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon size={15} className="shrink-0" />
                  <span className="font-mono text-xs font-bold tracking-wider">{d.code}</span>
                  <span className="rounded bg-slate-950/40 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-slate-400">{d.module}</span>
                </div>
                {d.status === 'active' ? (
                  <button
                    onClick={() => onClear(d.id)}
                    className="shrink-0 rounded border border-current/30 px-2 py-0.5 text-[10px] uppercase tracking-widest opacity-70 transition hover:opacity-100"
                  >
                    Clear
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] uppercase tracking-widest text-emerald-400">cleared</span>
                )}
              </div>
              <p className="mt-1 truncate text-xs text-slate-300/90">{d.title}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

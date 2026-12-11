import { Terminal } from 'lucide-react';
import { useSim } from '@/lib/simulation';

const levelCls = {
  info: 'text-slate-300',
  warning: 'text-amber-300',
  error: 'text-red-400',
} as const;

export function ConsoleView() {
  const events = useSim((s) => s.events);

  return (
    <div className="flex h-full flex-col p-4">
      <div className="mb-3 flex items-center gap-2">
        <Terminal size={15} className="text-cyan-400" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-slate-300">System event log</h2>
        <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-slate-500">
          {events.length} entries
        </span>
      </div>
      <div className="flex-1 overflow-y-auto rounded-lg border border-slate-800 bg-black/60 p-3 font-mono text-xs leading-relaxed">
        {events.length === 0 ? (
          <p className="text-slate-600">no events yet — start the engine to see the event bus</p>
        ) : (
          events.map((e) => (
            <div key={e.id} className="flex gap-2">
              <span className="shrink-0 text-slate-600">{new Date(e.created_at ?? '').toLocaleTimeString()}</span>
              <span className={`shrink-0 font-bold uppercase ${levelCls[e.level]}`}>{e.level.padEnd(7)}</span>
              <span className="shrink-0 text-cyan-500">[{e.source}]</span>
              <span className={levelCls[e.level]}>{e.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

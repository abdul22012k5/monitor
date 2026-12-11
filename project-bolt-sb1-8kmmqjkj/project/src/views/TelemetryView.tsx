import { Activity } from 'lucide-react';
import { Sparkline } from '@/components/Gauges';
import { useSim } from '@/lib/simulation';

export function TelemetryView() {
  const sim = useSim();
  const h = sim.history;

  const channels = [
    { label: 'Speed', unit: ' km/h', color: '#22d3ee', data: h.map((s) => s.speed_kph) },
    { label: 'Engine RPM', unit: ' rpm', color: '#f59e0b', data: h.map((s) => s.rpm) },
    { label: 'Coolant', unit: ' °C', color: '#ef4444', data: h.map((s) => s.coolant_c) },
    { label: 'Battery', unit: ' V', color: '#a3e635', data: h.map((s) => s.battery_v) },
    { label: 'Fuel level', unit: ' %', color: '#38bdf8', data: h.map((s) => s.fuel_pct) },
    { label: 'Throttle', unit: ' %', color: '#c084fc', data: h.map((s) => s.throttle_pct) },
    { label: 'Tire pressure (avg)', unit: ' psi', color: '#34d399', data: h.map((s) => s.tire_pressure_psi) },
  ];

  const latest = h[h.length - 1];

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-200">Telemetry channels</h2>
          <p className="text-xs text-slate-500">Live sensor bus · {h.length} samples buffered · 4 Hz sample rate</p>
        </div>
        {latest && (
          <div className="hidden gap-4 text-right sm:flex">
            <div>
              <div className="text-[9px] uppercase tracking-widest text-slate-600">Speed</div>
              <div className="text-sm font-bold tabular-nums text-cyan-300">{latest.speed_kph.toFixed(0)} km/h</div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-widest text-slate-600">RPM</div>
              <div className="text-sm font-bold tabular-nums text-amber-300">{latest.rpm}</div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-widest text-slate-600">Gear</div>
              <div className="text-sm font-bold tabular-nums text-slate-200">{latest.gear === 0 ? 'N' : latest.gear}</div>
            </div>
          </div>
        )}
      </div>

      {h.length < 2 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 text-center">
          <Activity className="mb-3 text-slate-700" size={32} />
          <p className="text-sm text-slate-500">Turn the engine on to start the telemetry bus.</p>
          <p className="mt-1 text-xs text-slate-600">Samples stream at 4 Hz once the ignition is on.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {channels.map((ch) => (
            <div key={ch.label} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: ch.color }}>{ch.label}</span>
                <span className="text-[10px] tabular-nums text-slate-500">
                  min {ch.data.length ? Math.min(...ch.data).toFixed(1) : '—'} / max {ch.data.length ? Math.max(...ch.data).toFixed(1) : '—'}
                </span>
              </div>
              <Sparkline data={ch.data} color={ch.color} height={64} unit={ch.unit} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

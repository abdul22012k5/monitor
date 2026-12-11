import { useState } from 'react';
import { Car, Plus, Trash2, Loader2, Radio } from 'lucide-react';
import type { Vehicle } from '@/lib/supabase';

export function GarageView({ vehicles, active, onSelect, onCreate, onDelete, syncing, lastSync }: {
  vehicles: Vehicle[];
  active: Vehicle | null;
  onSelect: (v: Vehicle) => void;
  onCreate: (name: string, model: string, color: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  syncing: boolean;
  lastSync: string | null;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('#2f81f7');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !model.trim()) return;
    setBusy(true);
    await onCreate(name.trim(), model.trim(), color);
    setBusy(false);
    setCreating(false);
    setName('');
    setModel('');
  };

  const paints = ['#dce3ec', '#2f81f7', '#ef4444', '#22c55e', '#f59e0b', '#e879f9', '#94a3b8'];

  const modelTemplates = [
    { label: 'Supercar X1', name: 'Neptune', model: 'QNX-COCKPIT-X1', color: '#dce3ec' },
    { label: 'EV GT Sedan', name: 'Apex GT', model: 'QNX-GT-SEDAN', color: '#2f81f7' },
    { label: 'Off-Road 4x4', name: 'Titan X', model: 'QNX-OFFROAD-4X4', color: '#f59e0b' },
    { label: 'Track Hypercar', name: 'Valkyrie', model: 'QNX-HYPER-TRACK', color: '#ef4444' },
  ];

  const getBodyLabel = (m: string) => {
    const up = m.toUpperCase();
    if (up.includes('OFFROAD') || up.includes('SUV') || up.includes('4X4')) return '4x4 SUV';
    if (up.includes('SEDAN') || up.includes('GT')) return 'EV Sedan';
    if (up.includes('HYPER') || up.includes('TRACK')) return 'Track Hypercar';
    return 'Supercar';
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-200">Garage</h2>
          <p className="text-xs text-slate-500">
            {vehicles.length} vehicle{vehicles.length === 1 ? '' : 's'} registered
            {lastSync && <> · last cloud sync {lastSync}</>}
          </p>
        </div>
        <button
          onClick={() => setCreating(!creating)}
          className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
        >
          {creating ? 'Cancel' : <><Plus size={14} /> Add vehicle</>}
        </button>
      </div>

      {creating && (
        <form onSubmit={submit} className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] uppercase tracking-widest text-slate-400">Model presets</label>
            <div className="flex flex-wrap gap-2">
              {modelTemplates.map((tpl) => (
                <button
                  key={tpl.model}
                  type="button"
                  onClick={() => { setName(tpl.name); setModel(tpl.model); setColor(tpl.color); }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 transition hover:text-cyan-400"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-widest text-slate-400">Name</label>
            <input
              value={name} onChange={(e) => setName(e.target.value)} required
              placeholder="Roadster"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-widest text-slate-400">Model</label>
            <input
              value={model} onChange={(e) => setModel(e.target.value)} required
              placeholder="QNX-COCKPIT-X1"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] uppercase tracking-widest text-slate-400">Paint</label>
            <div className="flex gap-2">
              {paints.map((p) => (
                <button
                  key={p} type="button" onClick={() => setColor(p)}
                  className={`h-8 w-8 rounded-full border-2 transition ${color === p ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  style={{ backgroundColor: p }}
                />
              ))}
            </div>
          </div>
          <button
            type="submit" disabled={busy}
            className="flex items-center justify-center gap-2 rounded-lg bg-cyan-500 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50 sm:col-span-2"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : 'Create vehicle'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {vehicles.map((v) => (
          <div
            key={v.id}
            onClick={() => onSelect(v)}
            className={`group cursor-pointer rounded-xl border p-4 transition ${
              active?.id === v.id
                ? 'border-cyan-500/50 bg-cyan-500/5 shadow-[0_0_20px_rgba(34,211,238,0.08)]'
                : 'border-slate-800 bg-slate-900/40 hover:border-slate-600'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: `${v.color}22` }}>
                <Car size={18} style={{ color: v.color }} />
              </div>
              {active?.id === v.id && (
                <span className="flex items-center gap-1 rounded-full bg-cyan-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-cyan-300">
                  <Radio size={9} /> active
                </span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <h3 className="mt-3 font-semibold text-slate-200">{v.name}</h3>
              <span className="mt-3 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[9px] uppercase tracking-widest text-slate-400">
                {getBodyLabel(v.model)}
              </span>
            </div>
            <p className="text-xs text-slate-500">{v.model}</p>
            <div className="mt-3 flex items-center justify-between text-[10px] uppercase tracking-widest text-slate-600">
              <span>Odo {v.odometer_km.toFixed(0)} km</span>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(v.id); }}
                className="rounded p-1 text-slate-600 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                title="Delete vehicle"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {vehicles.length === 0 && !creating && (
        <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 py-12 text-center">
          <Car className="mb-3 text-slate-700" size={36} />
          <p className="text-sm text-slate-500">Your garage is empty.</p>
          <p className="mt-1 text-xs text-slate-600">Add a vehicle to start simulating telemetry.</p>
        </div>
      )}

      {syncing && (
        <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 shadow-lg">
          <Loader2 size={13} className="animate-spin text-cyan-400" /> syncing telemetry…
        </div>
      )}
    </div>
  );
}

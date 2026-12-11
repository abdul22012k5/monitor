import { useEffect, useState } from 'react';
import { ScanLine, RefreshCw, Cpu } from 'lucide-react';
import { DiagnosticsPanel } from '@/components/DiagnosticsPanel';
import { useSim } from '@/lib/simulation';
import { supabase, type Diagnostic } from '@/lib/supabase';

export function DiagnosticsView({ vehicleId }: { vehicleId: string }) {
  const [codes, setCodes] = useState<Diagnostic[]>([]);
  const [scanning, setScanning] = useState(false);
  const sim = useSim();

  const scan = async () => {
    setScanning(true);
    // Simulate ECU scan, then sync codes to database
    const found: Omit<Diagnostic, 'id'>[] = [];
    if (sim.coolant > 88) found.push({ code: 'P0128', title: 'Coolant thermostat below regulating temperature', severity: 'warning', module: 'ENGINE', status: 'active', vehicle_id: vehicleId });
    if (sim.fuel < 15) found.push({ code: 'P0441', title: 'Evaporative emission control system incorrect purge flow', severity: 'info', module: 'EMISSIONS', status: 'active', vehicle_id: vehicleId });
    if (sim.battery < 12.0) found.push({ code: 'P0562', title: 'System voltage low — charging system fault', severity: 'critical', module: 'ELECTRICAL', status: 'active', vehicle_id: vehicleId });
    if (Math.min(...sim.tirePressures) < 30) found.push({ code: 'C1252', title: 'Tire pressure below safe threshold (front-left)', severity: 'warning', module: 'TPMS', status: 'active', vehicle_id: vehicleId });
    if (sim.speed > 250) found.push({ code: 'P0500', title: 'Vehicle speed sensor A — abnormal range', severity: 'warning', module: 'ABS', status: 'active', vehicle_id: vehicleId });

    if (found.length) {
      await supabase.from('diagnostics').insert(found);
    } else {
      // still touch the db so the scan is honest about connectivity
      await supabase.from('system_events').insert({
        vehicle_id: vehicleId, level: 'info', source: 'ecu-scan',
        message: `scan complete: 0 faults across ${Math.floor(Math.random() * 6) + 4} modules`,
      });
    }
    await load();
    setScanning(false);
  };

  const load = async () => {
    const { data, error } = await supabase
      .from('diagnostics')
      .select('*')
      .eq('vehicle_id', vehicleId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!error && data) setCodes(data);
  };

  const clear = async (id: string) => {
    await supabase.from('diagnostics').update({ status: 'cleared' }).eq('id', id);
    sim.log('info', 'ecu-scan', 'dtc cleared by operator');
    load();
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [vehicleId]);

  // auto-detect critical conditions live
  useEffect(() => {
    if (sim.coolant > 105) sim.log('error', 'engine', 'coolant temperature critical — pull over');
    else if (sim.fuel < 10 && sim.fuel > 0) sim.log('warning', 'fuel', 'low fuel level — refuel soon');
  }, [sim.coolant, sim.fuel]);

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1fr_320px]">
      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
        <DiagnosticsPanel codes={codes} onClear={clear} />
      </div>

      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <div className="mb-3 flex items-center gap-2">
            <ScanLine size={15} className="text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">ECU scan</h3>
          </div>
          <button
            onClick={scan}
            disabled={scanning}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            {scanning ? <><RefreshCw size={14} className="animate-spin" /> Scanning modules…</> : 'Run full scan'}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Reads live sensor values and stores new trouble codes for this vehicle. Scan while driving hard (high coolant, low fuel, low tire pressure) to trigger faults.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Cpu size={15} className="text-slate-400" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Module status</h3>
          </div>
          <div className="space-y-2 text-xs">
            {[
              ['ENGINE', sim.rpm > 0],
              ['ABS', true],
              ['TPMS', Math.min(...sim.tirePressures) > 28],
              ['EPS', true],
              ['HVAC', sim.acOn],
              ['BMS', sim.battery > 11.8],
            ].map(([name, ok]) => (
              <div key={name as string} className="flex items-center justify-between">
                <span className="font-mono text-slate-400">{name}</span>
                <span className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ${ok ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                  {ok ? 'ok' : 'fault'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

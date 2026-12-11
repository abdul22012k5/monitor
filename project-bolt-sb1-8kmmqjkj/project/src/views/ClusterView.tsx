import { useEffect, useRef, useState } from 'react';
import { Car, Battery, Thermometer, Gauge, Circle, CircleCheck, Activity } from 'lucide-react';
import { Gauge as GaugeDial, Bar, Sparkline } from '@/components/Gauges';
import { CarViewer, type ViewerPreset } from '@/components/CarViewer';
import { useSim } from '@/lib/simulation';
import type { Vehicle } from '@/lib/supabase';

export function ClusterView({ vehicle, persisting }: { vehicle: Vehicle; persisting: boolean }) {
  const sim = useSim();
  const [fps, setFps] = useState(60);
  const [preset, setPreset] = useState<ViewerPreset>('drive');
  const [showroomSilver, setShowroomSilver] = useState(false);
  const [saleTestState, setSaleTestState] = useState<'idle' | 'running' | 'passed'>('idle');
  const [saleStep, setSaleStep] = useState<string>('Ready');
  const testTimerRef = useRef<number[]>([]);

  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf: number;
    const loop = (t: number) => {
      frames++;
      if (t - last >= 1000) {
        setFps(frames);
        frames = 0;
        last = t;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    return () => {
      testTimerRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const runSaleTest = () => {
    testTimerRef.current.forEach((id) => window.clearTimeout(id));
    testTimerRef.current = [];
    setSaleTestState('running');
    setSaleStep('1/4 Exterior & Lighting check');
    sim.start();
    setPreset('drive');
    sim.log('info', 'sale-test', 'pre-sale inspection started: exterior & lighting check');

    const schedule = (ms: number, fn: () => void) => {
      testTimerRef.current.push(window.setTimeout(fn, ms));
    };
    schedule(1400, () => {
      setSaleStep('2/4 X-Ray HV battery & chassis');
      setPreset('xray');
      sim.log('info', 'sale-test', `HV battery ${sim.battery.toFixed(1)}V & spaceframe check: PASS`);
    });
    schedule(3000, () => {
      setSaleStep('3/4 Road motion & powertrain');
      setPreset('drive');
      sim.setThrottle(65);
      sim.setBrake(0);
      sim.log('info', 'sale-test', 'road acceleration & wheel spin check: active');
    });
    schedule(4600, () => {
      setSaleStep('4/4 Brake & TPMS verification');
      sim.setThrottle(0);
      sim.setBrake(45);
      sim.log('info', 'sale-test', `brakes & TPMS (${avgTire} psi) check: PASS`);
    });
    schedule(5600, () => {
      sim.setBrake(0);
      setSaleTestState('passed');
      setSaleStep('Certified · Ready for sale');
      sim.log('info', 'sale-test', 'pre-sale inspection complete: GRADE A CERTIFIED');
    });
  };

  const batteryOk = sim.battery >= 12.0;
  const tiresOk = Math.min(...sim.tirePressures) >= 30;
  const thermalOk = sim.coolant < 100;
  const fuelOk = sim.fuel >= 15;
  const conditionScore =
    70 + (batteryOk ? 8 : 0) + (tiresOk ? 8 : 0) + (thermalOk ? 7 : 0) + (fuelOk ? 7 : 0);
  const conditionGrade = conditionScore >= 95 ? 'Grade A' : conditionScore >= 85 ? 'Grade B' : 'Service';

  const speedData = sim.history.map((h) => h.speed_kph);
  const rpmData = sim.history.map((h) => h.rpm);
  const avgTire = (sim.tirePressures.reduce((a, b) => a + b, 0) / 4).toFixed(1);
  const tireCorners = ['FL', 'FR', 'RL', 'RR'];

  const statusLights = [
    { label: 'ABS', on: sim.brake > 60 && sim.speed > 5, cls: 'text-amber-400 border-amber-500/50 bg-amber-500/10' },
    { label: 'TC', on: sim.throttle > 90 && sim.mode === 'sport', cls: 'text-amber-400 border-amber-500/50 bg-amber-500/10' },
    { label: 'CRUISE', on: sim.cruise, cls: 'text-cyan-400 border-cyan-500/50 bg-cyan-500/10' },
    { label: 'HAZARD', on: sim.hazards, cls: 'text-red-400 border-red-500/50 bg-red-500/10' },
    { label: 'LIGHTS', on: sim.headlights, cls: 'text-yellow-200 border-yellow-400/50 bg-yellow-400/10' },
    { label: 'AC', on: sim.acOn, cls: 'text-sky-400 border-sky-500/50 bg-sky-500/10' },
  ];

  return (
    <div className="qnx-cluster-grid">
      {/* Left Column: Primary Instrument Cluster + Controls */}
      <div className="qnx-col">
        {/* Instrument Cluster Card */}
        <div className="qnx-panel qnx-gauges-card flex flex-col justify-between gap-4 rounded-xl border border-slate-800 p-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${sim.running ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`} />
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-300">
                {vehicle.name} · Primary Instrument Cluster
              </span>
            </div>
            <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-cyan-400">
              {sim.running ? 'BUS ACTIVE' : 'STANDBY'}
            </span>
          </div>

          <div className="flex flex-1 flex-col items-center justify-around gap-5 py-2 sm:flex-row">
            <GaugeDial value={sim.speed} max={340} label="Speed" unit="km/h" size={235} color="#22d3ee" />

            <div className="flex w-full flex-col gap-3 sm:w-52">
              <GearIndicator gear={sim.gear} mode={sim.mode} running={sim.running} />
              <Bar value={sim.fuel} max={100} label="Fuel reserve" unit="%" warn={0.15} lowWarn color="#a3e635" />
              <Bar value={sim.coolant} max={130} label="Coolant temp" unit="°C" warn={0.82} color="#38bdf8" />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-slate-500">
                    <Battery size={11} className="text-cyan-400" /> Battery
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-200">{sim.battery.toFixed(1)} V</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-slate-500">
                    <Gauge size={11} className="text-amber-400" /> Oil press
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-200">{sim.oilPressure.toFixed(1)} bar</div>
                </div>
              </div>
            </div>

            <GaugeDial value={sim.rpm} max={8000} label="Engine" unit="rpm" size={235} redline={0.85} color="#f59e0b" />
          </div>

          {/* Integrated Vitals & 4-Corner TPMS Strip */}
          <div className="qnx-vitals-strip border-t border-slate-800/80 pt-3">
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2">
              <div className="text-[9px] uppercase tracking-widest text-slate-500">Trip distance</div>
              <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-300">{(sim.distance / 10).toFixed(2)} km</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2">
              <div className="text-[9px] uppercase tracking-widest text-slate-500">Odometer</div>
              <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-200">{vehicle.odometer_km.toFixed(1)} km</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-slate-500">
                <Thermometer size={10} /> Ambient / Avg TPMS
              </div>
              <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-200">{sim.ambient} °C · {avgTire} psi</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
              <div className="mb-1 text-[9px] uppercase tracking-widest text-slate-500">TPMS corners (psi)</div>
              <div className="qnx-tpms-grid text-center font-mono text-[10px] tabular-nums text-emerald-400">
                {sim.tirePressures.map((p, idx) => (
                  <span key={tireCorners[idx]} className="rounded bg-slate-900 px-1 py-0.5">
                    {tireCorners[idx]} {p.toFixed(0)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Controls + Vehicle Systems Row */}
        <div className="qnx-controls-row grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="qnx-panel flex flex-col justify-between rounded-xl border border-slate-800 p-4">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Powertrain &amp; Pedals</span>
                <div className="flex gap-1">
                  {[0, 35, 75, 100].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => { if (!sim.running) sim.start(); sim.setThrottle(preset); }}
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold tabular-nums transition ${
                        Math.round(sim.throttle) === preset
                          ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                          : 'border-slate-700 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              <label className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                <span>Throttle</span>
                <span className="tabular-nums text-cyan-400">{sim.throttle.toFixed(0)}%</span>
              </label>
              <input
                type="range" min={0} max={100} value={sim.throttle}
                onChange={(e) => { if (!sim.running && Number(e.target.value) > 0) sim.start(); sim.setThrottle(Number(e.target.value)); }}
                className="w-full accent-cyan-400"
              />
              <label className="mb-1.5 mt-3 flex justify-between text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                <span>Brake</span>
                <span className="tabular-nums text-red-400">{sim.brake.toFixed(0)}%</span>
              </label>
              <input
                type="range" min={0} max={100} value={sim.brake}
                onChange={(e) => sim.setBrake(Number(e.target.value))}
                className="w-full accent-red-400"
              />
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-widest text-slate-500">Drive profile</div>
              <div className="flex gap-2">
                {(['chill', 'sport', 'offroad'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => sim.setMode(m)}
                    className={`flex-1 rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                      sim.mode === m
                        ? m === 'sport' ? 'border-red-500/60 bg-red-500/10 text-red-300'
                          : m === 'offroad' ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                          : 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                        : 'border-slate-700 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="qnx-panel flex flex-col justify-between rounded-xl border border-slate-800 p-4">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Vehicle Systems</span>
                <span className="text-[9px] uppercase tracking-widest text-slate-500">ECU Active</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {statusLights.map((l) => (
                  <div
                    key={l.label}
                    className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[9px] font-bold uppercase tracking-widest transition ${
                      l.on ? l.cls : 'border-slate-800 text-slate-600'
                    }`}
                  >
                    <Circle size={7} fill="currentColor" />
                    {l.label}
                  </div>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2">
                <button
                  onClick={sim.toggleCruise}
                  className={`rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                    sim.cruise ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300' : 'border-slate-700 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Cruise
                </button>
                <button
                  onClick={sim.toggleHazard}
                  className={`rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                    sim.hazards ? 'border-red-500/60 bg-red-500/10 text-red-300' : 'border-slate-700 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Hazard
                </button>
                <button
                  onClick={sim.toggleHeadlights}
                  className={`rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                    sim.headlights ? 'border-yellow-400/60 bg-yellow-400/10 text-yellow-200' : 'border-slate-700 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Lights
                </button>
                <button
                  onClick={sim.toggleAc}
                  className={`rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                    sim.acOn ? 'border-sky-500/60 bg-sky-500/10 text-sky-300' : 'border-slate-700 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  A/C
                </button>
              </div>
            </div>

            <div className="mt-3 border-t border-slate-800/80 pt-3">
              {sim.cruise ? (
                <div>
                  <label className="mb-1 flex justify-between text-[10px] uppercase tracking-widest text-slate-500">
                    <span>Cruise target</span>
                    <span className="font-semibold tabular-nums text-cyan-400">{sim.targetSpeed} km/h</span>
                  </label>
                  <input
                    type="range" min={30} max={200} value={sim.targetSpeed}
                    onChange={(e) => sim.setCruiseTarget(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-slate-500">
                  <span>Cruise control ready</span>
                  <span className="font-mono text-slate-400">Set target 30–200 km/h</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Prominent 3D Live-Motion Viewer + Sale Condition + Traces */}
      <div className="qnx-col">
        <div className="qnx-viewer-box">
          <CarViewer
            color={vehicle.color}
            speed={sim.speed}
            wheelSpin={sim.speed / 40}
            brake={sim.brake}
            hazards={sim.hazards}
            headlights={sim.headlights}
            mode={sim.mode}
            name={vehicle.name}
            model={vehicle.model}
            preset={preset}
            onPresetChange={setPreset}
            showroomSilver={showroomSilver}
            onToggleSilver={() => setShowroomSilver((s) => !s)}
          />
        </div>

        {/* Sale Condition & Pre-Sale Inspection Test */}
        <div className="qnx-panel rounded-xl border border-slate-800 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CircleCheck size={14} className="text-emerald-400" />
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">
                Sale Condition · <span className="text-emerald-400">{conditionGrade} ({conditionScore}%)</span>
              </span>
            </div>
            <button
              onClick={runSaleTest}
              disabled={saleTestState === 'running'}
              className="flex items-center gap-1.5 rounded-md border border-cyan-500/50 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-60"
            >
              <Activity size={11} />
              {saleTestState === 'running' ? 'Testing…' : saleTestState === 'passed' ? 'Retest Sale' : 'Run Sale Test'}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[9px] uppercase tracking-widest">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-emerald-400">Body Mint</span>
              <span className="rounded border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-emerald-400">Chassis OK</span>
              <span className={`rounded border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 ${batteryOk ? 'text-emerald-400' : 'text-amber-400'}`}>
                HV {sim.battery.toFixed(1)}V
              </span>
              <span className={`rounded border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 ${tiresOk ? 'text-emerald-400' : 'text-amber-400'}`}>
                TPMS {avgTire}
              </span>
            </div>
            <span className={`font-mono ${saleTestState === 'passed' ? 'text-emerald-400' : saleTestState === 'running' ? 'text-cyan-300' : 'text-slate-500'}`}>
              {saleStep}
            </span>
          </div>
        </div>

        <div className="qnx-panel rounded-xl border border-slate-800 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Speed trace · <span className="tabular-nums text-cyan-300">{sim.speed.toFixed(1)} km/h</span>
            </span>
            <span className={`flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-widest ${persisting ? 'text-emerald-400' : 'text-slate-500'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${persisting ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`} />
              {persisting ? 'logging to db' : 'db idle'}
            </span>
          </div>
          <Sparkline data={speedData.slice(-60)} color="#22d3ee" height={60} unit=" km/h" showBadge={false} />

          <div className="mb-2 mt-3 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              RPM trace · <span className="tabular-nums text-amber-300">{sim.rpm} rpm</span>
            </span>
            <span className="text-[9px] uppercase tracking-widest text-slate-500">4 Hz bus</span>
          </div>
          <Sparkline data={rpmData.slice(-60)} color="#f59e0b" height={60} unit="" showBadge={false} />
        </div>

        <div className="qnx-panel flex items-center justify-between rounded-xl border border-slate-800 px-4 py-2.5 text-[10px] uppercase tracking-widest text-slate-400">
          <span className="flex items-center gap-1.5">
            <Car size={13} className="text-cyan-400" /> {vehicle.model}
          </span>
          <span className="font-mono text-slate-400">Render {fps} FPS</span>
        </div>
      </div>
    </div>
  );
}

function GearIndicator({ gear, mode, running }: { gear: number; mode: string; running: boolean }) {
  const display = !running ? 'P' : gear === 0 ? 'N' : gear === -1 ? 'R' : String(gear);
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2">
      <div>
        <div className="text-[9px] uppercase tracking-[0.28em] text-slate-500">Gear</div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{mode}</div>
      </div>
      <span className="text-3xl font-bold tabular-nums text-cyan-300">{display}</span>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, type Vehicle } from '@/lib/supabase';
import { useSim } from '@/lib/simulation';
import { Login, TopBar, MobileTabs, type TabId } from '@/components/Shell';
import { ClusterView } from '@/views/ClusterView';
import { TelemetryView } from '@/views/TelemetryView';
import { DiagnosticsView } from '@/views/DiagnosticsView';
import { ConsoleView } from '@/views/ConsoleView';
import { GarageView } from '@/views/GarageView';
import { ApiView } from '@/views/ApiView';

export default function App() {
  const [session, setSession] = useState<import('@supabase/supabase-js').Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('cluster');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [active, setActive] = useState<Vehicle | null>(null);
  const [persisting, setPersisting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const sampleCounter = useRef(0);

  const sim = useSim();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadVehicles = useCallback(async () => {
    const { data, error } = await supabase
      .from('vehicles')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) return;
    setVehicles(data);
    setActive((prev) => prev ? data.find((v) => v.id === prev.id) ?? data[0] ?? null : data[0] ?? null);
  }, []);

  useEffect(() => {
    if (!session) { setVehicles([]); setActive(null); return; }
    (async () => {
      await supabase.rpc('ensure_starter_vehicle');
      loadVehicles();
    })();
  }, [session, loadVehicles]);

  // sim tick at ~4 Hz
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => {
      sim.tick();
      sampleCounter.current += 1;
      if (sampleCounter.current % 3 === 0) sim.pushSample();
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // persist telemetry every 2 s while engine is running
  useEffect(() => {
    if (!session || !active) return;
    const id = setInterval(async () => {
      const s = useSim.getState();
      if (!s.running) return;
      const batch = s.history.slice(-8).map((t) => ({
        vehicle_id: active.id,
        speed_kph: t.speed_kph,
        rpm: t.rpm,
        battery_v: t.battery_v,
        coolant_c: t.coolant_c,
        fuel_pct: t.fuel_pct,
        throttle_pct: t.throttle_pct,
        tire_pressure_psi: t.tire_pressure_psi,
        gear: t.gear,
      }));
      if (!batch.length) return;
      setPersisting(true);
      const { error } = await supabase.from('telemetry_samples').insert(batch);
      if (!error) {
        setLastSync(new Date().toLocaleTimeString());
        supabase.from('vehicles').update({ odometer_km: active.odometer_km + s.distance / 10 }).eq('id', active.id).then(() => {});
      }
      setPersisting(false);
    }, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, active?.id]);

  const createVehicle = async (name: string, model: string, color: string) => {
    const { data, error } = await supabase
      .from('vehicles')
      .insert({ name, model, color })
      .select()
      .single();
    if (!error && data) {
      setVehicles((v) => [...v, data]);
      setActive(data);
      sim.log('info', 'garage', `vehicle "${name}" registered`);
    }
  };

  const deleteVehicle = async (id: string) => {
    const { error } = await supabase.from('vehicles').delete().eq('id', id);
    if (!error) {
      setVehicles((v) => v.filter((x) => x.id !== id));
      setActive((a) => (a?.id === id ? null : a));
    }
  };

  const syncNow = async () => {
    setSyncing(true);
    await loadVehicles();
    setTimeout(() => setSyncing(false), 600);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#05070b]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500/30 border-t-cyan-400" />
      </div>
    );
  }

  if (!session) {
    return <Login onDone={() => {}} />;
  }

  const signOut = async () => {
    sim.stop();
    await supabase.auth.signOut();
  };

  return (
    <div className="flex h-screen flex-col bg-[#05070b] text-slate-200"
      style={{ backgroundImage: 'radial-gradient(ellipse 50% 40% at 50% -10%, rgba(34,211,238,0.06), transparent)' }}>
      <TopBar
        email={session.user.email ?? ''}
        tab={tab}
        onTab={setTab}
        ignition={sim.ignition}
        onIgnition={() => (sim.running ? sim.stop() : sim.start())}
        onSignOut={signOut}
      />

      <main className="min-h-0 flex-1">
        {!active ? (
          <GarageView
            vehicles={vehicles}
            active={active}
            onSelect={(v) => setActive(v)}
            onCreate={createVehicle}
            onDelete={deleteVehicle}
            syncing={syncing}
            lastSync={lastSync}
          />
        ) : (
          <>
            {tab === 'cluster' && <ClusterView vehicle={active} persisting={persisting} />}
            {tab === 'telemetry' && <TelemetryView />}
            {tab === 'diagnostics' && <DiagnosticsView vehicleId={active.id} />}
            {tab === 'console' && <ConsoleView />}
            {tab === 'api' && <ApiView vehicles={vehicles} />}
            {tab === 'vehicles' && (
              <GarageView
                vehicles={vehicles}
                active={active}
                onSelect={(v) => { setActive(v); setTab('cluster'); }}
                onCreate={createVehicle}
                onDelete={deleteVehicle}
                syncing={syncing}
                lastSync={lastSync}
              />
            )}
          </>
        )}
      </main>

      <MobileTabs tab={tab} onTab={setTab} />
    </div>
  );
}

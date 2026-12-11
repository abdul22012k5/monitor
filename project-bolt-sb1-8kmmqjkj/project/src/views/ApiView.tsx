import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy } from 'lucide-react';
import type { Vehicle } from '@/lib/supabase';

export function ApiView({ vehicles }: { vehicles: Vehicle[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  const sampleVehicle = vehicles[0];
  const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/api`;

  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  const endpoints: { method: string; path: string; desc: string; curl: string }[] = [
    { method: 'GET', path: '/vehicles', desc: 'List your vehicles', curl: `curl -X GET "${base}/vehicles" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'POST', path: '/vehicles', desc: 'Create a vehicle', curl: `curl -X POST "${base}/vehicles" \\\n  -H "Authorization: Bearer $TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Roadster","model":"QNX-X1"}'` },
    { method: 'GET', path: '/vehicles/:id', desc: 'Get one vehicle', curl: `curl "${base}/vehicles/${sampleVehicle?.id ?? ':id'}" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'DELETE', path: '/vehicles/:id', desc: 'Delete a vehicle', curl: `curl -X DELETE "${base}/vehicles/${sampleVehicle?.id ?? ':id'}" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'GET', path: '/vehicles/:id/telemetry?limit=50', desc: 'Recent telemetry samples', curl: `curl "${base}/vehicles/${sampleVehicle?.id ?? ':id'}/telemetry?limit=20" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'POST', path: '/vehicles/:id/telemetry', desc: 'Push a telemetry sample', curl: `curl -X POST "${base}/vehicles/${sampleVehicle?.id ?? ':id'}/telemetry" \\\n  -H "Authorization: Bearer $TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d '{"speed_kph":92,"rpm":3400,"battery_v":13.8,"coolant_c":84,"fuel_pct":62,"throttle_pct":35,"tire_pressure_psi":32.4,"gear":4}'` },
    { method: 'GET', path: '/vehicles/:id/diagnostics', desc: 'Stored trouble codes', curl: `curl "${base}/vehicles/${sampleVehicle?.id ?? ':id'}/diagnostics" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'POST', path: '/vehicles/:id/diagnostics/:dtc/clear', desc: 'Clear a trouble code', curl: `curl -X POST "${base}/vehicles/${sampleVehicle?.id ?? ':id'}/diagnostics/:dtc/clear" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'GET', path: '/vehicles/:id/events', desc: 'System event log', curl: `curl "${base}/vehicles/${sampleVehicle?.id ?? ':id'}/events?limit=100" \\\n  -H "Authorization: Bearer $TOKEN"` },
    { method: 'GET', path: '/stats', desc: 'Fleet-wide summary', curl: `curl "${base}/stats" \\\n  -H "Authorization: Bearer $TOKEN"` },
  ];

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mb-4 flex items-center gap-2">
        <BookOpen size={16} className="text-cyan-400" />
        <div>
          <h2 className="text-lg font-semibold text-slate-200">REST API</h2>
          <p className="text-xs text-slate-500">
            Edge function · authenticate with your Supabase access token (Bearer). All routes are scoped to your account.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {endpoints.map((ep) => {
          const key = `${ep.method}-${ep.path}`;
          return (
            <div key={key} className="rounded-xl border border-slate-800 bg-slate-900/40">
              <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-2.5">
                <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  ep.method === 'GET' ? 'bg-cyan-500/10 text-cyan-300' :
                  ep.method === 'POST' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'
                }`}>
                  {ep.method}
                </span>
                <span className="font-mono text-xs text-slate-300">{ep.path}</span>
                <span className="ml-auto hidden text-xs text-slate-600 sm:block">{ep.desc}</span>
                <button
                  onClick={() => copy(ep.curl, key)}
                  className="rounded p-1 text-slate-500 transition hover:text-cyan-400"
                  title="Copy cURL"
                >
                  {copied === key ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                </button>
              </div>
              <pre className="overflow-x-auto px-4 py-3 font-mono text-[11px] leading-relaxed text-slate-400">{ep.curl}</pre>
            </div>
          );
        })}
      </div>

      <p className="mt-4 rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-500">
        Get a token: sign in to the app, then the access token is in the auth session. In the browser the cockpit uses it automatically.
      </p>
    </div>
  );
}

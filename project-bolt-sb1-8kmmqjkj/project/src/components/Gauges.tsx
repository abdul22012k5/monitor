import { useEffect, useRef, useState } from 'react';

interface GaugeProps {
  value: number;
  max: number;
  label: string;
  unit: string;
  redline?: number;
  size?: number;
  color?: string;
}

export function Gauge({ value, max, label, unit, redline = 0.85, size = 220, color = '#e8edf5' }: GaugeProps) {
  const [display, setDisplay] = useState(value);
  const raf = useRef(0);

  useEffect(() => {
    const step = () => {
      setDisplay((d) => d + (value - d) * 0.25);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);

  const frac = Math.max(0, Math.min(display / max, 1));
  const sweep = 240;
  const start = 150;
  const angle = start + Math.max(frac, 0.002) * sweep;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.4;

  const polar = (a: number, radius: number) => {
    const rad = (a * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const arc = (from: number, to: number, radius: number) => {
    const p1 = polar(from, radius);
    const p2 = polar(to, radius);
    const large = to - from > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${large} 1 ${p2.x} ${p2.y}`;
  };

  const redlineStart = start + redline * sweep;
  const needle = polar(angle, r * 0.86);
  const majorTicks = Array.from({ length: 9 }, (_, i) => start + (i / 8) * sweep);
  const minorTicks = Array.from({ length: 25 }, (_, i) => start + (i / 24) * sweep);

  return (
    <div className="relative select-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="drop-shadow-[0_0_18px_rgba(0,0,0,0.6)]">
        <circle cx={cx} cy={cy} r={r * 1.07} fill="none" stroke="#0f172a" strokeWidth={1} />
        <path d={arc(start, start + sweep, r)} fill="none" stroke="#162032" strokeWidth={size * 0.072} strokeLinecap="round" />
        <path d={arc(start, angle, r)} fill="none" stroke={color} strokeWidth={size * 0.072} strokeLinecap="round" opacity={0.92} />
        {redline < 1 && (
          <path d={arc(redlineStart, start + sweep, r)} fill="none" stroke="#ef4444" strokeWidth={size * 0.072} strokeLinecap="round" opacity={0.5} />
        )}
        {minorTicks.map((t, i) => {
          const p1 = polar(t, r * 0.77);
          const p2 = polar(t, r * 0.82);
          return (
            <line
              key={`m-${i}`}
              x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={i / 24 >= redline ? '#7f1d1d' : '#334155'}
              strokeWidth={1}
            />
          );
        })}
        {majorTicks.map((t, i) => {
          const p1 = polar(t, r * 0.7);
          const p2 = polar(t, r * 0.83);
          return (
            <line
              key={i}
              x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={i / 8 >= redline ? '#ef4444' : '#64748b'}
              strokeWidth={2}
            />
          );
        })}
        <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke="#ff3b30" strokeWidth={3.5} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={6.5} fill="#ff3b30" />
        <circle cx={cx} cy={cy} r={3} fill="#0a0e14" />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-7">
        <span className="text-4xl font-bold tabular-nums tracking-tight text-slate-100" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {Math.round(display)}
        </span>
        <span className="mt-0.5 text-[10px] uppercase tracking-[0.25em] text-slate-500">{unit}</span>
        <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-400/90">{label}</span>
      </div>
    </div>
  );
}

export function Bar({
  value,
  max,
  label,
  unit,
  warn = 0.8,
  lowWarn = false,
  color = '#22d3ee',
}: {
  value: number;
  max: number;
  label: string;
  unit: string;
  warn?: number;
  lowWarn?: boolean;
  color?: string;
}) {
  const frac = Math.max(0, Math.min(value / max, 1));
  const hot = lowWarn ? frac <= warn : frac >= warn;
  return (
    <div className="w-full">
      <div className="mb-1 flex justify-between text-[10px] uppercase tracking-widest">
        <span className="text-slate-500">{label}</span>
        <span className={`font-semibold tabular-nums ${hot ? 'text-red-400' : 'text-slate-300'}`}>
          {value.toFixed(1)}{unit}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${frac * 100}%`, backgroundColor: hot ? '#ef4444' : color }}
        />
      </div>
    </div>
  );
}

export function Sparkline({
  data,
  color = '#22d3ee',
  height = 48,
  unit = '',
  showBadge = true,
}: {
  data: number[];
  color?: string;
  height?: number;
  unit?: string;
  showBadge?: boolean;
}) {
  if (data.length < 2) {
    return (
      <div style={{ height }} className="flex items-center justify-center rounded border border-slate-800/80 bg-slate-950/60 text-[10px] uppercase tracking-widest text-slate-600">
        waiting for telemetry
      </div>
    );
  }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 100;
  const coords = data.map((d, i) => [
    (i / (data.length - 1)) * w,
    height - ((d - min) / range) * (height - 8) - 4,
  ]);
  const pts = coords.map(([x, y]) => `${x},${y}`).join(' ');
  const areaPts = `0,${height} ${pts} ${w},${height}`;
  const last = data[data.length - 1];
  return (
    <div className="relative rounded border border-slate-800/70 bg-slate-950/50 px-1 py-0.5">
      <svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        <line x1="0" y1={height * 0.5} x2={w} y2={height * 0.5} stroke="#1e293b" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        <polygon points={areaPts} fill={color} opacity={0.12} />
        <polyline points={pts} fill="none" stroke={color} strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
      </svg>
      {showBadge && (
        <div className="absolute top-1 right-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] tabular-nums text-slate-300">
          {last.toFixed(1)}{unit}
        </div>
      )}
    </div>
  );
}

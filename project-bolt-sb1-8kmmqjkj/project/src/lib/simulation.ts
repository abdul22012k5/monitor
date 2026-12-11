import { create } from 'zustand';
import { supabase, type TelemetrySample, type SystemEvent } from '@/lib/supabase';

export type DriveMode = 'chill' | 'sport' | 'offroad';
export type IgnitionState = 'off' | 'acc' | 'run';

export interface SimulationState {
  running: boolean;
  ignition: IgnitionState;
  mode: DriveMode;
  speed: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  fuel: number;
  battery: number;
  coolant: number;
  oilPressure: number;
  tirePressures: [number, number, number, number];
  ambient: number;
  headlights: boolean;
  hazards: boolean;
  acOn: boolean;
  fanSpeed: number;
  targetSpeed: number;
  cruise: boolean;
  lap: number;
  lapTime: number;
  bestLap: number;
  distance: number;
  history: TelemetrySample[];
  events: SystemEvent[];
  start: () => void;
  stop: () => void;
  setThrottle: (t: number) => void;
  setBrake: (b: number) => void;
  setMode: (m: DriveMode) => void;
  setIgnition: (s: IgnitionState) => void;
  toggleHazard: () => void;
  toggleHeadlights: () => void;
  toggleAc: () => void;
  setFanSpeed: (f: number) => void;
  toggleCruise: () => void;
  setCruiseTarget: (t: number) => void;
  tick: () => void;
  log: (level: SystemEvent['level'], source: string, message: string) => void;
  pushSample: () => void;
}

let sampleCounter = 0;
let eventSeq = 0;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const modeProfiles: Record<DriveMode, { maxPower: number; shiftUp: number; shiftDown: number; label: string }> = {
  chill: { maxPower: 0.55, shiftUp: 2200, shiftDown: 1100, label: 'CHILL' },
  sport: { maxPower: 1.0, shiftUp: 6800, shiftDown: 3200, label: 'SPORT' },
  offroad: { maxPower: 0.8, shiftUp: 4200, shiftDown: 2000, label: 'OFFROAD' },
};

export const useSim = create<SimulationState>((set, get) => ({
  running: false,
  ignition: 'off',
  mode: 'chill',
  speed: 0,
  rpm: 800,
  gear: 0,
  throttle: 0,
  brake: 0,
  fuel: 92,
  battery: 12.6,
  coolant: 21,
  oilPressure: 0,
  tirePressures: [32.1, 32.3, 31.8, 32.0],
  ambient: 22,
  headlights: true,
  hazards: false,
  acOn: true,
  fanSpeed: 2,
  targetSpeed: 100,
  cruise: false,
  lap: 1,
  lapTime: 0,
  bestLap: 0,
  distance: 0,
  history: [],
  events: [],

  start: () => {
    if (get().running) return;
    set({ running: true, ignition: 'run' });
    get().log('info', 'qnx startup', 'system online - telemetry pipeline active');
  },
  stop: () => {
    set({ running: false, ignition: 'acc', speed: 0, rpm: 0, throttle: 0, brake: 0, cruise: false });
    get().log('info', 'qnx shutdown', 'ignition off - sensors parked');
  },
  setThrottle: (t) => set({ throttle: clamp(t, 0, 100), cruise: false }),
  setBrake: (b) => set({ brake: clamp(b, 0, 100) }),
  setMode: (m) => {
    set({ mode: m });
    get().log('info', 'drive-mode', `switched to ${modeProfiles[m].label}`);
  },
  setIgnition: (s) => {
    set({ ignition: s });
    if (s === 'off') get().stop();
  },
  toggleHazard: () => {
    const next = !get().hazards;
    set({ hazards: next });
    get().log(next ? 'warning' : 'info', 'lighting', next ? 'hazards activated' : 'hazards off');
  },
  toggleHeadlights: () => set({ headlights: !get().headlights }),
  toggleAc: () => set({ acOn: !get().acOn }),
  setFanSpeed: (f) => set({ fanSpeed: clamp(f, 0, 5) }),
  toggleCruise: () => {
    const on = !get().cruise;
    set({ cruise: on });
    if (on) set({ targetSpeed: Math.max(get().speed, 50) });
    get().log('info', 'cruise', on ? `cruise engaged at ${Math.round(get().targetSpeed)} km/h` : 'cruise off');
  },
  setCruiseTarget: (t) => set({ targetSpeed: clamp(t, 30, 200) }),

  log: (level, source, message) => {
    eventSeq += 1;
    const event: SystemEvent = {
      id: `evt-${Date.now()}-${eventSeq}`,
      vehicle_id: 'local',
      level,
      source,
      message,
      created_at: new Date().toISOString(),
    };
    set((s) => ({ events: [event, ...s.events].slice(0, 200) }));
  },

  pushSample: () => {
    const s = get();
    sampleCounter += 1;
    const sample: TelemetrySample = {
      id: `sim-${sampleCounter}`,
      vehicle_id: 'local',
      speed_kph: s.speed,
      rpm: s.rpm,
      battery_v: s.battery,
      coolant_c: s.coolant,
      fuel_pct: s.fuel,
      throttle_pct: s.throttle,
      tire_pressure_psi: (s.tirePressures[0] + s.tirePressures[1] + s.tirePressures[2] + s.tirePressures[3]) / 4,
      gear: s.gear,
      recorded_at: new Date().toISOString(),
    };
    set((st) => ({ history: [...st.history, sample].slice(-180) }));
  },

  tick: () => {
    const s = get();
    if (!s.running) {
      set({ rpm: Math.max(0, s.rpm - 400), speed: Math.max(0, s.speed - 8) });
      return;
    }

    const profile = modeProfiles[s.mode];

    // effective pedal
    let throttle = s.throttle;
    if (s.cruise) {
      const delta = s.targetSpeed - s.speed;
      throttle = clamp(50 + delta * 8, 0, 100 * profile.maxPower);
    }
    const braking = s.brake / 100;

    // physics-ish
    const power = (throttle / 100) * profile.maxPower;
    const drag = 0.0009 * s.speed * s.speed + 0.12;
    const accel = power * 14 - drag - braking * 28;
    let speed = clamp(s.speed + accel * 0.12, 0, 340);

    // gear + rpm
    let gear = s.gear;
    const idle = 780;
    if (speed < 1) {
      gear = 0;
    } else if (gear === 0) {
      gear = 1;
    }
    const gearRatios = [0, 320, 190, 145, 115, 95, 82, 72];
    const ratio = gearRatios[clamp(gear, 1, 7)];
    let rpm = speed > 0 ? clamp(speed * ratio + (throttle > 0 ? 150 : 0), idle, 7800) : idle;

    if (gear > 0) {
      if (rpm > profile.shiftUp && gear < 7) {
        gear += 1;
        rpm = speed * gearRatios[gear];
      } else if (rpm < profile.shiftDown && gear > 1) {
        gear -= 1;
        rpm = speed * gearRatios[gear];
      }
    }
    rpm = clamp(rpm, 0, 8000);

    // fuel + temps
    const fuelBurn = (throttle / 100) * 0.012 + 0.0004 + (s.acOn ? 0.0008 : 0);
    const fuel = clamp(s.fuel - fuelBurn, 0, 100);
    const targetCoolant = 21 + (throttle / 100) * 55 + (speed / 340) * 18 + (s.acOn ? 3 : 0);
    const coolant = s.coolant + (targetCoolant - s.coolant) * 0.04;
    const battery = s.battery + ((s.running ? 13.9 : 12.3) - s.battery) * 0.05;
    const oil = speed > 0 ? clamp(1.2 + (rpm / 7800) * 3.4 + Math.random() * 0.2, 0, 6) : 0;

    const tireWander = () => (Math.random() - 0.5) * 0.06;
    const tires = s.tirePressures.map((p) => clamp(p + tireWander(), 28, 36)) as [number, number, number, number];

    const distance = s.distance + (speed / 3600) * 0.24;
    const lapTime = s.lapTime + 0.24;
    let lap = s.lap;
    let bestLap = s.bestLap;
    if (lapTime >= 30) {
      if (bestLap === 0 || lapTime < bestLap) bestLap = lapTime;
      lap += 1;
      get().log('info', 'lap-timer', `lap ${lap - 1} complete: ${lapTime.toFixed(2)}s`);
      set({ lapTime: 0 });
    }

    set({
      speed,
      rpm: Math.round(rpm),
      gear,
      fuel,
      battery,
      coolant,
      oilPressure: oil,
      tirePressures: tires,
      distance,
      lap,
      lapTime: lapTime >= 30 ? 0 : lapTime,
      bestLap,
    });
  },
}));

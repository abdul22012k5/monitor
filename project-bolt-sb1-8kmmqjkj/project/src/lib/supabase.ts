import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase configuration missing');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Vehicle = {
  id: string;
  user_id?: string;
  name: string;
  model: string;
  color: string;
  odometer_km: number;
  created_at?: string;
};

export type TelemetrySample = {
  id?: string;
  vehicle_id?: string;
  speed_kph: number;
  rpm: number;
  battery_v: number;
  coolant_c: number;
  fuel_pct: number;
  throttle_pct: number;
  tire_pressure_psi: number;
  gear: number;
  recorded_at?: string;
};

export type Diagnostic = {
  id: string;
  vehicle_id: string;
  code: string;
  title: string;
  severity: 'info' | 'warning' | 'critical';
  module: string;
  status: 'active' | 'cleared';
  created_at?: string;
};

export type SystemEvent = {
  id: string;
  vehicle_id: string;
  level: 'info' | 'warning' | 'error';
  source: string;
  message: string;
  created_at?: string;
};

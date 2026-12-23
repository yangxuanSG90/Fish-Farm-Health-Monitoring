export type FarmType = "sea_cage" | "ras";
export type Stage = "hatchery" | "nursery" | "growout" | "broodstock";
export type SignalKind = "water" | "cv" | "env" | "op";

export const STAGES: Stage[] = ["hatchery", "nursery", "growout", "broodstock"];

export const STAGE_LABEL: Record<Stage, string> = {
  hatchery: "Hatchery",
  nursery: "Nursery",
  growout: "Grow-out",
  broodstock: "Broodstock",
};

export type Tone = "good" | "warn" | "bad" | "accent" | "neutral";

export interface Site {
  site_id: string;
  name: string;
  farm_type: FarmType;
  lat?: number;
  lon?: number;
}

export interface Pod {
  pod_id: string;
  site_id: string;
  name: string;
  stage: Stage;
  volume_m3: number;
  stocking_date: string;
  species: string;
  current_count: number;
}

export interface SignalDef {
  signal_id: string;
  name: string;
  unit: string;
  kind: SignalKind;
}

export interface Subscores {
  water: number;
  cv: number;
  growth: number;
}

export interface PodHealth {
  pod_id: string;
  ts: string;
  health_score: number;
  subscores: Subscores;
}

export interface PodWithHealth extends Pod {
  health: PodHealth;
  spark: number[]; // last 60 minutes of health-score
  current_signals: Record<string, number>;
}

export interface BaselineWindow {
  mean: number;
  std: number;
  p05: number;
  p95: number;
}

export interface PodBaselines {
  pod_id: string;
  signals: Record<string, { "1h": BaselineWindow; "24h": BaselineWindow; "7d": BaselineWindow }>;
}

export interface SeriesPoint {
  ts: number; // unix seconds
  value: number;
}

export interface SeriesResponse {
  pod_id: string;
  signal_id: string;
  resolution: "raw" | "1m" | "5m" | "1h";
  points: SeriesPoint[];
  baseline: BaselineWindow;
}

export interface PodEvent {
  ts: number;
  kind:
    | "feed"
    | "mortality"
    | "stocking"
    | "harvest"
    | "net_clean"
    | "pump_cycle"
    | "tide_high"
    | "tide_low"
    | "weather";
  payload: Record<string, unknown>;
}

export interface SignalDefFull extends SignalDef {
  description: string;
  purpose: string;
}

export const SIGNAL_DEFS: SignalDefFull[] = [
  {
    signal_id: "do", name: "Dissolved Oxygen", unit: "mg/L", kind: "water",
    description: "Concentration of oxygen dissolved in the water. Drives respiration; sags overnight when photosynthesis stops.",
    purpose: "DO crashes are the fastest-killing event in a fishery. Detecting an aerator failure or biofilter drift early avoids mortality."
  },
  {
    signal_id: "temp", name: "Temperature", unit: "°C", kind: "water",
    description: "Water temperature. Lags solar radiation by ~2 hours in sea cages, near-flat in RAS.",
    purpose: "Affects DO solubility, metabolism, and disease risk. Sustained excursions from baseline trigger feed-rate adjustments."
  },
  {
    signal_id: "ph", name: "pH", unit: "pH", kind: "water",
    description: "Acidity. Tracks DO closely in sea cages because photosynthesis consumes CO₂.",
    purpose: "Falls during ammonia excursions or biofilter overload; rises during algal blooms. Operationally an early canary."
  },
  {
    signal_id: "salinity", name: "Salinity", unit: "ppt", kind: "water",
    description: "Dissolved salt. Drops with rainfall in sea cages, stable in RAS.",
    purpose: "Sudden drops indicate freshwater intrusion (storms); sudden rises indicate evaporation or pump failure."
  },
  {
    signal_id: "ammonia", name: "Ammonia", unit: "mg/L", kind: "water",
    description: "Total ammonia nitrogen — the primary nitrogenous waste from fish.",
    purpose: "Rising ammonia signals biofilter underperformance or overstocking. Toxic above ~0.5 mg/L for seabass."
  },
  {
    signal_id: "nitrite", name: "Nitrite", unit: "mg/L", kind: "water",
    description: "Intermediate product of biofilter conversion (NH₃ → NO₂⁻ → NO₃⁻).",
    purpose: "Spikes mean the biofilter's second stage is lagging behind the first — methemoglobinemia risk in fish."
  },
  {
    signal_id: "orp", name: "ORP", unit: "mV", kind: "water",
    description: "Oxidation-reduction potential — net oxidative state of the water.",
    purpose: "Drops indicate organic load buildup and reduced disinfection capacity; informs water-change scheduling."
  },
  {
    signal_id: "turbidity", name: "Turbidity", unit: "NTU", kind: "water",
    description: "Suspended particle scattering of light.",
    purpose: "Spikes indicate plankton bloom (DO oscillations follow), feed waste, or stirred sediment from rough handling."
  },
  {
    signal_id: "activity_index", name: "Activity Index", unit: "0-1", kind: "cv",
    description: "Composite of mean swim speed and turning rate from camera computer-vision.",
    purpose: "Drops a day or two before clinical disease signs appear — early behavioral biomarker of stress."
  },
  {
    signal_id: "schooling_tightness", name: "Schooling Tightness", unit: "0-1", kind: "cv",
    description: "Cohesion of the school — average inter-fish distance normalized to pod size.",
    purpose: "Tightens under stress (predator, parasite) or loosens under sedation/disease. Strong RCA contributor."
  },
  {
    signal_id: "surface_gasping", name: "Surface Gasping Rate", unit: "0-1", kind: "cv",
    description: "Fraction of fish near the surface with vertical mouthing (gasping).",
    purpose: "Direct indicator of DO depletion or gill irritation. Even low elevation triggers an oxygen check."
  },
  {
    signal_id: "feeding_response", name: "Feeding Response", unit: "0-1", kind: "cv",
    description: "Vigor and speed of fish converging on feed pellets after a feed event.",
    purpose: "Reduced response in the days before clinical disease signs — a leading welfare indicator."
  },
  {
    signal_id: "body_length_p50", name: "Body Length p50", unit: "cm", kind: "cv",
    description: "Median body length estimated from CV silhouette measurement.",
    purpose: "Tracks growth over the batch lifecycle. FCR + length together reveal feed-conversion problems."
  },
  {
    signal_id: "tide_height", name: "Tide Height", unit: "m", kind: "env",
    description: "Tide level at the cage site (M2 12.4-hour cycle dominant).",
    purpose: "Couples with DO and salinity in sea cages; tide-windowed analysis explains many otherwise-anomalous patterns."
  },
  {
    signal_id: "cloud_cover", name: "Cloud Cover", unit: "0-1", kind: "env",
    description: "Fraction of sky obscured.",
    purpose: "Drives DO photosynthesis amplitude in sea cages; cloudy days have shallower diurnal DO cycles."
  },
];

export const SIGNAL_BY_ID = Object.fromEntries(SIGNAL_DEFS.map(s => [s.signal_id, s])) as Record<string, SignalDefFull>;

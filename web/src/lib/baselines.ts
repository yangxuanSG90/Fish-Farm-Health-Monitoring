import type { FarmType, Stage } from "./types";

export interface BaselineSpec {
  mean: number;
  std: number;
  diurnal_amp: number;
  diurnal_phase_hr: number;
  ar1_rho: number;
  envelope_low: number;
  envelope_high: number;
}

type Key = `${Stage}|${FarmType}|${string}`;
const tbl: Record<Key, BaselineSpec> = {};

function row(stage: Stage, farm: FarmType, sig: string, b: BaselineSpec) {
  tbl[`${stage}|${farm}|${sig}`] = b;
}

// hatchery — RAS only
row("hatchery", "ras", "do",                  { mean: 6.5,  std: 0.30, diurnal_amp: 0.10, diurnal_phase_hr: 14, ar1_rho: 0.92, envelope_low: 5.5,  envelope_high: 7.5 });
row("hatchery", "ras", "temp",                { mean: 28.5, std: 0.20, diurnal_amp: 0.10, diurnal_phase_hr: 15, ar1_rho: 0.95, envelope_low: 27.8, envelope_high: 29.2 });
row("hatchery", "ras", "ph",                  { mean: 7.80, std: 0.10, diurnal_amp: 0.04, diurnal_phase_hr: 14, ar1_rho: 0.90, envelope_low: 7.55, envelope_high: 8.05 });
row("hatchery", "ras", "salinity",            { mean: 28.0, std: 0.50, diurnal_amp: 0.10, diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 26.5, envelope_high: 29.5 });
row("hatchery", "ras", "ammonia",             { mean: 0.05, std: 0.02, diurnal_amp: 0.01, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0,  envelope_high: 0.20 });
row("hatchery", "ras", "nitrite",             { mean: 0.02, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0, envelope_high: 0.10 });
row("hatchery", "ras", "orp",                 { mean: 320,  std: 20,   diurnal_amp: 5,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 270,  envelope_high: 370 });
row("hatchery", "ras", "turbidity",           { mean: 1.0,  std: 0.30, diurnal_amp: 0.20, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.4,  envelope_high: 2.0 });
row("hatchery", "ras", "activity_index",      { mean: 0.40, std: 0.05, diurnal_amp: 0.10, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.20, envelope_high: 0.65 });
row("hatchery", "ras", "schooling_tightness", { mean: 0.50, std: 0.05, diurnal_amp: 0.04, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.30, envelope_high: 0.70 });
row("hatchery", "ras", "surface_gasping",     { mean: 0.03, std: 0.02, diurnal_amp: 0.02, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.12 });
row("hatchery", "ras", "feeding_response",    { mean: 0.20, std: 0.05, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.50, envelope_low: 0.05, envelope_high: 0.55 });
row("hatchery", "ras", "body_length_p50",     { mean: 0.4,  std: 0.05, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 0.30, envelope_high: 0.55 });

// nursery — sea_cage
row("nursery", "sea_cage", "do",                  { mean: 6.0,  std: 0.40, diurnal_amp: 1.20, diurnal_phase_hr: 14, ar1_rho: 0.88, envelope_low: 4.5,  envelope_high: 7.6 });
row("nursery", "sea_cage", "temp",                { mean: 28.5, std: 0.50, diurnal_amp: 0.80, diurnal_phase_hr: 15, ar1_rho: 0.92, envelope_low: 27.0, envelope_high: 30.2 });
row("nursery", "sea_cage", "ph",                  { mean: 7.85, std: 0.12, diurnal_amp: 0.10, diurnal_phase_hr: 14, ar1_rho: 0.88, envelope_low: 7.5,  envelope_high: 8.2 });
row("nursery", "sea_cage", "salinity",            { mean: 29.5, std: 1.00, diurnal_amp: 0.40, diurnal_phase_hr: 12, ar1_rho: 0.92, envelope_low: 27.5, envelope_high: 31.5 });
row("nursery", "sea_cage", "ammonia",             { mean: 0.10, std: 0.04, diurnal_amp: 0.02, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.30 });
row("nursery", "sea_cage", "nitrite",             { mean: 0.04, std: 0.02, diurnal_amp: 0.01, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.12 });
row("nursery", "sea_cage", "orp",                 { mean: 300,  std: 25,   diurnal_amp: 8,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 240,  envelope_high: 360 });
row("nursery", "sea_cage", "turbidity",           { mean: 2.5,  std: 0.60, diurnal_amp: 0.40, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 1.0,  envelope_high: 4.5 });
row("nursery", "sea_cage", "activity_index",      { mean: 0.55, std: 0.07, diurnal_amp: 0.18, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.30, envelope_high: 0.85 });
row("nursery", "sea_cage", "schooling_tightness", { mean: 0.70, std: 0.06, diurnal_amp: 0.05, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.50, envelope_high: 0.88 });
row("nursery", "sea_cage", "surface_gasping",     { mean: 0.04, std: 0.02, diurnal_amp: 0.03, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.15 });
row("nursery", "sea_cage", "feeding_response",    { mean: 0.30, std: 0.07, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.10, envelope_high: 0.70 });
row("nursery", "sea_cage", "body_length_p50",     { mean: 3.5,  std: 0.30, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 2.5,  envelope_high: 4.5 });
row("nursery", "sea_cage", "tide_height",         { mean: 1.6,  std: 0.05, diurnal_amp: 0.90, diurnal_phase_hr: 6,  ar1_rho: 0.95, envelope_low: 0.2,  envelope_high: 3.0 });
row("nursery", "sea_cage", "cloud_cover",         { mean: 0.45, std: 0.20, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 0.0,  envelope_high: 1.0 });

// nursery — RAS
row("nursery", "ras", "do",                  { mean: 6.2,  std: 0.30, diurnal_amp: 0.20, diurnal_phase_hr: 14, ar1_rho: 0.92, envelope_low: 5.2,  envelope_high: 7.4 });
row("nursery", "ras", "temp",                { mean: 28.0, std: 0.25, diurnal_amp: 0.15, diurnal_phase_hr: 15, ar1_rho: 0.94, envelope_low: 27.2, envelope_high: 28.9 });
row("nursery", "ras", "ph",                  { mean: 7.75, std: 0.10, diurnal_amp: 0.05, diurnal_phase_hr: 14, ar1_rho: 0.90, envelope_low: 7.45, envelope_high: 8.0 });
row("nursery", "ras", "salinity",            { mean: 28.0, std: 0.50, diurnal_amp: 0.10, diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 26.5, envelope_high: 29.5 });
row("nursery", "ras", "ammonia",             { mean: 0.08, std: 0.03, diurnal_amp: 0.01, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0,  envelope_high: 0.25 });
row("nursery", "ras", "nitrite",             { mean: 0.03, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0, envelope_high: 0.10 });
row("nursery", "ras", "orp",                 { mean: 310,  std: 22,   diurnal_amp: 6,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 250,  envelope_high: 370 });
row("nursery", "ras", "turbidity",           { mean: 1.5,  std: 0.40, diurnal_amp: 0.20, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.5,  envelope_high: 3.0 });
row("nursery", "ras", "activity_index",      { mean: 0.55, std: 0.06, diurnal_amp: 0.15, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.30, envelope_high: 0.80 });
row("nursery", "ras", "schooling_tightness", { mean: 0.72, std: 0.05, diurnal_amp: 0.05, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.55, envelope_high: 0.88 });
row("nursery", "ras", "surface_gasping",     { mean: 0.03, std: 0.02, diurnal_amp: 0.02, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.12 });
row("nursery", "ras", "feeding_response",    { mean: 0.32, std: 0.07, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.10, envelope_high: 0.72 });
row("nursery", "ras", "body_length_p50",     { mean: 3.6,  std: 0.30, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 2.5,  envelope_high: 4.6 });

// growout — sea_cage
row("growout", "sea_cage", "do",                  { mean: 5.8,  std: 0.60, diurnal_amp: 1.40, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 4.0,  envelope_high: 7.8 });
row("growout", "sea_cage", "temp",                { mean: 29.0, std: 1.00, diurnal_amp: 1.00, diurnal_phase_hr: 15, ar1_rho: 0.92, envelope_low: 27.5, envelope_high: 31.0 });
row("growout", "sea_cage", "ph",                  { mean: 8.00, std: 0.20, diurnal_amp: 0.12, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 7.5,  envelope_high: 8.4 });
row("growout", "sea_cage", "salinity",            { mean: 30.5, std: 1.50, diurnal_amp: 0.60, diurnal_phase_hr: 12, ar1_rho: 0.92, envelope_low: 27.5, envelope_high: 33.0 });
row("growout", "sea_cage", "ammonia",             { mean: 0.08, std: 0.04, diurnal_amp: 0.02, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.28 });
row("growout", "sea_cage", "nitrite",             { mean: 0.03, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0, envelope_high: 0.10 });
row("growout", "sea_cage", "orp",                 { mean: 280,  std: 40,   diurnal_amp: 10,   diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 200,  envelope_high: 360 });
row("growout", "sea_cage", "turbidity",           { mean: 4.0,  std: 1.50, diurnal_amp: 0.80, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 1.5,  envelope_high: 9.0 });
row("growout", "sea_cage", "activity_index",      { mean: 0.50, std: 0.08, diurnal_amp: 0.20, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.20, envelope_high: 0.85 });
row("growout", "sea_cage", "schooling_tightness", { mean: 0.55, std: 0.07, diurnal_amp: 0.06, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.35, envelope_high: 0.78 });
row("growout", "sea_cage", "surface_gasping",     { mean: 0.05, std: 0.03, diurnal_amp: 0.04, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.18 });
row("growout", "sea_cage", "feeding_response",    { mean: 0.35, std: 0.08, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.12, envelope_high: 0.78 });
row("growout", "sea_cage", "body_length_p50",     { mean: 18.0, std: 1.50, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 14.0, envelope_high: 24.0 });
row("growout", "sea_cage", "tide_height",         { mean: 1.6,  std: 0.05, diurnal_amp: 0.90, diurnal_phase_hr: 6,  ar1_rho: 0.95, envelope_low: 0.2,  envelope_high: 3.0 });
row("growout", "sea_cage", "cloud_cover",         { mean: 0.45, std: 0.20, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 0.0,  envelope_high: 1.0 });

// growout — RAS
row("growout", "ras", "do",                  { mean: 6.0,  std: 0.35, diurnal_amp: 0.25, diurnal_phase_hr: 14, ar1_rho: 0.92, envelope_low: 5.0,  envelope_high: 7.2 });
row("growout", "ras", "temp",                { mean: 28.5, std: 0.30, diurnal_amp: 0.18, diurnal_phase_hr: 15, ar1_rho: 0.94, envelope_low: 27.6, envelope_high: 29.4 });
row("growout", "ras", "ph",                  { mean: 7.85, std: 0.12, diurnal_amp: 0.06, diurnal_phase_hr: 14, ar1_rho: 0.90, envelope_low: 7.55, envelope_high: 8.15 });
row("growout", "ras", "salinity",            { mean: 29.0, std: 0.50, diurnal_amp: 0.10, diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 27.5, envelope_high: 30.5 });
row("growout", "ras", "ammonia",             { mean: 0.09, std: 0.03, diurnal_amp: 0.01, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0,  envelope_high: 0.28 });
row("growout", "ras", "nitrite",             { mean: 0.03, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0, envelope_high: 0.10 });
row("growout", "ras", "orp",                 { mean: 300,  std: 25,   diurnal_amp: 8,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 240,  envelope_high: 360 });
row("growout", "ras", "turbidity",           { mean: 2.0,  std: 0.50, diurnal_amp: 0.30, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.8,  envelope_high: 3.5 });
row("growout", "ras", "activity_index",      { mean: 0.48, std: 0.07, diurnal_amp: 0.16, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.25, envelope_high: 0.78 });
row("growout", "ras", "schooling_tightness", { mean: 0.60, std: 0.06, diurnal_amp: 0.05, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.42, envelope_high: 0.80 });
row("growout", "ras", "surface_gasping",     { mean: 0.04, std: 0.02, diurnal_amp: 0.02, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.14 });
row("growout", "ras", "feeding_response",    { mean: 0.36, std: 0.07, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.14, envelope_high: 0.76 });
row("growout", "ras", "body_length_p50",     { mean: 18.5, std: 1.40, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 14.5, envelope_high: 24.0 });

// broodstock — sea_cage
row("broodstock", "sea_cage", "do",                  { mean: 6.2,  std: 0.35, diurnal_amp: 1.00, diurnal_phase_hr: 14, ar1_rho: 0.90, envelope_low: 4.8,  envelope_high: 7.6 });
row("broodstock", "sea_cage", "temp",                { mean: 28.5, std: 0.40, diurnal_amp: 0.60, diurnal_phase_hr: 15, ar1_rho: 0.93, envelope_low: 27.5, envelope_high: 30.0 });
row("broodstock", "sea_cage", "ph",                  { mean: 7.95, std: 0.12, diurnal_amp: 0.10, diurnal_phase_hr: 14, ar1_rho: 0.88, envelope_low: 7.65, envelope_high: 8.25 });
row("broodstock", "sea_cage", "salinity",            { mean: 30.0, std: 0.80, diurnal_amp: 0.40, diurnal_phase_hr: 12, ar1_rho: 0.92, envelope_low: 28.0, envelope_high: 32.0 });
row("broodstock", "sea_cage", "ammonia",             { mean: 0.07, std: 0.03, diurnal_amp: 0.02, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.22 });
row("broodstock", "sea_cage", "nitrite",             { mean: 0.03, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.0, envelope_high: 0.10 });
row("broodstock", "sea_cage", "orp",                 { mean: 300,  std: 25,   diurnal_amp: 8,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 240,  envelope_high: 360 });
row("broodstock", "sea_cage", "turbidity",           { mean: 3.0,  std: 0.80, diurnal_amp: 0.40, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 1.2,  envelope_high: 6.0 });
row("broodstock", "sea_cage", "activity_index",      { mean: 0.35, std: 0.05, diurnal_amp: 0.10, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.18, envelope_high: 0.55 });
row("broodstock", "sea_cage", "schooling_tightness", { mean: 0.42, std: 0.05, diurnal_amp: 0.04, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.25, envelope_high: 0.62 });
row("broodstock", "sea_cage", "surface_gasping",     { mean: 0.03, std: 0.02, diurnal_amp: 0.02, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.10 });
row("broodstock", "sea_cage", "feeding_response",    { mean: 0.25, std: 0.06, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.10, envelope_high: 0.55 });
row("broodstock", "sea_cage", "body_length_p50",     { mean: 52.0, std: 3.50, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 42.0, envelope_high: 62.0 });
row("broodstock", "sea_cage", "tide_height",         { mean: 1.6,  std: 0.05, diurnal_amp: 0.90, diurnal_phase_hr: 6,  ar1_rho: 0.95, envelope_low: 0.2,  envelope_high: 3.0 });
row("broodstock", "sea_cage", "cloud_cover",         { mean: 0.45, std: 0.20, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 0.0,  envelope_high: 1.0 });

// broodstock — RAS
row("broodstock", "ras", "do",                  { mean: 6.3,  std: 0.30, diurnal_amp: 0.18, diurnal_phase_hr: 14, ar1_rho: 0.92, envelope_low: 5.3,  envelope_high: 7.4 });
row("broodstock", "ras", "temp",                { mean: 27.5, std: 0.25, diurnal_amp: 0.10, diurnal_phase_hr: 15, ar1_rho: 0.95, envelope_low: 26.8, envelope_high: 28.4 });
row("broodstock", "ras", "ph",                  { mean: 7.85, std: 0.10, diurnal_amp: 0.04, diurnal_phase_hr: 14, ar1_rho: 0.90, envelope_low: 7.55, envelope_high: 8.10 });
row("broodstock", "ras", "salinity",            { mean: 28.5, std: 0.50, diurnal_amp: 0.10, diurnal_phase_hr: 12, ar1_rho: 0.95, envelope_low: 27.0, envelope_high: 30.0 });
row("broodstock", "ras", "ammonia",             { mean: 0.06, std: 0.02, diurnal_amp: 0.01, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0,  envelope_high: 0.20 });
row("broodstock", "ras", "nitrite",             { mean: 0.02, std: 0.01, diurnal_amp: 0.005, diurnal_phase_hr: 18, ar1_rho: 0.85, envelope_low: 0.0, envelope_high: 0.08 });
row("broodstock", "ras", "orp",                 { mean: 315,  std: 22,   diurnal_amp: 6,    diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 255,  envelope_high: 370 });
row("broodstock", "ras", "turbidity",           { mean: 1.5,  std: 0.40, diurnal_amp: 0.20, diurnal_phase_hr: 18, ar1_rho: 0.80, envelope_low: 0.5,  envelope_high: 3.0 });
row("broodstock", "ras", "activity_index",      { mean: 0.36, std: 0.05, diurnal_amp: 0.10, diurnal_phase_hr: 13, ar1_rho: 0.85, envelope_low: 0.18, envelope_high: 0.55 });
row("broodstock", "ras", "schooling_tightness", { mean: 0.45, std: 0.05, diurnal_amp: 0.04, diurnal_phase_hr: 14, ar1_rho: 0.85, envelope_low: 0.28, envelope_high: 0.62 });
row("broodstock", "ras", "surface_gasping",     { mean: 0.03, std: 0.02, diurnal_amp: 0.02, diurnal_phase_hr: 6,  ar1_rho: 0.80, envelope_low: 0.0,  envelope_high: 0.10 });
row("broodstock", "ras", "feeding_response",    { mean: 0.27, std: 0.06, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.55, envelope_low: 0.10, envelope_high: 0.58 });
row("broodstock", "ras", "body_length_p50",     { mean: 53.0, std: 3.20, diurnal_amp: 0.0,  diurnal_phase_hr: 12, ar1_rho: 0.99, envelope_low: 43.0, envelope_high: 62.0 });

export function lookupBaseline(stage: Stage, farm: FarmType, signal: string): BaselineSpec | undefined {
  return tbl[`${stage}|${farm}|${signal}`];
}

export function applicableSignals(stage: Stage, farm: FarmType): string[] {
  const out: string[] = [];
  for (const k of Object.keys(tbl)) {
    const [s, f, sig] = k.split("|");
    if (s === stage && f === farm) out.push(sig);
  }
  return Array.from(new Set(out));
}

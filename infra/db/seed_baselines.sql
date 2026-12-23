-- baseline_spec rows: (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high)
-- Phase hours are in 24h local time at which the diurnal cycle peaks.

-- Hatchery (RAS only)
INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('hatchery', 'ras', 'do',                 6.5,   0.30, 0.10, 14, 0.92, 5.5,  7.5),
  ('hatchery', 'ras', 'temp',               28.5,  0.20, 0.10, 15, 0.95, 27.8, 29.2),
  ('hatchery', 'ras', 'ph',                 7.80,  0.10, 0.04, 14, 0.90, 7.55, 8.05),
  ('hatchery', 'ras', 'salinity',           28.0,  0.50, 0.10, 12, 0.95, 26.5, 29.5),
  ('hatchery', 'ras', 'ammonia',            0.05,  0.02, 0.01, 18, 0.85, 0.0,  0.20),
  ('hatchery', 'ras', 'nitrite',            0.02,  0.01, 0.005,18, 0.85, 0.0,  0.10),
  ('hatchery', 'ras', 'orp',                320,   20,   5,    14, 0.85, 270,  370),
  ('hatchery', 'ras', 'turbidity',          1.0,   0.30, 0.20, 18, 0.80, 0.4,  2.0),
  ('hatchery', 'ras', 'activity_index',     0.40,  0.05, 0.10, 13, 0.85, 0.20, 0.65),
  ('hatchery', 'ras', 'schooling_tightness',0.50,  0.05, 0.04, 14, 0.85, 0.30, 0.70),
  ('hatchery', 'ras', 'surface_gasping',    0.03,  0.02, 0.02, 6,  0.80, 0.0,  0.12),
  ('hatchery', 'ras', 'feeding_response',   0.20,  0.05, 0.0,  12, 0.50, 0.05, 0.55),
  ('hatchery', 'ras', 'body_length_p50',    0.4,   0.05, 0.0,  12, 0.99, 0.30, 0.55);

-- Nursery (both farm types)
INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('nursery', 'sea_cage', 'do',                 6.0,   0.40, 1.20, 14, 0.88, 4.5,  7.6),
  ('nursery', 'sea_cage', 'temp',               28.5,  0.50, 0.80, 15, 0.92, 27.0, 30.2),
  ('nursery', 'sea_cage', 'ph',                 7.85,  0.12, 0.10, 14, 0.88, 7.5,  8.2),
  ('nursery', 'sea_cage', 'salinity',           29.5,  1.00, 0.40, 12, 0.92, 27.5, 31.5),
  ('nursery', 'sea_cage', 'ammonia',            0.10,  0.04, 0.02, 18, 0.80, 0.0,  0.30),
  ('nursery', 'sea_cage', 'nitrite',            0.04,  0.02, 0.01, 18, 0.80, 0.0,  0.12),
  ('nursery', 'sea_cage', 'orp',                300,   25,   8,    14, 0.85, 240,  360),
  ('nursery', 'sea_cage', 'turbidity',          2.5,   0.60, 0.40, 18, 0.80, 1.0,  4.5),
  ('nursery', 'sea_cage', 'activity_index',     0.55,  0.07, 0.18, 13, 0.85, 0.30, 0.85),
  ('nursery', 'sea_cage', 'schooling_tightness',0.70,  0.06, 0.05, 14, 0.85, 0.50, 0.88),
  ('nursery', 'sea_cage', 'surface_gasping',    0.04,  0.02, 0.03, 6,  0.80, 0.0,  0.15),
  ('nursery', 'sea_cage', 'feeding_response',   0.30,  0.07, 0.0,  12, 0.55, 0.10, 0.70),
  ('nursery', 'sea_cage', 'body_length_p50',    3.5,   0.30, 0.0,  12, 0.99, 2.5,  4.5),
  ('nursery', 'sea_cage', 'tide_height',        1.6,   0.05, 0.90, 6,  0.95, 0.2,  3.0),
  ('nursery', 'sea_cage', 'cloud_cover',        0.45,  0.20, 0.0,  12, 0.95, 0.0,  1.0);

INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('nursery', 'ras', 'do',                 6.2,   0.30, 0.20, 14, 0.92, 5.2,  7.4),
  ('nursery', 'ras', 'temp',               28.0,  0.25, 0.15, 15, 0.94, 27.2, 28.9),
  ('nursery', 'ras', 'ph',                 7.75,  0.10, 0.05, 14, 0.90, 7.45, 8.0),
  ('nursery', 'ras', 'salinity',           28.0,  0.50, 0.10, 12, 0.95, 26.5, 29.5),
  ('nursery', 'ras', 'ammonia',            0.08,  0.03, 0.01, 18, 0.85, 0.0,  0.25),
  ('nursery', 'ras', 'nitrite',            0.03,  0.01, 0.005,18, 0.85, 0.0,  0.10),
  ('nursery', 'ras', 'orp',                310,   22,   6,    14, 0.85, 250,  370),
  ('nursery', 'ras', 'turbidity',          1.5,   0.40, 0.20, 18, 0.80, 0.5,  3.0),
  ('nursery', 'ras', 'activity_index',     0.55,  0.06, 0.15, 13, 0.85, 0.30, 0.80),
  ('nursery', 'ras', 'schooling_tightness',0.72,  0.05, 0.05, 14, 0.85, 0.55, 0.88),
  ('nursery', 'ras', 'surface_gasping',    0.03,  0.02, 0.02, 6,  0.80, 0.0,  0.12),
  ('nursery', 'ras', 'feeding_response',   0.32,  0.07, 0.0,  12, 0.55, 0.10, 0.72),
  ('nursery', 'ras', 'body_length_p50',    3.6,   0.30, 0.0,  12, 0.99, 2.5,  4.6);

-- Grow-out (both)
INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('growout', 'sea_cage', 'do',                 5.8,   0.60, 1.40, 14, 0.85, 4.0,  7.8),
  ('growout', 'sea_cage', 'temp',               29.0,  1.00, 1.00, 15, 0.92, 27.5, 31.0),
  ('growout', 'sea_cage', 'ph',                 8.00,  0.20, 0.12, 14, 0.85, 7.5,  8.4),
  ('growout', 'sea_cage', 'salinity',           30.5,  1.50, 0.60, 12, 0.92, 27.5, 33.0),
  ('growout', 'sea_cage', 'ammonia',            0.08,  0.04, 0.02, 18, 0.80, 0.0,  0.28),
  ('growout', 'sea_cage', 'nitrite',            0.03,  0.01, 0.005,18, 0.80, 0.0,  0.10),
  ('growout', 'sea_cage', 'orp',                280,   40,   10,   14, 0.85, 200,  360),
  ('growout', 'sea_cage', 'turbidity',          4.0,   1.50, 0.80, 18, 0.80, 1.5,  9.0),
  ('growout', 'sea_cage', 'activity_index',     0.50,  0.08, 0.20, 13, 0.85, 0.20, 0.85),
  ('growout', 'sea_cage', 'schooling_tightness',0.55,  0.07, 0.06, 14, 0.85, 0.35, 0.78),
  ('growout', 'sea_cage', 'surface_gasping',    0.05,  0.03, 0.04, 6,  0.80, 0.0,  0.18),
  ('growout', 'sea_cage', 'feeding_response',   0.35,  0.08, 0.0,  12, 0.55, 0.12, 0.78),
  ('growout', 'sea_cage', 'body_length_p50',    18.0,  1.50, 0.0,  12, 0.99, 14.0, 24.0),
  ('growout', 'sea_cage', 'tide_height',        1.6,   0.05, 0.90, 6,  0.95, 0.2,  3.0),
  ('growout', 'sea_cage', 'cloud_cover',        0.45,  0.20, 0.0,  12, 0.95, 0.0,  1.0);

INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('growout', 'ras', 'do',                 6.0,   0.35, 0.25, 14, 0.92, 5.0,  7.2),
  ('growout', 'ras', 'temp',               28.5,  0.30, 0.18, 15, 0.94, 27.6, 29.4),
  ('growout', 'ras', 'ph',                 7.85,  0.12, 0.06, 14, 0.90, 7.55, 8.15),
  ('growout', 'ras', 'salinity',           29.0,  0.50, 0.10, 12, 0.95, 27.5, 30.5),
  ('growout', 'ras', 'ammonia',            0.09,  0.03, 0.01, 18, 0.85, 0.0,  0.28),
  ('growout', 'ras', 'nitrite',            0.03,  0.01, 0.005,18, 0.85, 0.0,  0.10),
  ('growout', 'ras', 'orp',                300,   25,   8,    14, 0.85, 240,  360),
  ('growout', 'ras', 'turbidity',          2.0,   0.50, 0.30, 18, 0.80, 0.8,  3.5),
  ('growout', 'ras', 'activity_index',     0.48,  0.07, 0.16, 13, 0.85, 0.25, 0.78),
  ('growout', 'ras', 'schooling_tightness',0.60,  0.06, 0.05, 14, 0.85, 0.42, 0.80),
  ('growout', 'ras', 'surface_gasping',    0.04,  0.02, 0.02, 6,  0.80, 0.0,  0.14),
  ('growout', 'ras', 'feeding_response',   0.36,  0.07, 0.0,  12, 0.55, 0.14, 0.76),
  ('growout', 'ras', 'body_length_p50',    18.5,  1.40, 0.0,  12, 0.99, 14.5, 24.0);

-- Broodstock (both)
INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('broodstock', 'sea_cage', 'do',                 6.2,   0.35, 1.00, 14, 0.90, 4.8,  7.6),
  ('broodstock', 'sea_cage', 'temp',               28.5,  0.40, 0.60, 15, 0.93, 27.5, 30.0),
  ('broodstock', 'sea_cage', 'ph',                 7.95,  0.12, 0.10, 14, 0.88, 7.65, 8.25),
  ('broodstock', 'sea_cage', 'salinity',           30.0,  0.80, 0.40, 12, 0.92, 28.0, 32.0),
  ('broodstock', 'sea_cage', 'ammonia',            0.07,  0.03, 0.02, 18, 0.80, 0.0,  0.22),
  ('broodstock', 'sea_cage', 'nitrite',            0.03,  0.01, 0.005,18, 0.80, 0.0,  0.10),
  ('broodstock', 'sea_cage', 'orp',                300,   25,   8,    14, 0.85, 240,  360),
  ('broodstock', 'sea_cage', 'turbidity',          3.0,   0.80, 0.40, 18, 0.80, 1.2,  6.0),
  ('broodstock', 'sea_cage', 'activity_index',     0.35,  0.05, 0.10, 13, 0.85, 0.18, 0.55),
  ('broodstock', 'sea_cage', 'schooling_tightness',0.42,  0.05, 0.04, 14, 0.85, 0.25, 0.62),
  ('broodstock', 'sea_cage', 'surface_gasping',    0.03,  0.02, 0.02, 6,  0.80, 0.0,  0.10),
  ('broodstock', 'sea_cage', 'feeding_response',   0.25,  0.06, 0.0,  12, 0.55, 0.10, 0.55),
  ('broodstock', 'sea_cage', 'body_length_p50',    52.0,  3.50, 0.0,  12, 0.99, 42.0, 62.0),
  ('broodstock', 'sea_cage', 'tide_height',        1.6,   0.05, 0.90, 6,  0.95, 0.2,  3.0),
  ('broodstock', 'sea_cage', 'cloud_cover',        0.45,  0.20, 0.0,  12, 0.95, 0.0,  1.0);

INSERT INTO baseline_spec (stage, farm_type, signal_id, mean, std, diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high) VALUES
  ('broodstock', 'ras', 'do',                 6.3,   0.30, 0.18, 14, 0.92, 5.3,  7.4),
  ('broodstock', 'ras', 'temp',               27.5,  0.25, 0.10, 15, 0.95, 26.8, 28.4),
  ('broodstock', 'ras', 'ph',                 7.85,  0.10, 0.04, 14, 0.90, 7.55, 8.10),
  ('broodstock', 'ras', 'salinity',           28.5,  0.50, 0.10, 12, 0.95, 27.0, 30.0),
  ('broodstock', 'ras', 'ammonia',            0.06,  0.02, 0.01, 18, 0.85, 0.0,  0.20),
  ('broodstock', 'ras', 'nitrite',            0.02,  0.01, 0.005,18, 0.85, 0.0,  0.08),
  ('broodstock', 'ras', 'orp',                315,   22,   6,    14, 0.85, 255,  370),
  ('broodstock', 'ras', 'turbidity',          1.5,   0.40, 0.20, 18, 0.80, 0.5,  3.0),
  ('broodstock', 'ras', 'activity_index',     0.36,  0.05, 0.10, 13, 0.85, 0.18, 0.55),
  ('broodstock', 'ras', 'schooling_tightness',0.45,  0.05, 0.04, 14, 0.85, 0.28, 0.62),
  ('broodstock', 'ras', 'surface_gasping',    0.03,  0.02, 0.02, 6,  0.80, 0.0,  0.10),
  ('broodstock', 'ras', 'feeding_response',   0.27,  0.06, 0.0,  12, 0.55, 0.10, 0.58),
  ('broodstock', 'ras', 'body_length_p50',    53.0,  3.20, 0.0,  12, 0.99, 43.0, 62.0);

CREATE EXTENSION IF NOT EXISTS timescaledb;

CREATE TYPE farm_type AS ENUM ('sea_cage', 'ras');
CREATE TYPE stage AS ENUM ('hatchery', 'nursery', 'growout', 'broodstock');
CREATE TYPE signal_kind AS ENUM ('water', 'cv', 'env', 'op');
CREATE TYPE event_kind AS ENUM (
  'feed', 'mortality', 'stocking', 'harvest',
  'net_clean', 'pump_cycle', 'tide_high', 'tide_low', 'weather'
);
CREATE TYPE baseline_window AS ENUM ('1h', '24h', '7d');

CREATE TABLE sites (
  site_id    text PRIMARY KEY,
  name       text NOT NULL,
  farm_type  farm_type NOT NULL,
  lat        double precision,
  lon        double precision,
  tz         text NOT NULL DEFAULT 'Asia/Singapore'
);

CREATE TABLE pods (
  pod_id         text PRIMARY KEY,
  site_id        text NOT NULL REFERENCES sites(site_id),
  name           text NOT NULL,
  stage          stage NOT NULL,
  volume_m3      double precision NOT NULL,
  stocking_date  date NOT NULL,
  species        text NOT NULL,
  current_count  integer NOT NULL
);
CREATE INDEX pods_site_idx ON pods(site_id);
CREATE INDEX pods_stage_idx ON pods(stage);

CREATE TABLE signals (
  signal_id   text PRIMARY KEY,
  name        text NOT NULL,
  unit        text NOT NULL,
  kind        signal_kind NOT NULL,
  description text
);

CREATE TABLE measurements (
  ts         timestamptz NOT NULL,
  pod_id     text NOT NULL REFERENCES pods(pod_id),
  signal_id  text NOT NULL REFERENCES signals(signal_id),
  value      double precision NOT NULL
);
SELECT create_hypertable('measurements', 'ts', chunk_time_interval => interval '1 day');
CREATE UNIQUE INDEX measurements_pk ON measurements (pod_id, signal_id, ts DESC);
CREATE INDEX measurements_signal_ts ON measurements (signal_id, ts DESC);

CREATE MATERIALIZED VIEW measurements_1m
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 minute', ts) AS bucket,
  pod_id,
  signal_id,
  avg(value)  AS avg_value,
  min(value)  AS min_value,
  max(value)  AS max_value,
  count(*)    AS n
FROM measurements
GROUP BY bucket, pod_id, signal_id
WITH NO DATA;

CREATE MATERIALIZED VIEW measurements_5m
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('5 minutes', ts) AS bucket,
  pod_id,
  signal_id,
  avg(value)  AS avg_value,
  min(value)  AS min_value,
  max(value)  AS max_value,
  count(*)    AS n
FROM measurements
GROUP BY bucket, pod_id, signal_id
WITH NO DATA;

CREATE MATERIALIZED VIEW measurements_1h
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 hour', ts) AS bucket,
  pod_id,
  signal_id,
  avg(value)  AS avg_value,
  min(value)  AS min_value,
  max(value)  AS max_value,
  count(*)    AS n
FROM measurements
GROUP BY bucket, pod_id, signal_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('measurements_1m',
  start_offset => INTERVAL '1 day',
  end_offset   => INTERVAL '1 minute',
  schedule_interval => INTERVAL '1 minute');
SELECT add_continuous_aggregate_policy('measurements_5m',
  start_offset => INTERVAL '7 days',
  end_offset   => INTERVAL '5 minutes',
  schedule_interval => INTERVAL '5 minutes');
SELECT add_continuous_aggregate_policy('measurements_1h',
  start_offset => INTERVAL '30 days',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '15 minutes');

CREATE TABLE events (
  event_id  bigserial PRIMARY KEY,
  ts        timestamptz NOT NULL,
  pod_id    text REFERENCES pods(pod_id),
  kind      event_kind NOT NULL,
  payload   jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX events_pod_ts ON events (pod_id, ts DESC);
CREATE INDEX events_kind_ts ON events (kind, ts DESC);

CREATE TABLE baseline_spec (
  spec_id           bigserial PRIMARY KEY,
  stage             stage NOT NULL,
  farm_type         farm_type NOT NULL,
  signal_id         text NOT NULL REFERENCES signals(signal_id),
  mean              double precision NOT NULL,
  std               double precision NOT NULL,
  diurnal_amp       double precision NOT NULL DEFAULT 0,
  diurnal_phase_hr  double precision NOT NULL DEFAULT 14,
  ar1_rho           double precision NOT NULL DEFAULT 0.85,
  envelope_low      double precision NOT NULL,
  envelope_high     double precision NOT NULL,
  UNIQUE (stage, farm_type, signal_id)
);

CREATE TABLE pod_baseline (
  pod_id      text NOT NULL REFERENCES pods(pod_id),
  signal_id   text NOT NULL REFERENCES signals(signal_id),
  window      baseline_window NOT NULL,
  mean        double precision NOT NULL,
  std         double precision NOT NULL,
  p05         double precision NOT NULL,
  p95         double precision NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pod_id, signal_id, window)
);

CREATE TABLE pod_health (
  ts            timestamptz NOT NULL,
  pod_id        text NOT NULL REFERENCES pods(pod_id),
  health_score  double precision NOT NULL,
  subscores     jsonb NOT NULL DEFAULT '{}'::jsonb
);
SELECT create_hypertable('pod_health', 'ts', chunk_time_interval => interval '7 days');
CREATE UNIQUE INDEX pod_health_pk ON pod_health (pod_id, ts DESC);

-- v2 stubs (empty in v1)
CREATE TABLE anomalies (
  anomaly_id  bigserial PRIMARY KEY,
  pod_id      text NOT NULL REFERENCES pods(pod_id),
  ts_start    timestamptz NOT NULL,
  ts_end      timestamptz,
  severity    double precision NOT NULL DEFAULT 0,
  signals     text[] NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'open'
);

CREATE TABLE rca_results (
  anomaly_id          bigint PRIMARY KEY REFERENCES anomalies(anomaly_id),
  ranked_contributors jsonb NOT NULL,
  method              text NOT NULL,
  computed_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE injection_spec (
  injection_id bigserial PRIMARY KEY,
  pod_id       text NOT NULL REFERENCES pods(pod_id),
  signal_id    text NOT NULL REFERENCES signals(signal_id),
  ts_start     timestamptz NOT NULL,
  ts_end       timestamptz NOT NULL,
  profile      jsonb NOT NULL,
  enabled      boolean NOT NULL DEFAULT true
);

INSERT INTO signals (signal_id, name, unit, kind, description) VALUES
  ('do',                 'Dissolved Oxygen',     'mg/L',  'water', 'Dissolved oxygen, photosynthesis-driven diurnal cycle'),
  ('temp',               'Temperature',          '°C',    'water', 'Water temperature'),
  ('ph',                 'pH',                   'pH',    'water', 'Water pH'),
  ('salinity',           'Salinity',             'ppt',   'water', 'Salinity'),
  ('ammonia',            'Ammonia',              'mg/L',  'water', 'Total ammonia nitrogen'),
  ('nitrite',            'Nitrite',              'mg/L',  'water', 'Nitrite-N'),
  ('orp',                'ORP',                  'mV',    'water', 'Oxidation-reduction potential'),
  ('turbidity',          'Turbidity',            'NTU',   'water', 'Turbidity'),
  ('activity_index',     'Activity Index',       '0-1',   'cv',    'Composite swim activity from camera'),
  ('schooling_tightness','Schooling Tightness',  '0-1',   'cv',    'Cohesion of school'),
  ('surface_gasping',    'Surface Gasping Rate', '0-1',   'cv',    'Fraction near surface gasping'),
  ('feeding_response',   'Feeding Response',     '0-1',   'cv',    'Vigor of feeding response'),
  ('body_length_p50',    'Body Length p50',      'cm',    'cv',    'Median body length, growth proxy'),
  ('tide_height',        'Tide Height',          'm',     'env',   'Tide height (sea cages only)'),
  ('cloud_cover',        'Cloud Cover',          '0-1',   'env',   'Cloud cover fraction (sea sites)');

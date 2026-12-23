INSERT INTO sites (site_id, name, farm_type, lat, lon, tz) VALUES
  ('SG-Pulau-Semakau', 'Pulau Semakau Sea Cages',  'sea_cage', 1.2070, 103.7700, 'Asia/Singapore'),
  ('SG-Changi-RAS',    'Changi RAS Facility',      'ras',      1.3917, 103.9890, 'Asia/Singapore'),
  ('SG-Pulau-Ubin',    'Pulau Ubin Sea Cages',     'sea_cage', 1.4090, 103.9590, 'Asia/Singapore');

INSERT INTO pods (pod_id, site_id, name, stage, volume_m3, stocking_date, species, current_count) VALUES
  -- Pulau Semakau (sea cage): 2 nursery + 4 grow-out + 1 broodstock
  ('SEM-N1', 'SG-Pulau-Semakau', 'Nursery 1',     'nursery',    180,  '2026-02-10', 'Asian seabass',  3200),
  ('SEM-N2', 'SG-Pulau-Semakau', 'Nursery 2',     'nursery',    180,  '2026-02-22', 'Asian seabass',  3050),
  ('SEM-G1', 'SG-Pulau-Semakau', 'Grow-out 1',    'growout',    900,  '2025-09-04', 'Asian seabass',  4200),
  ('SEM-G2', 'SG-Pulau-Semakau', 'Grow-out 2',    'growout',    900,  '2025-10-18', 'Asian seabass',  4080),
  ('SEM-G3', 'SG-Pulau-Semakau', 'Grow-out 3',    'growout',    900,  '2025-11-22', 'Asian seabass',  3950),
  ('SEM-G4', 'SG-Pulau-Semakau', 'Grow-out 4',    'growout',    900,  '2026-01-05', 'Asian seabass',  4350),
  ('SEM-B1', 'SG-Pulau-Semakau', 'Broodstock 1',  'broodstock', 600,  '2024-03-15', 'Asian seabass',    42),
  -- Changi RAS: 2 hatchery + 2 nursery + 2 grow-out + 1 broodstock
  ('CHG-H1', 'SG-Changi-RAS', 'Hatchery 1',    'hatchery',    24,  '2026-04-12', 'Asian seabass', 84000),
  ('CHG-H2', 'SG-Changi-RAS', 'Hatchery 2',    'hatchery',    24,  '2026-04-22', 'Asian seabass', 92000),
  ('CHG-N1', 'SG-Changi-RAS', 'Nursery 1',     'nursery',    140, '2026-03-04', 'Asian seabass',  6200),
  ('CHG-N2', 'SG-Changi-RAS', 'Nursery 2',     'nursery',    140, '2026-03-18', 'Asian seabass',  5950),
  ('CHG-G1', 'SG-Changi-RAS', 'Grow-out 1',    'growout',    420, '2025-12-02', 'Asian seabass',  3100),
  ('CHG-G2', 'SG-Changi-RAS', 'Grow-out 2',    'growout',    420, '2026-01-14', 'Asian seabass',  3260),
  ('CHG-B1', 'SG-Changi-RAS', 'Broodstock 1',  'broodstock', 320, '2024-06-22', 'Asian seabass',    28),
  -- Pulau Ubin (sea cage): 1 nursery + 3 grow-out
  ('UBN-N1', 'SG-Pulau-Ubin', 'Nursery 1',  'nursery', 180, '2026-02-26', 'Asian seabass', 3150),
  ('UBN-G1', 'SG-Pulau-Ubin', 'Grow-out 1', 'growout', 900, '2025-10-02', 'Asian seabass', 4060),
  ('UBN-G2', 'SG-Pulau-Ubin', 'Grow-out 2', 'growout', 900, '2025-11-08', 'Asian seabass', 3980),
  ('UBN-G3', 'SG-Pulau-Ubin', 'Grow-out 3', 'growout', 900, '2025-12-20', 'Asian seabass', 4140);

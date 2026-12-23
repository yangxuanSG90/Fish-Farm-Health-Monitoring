import type { Pod, Site, Stage, FarmType } from "./types";

export const SITES: Site[] = [
  { site_id: "SG-Pulau-Semakau", name: "Pulau Ubin · North Cages",   farm_type: "sea_cage", lat: 1.4150, lon: 103.9510 },
  { site_id: "SG-Changi-RAS",    name: "Pulau Ubin · RAS Facility",  farm_type: "ras",      lat: 1.4090, lon: 103.9620 },
  { site_id: "SG-Pulau-Ubin",    name: "Pulau Ubin · South Cages",   farm_type: "sea_cage", lat: 1.4040, lon: 103.9560 },
];

export const PODS: Pod[] = [
  // Pulau Semakau (sea cage): 2 nursery + 4 grow-out + 1 broodstock
  pod("SEM-N1", "SG-Pulau-Semakau", "Nursery 1",     "nursery",    180,  "2026-02-10", 3200),
  pod("SEM-N2", "SG-Pulau-Semakau", "Nursery 2",     "nursery",    180,  "2026-02-22", 3050),
  pod("SEM-G1", "SG-Pulau-Semakau", "Grow-out 1",    "growout",    900,  "2025-09-04", 4200),
  pod("SEM-G2", "SG-Pulau-Semakau", "Grow-out 2",    "growout",    900,  "2025-10-18", 4080),
  pod("SEM-G3", "SG-Pulau-Semakau", "Grow-out 3",    "growout",    900,  "2025-11-22", 3950),
  pod("SEM-G4", "SG-Pulau-Semakau", "Grow-out 4",    "growout",    900,  "2026-01-05", 4350),
  pod("SEM-B1", "SG-Pulau-Semakau", "Broodstock 1",  "broodstock", 600,  "2024-03-15",   42),
  // Changi RAS
  // Two hatchery pods at different cycle phases for demo:
  // CHG-H1 freshly stocked → eggs in incubation; CHG-H2 a couple of days old → yolk-sac larvae.
  pod("CHG-H1", "SG-Changi-RAS", "Hatchery 1",    "hatchery",    24, "2026-05-02", 84000),
  pod("CHG-H2", "SG-Changi-RAS", "Hatchery 2",    "hatchery",    24, "2026-04-30", 92000),
  pod("CHG-N1", "SG-Changi-RAS", "Nursery 1",     "nursery",    140, "2026-03-04",  6200),
  pod("CHG-N2", "SG-Changi-RAS", "Nursery 2",     "nursery",    140, "2026-03-18",  5950),
  pod("CHG-G1", "SG-Changi-RAS", "Grow-out 1",    "growout",    420, "2025-12-02",  3100),
  pod("CHG-G2", "SG-Changi-RAS", "Grow-out 2",    "growout",    420, "2026-01-14",  3260),
  pod("CHG-B1", "SG-Changi-RAS", "Broodstock 1",  "broodstock", 320, "2024-06-22",    28),
  // Pulau Ubin
  pod("UBN-N1", "SG-Pulau-Ubin", "Nursery 1",  "nursery", 180, "2026-02-26", 3150),
  pod("UBN-G1", "SG-Pulau-Ubin", "Grow-out 1", "growout", 900, "2025-10-02", 4060),
  pod("UBN-G2", "SG-Pulau-Ubin", "Grow-out 2", "growout", 900, "2025-11-08", 3980),
  pod("UBN-G3", "SG-Pulau-Ubin", "Grow-out 3", "growout", 900, "2025-12-20", 4140),
];

export const SITE_BY_ID = Object.fromEntries(SITES.map(s => [s.site_id, s])) as Record<string, Site>;
export const POD_BY_ID = Object.fromEntries(PODS.map(p => [p.pod_id, p])) as Record<string, Pod>;

function pod(id: string, site: string, name: string, stage: Stage, vol: number, stocking: string, count: number): Pod {
  const farm = SITES.find(s => s.site_id === site)!.farm_type;
  return { pod_id: id, site_id: site, name, stage, volume_m3: vol, stocking_date: stocking, species: "Asian seabass", current_count: count, ...{} };
}

export function podFarmType(podId: string): FarmType {
  const p = POD_BY_ID[podId];
  return SITE_BY_ID[p.site_id].farm_type;
}

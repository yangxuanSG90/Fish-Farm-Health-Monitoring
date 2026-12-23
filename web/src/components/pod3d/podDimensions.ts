import type { FarmType } from "../../lib/types";

export function computePodDimensions(farmType: FarmType, volumeM3: number) {
  const scale = Math.cbrt(volumeM3);
  if (farmType === "sea_cage") {
    return { kind: "cylinder" as const, radius: scale * 0.55, height: scale * 0.85 };
  }
  return { kind: "box" as const, width: scale * 1.1, depth: scale * 1.0, height: scale * 0.8 };
}

export type PodDimensions = ReturnType<typeof computePodDimensions>;

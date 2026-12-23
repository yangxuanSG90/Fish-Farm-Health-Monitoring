import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { FarmType } from "../../lib/types";
import { computePodDimensions } from "./podDimensions";
import type { PodDimensions } from "./podDimensions";
import { PodContainer } from "./PodContainer";
import { FishSwarm3D, type HoveredFishInfo, type FishFilters, EMPTY_FILTERS } from "./FishSwarm3D";
import { CameraFrustums } from "./CameraFrustums";

function cameraStartPosition(dims: PodDimensions): [number, number, number] {
  const maxExtent =
    dims.kind === "cylinder"
      ? Math.max(dims.radius * 2, dims.height)
      : Math.max(dims.width, dims.depth, dims.height);
  const d = maxExtent * 1.8;
  const cy = dims.height / 2;
  return [d * 0.85, cy + d * 0.6, d * 0.85];
}

function podCenter(dims: PodDimensions): [number, number, number] {
  return [0, dims.height / 2, 0];
}

function WaterSurface({ dims }: { dims: PodDimensions }) {
  const w = dims.kind === "cylinder" ? dims.radius * 2.6 : dims.width * 1.2;
  const d = dims.kind === "cylinder" ? dims.radius * 2.6 : dims.depth * 1.2;
  return (
    <mesh position={[0, dims.height, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial
        color="#1a88cc"
        transparent
        opacity={0.22}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function SceneContent({
  podId,
  dims,
  showCamA,
  showCamB,
  showDetections,
  showDensity,
  frozen,
  filters,
  onHover,
  onCorkscrewCount,
  controlsRef,
}: {
  podId: string;
  dims: PodDimensions;
  showCamA: boolean;
  showCamB: boolean;
  showDetections: boolean;
  showDensity: boolean;
  frozen: boolean;
  filters?: FishFilters;
  onHover?: (info: HoveredFishInfo | null) => void;
  onCorkscrewCount?: (count: number) => void;
  controlsRef: React.RefObject<OrbitControlsImpl>;
}) {
  const center = podCenter(dims);

  return (
    <>
      <color attach="background" args={["#0a0f1e"]} />
      <fog attach="fog" args={["#050918", 80, 350]} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[5, 10, 5]} intensity={1.5} />
      <WaterSurface dims={dims} />
      <PodContainer dims={dims} />
      <FishSwarm3D podId={podId} dims={dims} showDetections={showDetections} showDensity={showDensity} frozen={frozen} filters={filters} onHover={onHover} onCorkscrewCount={onCorkscrewCount} />
      <CameraFrustums dims={dims} showCamA={showCamA} showCamB={showCamB} />
      <OrbitControls
        ref={controlsRef}
        target={center}
        enablePan={false}
        minDistance={1}
        maxDistance={200}
        makeDefault
      />
    </>
  );
}

interface PodSceneProps {
  podId: string;
  farmType: FarmType;
  volumeM3: number;
  showCamA: boolean;
  showCamB: boolean;
  showDetections: boolean;
  showDensity: boolean;
  frozen: boolean;
  filters?: FishFilters;
  onHover?: (info: HoveredFishInfo | null) => void;
  onCorkscrewCount?: (count: number) => void;
  controlsRef: React.RefObject<OrbitControlsImpl>;
}

export default function PodScene({
  podId,
  farmType,
  volumeM3,
  showCamA,
  showCamB,
  showDetections,
  showDensity,
  frozen,
  filters = EMPTY_FILTERS,
  onHover,
  onCorkscrewCount,
  controlsRef,
}: PodSceneProps) {
  const dims = computePodDimensions(farmType, volumeM3);
  const camPos = cameraStartPosition(dims);
  const center = podCenter(dims);

  return (
    <Canvas
      gl={{ antialias: true }}
      camera={{ position: camPos, fov: 50 }}
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <SceneContent
        podId={podId}
        dims={dims}
        showCamA={showCamA}
        showCamB={showCamB}
        showDetections={showDetections}
        showDensity={showDensity}
        frozen={frozen}
        filters={filters}
        onHover={onHover}
        onCorkscrewCount={onCorkscrewCount}
        controlsRef={controlsRef}
      />
    </Canvas>
  );
}

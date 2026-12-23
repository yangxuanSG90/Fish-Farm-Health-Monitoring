import { useMemo, useEffect } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import type { PodDimensions } from "./podDimensions";

interface FrustumGeo {
  solid: THREE.BufferGeometry;
  lines: THREE.BufferGeometry;
}

function buildFrustumGeometry(
  apex: THREE.Vector3,
  target: THREE.Vector3,
  halfAngleDeg: number
): FrustumGeo {
  const dir = target.clone().sub(apex).normalize();
  const depth = apex.distanceTo(target);
  const halfSize = Math.tan((halfAngleDeg * Math.PI) / 180) * depth;

  // Build a stable local frame
  let right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 0.001) {
    right.crossVectors(dir, new THREE.Vector3(0, 0, 1));
  }
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();

  const baseCenter = apex.clone().addScaledVector(dir, depth);
  const corners: THREE.Vector3[] = [
    baseCenter.clone().addScaledVector(right,  halfSize).addScaledVector(up,  halfSize),
    baseCenter.clone().addScaledVector(right, -halfSize).addScaledVector(up,  halfSize),
    baseCenter.clone().addScaledVector(right, -halfSize).addScaledVector(up, -halfSize),
    baseCenter.clone().addScaledVector(right,  halfSize).addScaledVector(up, -halfSize),
  ];

  // Solid — 4 side triangles + 2 base triangles
  const solidVerts: number[] = [];
  for (let i = 0; i < 4; i++) {
    const c0 = corners[i];
    const c1 = corners[(i + 1) % 4];
    solidVerts.push(apex.x, apex.y, apex.z, c0.x, c0.y, c0.z, c1.x, c1.y, c1.z);
  }
  // Base quad as 2 triangles
  solidVerts.push(
    corners[0].x, corners[0].y, corners[0].z,
    corners[1].x, corners[1].y, corners[1].z,
    corners[2].x, corners[2].y, corners[2].z,
    corners[0].x, corners[0].y, corners[0].z,
    corners[2].x, corners[2].y, corners[2].z,
    corners[3].x, corners[3].y, corners[3].z,
  );

  const solid = new THREE.BufferGeometry();
  solid.setAttribute("position", new THREE.Float32BufferAttribute(solidVerts, 3));
  solid.computeVertexNormals();

  // Lines — 4 edges apex→corner + 4 base outline edges
  const lineVerts: number[] = [];
  for (let i = 0; i < 4; i++) {
    lineVerts.push(apex.x, apex.y, apex.z, corners[i].x, corners[i].y, corners[i].z);
  }
  for (let i = 0; i < 4; i++) {
    const c0 = corners[i];
    const c1 = corners[(i + 1) % 4];
    lineVerts.push(c0.x, c0.y, c0.z, c1.x, c1.y, c1.z);
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));

  return { solid, lines };
}

const LABEL_STYLE: React.CSSProperties = {
  fontSize: "0.58rem",
  fontFamily: "ui-monospace, Menlo, monospace",
  fontWeight: 700,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  pointerEvents: "none",
  whiteSpace: "nowrap",
  background: "rgba(10,15,30,0.75)",
  padding: "2px 7px",
  borderRadius: "3px",
};

function Frustum({
  apex,
  target,
  halfAngleDeg,
  color,
  label,
}: {
  apex: THREE.Vector3;
  target: THREE.Vector3;
  halfAngleDeg: number;
  color: string;
  label: string;
}) {
  const geo = useMemo(
    () => buildFrustumGeometry(apex, target, halfAngleDeg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apex.x, apex.y, apex.z, target.x, target.y, target.z, halfAngleDeg]
  );

  useEffect(() => {
    return () => {
      geo.solid.dispose();
      geo.lines.dispose();
    };
  }, [geo]);

  const apexPos: [number, number, number] = [apex.x, apex.y, apex.z];

  return (
    <>
      <mesh geometry={geo.solid}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={geo.lines}>
        <lineBasicMaterial color={color} transparent opacity={0.55} />
      </lineSegments>
      {/* Camera body marker */}
      <mesh position={apexPos}>
        <boxGeometry args={[0.20, 0.14, 0.26]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.5}
          roughness={0.3}
        />
      </mesh>
      {/* Label */}
      <Html center distanceFactor={8} position={apexPos}>
        <div style={{ ...LABEL_STYLE, color, border: `1px solid ${color}`, transform: "translateY(-22px)" }}>
          {label}
        </div>
      </Html>
    </>
  );
}

interface CameraFrustumsProps {
  dims: PodDimensions;
  showCamA: boolean;
  showCamB: boolean;
}

export function CameraFrustums({ dims, showCamA, showCamB }: CameraFrustumsProps) {
  const podCenterY = dims.height / 2;
  const extent =
    dims.kind === "cylinder" ? dims.radius : Math.max(dims.width, dims.depth) / 2;

  const camAApex  = useMemo(() => new THREE.Vector3(0, dims.height + 2.0, 0), [dims.height]);
  const camATarget = useMemo(() => new THREE.Vector3(0, podCenterY, 0), [podCenterY]);

  const camBApex  = useMemo(() => new THREE.Vector3(extent + 2.2, podCenterY, 0), [extent, podCenterY]);
  const camBTarget = useMemo(() => new THREE.Vector3(0, podCenterY, 0), [podCenterY]);

  return (
    <>
      {showCamA && (
        <Frustum
          apex={camAApex}
          target={camATarget}
          halfAngleDeg={40}
          color="#52c7f7"
          label="CAM-A"
        />
      )}
      {showCamB && (
        <Frustum
          apex={camBApex}
          target={camBTarget}
          halfAngleDeg={35}
          color="#3bd59d"
          label="CAM-B"
        />
      )}
    </>
  );
}

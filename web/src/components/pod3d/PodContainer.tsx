import { useMemo, useEffect } from "react";
import * as THREE from "three";
import type { PodDimensions } from "./podDimensions";

function SeaCage({ dims }: { dims: Extract<PodDimensions, { kind: "cylinder" }> }) {
  const { radius: r, height: h } = dims;
  const centerY = h / 2;

  const netEdgesGeo = useMemo(
    () => new THREE.EdgesGeometry(new THREE.CylinderGeometry(r, r, h, 32, 12, true)),
    [r, h]
  );
  const ringGeo = useMemo(() => new THREE.TorusGeometry(r, 0.04, 8, 48), [r]);

  useEffect(() => {
    return () => {
      netEdgesGeo.dispose();
      ringGeo.dispose();
    };
  }, [netEdgesGeo, ringGeo]);

  return (
    <group position={[0, centerY, 0]}>
      {/* Faint solid volume */}
      <mesh>
        <cylinderGeometry args={[r, r, h, 32, 8, true]} />
        <meshStandardMaterial
          color="#7faacc"
          transparent
          opacity={0.04}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Net wireframe lines */}
      <lineSegments geometry={netEdgesGeo}>
        <lineBasicMaterial color="#5588aa" transparent opacity={0.22} />
      </lineSegments>
      {/* Top structural ring */}
      <mesh geometry={ringGeo} position={[0, h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color="#336688" roughness={0.4} metalness={0.6} />
      </mesh>
      {/* Bottom structural ring */}
      <mesh geometry={ringGeo} position={[0, -h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color="#336688" roughness={0.4} metalness={0.6} />
      </mesh>
      {/* Floor grate */}
      <mesh position={[0, -h / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r, 32]} />
        <meshStandardMaterial
          color="#2a4a66"
          transparent
          opacity={0.18}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function RASBox({ dims }: { dims: Extract<PodDimensions, { kind: "box" }> }) {
  const { width: w, depth: d, height: h } = dims;
  const centerY = h / 2;

  const edgesGeo = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
    [w, h, d]
  );

  useEffect(() => {
    return () => { edgesGeo.dispose(); };
  }, [edgesGeo]);

  return (
    <group position={[0, centerY, 0]}>
      {/* Interior glass — seen from outside */}
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          color="#88ccee"
          transparent
          opacity={0.12}
          side={THREE.BackSide}
          roughness={0.0}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      {/* Exterior glass glint */}
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          color="#aad8f0"
          transparent
          opacity={0.06}
          side={THREE.FrontSide}
          roughness={0.0}
          metalness={0.15}
          depthWrite={false}
        />
      </mesh>
      {/* Edge frame */}
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color="#4499bb" transparent opacity={0.55} />
      </lineSegments>
      {/* Floor */}
      <mesh position={[0, -h / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#1a3a55" roughness={0.8} />
      </mesh>
    </group>
  );
}

export function PodContainer({ dims }: { dims: PodDimensions }) {
  if (dims.kind === "cylinder") return <SeaCage dims={dims} />;
  return <RASBox dims={dims} />;
}

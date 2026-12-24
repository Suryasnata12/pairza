
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useReducedMotion } from "framer-motion";
import * as THREE from "three";

import { GlobeErrorBoundary } from "./globe-error-boundary";
import { useWebGLSupported } from "@/lib/use-webgl-supported";
import landPoints from "./land-points.json";

const RADIUS = 1.8;

type Coordinates = [number, number];

const routes: [Coordinates, Coordinates][] = [
  [[28.6, 77.2], [51.5, -0.1]],
  [[28.6, 77.2], [40.7, -74]],
  [[28.6, 77.2], [35.7, 139.7]],
  [[28.6, 77.2], [-33.9, 151.2]],
  [[28.6, 77.2], [1.35, 103.8]],
  [[51.5, -0.1], [40.7, -74]],
  [[51.5, -0.1], [-23.5, -46.6]],
  [[40.7, -74], [-23.5, -46.6]],
  [[35.7, 139.7], [37.5, 127]],
  [[25.2, 55.3], [28.6, 77.2]],
  [[48.8, 2.3], [30, 31.2]],
  [[-1.3, 36.8], [28.6, 77.2]],
  [[-33.9, 151.2], [1.35, 103.8]],
  [[19.4, -99.1], [51.5, -0.1]],
];

function position(
  lat: number,
  lon: number,
  radius = RADIUS
) {
  const phi = THREE.MathUtils.degToRad(lat);
  const theta = THREE.MathUtils.degToRad(lon);

  return new THREE.Vector3(
    radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.sin(phi),
    radius * Math.cos(phi) * Math.cos(theta)
  );
}

function makeDotTexture() {
  const size = 32;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - 15.5) / 15.5;
      const dy = (y - 15.5) / 15.5;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const index = (y * size + x) * 4;

      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;

      data[index + 3] =
        distance >= 1
          ? 0
          : Math.round(255 * Math.exp(-distance * distance * 5));
    }
  }

  const texture = new THREE.DataTexture(
    data,
    size,
    size,
    THREE.RGBAFormat
  );

  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

function EarthMesh({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const globe = useRef<THREE.Group>(null);

  const dotTexture = useMemo(() => makeDotTexture(), []);

  const geometry = useMemo(() => {
    const vertices: number[] = [];
    const colors: number[] = [];

    const teal = new THREE.Color("#42efff");
    const violet = new THREE.Color("#e46aff");

    for (const [lat, lon] of landPoints) {
      const p = position(lat, lon, RADIUS + 0.012);

      vertices.push(p.x, p.y, p.z);

      const mix = THREE.MathUtils.clamp(
        (lon - 10) / 100,
        0,
        1
      );

      const color = teal.clone().lerp(violet, mix);

      const brightness =
        1.4 + 0.6 * Math.abs(Math.sin(lat * 7 + lon * 3));

      color.multiplyScalar(brightness);

      colors.push(color.r, color.g, color.b);
    }

    const result = new THREE.BufferGeometry();

    result.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );

    result.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(colors, 3)
    );

    return result;
  }, []);

  const arcs = useMemo(() => {
    return routes.map(([start, end], index) => {
      const a = position(...start, 1);
      const b = position(...end, 1);
      const points: THREE.Vector3[] = [];

      for (let i = 0; i <= 64; i++) {
        const t = i / 64;

        const height =
          Math.sin(Math.PI * t) *
          (0.18 + (index % 4) * 0.09);

        const p = a
          .clone()
          .lerp(b, t)
          .normalize()
          .multiplyScalar(RADIUS + 0.02 + height);

        points.push(p);
      }

      return points;
    });
  }, []);

  useFrame((_, delta) => {
    if (globe.current && !reducedMotion) {
      globe.current.rotation.y += Math.min(delta, 0.05) * 0.12;
    }
  });

  return (
    <group ref={globe} rotation={[0, 0.15, 0.08]}>
      {/* Opaque ocean sphere */}
      <mesh>
        <sphereGeometry args={[RADIUS, 64, 64]} />
        <meshPhongMaterial
          color="#071426"
          emissive="#03091c"
          shininess={35}
        />
      </mesh>

      {/* Glowing geographical land points */}
      <points geometry={geometry}>
        <pointsMaterial
          size={0.046}
          map={dotTexture}
          vertexColors
          transparent
          opacity={1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          sizeAttenuation
        />
      </points>

      {/* Soft layer of light */}
      <points geometry={geometry}>
        <pointsMaterial
          size={0.085}
          map={dotTexture}
          vertexColors
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          sizeAttenuation
        />
      </points>

      {/* International connections */}
      {arcs.map((points, index) => (
        <Line
          key={index}
          points={points}
          color={index % 3 === 0 ? "#e46aff" : "#42efff"}
          lineWidth={1.2}
          transparent
          opacity={0.85}
          toneMapped={false}
        />
      ))}

      {/* Atmospheric rim */}
      <mesh>
        <sphereGeometry args={[RADIUS * 1.015, 48, 48]} />

        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`
            varying vec3 vNormal;
            varying vec3 vViewDirection;

            void main() {
              vec4 mvPosition =
                modelViewMatrix * vec4(position, 1.0);

              vNormal = normalize(normalMatrix * normal);
              vViewDirection = normalize(-mvPosition.xyz);

              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            varying vec3 vNormal;
            varying vec3 vViewDirection;

            void main() {
              float rim = pow(
                1.0 - max(
                  dot(
                    normalize(vNormal),
                    normalize(vViewDirection)
                  ),
                  0.0
                ),
                3.0
              );

              gl_FragColor =
                vec4(0.15, 0.48, 1.0, rim * 0.45);
            }
          `}
        />
      </mesh>
    </group>
  );
}

function StaticFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div
        className="aspect-square w-4/5 rounded-full"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #12384a, #071426 70%)",
          boxShadow:
            "0 0 40px rgba(69,232,200,0.18)",
        }}
      />
    </div>
  );
}

export function DigitalEarth({
  className,
}: {
  className?: string;
}) {
  const supported = useWebGLSupported();
  const reducedMotion = useReducedMotion();
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-height: 480px)");
    const update = () => setCompact(query.matches);

    update();
    query.addEventListener("change", update);

    return () => query.removeEventListener("change", update);
  }, []);

  if (compact) return null;

  return (
    <div className={className} aria-hidden="true">
      {supported !== true ? (
        <StaticFallback />
      ) : (
        <GlobeErrorBoundary fallback={<StaticFallback />}>
          <Canvas
            camera={{ position: [0, 0, 7.2], fov: 40 }}
            dpr={[1, 1.5]}
            frameloop={reducedMotion ? "demand" : "always"}
            gl={{
              alpha: true,
              antialias: true,
              powerPreference: "low-power",
            }}
          >
            <ambientLight intensity={1.2} />

            <directionalLight
              position={[3, 4, 5]}
              intensity={1.4}
            />

            <EarthMesh
              reducedMotion={Boolean(reducedMotion)}
            />
          </Canvas>
        </GlobeErrorBoundary>
      )}
    </div>
  );
}

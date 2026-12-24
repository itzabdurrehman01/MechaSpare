// src/components/Home/CityScene.js
//
// WebGL hero: a low-poly city block, by day in the light theme and at night in
// the dark one. A broken-down car sits at a junction with its hazards flashing
// under a pulsing pin, and mechanic vans drive in along the streets, each
// carrying its price on a number plate — the app's whole idea in one moving
// picture. Loaded lazily, only on the home page.

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useThemeStore } from '../../stores/themeStore';

const SHARED = {
  lane: '#f2b705', van: '#f2b705', vanDark: '#1c2127', tyre: '#0d0f11', hazard: '#ff9d00',
};
// `sky` must match the hero background in HomePage.scss so the scene has no edge.
const DAY = {
  ...SHARED,
  sky: '#dcebf5', ground: '#c3d2ce', road: '#66717c', mark: '#ffffff',
  blocks: ['#ffffff', '#f3e4d4', '#dfe8f1', '#f0d5c8', '#e9edf0'], roofs: ['#c9d3dc', '#b9674f', '#8fa5ba', '#a4573f', '#c9d3dc'],
  window: '#7fa6c9', lit: 0, car: '#1f5eff', glass: '#d8e7f7', leaf: ['#4f9a5f', '#3f8653', '#69ad6b'],
  hemi: ['#ffffff', '#c9d6da', 1.25], ambient: 0.45, sun: ['#fff3dc', 2], pinLight: 0, fog: [16, 23],
};
const NIGHT = {
  ...SHARED,
  sky: '#14181d', ground: '#20262d', road: '#2f363f', mark: '#f2b705',
  blocks: ['#4d5661'], roofs: ['#626c78'],
  window: '#ffd36b', lit: 1, car: '#5b8cff', glass: '#9fb7d9', leaf: ['#2f4a3c', '#29433a', '#365443'],
  hemi: ['#c9d8ef', '#2a2f36', 1.15], ambient: 0.25, sun: ['#ffe3b0', 1.9], pinLight: 2.2, fog: [14, 26],
};
const Palette = createContext(DAY);

// Roads run along x/z = -3, -1, 1, 3; blocks sit between them.
const ROADS = [-3, -1, 1, 3];
const BLOCKS = [-4, -2, 0, 2, 4];
// Low blocks around the breakdown, so the car is never hidden by a building.
const PARKS = new Set(['0,0', '2,0', '0,2', '2,2', '-2,-2']);
const BREAKDOWN = new THREE.Vector3(1, 0, 0.15);

// Deterministic pseudo-random so the skyline is the same every load.
const rand = (seed) => { const x = Math.sin(seed * 999.1) * 10000; return x - Math.floor(x); };

// ---------- price plate texture ----------
const PLATE = [320, 116];
const drawPlate = (canvas, text) => {
  const [w, h] = PLATE;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#1c2127';
  g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 20); g.fill();
  g.fillStyle = '#f2b705';
  g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 15); g.fill();
  g.strokeStyle = '#1c2127'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(15, 15, w - 30, h - 30, 10); g.stroke();
  g.fillStyle = '#1c2127';
  [29, w - 29].forEach((x) => { g.beginPath(); g.arc(x, h / 2, 4, 0, 7); g.fill(); });
  g.font = '800 50px "Bricolage Grotesque Variable", "Plus Jakarta Sans Variable", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
};
const plateTexture = (text) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = PLATE;
  drawPlate(c, text);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// ---------- city ----------
const City = () => {
  const C = useContext(Palette);
  const blocks = useMemo(() => {
    const list = [];
    BLOCKS.forEach((x, i) => BLOCKS.forEach((z, j) => {
      const seed = i * 7 + j * 13;
      // A few low "lots" keep the junction readable.
      const isCentre = PARKS.has(`${x},${z}`);
      const h = isCentre ? 0.2 : 0.35 + rand(seed + 1) * 1.25;
      const sx = 1.15 + rand(seed + 2) * 0.2;
      const sz = 1.15 + rand(seed + 3) * 0.2;
      list.push({ x, z, h, sx, sz, seed, lit: rand(seed + 4) > 0.45, tone: Math.floor(rand(seed + 5) * 10) });
    }));
    return list;
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color={C.ground} />
      </mesh>
      {ROADS.map((r) => (
        <group key={`r${r}`}>
          <mesh rotation-x={-Math.PI / 2} position={[r, 0.005, 0]} receiveShadow>
            <planeGeometry args={[0.62, 12]} />
            <meshStandardMaterial color={C.road} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, r]} receiveShadow>
            <planeGeometry args={[12, 0.62]} />
            <meshStandardMaterial color={C.road} />
          </mesh>
          {/* dashed lane markings */}
          {Array.from({ length: 12 }, (_, k) => -5.5 + k).map((p) => (
            <group key={`m${r}${p}`}>
              <mesh rotation-x={-Math.PI / 2} position={[r, 0.012, p]}>
                <planeGeometry args={[0.04, 0.3]} />
                <meshBasicMaterial color={C.mark} transparent opacity={0.6} />
              </mesh>
              <mesh rotation-x={-Math.PI / 2} position={[p, 0.012, r]}>
                <planeGeometry args={[0.3, 0.04]} />
                <meshBasicMaterial color={C.mark} transparent opacity={0.6} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {blocks.map((b) => (
        <group key={`${b.x},${b.z}`} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.sx, b.h, b.sz]} />
            <meshStandardMaterial color={b.h < 0.3 ? C.leaf[2] : C.blocks[b.tone % C.blocks.length]} roughness={0.9} />
          </mesh>
          <mesh position={[0, b.h + 0.01, 0]}>
            <boxGeometry args={[b.sx * 0.96, 0.02, b.sz * 0.96]} />
            <meshStandardMaterial color={b.h < 0.3 ? C.leaf[2] : C.roofs[b.tone % C.roofs.length]} />
          </mesh>
          {/* low lots are little parks */}
          {b.h < 0.3 && [[-0.32, -0.3], [0.3, -0.15], [-0.1, 0.32]].map(([tx, tz], k) => (
            <group key={k} position={[tx, b.h, tz]} scale={0.8 + rand(b.seed + k) * 0.5}>
              <mesh position={[0, 0.08, 0]}><cylinderGeometry args={[0.025, 0.035, 0.16, 6]} /><meshStandardMaterial color="#7a5b43" /></mesh>
              <mesh position={[0, 0.28, 0]} castShadow><icosahedronGeometry args={[0.17, 0]} /><meshStandardMaterial color={C.leaf[k % 3]} flatShading /></mesh>
            </group>
          ))}
          {(b.lit || !C.lit) && b.h > 0.8 && [0.3, 0.6, 0.9].filter((f) => f * b.h < b.h - 0.15).map((f) => (
            <mesh key={f} position={[0, f * b.h, b.sz / 2 + 0.005]}>
              <planeGeometry args={[b.sx * 0.7, 0.07]} />
              <meshBasicMaterial color={C.window} transparent opacity={0.75} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
};

// ---------- vehicles ----------
const Wheel = ({ position }) => {
  const C = useContext(Palette);
  return (
  <mesh position={position} rotation-z={Math.PI / 2}>
    <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
    <meshStandardMaterial color={C.tyre} />
  </mesh>
  );
};

const BrokenCar = ({ animate }) => {
  const C = useContext(Palette);
  const left = useRef();
  const right = useRef();
  const ring = useRef();
  const pin = useRef();
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    const on = Math.sin(t * 7) > 0;
    [left, right].forEach((r) => { if (r.current) r.current.material.emissiveIntensity = on ? 3 : 0.1; });
    if (ring.current) {
      const p = (t % 1.6) / 1.6;
      ring.current.scale.setScalar(0.4 + p * 1.8);
      ring.current.material.opacity = 0.8 * (1 - p);
    }
    if (pin.current) pin.current.position.y = 1.05 + Math.sin(t * 2.2) * 0.08;
  });
  return (
    <group position={BREAKDOWN} rotation-y={0}>
      {/* body */}
      <mesh position={[0, 0.13, 0]} castShadow>
        <boxGeometry args={[0.34, 0.14, 0.62]} />
        <meshStandardMaterial color={C.car} metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.25, -0.03]} castShadow>
        <boxGeometry args={[0.28, 0.11, 0.32]} />
        <meshStandardMaterial color={C.glass} metalness={0.4} roughness={0.2} />
      </mesh>
      {/* open bonnet */}
      <mesh position={[0, 0.27, 0.22]} rotation-x={-0.9}>
        <boxGeometry args={[0.3, 0.015, 0.2]} />
        <meshStandardMaterial color={C.car} />
      </mesh>
      <Wheel position={[0.17, 0.07, 0.19]} />
      <Wheel position={[-0.17, 0.07, 0.19]} />
      <Wheel position={[0.17, 0.07, -0.19]} />
      <Wheel position={[-0.17, 0.07, -0.19]} />
      {/* hazard lights */}
      <mesh ref={left} position={[0.12, 0.14, -0.315]}>
        <boxGeometry args={[0.06, 0.035, 0.01]} />
        <meshStandardMaterial color={C.hazard} emissive={C.hazard} emissiveIntensity={2} />
      </mesh>
      <mesh ref={right} position={[-0.12, 0.14, -0.315]}>
        <boxGeometry args={[0.06, 0.035, 0.01]} />
        <meshStandardMaterial color={C.hazard} emissive={C.hazard} emissiveIntensity={2} />
      </mesh>
      {/* pulse ring + pin */}
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.42, 0.48, 48]} />
        <meshBasicMaterial color={C.lane} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <group ref={pin} position={[0, 1.05, 0]}>
        <mesh position={[0, 0, 0]}>
          <sphereGeometry args={[0.13, 24, 16]} />
          <meshStandardMaterial color={C.lane} emissive={C.lane} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, -0.2, 0]} rotation-x={Math.PI}>
          <coneGeometry args={[0.09, 0.24, 20]} />
          <meshStandardMaterial color={C.lane} emissive={C.lane} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.02]}>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshBasicMaterial color={C.vanDark} />
        </mesh>
      </group>
      {C.pinLight > 0 && <pointLight position={[0, 0.8, 0]} color={C.lane} intensity={C.pinLight} distance={3} />}
    </group>
  );
};

// Path helpers: polyline of [x, z] points, sampled by distance.
const makePath = (points) => {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, start: total });
    total += len;
  }
  return { segs, total };
};
const sample = (path, d) => {
  const dist = Math.max(0, Math.min(d, path.total - 1e-6));
  const s = path.segs.find((g) => dist >= g.start && dist <= g.start + g.len) || path.segs[path.segs.length - 1];
  const f = (dist - s.start) / s.len;
  return { x: s.ax + (s.bx - s.ax) * f, z: s.az + (s.bz - s.az) * f, heading: Math.atan2(s.bx - s.ax, s.bz - s.az) };
};

// Each van drives in, waits beside the car for a moment, then the loop restarts.
const VANS = [
  { price: 'PKR 1,500', delay: 0, path: [[-6, 0.88], [-0.1, 0.88]], lane: 0 },
  { price: 'PKR 1,300', delay: 1.6, path: [[5.2, -3.15], [1.12, -3.15], [1.12, -0.75]], lane: 0 },
  { price: 'PKR 1,800', delay: 3.1, path: [[3.12, 6.5], [3.12, 1.12], [2.7, 1.12]], lane: 0 },
];
const DRIVE_SPEED = 1.15; // units per second
const CYCLE = 13; // seconds

const Van = ({ spec, animate }) => {
  const C = useContext(Palette);
  const ref = useRef();
  const bubble = useRef();
  const path = useMemo(() => makePath(spec.path), [spec.path]);
  const tex = useMemo(() => plateTexture(spec.price), [spec.price]);
  useEffect(() => {
    // Redraw once the heading font has arrived, or the plate keeps the fallback.
    let alive = true;
    document.fonts?.load('800 50px "Bricolage Grotesque Variable"').then(() => {
      if (alive) { drawPlate(tex.image, spec.price); tex.needsUpdate = true; }
    }).catch(() => {});
    return () => { alive = false; tex.dispose(); };
  }, [tex, spec.price]);

  useFrame(({ clock }) => {
    const t = animate ? (clock.elapsedTime + CYCLE - spec.delay) % CYCLE : 9;
    const d = t * DRIVE_SPEED;
    const p = sample(path, d);
    const g = ref.current;
    if (!g) return;
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.heading;
    const arrived = d >= path.total;
    // Bubble pops in once the van is close, like an offer arriving.
    const show = d > path.total * 0.35;
    if (bubble.current) {
      const target = show ? 1.2 : 0;
      const s = bubble.current.scale.x + (target - bubble.current.scale.x) * 0.12;
      bubble.current.scale.set(s, s * (PLATE[1] / PLATE[0]), s);
      bubble.current.position.y = 0.78 + (arrived ? Math.sin(clock.elapsedTime * 3) * 0.03 : 0);
    }
  });

  return (
    <group ref={ref}>
      <mesh position={[0, 0.15, 0]} castShadow>
        <boxGeometry args={[0.3, 0.2, 0.5]} />
        <meshStandardMaterial color={C.van} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.2, 0.2]} castShadow>
        <boxGeometry args={[0.28, 0.12, 0.12]} />
        <meshStandardMaterial color={C.vanDark} metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.27, -0.05]}>
        <boxGeometry args={[0.18, 0.03, 0.05]} />
        <meshStandardMaterial color="#ff6b00" emissive="#ff6b00" emissiveIntensity={1.5} />
      </mesh>
      <Wheel position={[0.15, 0.07, 0.16]} />
      <Wheel position={[-0.15, 0.07, 0.16]} />
      <Wheel position={[0.15, 0.07, -0.16]} />
      <Wheel position={[-0.15, 0.07, -0.16]} />
      {/* headlights */}
      <mesh position={[0.09, 0.12, 0.255]}><boxGeometry args={[0.05, 0.03, 0.01]} /><meshBasicMaterial color="#fff6cf" /></mesh>
      <mesh position={[-0.09, 0.12, 0.255]}><boxGeometry args={[0.05, 0.03, 0.01]} /><meshBasicMaterial color="#fff6cf" /></mesh>
      <sprite ref={bubble} position={[0, 0.78, 0]} scale={[0, 0, 0]}>
        <spriteMaterial map={tex} transparent depthWrite={false} />
      </sprite>
    </group>
  );
};

// Camera drifts with the pointer and slowly orbits.
const Rig = ({ pointer, animate }) => {
  const { camera } = useThree();
  const look = useMemo(() => new THREE.Vector3(0.2, 0, 0.2), []);
  useFrame(({ clock }) => {
    const t = animate ? clock.elapsedTime : 0;
    const angle = 0.72 + Math.sin(t * 0.08) * 0.18 + pointer.current.x * 0.25;
    const radius = 13;
    const tx = Math.sin(angle) * radius;
    const tz = Math.cos(angle) * radius;
    const ty = 10.2 + pointer.current.y * 1.2;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.position.z += (tz - camera.position.z) * 0.05;
    camera.lookAt(look);
  });
  return null;
};

const CityScene = ({ className = '' }) => {
  const wrap = useRef(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [visible, setVisible] = useState(true);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Don't spend frames while the hero is scrolled out of view.
  useEffect(() => {
    if (!wrap.current || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, []);

  const onMove = (e) => {
    const r = wrap.current.getBoundingClientRect();
    pointer.current = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
  };

  const animate = !reduceMotion;
  const theme = useThemeStore((st) => st.theme);
  const P = theme === 'dark' ? NIGHT : DAY;

  return (
    <div ref={wrap} className={`city-scene ${className}`} onPointerMove={onMove} onPointerLeave={() => { pointer.current = { x: 0, y: 0 }; }} aria-hidden="true">
      <Canvas
        shadows
        flat
        dpr={[1, 1.75]}
        frameloop={visible && animate ? 'always' : 'demand'}
        camera={{ position: [7.5, 9.2, 8.5], fov: 30, near: 0.1, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Palette.Provider value={P}>
        <color attach="background" args={[P.sky]} />
        <fog attach="fog" args={[P.sky, ...P.fog]} />
        <hemisphereLight args={P.hemi} />
        <ambientLight intensity={P.ambient} />
        <directionalLight
          position={[5, 9, 3]}
          intensity={P.sun[1]}
          color={P.sun[0]}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
        />
        <City />
        <BrokenCar animate={animate} />
        {VANS.map((v) => <Van key={v.price} spec={v} animate={animate} />)}
        <Rig pointer={pointer} animate={animate} />
        </Palette.Provider>
      </Canvas>
    </div>
  );
};

export default CityScene;

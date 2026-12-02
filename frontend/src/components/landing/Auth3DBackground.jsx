import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function canInitWebGL() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

/**
 * Full-screen interactive Three.js 3D Logistics Environment tailored for
 * Login (`variant="login"`), Register (`variant="register"`), and Password Recovery (`variant="recovery"`).
 * Features:
 * - Rotating wireframe global network globe with pulsing corridor hubs
 * - Orbiting miniature 3D cargo truck + express vans on a glowing ring highway
 * - Floating holographic shipping containers (plus an automated fulfillment bay in `register`)
 * - Smooth mouse parallax + Intel Iris Xe friendly pixel ratio cap & clean GPU disposal
 */
export default function Auth3DBackground({ variant = 'login' }) {
  const hostRef = useRef(null);
  const [webglOk, setWebglOk] = useState(() => canInitWebGL());

  useEffect(() => {
    const container = hostRef.current;
    if (!container || !webglOk) return undefined;

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return undefined;
    }

    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040b18, 0.032);

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    camera.position.set(variant === 'register' ? 7.8 : -4.2, 4.6, 13.5);

    // Lighting
    scene.add(new THREE.HemisphereLight(0x67e8f9, 0x050d1d, 1.0));
    const key = new THREE.DirectionalLight(0x93c5fd, 1.7);
    key.position.set(8, 14, 10);
    scene.add(key);
    const cyanGlow = new THREE.PointLight(0x22d3ee, 2.5, 24);
    cyanGlow.position.set(-3, 3.5, 4);
    scene.add(cyanGlow);

    // Reflective cyber floor + grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 56),
      new THREE.MeshStandardMaterial({ color: 0x040b18, metalness: 0.78, roughness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    scene.add(floor);

    const grid = new THREE.GridHelper(44, 38, 0x0ea5e9, 0x0c2142);
    grid.position.y = -2.08;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.28;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.28;
    }
    scene.add(grid);

    // Rotating Digital Logistics Globe
    const globeX = variant === 'register' ? -3.4 : -2.6;
    const globeGroup = new THREE.Group();
    globeGroup.position.set(globeX, 1.2, -2.5);

    const globeRadius = 2.65;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius * 0.98, 28, 20),
      new THREE.MeshBasicMaterial({ color: 0x06152f, transparent: true, opacity: 0.78 })
    );
    const lattice = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.2 })
    );
    globeGroup.add(core, lattice);

    // Orbiting route rings around globe
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.032, 10, 72),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 })
    );
    orbitRing.rotation.x = Math.PI / 2.25;
    orbitRing.rotation.y = 0.22;
    globeGroup.add(orbitRing);

    // Glowing hub nodes on globe
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    [
      [1.8, 1.1, 1.5],
      [-1.7, 1.3, 1.6],
      [0.6, -1.2, 2.3],
      [-1.2, -0.7, -2.2],
      [2.1, 0.4, -1.5],
    ].forEach(([px, py, pz]) => {
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), pinMat);
      node.position.set(px, py, pz).normalize().multiplyScalar(globeRadius * 1.02);
      globeGroup.add(node);
    });
    scene.add(globeGroup);

    // Floating 3D Shipping Containers
    const containerPalette = [0x0284c7, 0x1d4ed8, 0xea580c, 0x0e7490];
    const floatingContainers = [
      { pos: [-5.8, -0.4, 2.4], rot: [0.1, 0.5, 0.04], col: 0 },
      { pos: [4.2, 2.6, -3.5], rot: [-0.08, -0.45, 0.05], col: 2 },
      { pos: [-1.2, 3.6, -4.4], rot: [0.12, 0.25, -0.06], col: 1 },
      { pos: [5.4, -0.8, 1.8], rot: [0.04, -0.7, 0.03], col: 3 },
    ].map((spec, idx) => {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.78, 0.88),
        new THREE.MeshStandardMaterial({
          color: containerPalette[spec.col],
          metalness: 0.55,
          roughness: 0.38,
        })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.38, 0.81, 0.91)),
        new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45 })
      );
      grp.add(box, wire);
      grp.position.set(...spec.pos);
      grp.rotation.set(...spec.rot);
      grp.userData.baseY = spec.pos[1];
      grp.userData.phase = idx * 1.4;
      scene.add(grp);
      return grp;
    });

    // Optional Automated Fulfillment Bay for Register Variant
    if (variant === 'register') {
      const bay = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.5, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x0c1f3d, metalness: 0.6, roughness: 0.35 })
      );
      bay.position.set(-4.6, -1.35, -0.8);
      const bayWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(3.24, 1.54, 2.24)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 })
      );
      bayWire.position.copy(bay.position);
      scene.add(bay, bayWire);
    }

    // Animated Delivery Truck traveling on glowing foreground digital ring
    const roadCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-8.5, -1.96, 4.2),
        new THREE.Vector3(-2.6, -1.96, 5.4),
        new THREE.Vector3(3.8, -1.96, 4.4),
        new THREE.Vector3(8.2, -1.96, 0.2),
        new THREE.Vector3(4.5, -1.96, -5.2),
        new THREE.Vector3(-4.2, -1.96, -5.5),
      ],
      true
    );
    const roadGlow = new THREE.Mesh(
      new THREE.TubeGeometry(roadCurve, 100, 0.045, 8, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    scene.add(roadGlow);

    const miniTruck = new THREE.Group();
    const trailer = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.72, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.6, roughness: 0.3 })
    );
    trailer.position.set(0, 0.5, -0.35);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.56, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.7, roughness: 0.25 })
    );
    cab.position.set(0, 0.42, 0.82);
    const hlMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    [-0.2, 0.2].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.04), hlMat);
      hl.position.set(hx, 0.28, 1.16);
      miniTruck.add(hl);
    });
    miniTruck.add(trailer, cab);
    scene.add(miniTruck);

    // Floating Particles
    const pCount = isMobile ? 45 : 95;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      pArr[i * 3] = (Math.random() - 0.5) * 26;
      pArr[i * 3 + 1] = -1.5 + Math.random() * 8;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const stars = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.075, transparent: true, opacity: 0.6 })
    );
    scene.add(stars);

    const pointer = { x: 0, y: 0 };
    const onMove = (e) => {
      pointer.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.y = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    };
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const onContextLost = (e) => {
      e.preventDefault();
      setWebglOk(false);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let t = 0.16;
    let last = performance.now();
    let rafId;
    const baseCamX = variant === 'register' ? 5.2 : -3.2;

    const placeTruck = (u) => {
      const n = ((u % 1) + 1) % 1;
      const pos = roadCurve.getPointAt(n);
      const look = roadCurve.getPointAt((n + 0.015) % 1);
      miniTruck.position.copy(pos);
      miniTruck.lookAt(look.x, pos.y, look.z);
    };
    placeTruck(t);

    const loop = (now) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (document.hidden) return;

      if (!reduceMotion) {
        t += dt;
        globeGroup.rotation.y += dt * 0.18;
        orbitRing.rotation.z += dt * 0.25;
        stars.rotation.y += dt * 0.015;
        placeTruck(0.16 + t * 0.045);

        floatingContainers.forEach((c) => {
          c.position.y = c.userData.baseY + Math.sin(t * 1.4 + c.userData.phase) * 0.22;
          c.rotation.y += dt * 0.12;
        });
      }

      const targetX = baseCamX + pointer.x * 0.9;
      const targetY = 3.8 + pointer.y * 0.55;
      camera.position.x += (targetX - camera.position.x) * 0.05;
      camera.position.y += (targetY - camera.position.y) * 0.05;
      camera.lookAt(variant === 'register' ? -1.4 : -1.0, 0.3, -1.0);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [variant, webglOk]);

  return (
    <div
      aria-hidden="true"
      data-testid={`auth-3d-bg-${variant}`}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-br from-[#030712] via-[#07152e] to-[#040b18]"
    >
      {/* Ambient Radial Neon Glows */}
      <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-blue-600/20 blur-[130px]" />
      <div className="absolute right-0 bottom-0 h-[420px] w-[420px] rounded-full bg-cyan-500/15 blur-[140px]" />

      {webglOk ? (
        <div ref={hostRef} className="h-full w-full" />
      ) : (
        /* Graceful Non-WebGL / Mobile Fallback Grid + Route Vectors */
        <div className="lt-grid-backdrop flex h-full w-full items-center justify-center opacity-60">
          <svg viewBox="0 0 800 450" className="h-full w-full max-w-4xl">
            <circle cx="240" cy="210" r="115" fill="none" stroke="#38BDF8" strokeOpacity="0.22" strokeWidth="1.5" />
            <ellipse cx="240" cy="210" rx="115" ry="44" fill="none" stroke="#38BDF8" strokeOpacity="0.22" />
            <path
              d="M60 360 Q 290 270, 520 320 T 760 220"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="3"
              className="lt-animate-dash"
            />
          </svg>
        </div>
      )}
    </div>
  );
}

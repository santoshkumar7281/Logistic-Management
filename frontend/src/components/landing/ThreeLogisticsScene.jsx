import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Compass, Eye, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

const CAMERA_PRESETS = {
  overview: {
    label: 'Corridor View',
    pos: [12.5, 6.4, 15.8],
    target: [1.4, 1.8, -1.2],
  },
  convoy: {
    label: '3D Freight Truck',
    pos: [6.8, 3.2, 11.4],
    target: [-0.8, 1.4, 2.2],
  },
  warehouse: {
    label: 'Smart Hub & Containers',
    pos: [15.5, 9.6, 10.5],
    target: [-2.8, 1.8, -3.2],
  },
  globe: {
    label: 'Digital Network',
    pos: [11.2, 7.8, 18.2],
    target: [3.2, 3.8, -5.8],
  },
};

function canCreateWebGLContext() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Builds the articulated 3D LogiTrack Semi-Truck with metallic cab,
 * holographic wireframe cargo trailer, rotating 10-wheel axles, and LED headlights.
 */
function createArticulatedSemiTruck() {
  const truck = new THREE.Group();

  const cabPaint = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    metalness: 0.72,
    roughness: 0.24,
  });
  const trailerPaint = new THREE.MeshStandardMaterial({
    color: 0x0f2547,
    metalness: 0.62,
    roughness: 0.3,
  });
  const darkChassisMat = new THREE.MeshStandardMaterial({
    color: 0x09111f,
    metalness: 0.5,
    roughness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    metalness: 0.9,
    roughness: 0.1,
  });
  const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
  const tailRedMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const amberMarkerMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Chassis rail
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 4.75), darkChassisMat);
  chassis.position.set(0, 0.38, -0.2);
  truck.add(chassis);

  // Cargo Trailer (40ft container style)
  const trailer = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.48, 3.15), trailerPaint);
  trailer.position.set(0, 1.24, -1.02);
  truck.add(trailer);

  // Holographic cyan wireframe scanner lines around trailer
  const trailerEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.2, 1.5, 3.17)),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.68 })
  );
  trailerEdges.position.copy(trailer.position);
  truck.add(trailerEdges);

  // Glowing LogiTrack side accent strips on trailer
  [-0.605, 0.605].forEach((xPos) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 2.65), neonCyanMat);
    stripe.position.set(xPos, 1.26, -1.02);
    truck.add(stripe);
  });

  // Tractor Cab body
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.96, 1.32), cabPaint);
  cabLower.position.set(0, 0.96, 1.46);
  truck.add(cabLower);

  // Aerodynamic roof sleeper / fairing
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.46, 0.95), cabPaint);
  cabRoof.position.set(0, 1.65, 1.32);
  truck.add(cabRoof);

  const cabWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.14, 0.98, 1.34)),
    new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45 })
  );
  cabWire.position.copy(cabLower.position);
  truck.add(cabWire);

  // Wrap-around glowing windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.22, 2.11);
  windshield.rotation.x = -0.14;
  truck.add(windshield);

  // Illuminated front grille slats
  for (let i = 0; i < 4; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.04), neonCyanMat);
    slat.position.set(0, 0.66 + i * 0.09, 2.13);
    truck.add(slat);
  }

  // Dual LED headlights + subtle volumetric ground glow cones
  [-0.4, 0.4].forEach((xPos) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.05), neonCyanMat);
    lamp.position.set(xPos, 0.58, 2.13);
    truck.add(lamp);

    const beamGeo = new THREE.ConeGeometry(0.52, 2.4, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(xPos, 0.36, 3.28);
    truck.add(beam);
  });

  // Amber roof clearance markers & rear tail lights
  [-0.32, 0, 0.32].forEach((xPos) => {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), amberMarkerMat);
    marker.position.set(xPos, 1.9, 1.76);
    truck.add(marker);
  });
  [-0.44, 0.44].forEach((xPos) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.04), tailRedMat);
    tail.position.set(xPos, 0.62, -2.6);
    truck.add(tail);
  });

  // Wheels with cyan rim rings
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 0.75 });
  const rimGeo = new THREE.TorusGeometry(0.16, 0.022, 8, 18);
  rimGeo.rotateY(Math.PI / 2);

  const wheels = [];
  const axleZPositions = [1.68, 0.62, -1.55, -2.18];
  axleZPositions.forEach((zPos) => {
    [-0.56, 0.56].forEach((xPos) => {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(xPos, 0.28, zPos);
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, neonCyanMat);
      rim.position.x = xPos > 0 ? 0.092 : -0.092;
      wheelGroup.add(tire, rim);
      truck.add(wheelGroup);
      wheels.push(wheelGroup);
    });
  });

  truck.userData.wheels = wheels;
  return truck;
}

/**
 * Compact express delivery van for secondary urban dispatch lanes.
 */
function createExpressDeliveryVan(accentHex = 0x38bdf8) {
  const van = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x16325c,
    metalness: 0.6,
    roughness: 0.32,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });

  const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 1.45), bodyMat);
  cargoBox.position.set(0, 0.56, -0.18);
  van.add(cargoBox);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 0.55), bodyMat);
  nose.position.set(0, 0.45, 0.78);
  van.add(nose);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.07, 1.35), accentMat);
  stripe.position.set(0, 0.62, -0.18);
  van.add(stripe);

  [-0.24, 0.24].forEach((xPos) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), accentMat);
    hl.position.set(xPos, 0.38, 1.06);
    van.add(hl);
  });

  return van;
}

/**
 * Modern Smart Fulfillment Warehouse + Stacked Shipping Containers + Gantry Crane
 * with holographic cyan wireframe container scan.
 */
function createSmartWarehouseAndContainerYard() {
  const hub = new THREE.Group();

  // Main modern warehouse structure
  const whMat = new THREE.MeshStandardMaterial({
    color: 0x0b1930,
    metalness: 0.58,
    roughness: 0.36,
  });
  const whBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.35, 3.8), whMat);
  whBody.position.set(-4.8, 1.18, -3.6);
  hub.add(whBody);

  const whEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(5.62, 2.37, 3.82)),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
  );
  whEdges.position.copy(whBody.position);
  hub.add(whEdges);

  // Illuminated rooftop parapet & clerical glass band
  const glassBandMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.75,
  });
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.24, 0.06), glassBandMat);
  frontGlass.position.set(-4.8, 1.92, -1.68);
  hub.add(frontGlass);

  // 4 Glowing Loading Dock Bays
  for (let i = 0; i < 4; i += 1) {
    const bayGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.92, 0.06),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x0ea5e9 : 0x38bdf8,
        transparent: true,
        opacity: 0.5,
      })
    );
    bayGlow.position.set(-6.55 + i * 1.16, 0.48, -1.68);
    hub.add(bayGlow);
  }

  // Stacked Shipping Containers (Cyan, Freight Orange, Royal Blue, Slate)
  const containerColors = [0x0284c7, 0xea580c, 0x1d4ed8, 0x0e7490, 0xd97706];
  const containerSpecs = [
    [-8.6, 0.42, 0.4, 0],
    [-8.6, 1.26, 0.4, 1],
    [-8.6, 0.42, 1.5, 2],
    [-7.1, 0.42, 1.5, 1],
    [-7.1, 1.26, 1.5, 3],
    [5.6, 0.42, -2.4, 0],
    [5.6, 1.26, -2.4, 4],
    [5.6, 2.1, -2.4, 2],
    [7.0, 0.42, -2.4, 1],
    [7.0, 1.26, -2.4, 0],
    [5.6, 0.42, -1.25, 2],
    [7.0, 0.42, -1.25, 4],
  ];

  containerSpecs.forEach(([x, y, z, colorIdx]) => {
    const cMat = new THREE.MeshStandardMaterial({
      color: containerColors[colorIdx % containerColors.length],
      metalness: 0.52,
      roughness: 0.42,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.8, 0.92), cMat);
    box.position.set(x, y, z);
    hub.add(box);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.26, 0.81, 0.93)),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.28 })
    );
    edges.position.copy(box.position);
    hub.add(edges);
  });

  // Automated Overhead Gantry Crane + Suspended Holographic Wireframe Container
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.28,
  });
  const legPositions = [
    [4.5, 2.3, -3.2],
    [8.1, 2.3, -3.2],
    [4.5, 2.3, -0.5],
    [8.1, 2.3, -0.5],
  ];
  legPositions.forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 0.18), steelMat);
    leg.position.set(lx, ly, lz);
    hub.add(leg);
  });

  const bridgeBeam1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 0.22), steelMat);
  bridgeBeam1.position.set(6.3, 4.55, -3.2);
  const bridgeBeam2 = bridgeBeam1.clone();
  bridgeBeam2.position.set(6.3, 4.55, -0.5);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 2.9), steelMat);
  trolley.position.set(6.3, 4.45, -1.85);
  hub.add(bridgeBeam1, bridgeBeam2, trolley);

  // Holographic suspended container under crane
  const holoContainer = new THREE.Group();
  holoContainer.position.set(6.3, 3.25, -1.85);
  const holoCore = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.82, 0.96),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.18,
    })
  );
  const holoWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.36, 0.86, 1.0)),
    new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.92 })
  );
  holoContainer.add(holoCore, holoWire);
  hub.add(holoContainer);

  hub.userData.holoContainer = holoContainer;
  return hub;
}

/**
 * Digital Logistics Network Globe with glowing hub pins and parabolic freight arcs.
 */
function createDigitalLogisticsGlobe() {
  const globeGroup = new THREE.Group();
  globeGroup.position.set(3.8, 4.6, -7.4);

  const radius = 3.65;
  // Subtle inner dark core
  const innerSphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.985, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0x061329,
      transparent: true,
      opacity: 0.76,
    })
  );
  globeGroup.add(innerSphere);

  // Glowing wireframe geodesic lattice
  const wireSphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 28, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.18,
    })
  );
  globeGroup.add(wireSphere);

  // Outer atmospheric halo ring
  const haloRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 1.04, radius * 1.1, 64),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  globeGroup.add(haloRing);

  // Lat/Lon hub nodes & curved orbital routes
  const latLonToVec3 = (latDeg, lonDeg, r) => {
    const phi = ((90 - latDeg) * Math.PI) / 180;
    const theta = ((lonDeg + 180) * Math.PI) / 180;
    return new THREE.Vector3(
      -r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
  };

  const hubs = [
    [28.6, 77.2],  // Delhi NCR
    [19.0, 72.8],  // Mumbai
    [12.9, 77.6],  // Bengaluru
    [1.3, 103.8],  // Singapore
    [25.2, 55.3],  // Dubai
    [51.9, 4.5],   // Rotterdam
    [35.6, 139.7], // Tokyo
  ];

  const hubVectors = hubs.map(([lat, lon]) => latLonToVec3(lat, lon, radius * 1.01));
  const pinMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  hubVectors.forEach((vec) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), pinMat);
    dot.position.copy(vec);
    globeGroup.add(dot);
  });

  // Parabolic route arcs connecting India hubs to global nodes
  const arcPairs = [
    [0, 4],
    [4, 5],
    [1, 3],
    [2, 3],
    [3, 6],
    [0, 2],
  ];
  arcPairs.forEach(([aIdx, bIdx]) => {
    const start = hubVectors[aIdx];
    const end = hubVectors[bIdx];
    const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(radius * 1.28);
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
    const arcLine = new THREE.Line(
      arcGeo,
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 })
    );
    globeGroup.add(arcLine);
  });

  globeGroup.userData.haloRing = haloRing;
  return globeGroup;
}

/**
 * Interactive 3D Logistics Digital Twin powered by Three.js.
 * Lazy-loaded inside LandingPage so non-landing routes never download Three.js.
 */
export default function ThreeLogisticsScene({ scrollProgress = 0 }) {
  const mountRef = useRef(null);
  const scrollRef = useRef(scrollProgress);
  scrollRef.current = scrollProgress;

  const [webglReady, setWebglReady] = useState(() => canCreateWebGLContext());
  const [activePreset, setActivePreset] = useState('overview');
  const [motionPaused, setMotionPaused] = useState(false);
  const [zoomOffset, setZoomOffset] = useState(0);

  const presetRef = useRef(activePreset);
  presetRef.current = activePreset;
  const pausedRef = useRef(motionPaused);
  pausedRef.current = motionPaused;
  const zoomRef = useRef(zoomOffset);
  zoomRef.current = zoomOffset;

  const orbitOffsetRef = useRef({ yaw: 0, pitch: 0 });
  const pointerRef = useRef({ x: 0, y: 0, dragging: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.matches) {
        setMotionPaused(true);
      }
    }
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !webglReady) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return undefined;
    }

    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040b18, 0.022);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.1,
      120
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    const currentLookTarget = new THREE.Vector3(...CAMERA_PRESETS.overview.target);

    // --- Studio & Futuristic Corridor Lighting ---
    const hemiLight = new THREE.HemisphereLight(0x67e8f9, 0x060d1f, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0x93c5fd, 1.85);
    keyLight.position.set(12, 18, 14);
    scene.add(keyLight);

    const cyanRimLight = new THREE.PointLight(0x38bdf8, 2.8, 28);
    cyanRimLight.position.set(0, 4.5, 6);
    scene.add(cyanRimLight);

    const amberYardLight = new THREE.PointLight(0xf97316, 1.6, 22);
    amberYardLight.position.set(6.5, 4.2, -2.0);
    scene.add(amberYardLight);

    // --- Specular Wet-Asphalt Ground & Digital Coordinate Grid ---
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({
        color: 0x050d1d,
        metalness: 0.78,
        roughness: 0.24,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const grid = new THREE.GridHelper(54, 48, 0x0ea5e9, 0x0d2242);
    grid.position.y = 0.015;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.34;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.34;
    }
    scene.add(grid);

    // --- Animated Glowing Express Delivery Highway & Dispatch Routes ---
    const primaryCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-13.5, 0.06, -4.2),
        new THREE.Vector3(-6.2, 0.06, 0.2),
        new THREE.Vector3(-0.4, 0.06, 2.8),
        new THREE.Vector3(5.4, 0.06, 4.6),
        new THREE.Vector3(12.2, 0.06, 2.4),
        new THREE.Vector3(9.0, 0.06, -5.2),
        new THREE.Vector3(-2.5, 0.06, -6.5),
      ],
      true
    );

    // Asphalt road ribbon along primary route
    const roadRibbon = new THREE.Mesh(
      new THREE.TubeGeometry(primaryCurve, 140, 0.92, 6, true),
      new THREE.MeshStandardMaterial({ color: 0x09162c, metalness: 0.65, roughness: 0.32 })
    );
    roadRibbon.scale.y = 0.04;
    scene.add(roadRibbon);

    // Glowing cyan route guide line
    const primaryGlowTube = new THREE.Mesh(
      new THREE.TubeGeometry(primaryCurve, 140, 0.065, 8, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    primaryGlowTube.position.y = 0.05;
    scene.add(primaryGlowTube);

    // Secondary urban warehouse dispatch loop
    const secondaryCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-4.8, 0.06, -1.2),
        new THREE.Vector3(-1.5, 0.06, -0.4),
        new THREE.Vector3(2.8, 0.06, 0.8),
        new THREE.Vector3(4.2, 0.06, -1.8),
        new THREE.Vector3(0.4, 0.06, -3.6),
      ],
      true
    );
    const secondaryGlowTube = new THREE.Mesh(
      new THREE.TubeGeometry(secondaryCurve, 90, 0.045, 8, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.78 })
    );
    secondaryGlowTube.position.y = 0.04;
    scene.add(secondaryGlowTube);

    // --- Glowing Shipment Location Indicators (Sonar Beacons) ---
    const beaconCoords = [
      { pos: [-4.8, 0.05, -1.3], color: 0x38bdf8 },
      { pos: [2.8, 0.05, 0.8], color: 0x22d3ee },
      { pos: [5.4, 0.05, 4.6], color: 0xfbbf24 },
    ];
    const pulseRings = [];
    beaconCoords.forEach(({ pos, color }) => {
      const baseDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 24),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      baseDisc.rotation.x = -Math.PI / 2;
      baseDisc.position.set(...pos);
      scene.add(baseDisc);

      const pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.48, 32),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      );
      pulseRing.rotation.x = -Math.PI / 2;
      pulseRing.position.set(...pos);
      scene.add(pulseRing);
      pulseRings.push(pulseRing);

      // Vertical light beam + floating diamond pin
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.12, 2.2, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        })
      );
      beam.position.set(pos[0], 1.15, pos[2]);
      scene.add(beam);

      const pinOcta = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshBasicMaterial({ color })
      );
      pinOcta.position.set(pos[0], 2.35, pos[2]);
      scene.add(pinOcta);
      pulseRings.push({ octa: pinOcta });
    });

    // --- Populate 3D Models ---
    const heroTruck = createArticulatedSemiTruck();
    heroTruck.scale.setScalar(0.88);
    scene.add(heroTruck);

    const vanOne = createExpressDeliveryVan(0x38bdf8);
    const vanTwo = createExpressDeliveryVan(0xfbbf24);
    scene.add(vanOne, vanTwo);

    const warehouseHub = createSmartWarehouseAndContainerYard();
    scene.add(warehouseHub);

    const digitalGlobe = createDigitalLogisticsGlobe();
    scene.add(digitalGlobe);

    // --- Floating Digital Telemetry Particles ---
    const particleCount = isMobile ? 70 : 150;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 32;
      particlePositions[i * 3 + 1] = 0.6 + Math.random() * 9.5;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(
      particleGeo,
      new THREE.PointsMaterial({
        color: 0x67e8f9,
        size: 0.09,
        transparent: true,
        opacity: 0.65,
      })
    );
    scene.add(particles);

    // Glowing data packets racing along routes
    const dataPackets = [0, 0.33, 0.66].map((offset) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      orb.userData.offset = offset;
      scene.add(orb);
      return orb;
    });

    // --- Pointer & Orbit Interaction Handlers ---
    const dom = renderer.domElement;
    const onPointerDown = (e) => {
      pointerRef.current.dragging = true;
      pointerRef.current.lastX = e.clientX;
      pointerRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      }
      if (pointerRef.current.dragging) {
        const dx = e.clientX - pointerRef.current.lastX;
        const dy = e.clientY - pointerRef.current.lastY;
        pointerRef.current.lastX = e.clientX;
        pointerRef.current.lastY = e.clientY;
        orbitOffsetRef.current.yaw = Math.max(
          -0.85,
          Math.min(0.85, orbitOffsetRef.current.yaw - dx * 0.0045)
        );
        orbitOffsetRef.current.pitch = Math.max(
          -0.25,
          Math.min(0.45, orbitOffsetRef.current.pitch + dy * 0.0035)
        );
      }
    };
    const onPointerUp = () => {
      pointerRef.current.dragging = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    // Resize handling
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pause GPU rendering when scrolled completely out of viewport
    let isVisible = true;
    let observer;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.02 }
      );
      observer.observe(container);
    }

    // --- Animation Loop ---
    let rafId;
    let simTime = 0.24; // Initial truck position right in the hero spotlight
    let lastClock = performance.now();

    const placeVehicleOnCurve = (mesh, curve, u) => {
      const t = ((u % 1) + 1) % 1;
      const ahead = (t + 0.015) % 1;
      const pos = curve.getPointAt(t);
      const look = curve.getPointAt(ahead);
      mesh.position.copy(pos);
      mesh.lookAt(look.x, pos.y, look.z);
    };

    // Set initial positions immediately
    placeVehicleOnCurve(heroTruck, primaryCurve, simTime);
    placeVehicleOnCurve(vanOne, secondaryCurve, 0.15);
    placeVehicleOnCurve(vanTwo, primaryCurve, 0.68);

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastClock) / 1000, 0.05);
      lastClock = now;

      if (!isVisible || document.hidden) return;

      if (!pausedRef.current) {
        simTime += dt;

        // Move Semi-Truck smoothly along express corridor & spin 10 wheels
        placeVehicleOnCurve(heroTruck, primaryCurve, 0.22 + simTime * 0.038);
        heroTruck.userData.wheels.forEach((w) => {
          w.rotation.x += dt * 5.2;
        });

        // Move Express Vans
        placeVehicleOnCurve(vanOne, secondaryCurve, 0.15 + simTime * 0.065);
        placeVehicleOnCurve(vanTwo, primaryCurve, 0.68 + simTime * 0.046);

        // Move glowing data packets along primary route
        dataPackets.forEach((orb) => {
          const p = primaryCurve.getPointAt((orb.userData.offset + simTime * 0.14) % 1);
          orb.position.set(p.x, 0.18, p.z);
        });

        // Rotate digital network globe & gently hover holographic crane container
        digitalGlobe.rotation.y += dt * 0.14;
        if (warehouseHub.userData.holoContainer) {
          warehouseHub.userData.holoContainer.position.y =
            3.15 + Math.sin(simTime * 1.8) * 0.18;
        }

        // Animate location beacons & sonar rings
        pulseRings.forEach((item, idx) => {
          if (item.octa) {
            item.octa.rotation.y += dt * 1.6;
            item.octa.position.y = 2.3 + Math.sin(simTime * 2.2 + idx) * 0.12;
          } else {
            const cycle = (simTime * 0.75 + idx * 0.33) % 1;
            const scale = 1 + cycle * 2.1;
            item.scale.set(scale, scale, 1);
            item.material.opacity = (1 - cycle) * 0.75;
          }
        });

        particles.rotation.y += dt * 0.02;
      }

      // Smooth camera interpolation combining preset + drag orbit + pointer parallax + scroll transition
      const preset = CAMERA_PRESETS[presetRef.current] || CAMERA_PRESETS.overview;
      const baseVec = new THREE.Vector3(...preset.pos);
      const targetVec = new THREE.Vector3(...preset.target);

      const scrollShift = Math.min(Math.max(scrollRef.current, 0), 1);
      const offset = baseVec.clone().sub(targetVec);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += orbitOffsetRef.current.yaw + pointerRef.current.x * 0.08;
      spherical.phi = Math.max(
        0.35,
        Math.min(
          1.42,
          spherical.phi - orbitOffsetRef.current.pitch - pointerRef.current.y * 0.05 - scrollShift * 0.16
        )
      );
      spherical.radius = Math.max(7.5, Math.min(25, spherical.radius + zoomRef.current + scrollShift * 2.4));

      const desiredPos = targetVec.clone().add(new THREE.Vector3().setFromSpherical(spherical));
      camera.position.lerp(desiredPos, 0.065);
      currentLookTarget.lerp(targetVec, 0.065);
      camera.lookAt(currentLookTarget);

      if (digitalGlobe.userData.haloRing) {
        digitalGlobe.userData.haloRing.lookAt(camera.position);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [webglReady]);

  const handleResetCamera = () => {
    orbitOffsetRef.current = { yaw: 0, pitch: 0 };
    setZoomOffset(0);
    setActivePreset('overview');
  };

  return (
    <div
      className="relative h-full w-full select-none overflow-hidden"
      data-testid="three-logistics-viewport"
    >
      {webglReady ? (
        <div
          ref={mountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D LogiTrack Digital Logistics Environment"
          role="img"
        />
      ) : (
        /* Lightweight Mobile / Non-WebGL Illustrated 3D Corridor Fallback */
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#040b18] via-[#091a38] to-[#040b18] p-6">
          <svg
            viewBox="0 0 640 400"
            className="h-full max-h-[380px] w-full max-w-2xl"
            aria-label="LogiTrack Logistics Network Illustration"
          >
            <defs>
              <linearGradient id="fallbackRoute" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#38BDF8" stopOpacity="1" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.3" />
              </linearGradient>
            </defs>
            <circle cx="465" cy="145" r="108" fill="#081b38" stroke="#38BDF8" strokeOpacity="0.35" />
            <ellipse cx="465" cy="145" rx="108" ry="42" fill="none" stroke="#38BDF8" strokeOpacity="0.25" />
            <ellipse cx="465" cy="145" rx="48" ry="108" fill="none" stroke="#38BDF8" strokeOpacity="0.25" />
            <path
              d="M70 320 Q 250 245, 420 275 T 595 215"
              fill="none"
              stroke="url(#fallbackRoute)"
              strokeWidth="5"
              className="lt-animate-dash"
            />
            {/* Warehouse & Truck Silhouette */}
            <rect x="92" y="190" width="130" height="75" rx="6" fill="#0F264A" stroke="#38BDF8" strokeOpacity="0.5" />
            <rect x="275" y="218" width="128" height="54" rx="6" fill="#1D4ED8" stroke="#67E8F9" />
            <rect x="405" y="232" width="46" height="40" rx="5" fill="#2563EB" stroke="#BAE6FD" />
            <circle cx="305" cy="276" r="11" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" />
            <circle cx="378" cy="276" r="11" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" />
            <circle cx="432" cy="276" r="11" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" />
          </svg>
        </div>
      )}

      {/* Floating 3D Telemetry HUD Elements */}
      <div className="pointer-events-none absolute right-4 top-24 hidden flex-col gap-2.5 xl:flex">
        <div className="lt-glass-pill lt-float-card rounded-xl px-3.5 py-2.5 text-xs text-slate-200 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <span className="font-mono text-[11px] font-bold tracking-wider text-cyan-300">
              CORRIDOR TELEMETRY
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-300">
            Active Route Spline • <span className="font-semibold text-white">2-Opt Sequenced</span>
          </p>
        </div>

        <div
          className="lt-glass-pill lt-float-card rounded-xl px-3.5 py-2.5 text-xs text-slate-200 shadow-lg"
          style={{ animationDelay: '1.4s' }}
        >
          <div className="flex items-center justify-between gap-4">
            <span className="text-[11px] text-slate-400">AI Delay Risk Engine</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-400/30">
              LOW RISK
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-cyan-200">
            Scikit-Learn GBR + GBC Active
          </p>
        </div>
      </div>

      {/* Interactive 3D Camera & Motion Controls */}
      <div className=" absolute bottom-4 right-4 z-20 flex flex-wrap items-center gap-1.5">
        <div className="lt-glass-pill hidden items-center gap-1 rounded-full p-1 sm:flex">
          {Object.entries(CAMERA_PRESETS).map(([key, cfg]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActivePreset(key)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                activePreset === key
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_14px_rgba(56,189,248,0.45)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        <div className="lt-glass-pill flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => setZoomOffset((z) => Math.max(-5, z - 1.6))}
            title="Zoom in 3D view"
            aria-label="Zoom in 3D view"
            className="rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-cyan-300"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomOffset((z) => Math.min(6, z + 1.6))}
            title="Zoom out 3D view"
            aria-label="Zoom out 3D view"
            className="rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-cyan-300"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            title="Reset 3D camera angle"
            aria-label="Reset 3D camera angle"
            className="rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-cyan-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMotionPaused((p) => !p)}
            title={motionPaused ? 'Resume 3D animation' : 'Pause 3D animation'}
            aria-label={motionPaused ? 'Resume 3D animation' : 'Pause 3D animation'}
            className="rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-cyan-300"
          >
            {motionPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        </div>

        <span className="lt-glass-pill hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium text-slate-300 lg:inline-flex">
          <Compass className="h-3 w-3 text-cyan-400" /> Drag to rotate
        </span>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export function Hero3D({ recoveryRate = 0 }: { recoveryRate?: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 300;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.35, 6.2);
    camera.lookAt(0, 0.1, 0);

    // Lighting
    const ambient = new THREE.AmbientLight(0x94a3b8, 1.1);
    scene.add(ambient);
    const violetLight = new THREE.PointLight(0x7c5cff, 4.5, 18);
    violetLight.position.set(-3.5, 3, 4);
    scene.add(violetLight);
    const cyanLight = new THREE.PointLight(0x22d3ee, 4.2, 18);
    cyanLight.position.set(3.8, 2.2, 3.5);
    scene.add(cyanLight);
    const bottomLight = new THREE.PointLight(0x10b981, 2.4, 14);
    bottomLight.position.set(0, -2.5, 2.5);
    scene.add(bottomLight);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // 1. Centerpiece 3D Delivery Parcel
    const parcelGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1.55, 1.25, 1.35);
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x1e2958,
      metalness: 0.45,
      roughness: 0.3,
      emissive: 0x312e81,
      emissiveIntensity: 0.38,
    });
    const parcelMesh = new THREE.Mesh(boxGeo, boxMat);
    parcelGroup.add(parcelMesh);

    // Glowing tape straps
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const strap1 = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.28, 0.18), strapMat);
    const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.28, 1.38), strapMat);
    parcelGroup.add(strap1, strap2);

    // Wireframe AI Shield around parcel
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.9, 1.6, 1.7));
    const shield = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.55 })
    );
    parcelGroup.add(shield);
    worldGroup.add(parcelGroup);

    // 2. Orbital AI Connection Rings
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.018, 16, 120),
      new THREE.MeshBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: 0.5 })
    );
    ring1.rotation.x = Math.PI / 2.4;
    ring1.rotation.y = 0.22;
    worldGroup.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.75, 0.012, 16, 120),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.32 })
    );
    ring2.rotation.x = Math.PI / 1.95;
    ring2.rotation.y = -0.35;
    worldGroup.add(ring2);

    // 3. Floating Location Pins & Animated Delivery Routes
    const pinPositions = [
      new THREE.Vector3(-2.55, 0.85, 0.6),
      new THREE.Vector3(2.45, 0.95, 0.4),
      new THREE.Vector3(-1.9, -1.1, 1.15),
      new THREE.Vector3(2.05, -0.95, -0.7),
    ];

    const pinColors = [0x22d3ee, 0x10b981, 0x7c5cff, 0x3b82f6];
    const pins: THREE.Group[] = [];
    const routePulses: Array<{ curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number; speed: number }> = [];

    pinPositions.forEach((pos, idx) => {
      const pin = new THREE.Group();
      const head = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({
          color: pinColors[idx],
          emissive: pinColors[idx],
          emissiveIntensity: 0.85,
          roughness: 0.2,
        })
      );
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.31, 24),
        new THREE.MeshBasicMaterial({ color: pinColors[idx], side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.18;
      pin.add(head, halo);
      pin.position.copy(pos);
      worldGroup.add(pin);
      pins.push(pin);

      // Curved AI route arc to parcel
      const mid = pos.clone().multiplyScalar(0.5);
      mid.y += 1.05;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), mid, pos);
      const points = curve.getPoints(36);
      const arcLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: pinColors[idx], transparent: true, opacity: 0.42 })
      );
      worldGroup.add(arcLine);

      // Traveling signal pulse along the route
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      worldGroup.add(pulse);
      routePulses.push({ curve, mesh: pulse, offset: idx * 0.25, speed: 0.32 + idx * 0.05 });
    });

    // Subtle pointer tilt
    let targetRotX = 0;
    let targetRotY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetRotY = nx * 0.45;
      targetRotX = ny * 0.25;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let animId = 0;

    const renderFrame = () => {
      const t = clock.getElapsedTime();
      if (!prefersReduced) {
        parcelGroup.rotation.y = t * 0.45;
        parcelGroup.rotation.x = Math.sin(t * 0.6) * 0.1;
        parcelGroup.position.y = Math.sin(t * 1.4) * 0.12;
        shield.rotation.y = -t * 0.25;
        ring1.rotation.z = t * 0.18;
        ring2.rotation.z = -t * 0.12;

        pins.forEach((pin, idx) => {
          pin.position.y = pinPositions[idx].y + Math.sin(t * 1.8 + idx * 1.4) * 0.11;
          pin.children[0].rotation.y = t * 1.2;
        });

        routePulses.forEach((p) => {
          const u = (t * p.speed + p.offset) % 1;
          p.mesh.position.copy(p.curve.getPoint(u));
        });

        worldGroup.rotation.y += (targetRotY - worldGroup.rotation.y) * 0.05;
        worldGroup.rotation.x += (targetRotX - worldGroup.rotation.x) * 0.05;
      }
      renderer.render(scene, camera);
      if (!prefersReduced) {
        animId = requestAnimationFrame(renderFrame);
      }
    };
    renderFrame();

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative h-[260px] sm:h-[300px] w-full select-none">
      {/* Soft glow behind canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-3xl"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(124,92,255,0.28) 0%, rgba(34,211,238,0.12) 38%, transparent 72%)',
        }}
      />

      {webglFailed ? (
        <div className="flex h-full w-full items-center justify-center rounded-2xl border border-violet-500/30 bg-navy-900/60">
          <div className="text-center">
            <div className="mx-auto mb-3 h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-400 p-[2px]">
              <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-navy-950 font-display text-lg font-bold text-cyan-300">
                AI
              </div>
            </div>
            <p className="text-xs font-medium text-slate-300">Live Delivery Route Network</p>
            <p className="mt-0.5 text-[11px] text-emerald-300">Recovery Engine Active</p>
          </div>
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Floating glowing recovery status chip */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-emerald-500/35 bg-navy-950/85 px-3 py-1.5 backdrop-blur-md">
        <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
        <span className="text-[11px] font-semibold text-emerald-200">
          AI Recovery Status · {recoveryRate.toFixed(1)}% Saved
        </span>
      </div>

      <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-navy-950/80 px-2.5 py-1 backdrop-blur-md">
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
        <span className="font-mono text-[10px] font-medium text-slate-300">EN · HI · MR</span>
      </div>
    </div>
  );
}

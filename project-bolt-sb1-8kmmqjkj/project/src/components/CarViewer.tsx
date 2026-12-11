import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

export type ViewerPreset = 'drive' | 'xray';

interface CarViewerProps {
  color: string;
  speed: number;
  wheelSpin: number;
  brake?: number;
  hazards?: boolean;
  headlights?: boolean;
  mode?: string;
  name?: string;
  model?: string;
  preset?: ViewerPreset;
  onPresetChange?: (p: ViewerPreset) => void;
  showroomSilver?: boolean;
  onToggleSilver?: () => void;
}

/** Build a closed 3D sculpted wedge/block from front & back cross-sections. */
function createLoftedSection(
  sections: { x: number; yBottom: number; yTop: number; zHalfBottom: number; zHalfTop: number }[]
): THREE.BufferGeometry {
  const positions: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  const rings = sections.map((s) => [
    [s.x, s.yBottom, -s.zHalfBottom],
    [s.x, s.yBottom, s.zHalfBottom],
    [s.x, s.yTop, s.zHalfTop],
    [s.x, s.yTop, -s.zHalfTop],
  ]);

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4;
      pushQuad(r0[k], r0[next], r1[next], r1[k]);
    }
  }
  const first = rings[0];
  pushQuad(first[3], first[2], first[1], first[0]);
  const last = rings[rings.length - 1];
  pushQuad(last[0], last[1], last[2], last[3]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.computeVertexNormals();
  return geo;
}

function resolveBodyType(model?: string): 'supercar' | 'sedan' | 'suv' | 'track' {
  const m = (model ?? '').toUpperCase();
  if (m.includes('OFFROAD') || m.includes('SUV') || m.includes('4X4')) return 'suv';
  if (m.includes('SEDAN') || m.includes('GT')) return 'sedan';
  if (m.includes('HYPER') || m.includes('TRACK')) return 'track';
  return 'supercar';
}

export function CarViewer({
  color,
  speed,
  wheelSpin,
  brake = 0,
  hazards = false,
  headlights = true,
  mode = 'chill',
  name,
  model = 'QNX-COCKPIT-X1',
  preset: controlledPreset,
  onPresetChange,
  showroomSilver = false,
  onToggleSilver,
}: CarViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const carRef = useRef<THREE.Group | null>(null);
  const wheelsRef = useRef<THREE.Group[]>([]);
  const roadMarksRef = useRef<THREE.Mesh[]>([]);
  const sideMarksRef = useRef<THREE.Mesh[]>([]);

  const shellPaintMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shellTrimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shellGlassMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const headMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const tailMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const hazardMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const [internalPreset, setInternalPreset] = useState<ViewerPreset>('drive');
  const activePreset = controlledPreset ?? internalPreset;
  const setPreset = (p: ViewerPreset) => {
    setInternalPreset(p);
    onPresetChange?.(p);
  };

  const headingRef = useRef(0.72);
  const radiusRef = useRef(5.8);
  const elevationRef = useRef(1.85);
  const lookTargetRef = useRef(new THREE.Vector3(0.05, 0.55, 0));
  const targetCameraRef = useRef<{ heading?: number; radius?: number; elevation?: number } | null>(null);

  const speedRef = useRef(speed);
  const wheelSpinRef = useRef(wheelSpin);
  const brakeRef = useRef(brake);
  const hazardsRef = useRef(hazards);
  const headlightsRef = useRef(headlights);
  const presetRef = useRef<ViewerPreset>(activePreset);
  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { wheelSpinRef.current = wheelSpin; }, [wheelSpin]);
  useEffect(() => { brakeRef.current = brake; }, [brake]);
  useEffect(() => { hazardsRef.current = hazards; }, [hazards]);
  useEffect(() => { headlightsRef.current = headlights; }, [headlights]);
  useEffect(() => { autoRotateRef.current = autoRotate; }, [autoRotate]);

  const effectiveColor = showroomSilver ? '#dce3ec' : color;
  const bodyType = resolveBodyType(model);

  useEffect(() => {
    presetRef.current = activePreset;
    if (activePreset === 'xray') {
      targetCameraRef.current = { heading: 1.48, radius: 5.5, elevation: 1.7 };
    } else {
      targetCameraRef.current = { heading: 0.72, radius: 5.8, elevation: 1.85 };
    }
  }, [activePreset]);

  const buildCar = useMemo(() => (scene: THREE.Scene, paint: string, kind: 'supercar' | 'sedan' | 'suv' | 'track') => {
    if (carRef.current) {
      scene.remove(carRef.current);
      carRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      wheelsRef.current = [];
    }

    const car = new THREE.Group();

    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paint),
      metalness: 0.76,
      roughness: 0.22,
      side: THREE.DoubleSide,
      transparent: false,
      opacity: 1,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#171d28',
      metalness: 0.5,
      roughness: 0.52,
      side: THREE.DoubleSide,
      transparent: false,
      opacity: 1,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#070e18',
      metalness: 0.92,
      roughness: 0.08,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });

    const frameMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.28 });
    const batteryMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
    const hvCableMat = new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 0.75, roughness: 0.35 });
    const cabinDarkMat = new THREE.MeshStandardMaterial({ color: '#0d1118', roughness: 0.8, metalness: 0.2 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#0d1017', metalness: 0.25, roughness: 0.8 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.96, roughness: 0.16 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.35 });
    const discMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.3 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e0f2fe', emissiveIntensity: 2.0 });
    const tailMat = new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 1.6 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 1.2 });

    shellPaintMatRef.current = paintMat;
    shellTrimMatRef.current = trimMat;
    shellGlassMatRef.current = glassMat;
    headMatRef.current = headMat;
    tailMatRef.current = tailMat;
    hazardMatRef.current = hazardMat;

    // 1. Internal Spaceframe Chassis & EV Battery (revealed in X-Ray)
    const chassis = new THREE.Group();
    const rideLift = kind === 'suv' ? 0.16 : 0;
    [-0.58, 0.58].forEach((z) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.09, 0.08), frameMat);
      rail.position.set(0.05, 0.24 + rideLift, z);
      chassis.add(rail);
    });
    [1.95, 1.38, -0.5, -1.42, -1.96].forEach((x) => {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 1.24), frameMat);
      cross.position.set(x, 0.25 + rideLift, 0);
      chassis.add(cross);
    });
    for (let bx = -0.35; bx <= 0.55; bx += 0.45) {
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.98), batteryMat);
      cell.position.set(bx, 0.25 + rideLift, 0);
      chassis.add(cell);
    }
    const frontMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 16), frameMat);
    frontMotor.rotation.x = Math.PI / 2;
    frontMotor.position.set(1.42, 0.36 + rideLift, 0);
    chassis.add(frontMotor);
    const rearMotor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.72), batteryMat);
    rearMotor.position.set(-1.35, 0.38 + rideLift, 0);
    chassis.add(rearMotor);
    [-0.14, 0.14].forEach((z) => {
      const hvLine = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.035, 0.035), hvCableMat);
      hvLine.position.set(0.05, 0.31 + rideLift, z);
      chassis.add(hvLine);
    });
    [
      [1.42, -0.78], [1.42, 0.78], [-1.4, -0.82], [-1.4, 0.82],
    ].forEach(([x, z]) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 10), caliperMat);
      strut.position.set(x, 0.48 + rideLift * 0.7, z * 0.76);
      strut.rotation.x = z > 0 ? 0.25 : -0.25;
      chassis.add(strut);
    });
    car.add(chassis);

    // 2. Closed Exterior Body by Model Type
    if (kind === 'suv') {
      // Rugged 4x4 SUV
      const mainBody = new THREE.Mesh(
        createLoftedSection([
          { x: -2.18, yBottom: 0.44, yTop: 1.12, zHalfBottom: 0.96, zHalfTop: 0.92 },
          { x: 0.85, yBottom: 0.42, yTop: 1.12, zHalfBottom: 0.98, zHalfTop: 0.94 },
          { x: 2.18, yBottom: 0.45, yTop: 1.04, zHalfBottom: 0.92, zHalfTop: 0.86 },
          { x: 2.34, yBottom: 0.48, yTop: 0.92, zHalfBottom: 0.84, zHalfTop: 0.78 },
        ]),
        paintMat
      );
      mainBody.castShadow = true;
      car.add(mainBody);

      const cabin = new THREE.Mesh(
        createLoftedSection([
          { x: -2.06, yBottom: 1.10, yTop: 1.66, zHalfBottom: 0.88, zHalfTop: 0.76 },
          { x: -0.25, yBottom: 1.10, yTop: 1.70, zHalfBottom: 0.90, zHalfTop: 0.78 },
          { x: 0.45, yBottom: 1.10, yTop: 1.66, zHalfBottom: 0.88, zHalfTop: 0.76 },
          { x: 0.95, yBottom: 1.08, yTop: 1.14, zHalfBottom: 0.88, zHalfTop: 0.86 },
        ]),
        paintMat
      );
      cabin.castShadow = true;
      car.add(cabin);

      // Tinted greenhouse band & windshield
      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 1.62), glassMat);
      glassBand.position.set(-0.78, 1.38, 0);
      car.add(glassBand);
      const ws = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 1.48), glassMat);
      ws.position.set(0.68, 1.38, 0);
      ws.rotation.z = -0.68;
      car.add(ws);

      // Roof rack + LED lightbar + flared fenders + skid plates + rear spare
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.35), trimMat);
      rack.position.set(-0.85, 1.73, 0);
      car.add(rack);
      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.24), headMat);
      roofBar.position.set(0.24, 1.74, 0);
      car.add(roofBar);
      [-0.99, 0.99].forEach((z) => {
        const sill = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.14), trimMat);
        sill.position.set(0.0, 0.42, z);
        car.add(sill);
      });
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 1.26), trimMat);
      grille.position.set(2.33, 0.72, 0);
      car.add(grille);
      const skidFront = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 1.3), frameMat);
      skidFront.position.set(2.22, 0.42, 0);
      car.add(skidFront);
      [-0.66, 0.66].forEach((z) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.34), headMat);
        hl.position.set(2.32, 0.8, z);
        car.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.22), tailMat);
        tl.position.set(-2.19, 0.92, z * 1.15);
        car.add(tl);
      });
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 22), tireMat);
      spare.rotation.z = Math.PI / 2;
      spare.position.set(-2.26, 0.86, 0);
      car.add(spare);
    } else if (kind === 'sedan') {
      // Sleek 4-Door Performance EV Fastback Sedan
      const body = new THREE.Mesh(
        createLoftedSection([
          { x: -2.28, yBottom: 0.26, yTop: 0.86, zHalfBottom: 0.92, zHalfTop: 0.86 },
          { x: -1.35, yBottom: 0.24, yTop: 0.90, zHalfBottom: 0.96, zHalfTop: 0.90 },
          { x: 0.92, yBottom: 0.24, yTop: 0.84, zHalfBottom: 0.96, zHalfTop: 0.88 },
          { x: 2.15, yBottom: 0.24, yTop: 0.68, zHalfBottom: 0.90, zHalfTop: 0.82 },
          { x: 2.42, yBottom: 0.25, yTop: 0.50, zHalfBottom: 0.78, zHalfTop: 0.72 },
        ]),
        paintMat
      );
      body.castShadow = true;
      car.add(body);

      const roof = new THREE.Mesh(
        createLoftedSection([
          { x: -1.75, yBottom: 0.86, yTop: 1.02, zHalfBottom: 0.80, zHalfTop: 0.68 },
          { x: -0.75, yBottom: 0.88, yTop: 1.30, zHalfBottom: 0.82, zHalfTop: 0.68 },
          { x: 0.30, yBottom: 0.86, yTop: 1.28, zHalfBottom: 0.82, zHalfTop: 0.68 },
          { x: 1.08, yBottom: 0.82, yTop: 0.86, zHalfBottom: 0.80, zHalfTop: 0.76 },
        ]),
        paintMat
      );
      roof.castShadow = true;
      car.add(roof);

      const glassRoof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.04, 1.22), glassMat);
      glassRoof.position.set(-0.22, 1.29, 0);
      car.add(glassRoof);
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 1.56), glassMat);
      sideGlass.position.set(-0.25, 1.06, 0);
      car.add(sideGlass);
      const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 1.42), glassMat);
      ws.position.set(0.7, 1.04, 0);
      ws.rotation.z = -0.94;
      car.add(ws);

      const frontBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 1.44), headMat);
      frontBar.position.set(2.41, 0.52, 0);
      car.add(frontBar);
      const rearBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.56), tailMat);
      rearBar.position.set(-2.28, 0.78, 0);
      car.add(rearBar);
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 1.72), trimMat);
      splitter.position.set(2.28, 0.22, 0);
      car.add(splitter);
      [-0.97, 0.97].forEach((z) => {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.08), trimMat);
        skirt.position.set(0.05, 0.22, z);
        car.add(skirt);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.2), paintMat);
        mirror.position.set(0.68, 0.90, z * 1.04);
        car.add(mirror);
      });
    } else {
      // Closed Sleek Mid-Engine Supercar (QNX-COCKPIT-X1 & Track Hypercar)
      const isTrack = kind === 'track';

      // Smooth closed center monocoque tub + sculpted nose
      const noseGeo = createLoftedSection([
        { x: 0.72, yBottom: 0.24, yTop: 0.76, zHalfBottom: 0.90, zHalfTop: 0.84 },
        { x: 1.72, yBottom: 0.23, yTop: 0.68, zHalfBottom: 0.92, zHalfTop: 0.86 },
        { x: 2.18, yBottom: 0.21, yTop: 0.54, zHalfBottom: 0.90, zHalfTop: 0.82 },
        { x: 2.40, yBottom: 0.22, yTop: 0.42, zHalfBottom: 0.76, zHalfTop: 0.70 },
      ]);
      const noseMesh = new THREE.Mesh(noseGeo, paintMat);
      noseMesh.castShadow = true;
      car.add(noseMesh);

      // Flush closed center body core (cleanly seals cabin & doors)
      const coreGeo = createLoftedSection([
        { x: -2.18, yBottom: 0.26, yTop: 0.88, zHalfBottom: 0.90, zHalfTop: 0.84 },
        { x: -0.70, yBottom: 0.23, yTop: 0.84, zHalfBottom: 0.96, zHalfTop: 0.88 },
        { x: 0.75, yBottom: 0.23, yTop: 0.78, zHalfBottom: 0.94, zHalfTop: 0.86 },
      ]);
      const coreMesh = new THREE.Mesh(coreGeo, paintMat);
      coreMesh.castShadow = true;
      car.add(coreMesh);

      // Front grille, splitter & boomerang LED headlights + amber brow
      const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.17, 1.18), trimMat);
      frontGrille.position.set(2.37, 0.31, 0);
      car.add(frontGrille);
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(isTrack ? 0.58 : 0.45, 0.04, 1.80), trimMat);
      splitter.position.set(2.24, 0.19, 0);
      car.add(splitter);
      [-0.64, 0.64].forEach((z) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.42), headMat);
        hl.position.set(2.30, 0.45, z);
        hl.rotation.y = z > 0 ? -0.25 : 0.25;
        car.add(hl);
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.40), hazardMat);
        brow.position.set(2.27, 0.50, z);
        brow.rotation.y = z > 0 ? -0.25 : 0.25;
        car.add(brow);
        const intakeFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.05), trimMat);
        intakeFin.position.set(2.27, 0.33, z * 1.18);
        intakeFin.rotation.y = z > 0 ? -0.32 : 0.32;
        car.add(intakeFin);
      });

      // Flared Front & Rear Fenders
      [-0.82, 0.82].forEach((z) => {
        const fGeo = createLoftedSection([
          { x: 0.74, yBottom: 0.42, yTop: 0.76, zHalfBottom: 0.19, zHalfTop: 0.17 },
          { x: 1.42, yBottom: 0.68, yTop: 0.82, zHalfBottom: 0.22, zHalfTop: 0.18 },
          { x: 2.04, yBottom: 0.42, yTop: 0.62, zHalfBottom: 0.18, zHalfTop: 0.16 },
        ]);
        const fender = new THREE.Mesh(fGeo, paintMat);
        fender.position.z = z;
        fender.castShadow = true;
        car.add(fender);

        const rGeo = createLoftedSection([
          { x: -2.18, yBottom: 0.36, yTop: 0.88, zHalfBottom: 0.21, zHalfTop: 0.16 },
          { x: -1.42, yBottom: 0.72, yTop: 0.93, zHalfBottom: 0.25, zHalfTop: 0.21 },
          { x: -0.72, yBottom: 0.34, yTop: 0.94, zHalfBottom: 0.22, zHalfTop: 0.18 },
        ]);
        const haunch = new THREE.Mesh(rGeo, paintMat);
        haunch.position.z = z;
        haunch.castShadow = true;
        car.add(haunch);
      });

      // Lower side skirts & signature C-pillar dark side intake blades
      [-0.96, 0.96].forEach((z) => {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.11, 0.14), paintMat);
        skirt.position.set(0.05, 0.22, z);
        car.add(skirt);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.13), trimMat);
        blade.position.set(-0.62, 0.66, z * 0.93);
        blade.rotation.z = -0.22;
        car.add(blade);
        const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.14), cabinDarkMat);
        scoop.position.set(-0.56, 0.62, z * 0.91);
        scoop.rotation.z = -0.22;
        car.add(scoop);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.20), paintMat);
        mirror.position.set(0.58, 0.78, z * 1.04);
        car.add(mirror);
      });

      // Closed Teardrop Glass Canopy + Painted Roofline + Rear Engine Louver Deck
      const canopy = new THREE.Mesh(
        createLoftedSection([
          { x: -1.65, yBottom: 0.86, yTop: 0.96, zHalfBottom: 0.64, zHalfTop: 0.56 },
          { x: -0.78, yBottom: 0.86, yTop: 1.16, zHalfBottom: 0.78, zHalfTop: 0.62 },
          { x: 0.28, yBottom: 0.84, yTop: 1.15, zHalfBottom: 0.78, zHalfTop: 0.60 },
          { x: 0.94, yBottom: 0.76, yTop: 0.79, zHalfBottom: 0.74, zHalfTop: 0.70 },
        ]),
        glassMat
      );
      car.add(canopy);

      const roofCap = new THREE.Mesh(
        createLoftedSection([
          { x: -0.82, yBottom: 1.13, yTop: 1.18, zHalfBottom: 0.64, zHalfTop: 0.58 },
          { x: -0.25, yBottom: 1.15, yTop: 1.20, zHalfBottom: 0.64, zHalfTop: 0.58 },
          { x: 0.28, yBottom: 1.12, yTop: 1.16, zHalfBottom: 0.62, zHalfTop: 0.56 },
        ]),
        paintMat
      );
      roofCap.castShadow = true;
      car.add(roofCap);

      // Rear hexagonal grille, diffuser, twin triangular taillights & integrated/GT wing
      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 1.84), paintMat);
      rearBumper.position.set(-2.14, 0.56, 0);
      car.add(rearBumper);
      const hexGrille = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.14, 6), trimMat);
      hexGrille.rotation.z = Math.PI / 2;
      hexGrille.position.set(-2.2, 0.5, 0);
      car.add(hexGrille);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 1.72), trimMat);
      diffuser.position.set(-2.12, 0.24, 0);
      car.add(diffuser);
      [-0.64, 0.64].forEach((z) => {
        const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.32), trimMat);
        tlHousing.position.set(-2.19, 0.74, z);
        tlHousing.rotation.z = 0.18;
        car.add(tlHousing);
        const tlLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), tailMat);
        tlLed.position.set(-2.24, 0.74, z);
        tlLed.rotation.z = 0.18;
        car.add(tlLed);
      });

      if (isTrack) {
        // Track Hypercar: GT swan-neck wing + shark fin + front canards
        const gtWing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 1.86), trimMat);
        gtWing.position.set(-2.18, 1.28, 0);
        gtWing.rotation.z = 0.12;
        car.add(gtWing);
        [-0.52, 0.52].forEach((z) => {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.05), trimMat);
          pylon.position.set(-2.10, 1.06, z);
          car.add(pylon);
        });
        const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.04), paintMat);
        sharkFin.position.set(-1.15, 1.15, 0);
        sharkFin.rotation.z = -0.2;
        car.add(sharkFin);
      }
    }

    // 3. Wheels + Brake Discs & Red Calipers
    const wheelConfigs: { x: number; z: number; r: number; w: number }[] =
      kind === 'suv'
        ? [
            { x: 1.44, z: -0.96, r: 0.47, w: 0.34 },
            { x: 1.44, z: 0.96, r: 0.47, w: 0.34 },
            { x: -1.42, z: -0.96, r: 0.47, w: 0.34 },
            { x: -1.42, z: 0.96, r: 0.47, w: 0.34 },
          ]
        : [
            { x: 1.42, z: -0.92, r: 0.39, w: 0.28 },
            { x: 1.42, z: 0.92, r: 0.39, w: 0.28 },
            { x: -1.40, z: -0.95, r: 0.41, w: 0.32 },
            { x: -1.40, z: 0.95, r: 0.41, w: 0.32 },
          ];

    wheelConfigs.forEach(({ x, z, r, w }) => {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;
      wg.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 20), cabinDarkMat);
      rim.rotation.x = Math.PI / 2;
      wg.add(rim);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.04, 20), discMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = z > 0 ? -0.02 : 0.02;
      wg.add(disc);

      for (let sp = 0; sp < 5; sp++) {
        const angle = (sp / 5) * Math.PI * 2;
        [-0.04, 0.04].forEach((off) => {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, r * 0.64, w + 0.03), alloyMat);
          spoke.position.set(Math.sin(angle + off) * r * 0.32, Math.cos(angle + off) * r * 0.32, 0);
          spoke.rotation.z = -(angle + off);
          wg.add(spoke);
        });
      }
      const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 0.04, 14), alloyMat);
      centerCap.rotation.x = Math.PI / 2;
      wg.add(centerCap);

      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.08), caliperMat);
      cal.position.set(x - r * 0.34, r + 0.06, z * 0.92);
      car.add(cal);

      wg.position.set(x, r, z);
      car.add(wg);
      wheelsRef.current.push(wg);
    });

    scene.add(car);
    carRef.current = car;
    return car;
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = Math.max(mount.clientWidth, 1);
    const height = Math.max(mount.clientHeight, 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060a12');
    scene.fog = new THREE.Fog('#060a12', 16, 48);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(
      Math.sin(headingRef.current) * radiusRef.current,
      elevationRef.current,
      Math.cos(headingRef.current) * radiusRef.current
    );
    camera.lookAt(lookTargetRef.current);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const key = new THREE.DirectionalLight('#ffffff', 2.6);
    key.position.set(6, 9, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const fill = new THREE.DirectionalLight('#38bdf8', 1.15);
    fill.position.set(-7, 5, -6);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#e2e8f0', 1.1);
    rim.position.set(5, 3, -7);
    scene.add(rim);

    scene.add(new THREE.AmbientLight('#475569', 1.6));

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: '#070b12', roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(50, 40, '#164e63', '#0f172a');
    grid.position.y = -0.01;
    scene.add(grid);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 4.4),
      new THREE.MeshStandardMaterial({ color: '#0d1422', metalness: 0.25, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.002;
    road.receiveShadow = true;
    scene.add(road);

    const railMat = new THREE.MeshStandardMaterial({ color: '#0891b2', emissive: '#22d3ee', emissiveIntensity: 0.55 });
    [-2.22, 2.22].forEach((z) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(60, 0.015, 0.06), railMat);
      rail.position.set(0, 0.01, z);
      scene.add(rail);
    });

    const dashMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', emissive: '#38bdf8', emissiveIntensity: 0.35 });
    const markerMat = new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#0ea5e9', emissiveIntensity: 0.45 });
    const dashes: THREE.Mesh[] = [];
    for (let k = -6; k <= 6; k++) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.014, 0.14), dashMat);
      dash.position.set(k * 3.8, 0.01, 0);
      scene.add(dash);
      dashes.push(dash);
    }
    roadMarksRef.current = dashes;

    const markers: THREE.Mesh[] = [];
    for (let k = -5; k <= 5; k++) {
      [-3.1, 3.1].forEach((z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.08), markerMat);
        m.position.set(k * 4.8, 0.015, z);
        scene.add(m);
        markers.push(m);
      });
    }
    sideMarksRef.current = markers;

    buildCar(scene, effectiveColor, bodyType);
    sceneRef.current = scene;
    rendererRef.current = renderer;
    cameraRef.current = camera;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      targetCameraRef.current = null;
      setAutoRotate(false);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      headingRef.current -= (e.clientX - lastX) * 0.01;
      elevationRef.current = Math.max(0.65, Math.min(6.5, elevationRef.current + (e.clientY - lastY) * 0.02));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const updateSize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 1);
      const h = Math.max(mount.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', updateSize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(mount);

    let frame = 0;
    let prev = performance.now();
    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;

      const tc = targetCameraRef.current;
      if (tc && !dragging) {
        if (tc.radius !== undefined) radiusRef.current += (tc.radius - radiusRef.current) * 0.1;
        if (tc.elevation !== undefined) elevationRef.current += (tc.elevation - elevationRef.current) * 0.1;
        if (tc.heading !== undefined && !autoRotateRef.current) {
          headingRef.current += (tc.heading - headingRef.current) * 0.1;
        }
      }

      if (autoRotateRef.current && !dragging) {
        headingRef.current += dt * 0.24;
      }

      camera.position.x = lookTargetRef.current.x + Math.sin(headingRef.current) * radiusRef.current;
      camera.position.z = lookTargetRef.current.z + Math.cos(headingRef.current) * radiusRef.current;
      camera.position.y = elevationRef.current;
      camera.lookAt(lookTargetRef.current);

      const isXray = presetRef.current === 'xray';
      if (shellPaintMatRef.current) {
        const mat = shellPaintMatRef.current;
        const targetOp = isXray ? 0.16 : 1;
        mat.opacity += (targetOp - mat.opacity) * 0.15;
        mat.transparent = mat.opacity < 0.98;
        mat.depthWrite = !mat.transparent;
      }
      if (shellTrimMatRef.current) {
        const mat = shellTrimMatRef.current;
        const targetOp = isXray ? 0.22 : 1;
        mat.opacity += (targetOp - mat.opacity) * 0.15;
        mat.transparent = mat.opacity < 0.98;
        mat.depthWrite = !mat.transparent;
      }
      if (shellGlassMatRef.current) {
        const mat = shellGlassMatRef.current;
        const targetOp = isXray ? 0.14 : 0.86;
        mat.opacity += (targetOp - mat.opacity) * 0.15;
      }

      const v = speedRef.current;
      const spin = (v > 0.2 ? v : wheelSpinRef.current * 40) * dt * 0.16;
      wheelsRef.current.forEach((w) => {
        w.rotation.z -= spin;
      });

      const roadStep = v * dt * 0.22;
      if (roadStep > 0) {
        roadMarksRef.current.forEach((d) => {
          d.position.x -= roadStep;
          if (d.position.x < -24.7) d.position.x += 49.4;
        });
        sideMarksRef.current.forEach((m) => {
          m.position.x -= roadStep;
          if (m.position.x < -26.4) m.position.x += 52.8;
        });
      }

      if (carRef.current) {
        const motionFactor = Math.min(v / 220, 1);
        carRef.current.position.y = Math.sin(now * 0.014) * motionFactor * 0.014;
        carRef.current.rotation.z = -brakeRef.current * 0.00025;
      }

      if (headMatRef.current) {
        headMatRef.current.emissiveIntensity = headlightsRef.current ? 2.2 : 0.15;
      }
      if (tailMatRef.current) {
        tailMatRef.current.emissiveIntensity = brakeRef.current > 5 ? 3.5 : 1.5;
      }
      if (hazardMatRef.current) {
        const blinkOn = hazardsRef.current && Math.floor(now / 380) % 2 === 0;
        hazardMatRef.current.emissiveIntensity = hazardsRef.current ? (blinkOn ? 3.0 : 0.1) : 1.1;
      }

      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', updateSize);
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      carRef.current = null;
      wheelsRef.current = [];
      roadMarksRef.current = [];
      sideMarksRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      buildCar(sceneRef.current, effectiveColor, bodyType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodyType]);

  useEffect(() => {
    if (shellPaintMatRef.current) {
      shellPaintMatRef.current.color.set(effectiveColor);
    }
  }, [effectiveColor]);

  const adjustZoom = (factor: number) => {
    targetCameraRef.current = null;
    radiusRef.current = Math.max(3.2, Math.min(13, radiusRef.current * factor));
  };

  const resetView = () => {
    setPreset('drive');
    headingRef.current = 0.72;
    radiusRef.current = 5.8;
    elevationRef.current = 1.85;
    lookTargetRef.current.set(0.05, 0.55, 0);
    setAutoRotate(true);
  };

  const moving = speed > 1;
  const presets: { id: ViewerPreset; label: string }[] = [
    { id: 'drive', label: 'Drive' },
    { id: 'xray', label: 'X-Ray' },
  ];

  return (
    <div className="qnx-panel relative h-full w-full overflow-hidden rounded-xl border border-slate-800 bg-[#060a12]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/80 p-0.5 backdrop-blur">
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => setPreset(p.id)}
              className={`rounded px-2 py-1 text-[9px] font-bold uppercase tracking-widest transition ${
                activePreset === p.id ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setAutoRotate((a) => !a)}
          className={`rounded-md border border-slate-700 bg-slate-950/80 p-1.5 backdrop-blur transition hover:bg-slate-900 ${autoRotate ? 'text-cyan-400' : 'text-slate-500'}`}
          title="Toggle auto-rotate"
        >
          <RotateCcw size={13} />
        </button>
        <button
          onClick={() => adjustZoom(0.85)}
          className="rounded-md border border-slate-700 bg-slate-950/80 p-1.5 text-slate-400 backdrop-blur transition hover:bg-slate-900 hover:text-slate-200"
          title="Zoom in"
        >
          <ZoomIn size={13} />
        </button>
        <button
          onClick={() => adjustZoom(1.18)}
          className="rounded-md border border-slate-700 bg-slate-950/80 p-1.5 text-slate-400 backdrop-blur transition hover:bg-slate-900 hover:text-slate-200"
          title="Zoom out"
        >
          <ZoomOut size={13} />
        </button>
        <button
          onClick={resetView}
          className="rounded-md border border-slate-700 bg-slate-950/80 px-2 py-1 text-[9px] uppercase tracking-widest text-slate-400 backdrop-blur transition hover:bg-slate-900 hover:text-slate-200"
        >
          Reset
        </button>
        {onToggleSilver && (
          <button
            onClick={onToggleSilver}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/80 px-2 py-1 text-[9px] uppercase tracking-widest text-slate-300 backdrop-blur transition hover:bg-slate-900"
            title="Switch between Pearl Silver showcase and garage paint"
          >
            <span className="h-2 w-2 rounded-full border border-slate-500" style={{ backgroundColor: effectiveColor }} />
            {showroomSilver ? 'Pearl' : 'Paint'}
          </button>
        )}
      </div>

      <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest backdrop-blur">
        <span className={`h-1.5 w-1.5 rounded-full ${moving ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'}`} />
        <span className={moving ? 'text-emerald-400' : 'text-slate-400'}>
          {moving ? `${speed.toFixed(0)} km/h` : 'Parked'}
        </span>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 text-[10px] uppercase tracking-widest text-slate-400">
        {name && <span className="font-semibold text-slate-300">{name}</span>}
        <span className="rounded border border-slate-700 bg-slate-950/80 px-1.5 py-0.5 text-[9px] text-cyan-400">{mode}</span>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 text-[9px] uppercase tracking-widest text-slate-500">
        drag to orbit · {activePreset === 'xray' ? 'hv battery & chassis' : 'live motion'}
      </div>
    </div>
  );
}

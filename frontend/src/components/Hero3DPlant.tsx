import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { LineState, MachineState } from "../types";

interface Props {
  lines: LineState[];
  machines: MachineState[];
  onSelectLine: (lineId: string) => void;
  heightClass?: string;
}

const STATUS_HEX: Record<string, number> = {
  NORMAL: 0x10b981,
  WATCH: 0xf59e0b,
  WARNING: 0xf97316,
  CRITICAL: 0xef4444,
  DOWN: 0x52525b,
};

export const Hero3DPlant: React.FC<Props> = ({
  lines,
  machines,
  onSelectLine,
  heightClass = "h-[460px] lg:h-[540px]",
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef(lines);
  const machinesRef = useRef(machines);
  const onSelectRef = useRef(onSelectLine);

  linesRef.current = lines;
  machinesRef.current = machines;
  onSelectRef.current = onSelectLine;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090a0d, 0.032);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(10.5, 8.2, 12.2);
    camera.lookAt(0, 0.6, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Studio industrial lighting
    const ambient = new THREE.AmbientLight(0xd4d4d8, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(10, 16, 10);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x94a3b8, 0.9);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    // Floor & architectural grid
    const floorGeo = new THREE.PlaneGeometry(42, 42);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0c10,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(28, 28, 0x27272a, 0x18181b);
    grid.position.y = 0.01;
    scene.add(grid);

    // Shared brushed-metal materials
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1f2430, roughness: 0.35, metalness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.88 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85, metalness: 0.15 });
    const cartonMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.45, metalness: 0.2 });

    interface LineRig {
      lineId: string;
      group: THREE.Group;
      armPivot: THREE.Group;
      forearmPivot: THREE.Group;
      armBasePos: THREE.Vector3;
      pressHead: THREE.Mesh;
      beaconMat: THREE.MeshStandardMaterial;
      haloMat: THREE.MeshBasicMaterial;
      cartons: THREE.Mesh[];
    }

    const rigs: LineRig[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const zOffsets = [-3.6, -1.2, 1.2, 3.6];

    ["L1", "L2", "L3", "L4"].forEach((lid, idx) => {
      const z = zOffsets[idx];
      const lineGroup = new THREE.Group();
      lineGroup.position.set(0, 0, z);
      lineGroup.userData = { lineId: lid };

      // Bay floor plate
      const bayGeo = new THREE.BoxGeometry(10.8, 0.06, 1.85);
      const bayMat = new THREE.MeshStandardMaterial({ color: 0x13161d, roughness: 0.55, metalness: 0.45 });
      const bay = new THREE.Mesh(bayGeo, bayMat);
      bay.position.y = 0.03;
      bay.receiveShadow = true;
      bay.userData = { lineId: lid };
      lineGroup.add(bay);
      clickableMeshes.push(bay);

      // Status halo strip along bay edge
      const haloMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.65 });
      const halo = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.03, 0.05), haloMat);
      halo.position.set(0, 0.07, 0.9);
      lineGroup.add(halo);

      // 1) Robotic Pick-and-Place Arm (x = -3.8)
      const armBase = new THREE.Group();
      const armBasePos = new THREE.Vector3(-3.8, 0.06, 0);
      armBase.position.copy(armBasePos);

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.45, 20), darkMetal);
      pedestal.position.y = 0.22;
      pedestal.castShadow = true;
      pedestal.userData = { lineId: lid };
      armBase.add(pedestal);
      clickableMeshes.push(pedestal);

      const armPivot = new THREE.Group();
      armPivot.position.y = 0.45;
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), steelMat);
      armPivot.add(shoulder);

      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.24), steelMat);
      upperArm.position.y = 0.68;
      upperArm.castShadow = true;
      armPivot.add(upperArm);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.y = 1.35;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), darkMetal);
      forearmPivot.add(elbow);

      const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.18), steelMat);
      forearm.position.x = 0.58;
      forearm.castShadow = true;
      forearmPivot.add(forearm);

      // Dual gripper fingers
      const gripper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.34), darkMetal);
      gripper.position.x = 1.18;
      forearmPivot.add(gripper);

      armPivot.add(forearmPivot);
      armBase.add(armPivot);
      lineGroup.add(armBase);

      // 2) Conveyor Belt (x = -0.3)
      const convFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.36, 0.92), darkMetal);
      convFrame.position.set(-0.3, 0.32, 0);
      convFrame.castShadow = true;
      convFrame.receiveShadow = true;
      convFrame.userData = { lineId: lid };
      lineGroup.add(convFrame);
      clickableMeshes.push(convFrame);

      const beltTop = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.04, 0.76), beltMat);
      beltTop.position.set(-0.3, 0.52, 0);
      lineGroup.add(beltTop);

      const cartons: THREE.Mesh[] = [];
      for (let c = 0; c < 3; c++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.42), cartonMat);
        box.position.set(-2.2 + c * 1.6, 0.68, 0);
        box.castShadow = true;
        lineGroup.add(box);
        cartons.push(box);
      }

      // 3) Process Machine (Press / CNC) (x = +3.7)
      const procBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.35), darkMetal);
      procBase.position.set(3.7, 0.3, 0);
      procBase.castShadow = true;
      procBase.userData = { lineId: lid };
      lineGroup.add(procBase);
      clickableMeshes.push(procBase);

      const gantryL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 1.1), steelMat);
      gantryL.position.set(3.15, 1.15, 0);
      gantryL.castShadow = true;
      lineGroup.add(gantryL);

      const gantryR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 1.1), steelMat);
      gantryR.position.set(4.25, 1.15, 0);
      gantryR.castShadow = true;
      lineGroup.add(gantryR);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 1.2), darkMetal);
      crown.position.set(3.7, 1.98, 0);
      crown.castShadow = true;
      lineGroup.add(crown);

      const pressHead = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.35, 0.75), steelMat);
      pressHead.position.set(3.7, 1.38, 0);
      pressHead.castShadow = true;
      lineGroup.add(pressHead);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 14), beaconMat);
      beacon.position.set(3.7, 2.22, 0);
      lineGroup.add(beacon);

      scene.add(lineGroup);
      rigs.push({
        lineId: lid,
        group: lineGroup,
        armPivot,
        forearmPivot,
        armBasePos,
        pressHead,
        beaconMat,
        haloMat,
        cartons,
      });
    });

    // Camera orbit / parallax state
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetAzimuth = 0.68;
    let targetPolar = 0.56;
    let currentAzimuth = 0.68;
    let currentPolar = 0.56;
    let pointerDownPos = { x: 0, y: 0 };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        targetAzimuth -= dx * 0.0055;
        targetPolar = Math.max(0.28, Math.min(1.05, targetPolar - dy * 0.004));
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        targetAzimuth = 0.68 + nx * 0.12;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 5) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0 && hits[0].object.userData?.lineId) {
          onSelectRef.current(String(hits[0].object.userData.lineId));
        }
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      currentAzimuth += (targetAzimuth - currentAzimuth) * 0.06;
      currentPolar += (targetPolar - currentPolar) * 0.06;
      const radius = 16.2;
      camera.position.x = radius * Math.sin(currentAzimuth) * Math.cos(currentPolar);
      camera.position.y = Math.max(3.2, radius * Math.sin(currentPolar));
      camera.position.z = radius * Math.cos(currentAzimuth) * Math.cos(currentPolar);
      camera.lookAt(0, 0.7, 0);

      const liveLines = linesRef.current;
      const liveMachines = machinesRef.current;

      rigs.forEach((rig, idx) => {
        const lState = liveLines.find((l) => l.line_id === rig.lineId);
        const armState = liveMachines.find((m) => m.machine_id === `${rig.lineId}-ARM`);
        const status = lState?.status || "NORMAL";
        const armStatus = armState?.status || status;
        const colorHex = STATUS_HEX[status] ?? STATUS_HEX.NORMAL;

        rig.beaconMat.color.setHex(colorHex);
        rig.beaconMat.emissive.setHex(colorHex);
        rig.haloMat.color.setHex(colorHex);

        const isDown = status === "DOWN";
        const isStarved = (lState?.p_material ?? 0) >= 0.35;

        // Beacon pulse on warning/critical
        if (status === "CRITICAL" || status === "WARNING") {
          rig.beaconMat.emissiveIntensity = 1.2 + Math.sin(t * 9) * 0.9;
          rig.haloMat.opacity = 0.55 + Math.sin(t * 7) * 0.35;
        } else {
          rig.beaconMat.emissiveIntensity = isDown ? 0.15 : 1.1;
          rig.haloMat.opacity = isDown ? 0.25 : 0.6;
        }

        // Robotic arm kinematics + physical vibration jitter
        if (!isDown) {
          const phase = t * 1.9 + idx * 0.9;
          rig.armPivot.rotation.y = Math.sin(phase) * 0.35;
          rig.armPivot.rotation.z = -0.18 + Math.sin(phase * 2) * 0.12;
          rig.forearmPivot.rotation.z = -0.35 + Math.cos(phase * 2) * 0.22;

          // Press reciprocating stroke
          rig.pressHead.position.y = 1.15 + Math.abs(Math.sin(phase * 1.4)) * 0.36;

          // Conveyor cartons
          const speed = isStarved ? 0.32 : 1.25;
          rig.cartons.forEach((box, bIdx) => {
            box.visible = !(isStarved && bIdx > 0);
            const rawX = ((t * speed + bIdx * 1.7 + idx * 0.6) % 5.0) - 2.6;
            box.position.x = rawX;
          });
        }

        // Apply physical 3D shake based on machine health
        const shakeAmp =
          armStatus === "CRITICAL" ? 0.075 : armStatus === "WARNING" ? 0.04 : armStatus === "WATCH" ? 0.015 : 0;
        if (shakeAmp > 0 && !isDown) {
          rig.armPivot.position.x = Math.sin(t * 48) * shakeAmp;
          rig.armPivot.position.z = Math.cos(t * 53) * shakeAmp;
        } else {
          rig.armPivot.position.x = 0;
          rig.armPivot.position.z = 0;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c10] ${heightClass}`}>
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-3 rounded-lg border border-white/10 bg-[#090a0d]/85 px-3 py-1.5 text-[11px] text-zinc-400 backdrop-blur-md">
        <span>Drag to orbit 3D floor</span>
        <span className="text-zinc-600">·</span>
        <span>Click any production bay to inspect telemetry</span>
      </div>
    </div>
  );
};

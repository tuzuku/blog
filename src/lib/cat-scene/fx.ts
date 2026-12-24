import * as THREE from "three";
import { createYarnTexture } from "./textures";
import type { BallState, SimEvent, StagePalette } from "./types";

interface DustParticle {
  group: THREE.Group;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  active: boolean;
}

interface SparkBurst {
  group: THREE.Group;
  age: number;
  life: number;
  accent: boolean;
  active: boolean;
}

interface StartleMark {
  group: THREE.Group;
  age: number;
  life: number;
  active: boolean;
}

export interface ComicFxSystem {
  readonly root: THREE.Group;
  readonly yarnMesh: THREE.Group;
  spawnEvents(events: readonly SimEvent[]): void;
  update(dt: number, ball: BallState, camera: THREE.Camera): void;
  applyTheme(palette: StagePalette): void;
  dispose(): void;
}

export function createComicFxSystem(
  palette: StagePalette,
  gradientMap: THREE.DataTexture,
): ComicFxSystem {
  const root = new THREE.Group();
  root.name = "comic-fx";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  let yarnTex = createYarnTexture(palette);

  const outlineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.inkOutline,
      side: THREE.BackSide,
    }),
  );
  const inkLineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.sketchLine,
    }),
  );
  const accentLineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.matAccent,
    }),
  );
  const dustMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.dustFill,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const dustOutlineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.sketchLine,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.5,
    }),
  );
  const yarnMat = trackMat(
    new THREE.MeshToonMaterial({
      map: yarnTex,
      gradientMap,
    }),
  );
  const yarnShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.shadowColor,
      transparent: true,
      opacity: palette.shadowOpacity,
      depthWrite: false,
    }),
  );

  // --- Terracotta Yarn Ball with curly trailing thread ---
  const yarnRoot = new THREE.Group();
  const yarnSphereGroup = new THREE.Group();
  const yarnBallGeo = trackGeo(new THREE.SphereGeometry(0.16, 20, 16));
  const yarnBallOutlineGeo = trackGeo(new THREE.SphereGeometry(0.174, 20, 16));
  const yarnSphereMesh = new THREE.Mesh(yarnBallGeo, yarnMat);
  const yarnSphereOutline = new THREE.Mesh(yarnBallOutlineGeo, outlineMat);
  yarnSphereGroup.add(yarnSphereMesh);
  yarnSphereGroup.add(yarnSphereOutline);

  // Little curved yarn tail wrapped around the sphere
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, 0.02, 0.05),
    new THREE.Vector3(0.22, -0.02, 0.14),
    new THREE.Vector3(0.17, -0.06, 0.24),
    new THREE.Vector3(0.26, -0.05, 0.3),
  ]);
  const yarnTailGeo = trackGeo(
    new THREE.TubeGeometry(tailCurve, 14, 0.011, 6, false),
  );
  yarnSphereGroup.add(new THREE.Mesh(yarnTailGeo, accentLineMat));
  yarnRoot.add(yarnSphereGroup);

  const yarnShadowGeo = trackGeo(new THREE.CircleGeometry(0.18, 20));
  const yarnShadow = new THREE.Mesh(yarnShadowGeo, yarnShadowMat);
  yarnShadow.rotation.x = -Math.PI / 2;
  yarnShadow.position.y = 0.009;
  yarnRoot.add(yarnShadow);
  root.add(yarnRoot);

  // --- Pooled Dust Puffs ---
  const dustGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
  const dustOutGeo = trackGeo(new THREE.SphereGeometry(0.078, 10, 8));
  const dustPool: DustParticle[] = [];
  for (let i = 0; i < 18; i += 1) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(dustGeo, dustMat));
    group.add(new THREE.Mesh(dustOutGeo, dustOutlineMat));
    group.visible = false;
    root.add(group);
    dustPool.push({
      group,
      age: 0,
      life: 0.45,
      vx: 0,
      vy: 0,
      vz: 0,
      baseScale: 1,
      active: false,
    });
  }
  let dustCursor = 0;

  // --- Pooled Paw-Impact Comic Sparks ("猫猫拳" radiating sketch lines) ---
  const sparkStrokeGeo = trackGeo(new THREE.CapsuleGeometry(0.015, 0.13, 4, 6));
  const sparkPool: SparkBurst[] = [];
  for (let i = 0; i < 8; i += 1) {
    const group = new THREE.Group();
    const isAccent = i % 2 === 0;
    const mat = isAccent ? accentLineMat : inkLineMat;
    const rays = 5;
    for (let r = 0; r < rays; r += 1) {
      const angle = (r / rays) * Math.PI * 2 + 0.25;
      const ray = new THREE.Mesh(sparkStrokeGeo, mat);
      ray.position.set(Math.cos(angle) * 0.14, Math.sin(angle) * 0.14, 0);
      ray.rotation.z = angle - Math.PI / 2;
      group.add(ray);
    }
    group.visible = false;
    root.add(group);
    sparkPool.push({
      group,
      age: 0,
      life: 0.34,
      accent: isAccent,
      active: false,
    });
  }
  let sparkCursor = 0;

  // --- Pooled Startle Exclamation Marks ("!") ---
  const bangStemGeo = trackGeo(new THREE.CapsuleGeometry(0.017, 0.15, 4, 8));
  const bangDotGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  const startlePool: StartleMark[] = [];
  for (let i = 0; i < 4; i += 1) {
    const group = new THREE.Group();
    const stem = new THREE.Mesh(bangStemGeo, accentLineMat);
    stem.position.y = 0.14;
    const dot = new THREE.Mesh(bangDotGeo, accentLineMat);
    dot.position.y = -0.01;
    group.add(stem);
    group.add(dot);
    group.visible = false;
    root.add(group);
    startlePool.push({
      group,
      age: 0,
      life: 0.58,
      active: false,
    });
  }
  let startleCursor = 0;

  let activeShadowOpacity = palette.shadowOpacity;

  const spawnEvents = (events: readonly SimEvent[]): void => {
    for (const ev of events) {
      if (ev.type === "dust") {
        const p = dustPool[dustCursor % dustPool.length];
        dustCursor += 1;
        if (!p) continue;
        p.active = true;
        p.age = 0;
        p.life = 0.42 + (dustCursor % 3) * 0.08;
        p.baseScale = ev.scale;
        const angle = (dustCursor * 2.39996) % (Math.PI * 2);
        p.vx = Math.cos(angle) * 0.45;
        p.vy = 0.55 + (dustCursor % 2) * 0.25;
        p.vz = Math.sin(angle) * 0.45;
        p.group.position.set(ev.x, 0.08, ev.z);
        p.group.scale.setScalar(0.35 * ev.scale);
        p.group.visible = true;
      } else if (ev.type === "bap-spark") {
        const s = sparkPool[sparkCursor % sparkPool.length];
        sparkCursor += 1;
        if (!s) continue;
        s.active = true;
        s.age = 0;
        s.life = 0.38;
        s.group.position.set(ev.x, ev.y, ev.z);
        s.group.rotation.z = (sparkCursor * 0.85) % (Math.PI * 2);
        s.group.scale.setScalar(0.35);
        s.group.visible = true;
      } else if (ev.type === "startle") {
        const m = startlePool[startleCursor % startlePool.length];
        startleCursor += 1;
        if (!m) continue;
        m.active = true;
        m.age = 0;
        m.life = 0.55;
        m.group.position.set(ev.x, ev.y + 0.92, ev.z);
        m.group.scale.setScalar(0.2);
        m.group.visible = true;
      } else if (ev.type === "ball-kick") {
        const s = sparkPool[sparkCursor % sparkPool.length];
        sparkCursor += 1;
        if (!s) continue;
        s.active = true;
        s.age = 0;
        s.life = 0.28;
        s.group.position.set(ev.x, ev.y + 0.14, ev.z);
        s.group.scale.setScalar(0.3);
        s.group.visible = true;
      }
    }
  };

  const update = (dt: number, ball: BallState, camera: THREE.Camera): void => {
    // Yarn ball position, spin & grounded shadow
    yarnSphereGroup.position.set(ball.x, ball.y + ball.radius, ball.z);
    yarnSphereGroup.rotation.x = ball.spinX;
    yarnSphereGroup.rotation.z = ball.spinZ;

    yarnShadow.position.set(ball.x, 0.009, ball.z);
    const ballAir = Math.max(0.35, 1 - ball.y * 0.45);
    yarnShadow.scale.setScalar(ballAir);
    yarnShadowMat.opacity = activeShadowOpacity * ballAir;

    // Dust puffs float & shrink away
    for (const p of dustPool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.group.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.group.position.x += p.vx * dt;
      p.group.position.y += p.vy * dt * (1 - t * 0.5);
      p.group.position.z += p.vz * dt;
      const scale = Math.sin(t * Math.PI) * 1.15 * p.baseScale;
      p.group.scale.setScalar(Math.max(0.01, scale));
    }

    // Comic paw-impact sparks face camera (billboard) and pop crisp & snappy
    for (const s of sparkPool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.group.visible = false;
        continue;
      }
      const t = s.age / s.life;
      s.group.quaternion.copy(camera.quaternion);
      s.group.rotateZ(t * 0.7);
      const pop =
        t < 0.3 ? 0.35 + (t / 0.3) * 0.85 : 1.2 * (1 - (t - 0.3) / 0.7);
      s.group.scale.setScalar(Math.max(0.01, pop));
    }

    // Startle "!" marks spring upward & face camera
    for (const m of startlePool) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age >= m.life) {
        m.active = false;
        m.group.visible = false;
        continue;
      }
      const t = m.age / m.life;
      m.group.quaternion.copy(camera.quaternion);
      m.group.position.y += dt * 0.38 * (1 - t);
      const spring =
        t < 0.25 ? (t / 0.25) * 1.15 : t < 0.75 ? 1.0 : 1.0 - (t - 0.75) / 0.25;
      m.group.scale.setScalar(Math.max(0.01, spring));
    }
  };

  const applyTheme = (nextPalette: StagePalette): void => {
    activeShadowOpacity = nextPalette.shadowOpacity;
    outlineMat.color.set(nextPalette.inkOutline);
    inkLineMat.color.set(nextPalette.sketchLine);
    accentLineMat.color.set(nextPalette.matAccent);
    dustMat.color.set(nextPalette.dustFill);
    dustOutlineMat.color.set(nextPalette.sketchLine);
    yarnShadowMat.color.set(nextPalette.shadowColor);
    yarnShadowMat.opacity = nextPalette.shadowOpacity;

    const prevYarnTex = yarnTex;
    yarnTex = createYarnTexture(nextPalette);
    yarnMat.map = yarnTex;
    yarnMat.needsUpdate = true;
    prevYarnTex.dispose();
  };

  const dispose = (): void => {
    yarnTex.dispose();
    for (const g of geometries) {
      g.dispose();
    }
    for (const m of materials) {
      m.dispose();
    }
  };

  return {
    root,
    yarnMesh: yarnRoot,
    spawnEvents,
    update,
    applyTheme,
    dispose,
  };
}

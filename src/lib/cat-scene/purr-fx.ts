import * as THREE from "three";
import type { GhibliPaperPalette } from "./types";

interface PurrParticle {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  vx: number;
  vy: number;
  baseScale: number;
  active: boolean;
}

export interface PurrFxSystem {
  readonly root: THREE.Group;
  spawnPurr(x: number, y: number, z: number): void;
  update(dt: number, camera: THREE.Camera): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

function createSymbolTexture(symbol: "heart" | "note"): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas for purr icon");
  }

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (symbol === "heart") {
    ctx.beginPath();
    ctx.moveTo(48, 74);
    ctx.bezierCurveTo(18, 54, 16, 26, 33, 22);
    ctx.bezierCurveTo(42, 20, 48, 28, 48, 34);
    ctx.bezierCurveTo(48, 28, 54, 20, 63, 22);
    ctx.bezierCurveTo(80, 26, 78, 54, 48, 74);
    ctx.closePath();
    ctx.fill();
  } else {
    // Minimal hand-drawn music purr note "♪"
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(48, 66);
    ctx.lineTo(48, 22);
    ctx.quadraticCurveTo(64, 24, 70, 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(39, 66, 11, 8.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Delicate warm Studio Ghibli floating hearts & purr notes when scratching a cat's head ("挠头").
 */
export function createPurrFxSystem(palette: GhibliPaperPalette): PurrFxSystem {
  const root = new THREE.Group();
  root.name = "purr-fx";

  const heartTex = createSymbolTexture("heart");
  const noteTex = createSymbolTexture("note");
  const geo = new THREE.PlaneGeometry(0.24, 0.24);

  const getAccent = (p: GhibliPaperPalette): string =>
    p.isDark ? "#e09574" : "#b85a3a";

  const materials: THREE.MeshBasicMaterial[] = [];
  const pool: PurrParticle[] = [];

  for (let i = 0; i < 10; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      map: i % 2 === 0 ? heartTex : noteTex,
      color: getAccent(palette),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 1350;
    root.add(mesh);
    pool.push({
      mesh,
      age: 0,
      life: 1.0,
      vx: 0,
      vy: 0.45,
      baseScale: 1,
      active: false,
    });
  }

  let cursor = 0;

  return {
    root,

    spawnPurr(x: number, y: number, z: number): void {
      const p = pool[cursor % pool.length];
      cursor += 1;
      if (!p) return;
      p.active = true;
      p.age = 0;
      p.life = 0.95 + (cursor % 3) * 0.14;
      const side = cursor % 2 === 0 ? 1 : -1;
      p.vx = side * (0.14 + (cursor % 3) * 0.06);
      p.vy = 0.42 + (cursor % 2) * 0.1;
      p.baseScale = 0.78 + (cursor % 3) * 0.15;
      p.mesh.position.set(x + side * 0.1, y, z);
      p.mesh.scale.setScalar(0.2);
      p.mesh.visible = true;
    },

    update(dt: number, camera: THREE.Camera): void {
      for (const p of pool) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const t = p.age / p.life;
        p.mesh.position.x += p.vx * dt * (1 - t * 0.4);
        p.mesh.position.y += p.vy * dt * (1 - t * 0.25);
        p.mesh.quaternion.copy(camera.quaternion);
        p.mesh.rotateZ(Math.sin(t * Math.PI * 2) * 0.18);

        const scale = (t < 0.22 ? 0.25 + (t / 0.22) * 0.75 : 1.0) * p.baseScale;
        p.mesh.scale.setScalar(scale);

        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity =
          t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.35) / 0.65) * 0.88;
      }
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      const color = getAccent(nextPalette);
      for (const mat of materials) {
        mat.color.set(color);
      }
    },

    dispose(): void {
      heartTex.dispose();
      noteTex.dispose();
      geo.dispose();
      for (const mat of materials) {
        mat.dispose();
      }
    },
  };
}

import * as THREE from "three";
import type { StagePalette } from "./types";

/**
 * 3-step cel/risograph gradient texture for MeshToonMaterial so forms read as
 * crisp editorial paper gouache blocks instead of glossy 3D plastic.
 */
export function createToonGradientMap(): THREE.DataTexture {
  const bands = new Uint8Array([
    156, 156, 156, 255, 224, 224, 224, 255, 255, 255, 255, 255,
  ]);
  const texture = new THREE.DataTexture(bands, 3, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function createCanvas(
  width: number,
  height: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context for cat texture");
  }
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Subtle hand-drawn pencil/paper texture strokes to evoke editorial paper illustration.
 */
function paintPaperHatching(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokeStyle: string,
  count: number,
  seedStart: number,
): void {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";

  let seed = seedStart;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const x = nextRand() * width;
    const y = (0.14 + nextRand() * 0.72) * height;
    const len = 5 + nextRand() * 9;
    const angle = -0.35 + (nextRand() - 0.5) * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Solid British Shorthair Blue head texture: plush dusty blue-grey with soft
 * cheek blush, subtle lighter chin/muzzle highlight, and delicate pencil grain.
 *
 * Three.js SphereGeometry UV mapping:
 * - u = 0.25 => +Z (front face / nose)
 * - v = 1 (canvas y = 0) => +Y (crown)
 * - v = 0 (canvas y = H) => -Y (chin)
 */
export function createBlueHeadTexture(
  palette: StagePalette,
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const [canvas, ctx] = createCanvas(width, height);

  ctx.fillStyle = palette.blueCoat;
  ctx.fillRect(0, 0, width, height);

  // Subtle top-to-bottom coat tone depth
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.05)");
  grad.addColorStop(0.55, "rgba(255, 255, 255, 0.03)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.09)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft plush lighter muzzle / chubby cheek highlight centered on +Z (u = 0.25)
  const faceX = width * 0.25;
  const muzzleGrad = ctx.createRadialGradient(
    faceX,
    height * 0.62,
    6,
    faceX,
    height * 0.62,
    58,
  );
  muzzleGrad.addColorStop(0, palette.blueCoatHighlight);
  muzzleGrad.addColorStop(1, "rgba(138, 153, 171, 0)");
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = muzzleGrad;
  ctx.fillRect(faceX - 70, height * 0.4, 140, 110);
  ctx.restore();

  // Delicate rosy cheek blush circles (editorial sketch charm)
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = palette.cheekBlush;
  for (const offset of [-40, 40]) {
    ctx.beginPath();
    ctx.ellipse(faceX + offset, height * 0.61, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  paintPaperHatching(ctx, width, height, "rgba(35, 32, 28, 0.09)", 55, 101);
  return finalizeTexture(canvas);
}

/**
 * Solid British Shorthair Blue body texture: rich dusty slate-blue with soft
 * chest fluff highlight and subtle hand-drawn sketch ticks.
 */
export function createBlueBodyTexture(
  palette: StagePalette,
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const [canvas, ctx] = createCanvas(width, height);

  ctx.fillStyle = palette.blueCoat;
  ctx.fillRect(0, 0, width, height);

  // Slight lighter chest fluff on +Z (u = 0.25)
  const chestX = width * 0.25;
  const chestGrad = ctx.createRadialGradient(
    chestX,
    height * 0.56,
    10,
    chestX,
    height * 0.56,
    82,
  );
  chestGrad.addColorStop(0, palette.blueCoatHighlight);
  chestGrad.addColorStop(1, "rgba(138, 153, 171, 0)");
  ctx.save();
  ctx.globalAlpha = 0.36;
  ctx.fillStyle = chestGrad;
  ctx.fillRect(chestX - 90, height * 0.24, 180, 160);
  ctx.restore();

  // Gentle underside shadow tone
  ctx.fillStyle = palette.blueCoatShade;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);
  ctx.globalAlpha = 1;

  paintPaperHatching(ctx, width, height, "rgba(35, 32, 28, 0.08)", 75, 202);
  return finalizeTexture(canvas);
}

/**
 * Classic British Shorthair Blue & White Bicolor ("英短蓝白") head texture:
 * Iconic symmetrical inverted-V white blaze ("正八字开脸") across the forehead
 * bridge, puffy white cheeks & muzzle, with slate blue-grey cap and sides.
 */
export function createBicolorHeadTexture(
  palette: StagePalette,
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const [canvas, ctx] = createCanvas(width, height);

  // Base cream-paper white coat
  ctx.fillStyle = palette.bicolorWhite;
  ctx.fillRect(0, 0, width, height);

  const faceX = width * 0.25;

  // Blue-grey bicolor mask covering crown, back of head, and framing the cheeks in a crisp inverted-V ("正八字开脸")
  ctx.fillStyle = palette.bicolorBlue;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, height * 0.54);
  // Wrap smoothly across back (-Z at u=0.75) and left side (+X at u=0.50)
  ctx.bezierCurveTo(
    width * 0.85,
    height * 0.59,
    width * 0.62,
    height * 0.56,
    width * 0.45,
    height * 0.49,
  );
  // Left cheek diagonal up toward forehead inverted-V apex (crisp & visible from 3/4 view)
  ctx.quadraticCurveTo(faceX + 66, height * 0.44, faceX + 22, height * 0.34);
  ctx.quadraticCurveTo(faceX + 6, height * 0.27, faceX, height * 0.26);
  // Right cheek diagonal symmetrical down from forehead apex
  ctx.quadraticCurveTo(faceX - 6, height * 0.27, faceX - 22, height * 0.34);
  ctx.quadraticCurveTo(faceX - 66, height * 0.44, width * 0.05, height * 0.49);
  ctx.lineTo(0, height * 0.54);
  ctx.closePath();
  ctx.fill();

  // Subtle hand-drawn contour stroke along the blue/white fur transition for sketchbook charm
  ctx.save();
  ctx.strokeStyle = "rgba(43, 40, 36, 0.26)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(width * 0.05, height * 0.49);
  ctx.quadraticCurveTo(faceX - 66, height * 0.44, faceX - 22, height * 0.34);
  ctx.quadraticCurveTo(faceX - 6, height * 0.27, faceX, height * 0.26);
  ctx.quadraticCurveTo(faceX + 6, height * 0.27, faceX + 22, height * 0.34);
  ctx.quadraticCurveTo(faceX + 66, height * 0.44, width * 0.45, height * 0.49);
  ctx.stroke();
  ctx.restore();

  // Warm rosy blush dots on the chubby white cheeks
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = palette.cheekBlush;
  for (const offset of [-39, 39]) {
    ctx.beginPath();
    ctx.ellipse(faceX + offset, height * 0.62, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  paintPaperHatching(ctx, width, height, "rgba(43, 40, 36, 0.075)", 50, 303);
  return finalizeTexture(canvas);
}

/**
 * Classic British Shorthair Blue & White body texture:
 * Cream-white bib/chest/belly with a plush slate blue-grey saddle over back & haunches.
 */
export function createBicolorBodyTexture(
  palette: StagePalette,
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const [canvas, ctx] = createCanvas(width, height);

  // Cream-white base (chest, bib, belly)
  ctx.fillStyle = palette.bicolorWhite;
  ctx.fillRect(0, 0, width, height);

  // Soft shaded underbelly
  ctx.fillStyle = palette.bicolorShade;
  ctx.globalAlpha = 0.42;
  ctx.fillRect(0, height * 0.74, width, height * 0.26);
  ctx.globalAlpha = 1;

  const chestX = width * 0.25;

  // Blue-grey back saddle curving cleanly around a broad cream-white collar/bib & flanks
  ctx.fillStyle = palette.bicolorBlue;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, height * 0.46);
  // Swoops over the upper back & haunches (-Z at u = 0.75) while leaving crisp white flanks/chest
  ctx.bezierCurveTo(
    width * 0.86,
    height * 0.56,
    width * 0.64,
    height * 0.54,
    width * 0.46,
    height * 0.38,
  );
  // Sweeps cleanly above the front chest (+Z at u = 0.25) so the cream-white chest bib pops!
  ctx.quadraticCurveTo(chestX + 46, height * 0.24, chestX, height * 0.19);
  ctx.quadraticCurveTo(chestX - 46, height * 0.24, width * 0.04, height * 0.38);
  ctx.lineTo(0, height * 0.46);
  ctx.closePath();
  ctx.fill();

  // Gentle ink-sketch edge along the saddle border
  ctx.save();
  ctx.strokeStyle = "rgba(43, 40, 36, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.46);
  ctx.lineTo(width * 0.04, height * 0.38);
  ctx.quadraticCurveTo(chestX - 46, height * 0.24, chestX, height * 0.19);
  ctx.quadraticCurveTo(chestX + 46, height * 0.24, width * 0.46, height * 0.38);
  ctx.bezierCurveTo(
    width * 0.64,
    height * 0.54,
    width * 0.86,
    height * 0.56,
    width,
    height * 0.46,
  );
  ctx.stroke();
  ctx.restore();

  paintPaperHatching(ctx, width, height, "rgba(43, 40, 36, 0.07)", 65, 404);
  return finalizeTexture(canvas);
}

/**
 * Hand-sketched circular paper arena rug/mat with subtle wobble rings,
 * gentle paper grain, and minimalist paw-print ink doodles.
 */
export function createPaperMatTexture(
  palette: StagePalette,
): THREE.CanvasTexture {
  const size = 1024;
  const [canvas, ctx] = createCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = palette.matFill;
  ctx.fillRect(0, 0, size, size);

  // Subtle paper fibers/dots
  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  ctx.fillStyle = palette.matRing;
  for (let i = 0; i < 360; i += 1) {
    ctx.globalAlpha = 0.07 + rand() * 0.08;
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Hand-wobbled outer concentric ink rings
  const drawWobblyRing = (
    radius: number,
    strokeStyle: string,
    lineWidth: number,
    alpha: number,
    dashed: boolean,
  ) => {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    if (dashed) {
      ctx.setLineDash([14, 14]);
    }
    ctx.beginPath();
    const steps = 180;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        Math.sin(a * 5 + radius) * 2.2 + Math.cos(a * 9 - radius) * 1.3;
      const r = radius + wobble;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawWobblyRing(size * 0.455, palette.matRing, 3.2, 0.72, false);
  drawWobblyRing(size * 0.432, palette.matRing, 1.8, 0.48, true);
  drawWobblyRing(size * 0.25, palette.matRing, 1.6, 0.28, true);

  // Subtle hand-drawn paw-print doodles scattered softly near the outer ring
  const drawPawDoodle = (x: number, y: number, rot: number, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.fillStyle = palette.matRing;
    ctx.globalAlpha = 0.34;
    // Main pad
    ctx.beginPath();
    ctx.ellipse(0, 4, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 4 toe beans
    const toes: readonly [number, number][] = [
      [-9, -5],
      [-3.2, -9],
      [3.2, -9],
      [9, -5],
    ];
    for (const [tx, ty] of toes) {
      ctx.beginPath();
      ctx.ellipse(tx, ty, 3, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const pawAngles = [0.35, 1.4, 2.35, 3.55, 4.75, 5.65];
  for (let i = 0; i < pawAngles.length; i += 1) {
    const angle = pawAngles[i] ?? 0;
    const dist = size * (i % 2 === 0 ? 0.345 : 0.375);
    drawPawDoodle(
      cx + Math.cos(angle) * dist,
      cy + Math.sin(angle) * dist,
      angle + Math.PI * 0.52,
      1.05,
    );
  }

  // Tiny subtle terracotta star mark near center
  ctx.save();
  ctx.strokeStyle = palette.matAccent;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.32;
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5);
    ctx.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Hand-drawn yarn ball texture with criss-crossing wound threads.
 */
export function createYarnTexture(palette: StagePalette): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const [canvas, ctx] = createCanvas(width, height);

  ctx.fillStyle = palette.yarnFill;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.yarnStripe;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";

  for (let i = -3; i < 12; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 28, 0);
    ctx.bezierCurveTo(
      i * 28 + 30,
      height * 0.35,
      i * 28 - 10,
      height * 0.7,
      i * 28 + 40,
      height,
    );
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(255, 248, 240, 0.24)";
  ctx.lineWidth = 2;
  for (let i = -2; i < 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 34 + 14, 0);
    ctx.bezierCurveTo(
      i * 34 - 20,
      height * 0.4,
      i * 34 + 18,
      height * 0.75,
      i * 34 - 24,
      height,
    );
    ctx.stroke();
  }

  return finalizeTexture(canvas);
}

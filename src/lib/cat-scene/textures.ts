import * as THREE from "three";

/**
 * Soft feathered radial contact shadow texture grounded softly beneath each cat & prop.
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context");
  }
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.45, "rgba(255, 255, 255, 0.72)");
  grad.addColorStop(0.78, "rgba(255, 255, 255, 0.2)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Soft warm radial glow texture for tungsten bulb bloom, pull-cord glint, and dust motes.
 */
export function createWarmGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context");
  }
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.49);
  grad.addColorStop(0, "rgba(255, 245, 214, 1)");
  grad.addColorStop(0.24, "rgba(255, 214, 132, 0.68)");
  grad.addColorStop(0.58, "rgba(232, 162, 62, 0.22)");
  grad.addColorStop(1, "rgba(220, 140, 40, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Soft volumetric conical beam texture spilling downward from the vintage lampshade.
 */
export function createLightConeTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context");
  }

  ctx.clearRect(0, 0, width, height);

  // Build soft feathered downward cone row-by-row for silky radial falloff
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let y = 0; y < height; y += 1) {
    const v = y / (height - 1); // 0 = top under shade rim, 1 = bottom fade out
    // Cone widens smoothly as light travels downward
    const halfWidth = 0.17 + v * 0.33;
    // Vertical attenuation: soft ramp-in right below shade, gentle exponential falloff downward
    const topFade = Math.min(1, v / 0.08);
    const vertFade = (1 - v) ** 1.45 * topFade;

    for (let x = 0; x < width; x += 1) {
      const u = (x / (width - 1) - 0.5) / halfWidth;
      const absU = Math.abs(u);
      if (absU >= 1) continue;
      // Soft cosine bell edge across the cone cross-section
      const horizFade = Math.cos(absU * Math.PI * 0.5) ** 1.85;
      const a = horizFade * vertFade;
      const idx = (y * width + x) * 4;
      // Warm tungsten amber-yellow gradient (warmer near bulb, deeper honey-amber farther out)
      data[idx] = Math.round(255 - v * 22);
      data[idx + 1] = Math.round(212 - v * 58);
      data[idx + 2] = Math.round(124 - v * 68);
      data[idx + 3] = Math.round(Math.min(1, a) * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

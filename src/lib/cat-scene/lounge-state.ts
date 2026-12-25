export interface SofaSeatTarget {
  x: number;
  y: number;
  z: number;
}

export interface LampPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface RugPlacement {
  x: number;
  z: number;
  scale: number;
}

export interface BlueCatPathPlacement {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
}

export interface LoungePlacement {
  sofa: { x: number; z: number };
  sofaSeat: SofaSeatTarget;
  lamp: LampPlacement;
  rug: RugPlacement;
  bluePath: BlueCatPathPlacement;
  cameraRadius: number;
}

export interface DropResolution {
  x: number;
  y: number;
  z: number;
  onSofa: boolean;
}

/**
 * Calm, balanced 3D staging:
 * - Left corner orange cat bed + sleeping/stretching silver tabby
 * - Right side vintage desk lamp + woven rug beneath/beside it
 * - Chubby blue cat starts on the right-side rug, raises tail, and takes light brisk trots
 *   to sit in mid-foreground looking curiously up at the camera!
 */
export function computeLoungePlacement(aspect: number): LoungePlacement {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.6;
  if (safeAspect < 0.85) {
    const sofa = { x: -0.96, z: -0.18 };
    return {
      sofa,
      sofaSeat: { x: sofa.x - 0.04, y: 0.44, z: sofa.z + 0.09 },
      lamp: { x: 0.96, y: 0, z: -0.68, scale: 0.84 },
      rug: { x: 0.56, z: -1.15, scale: 0.72 },
      bluePath: { startX: 0.46, startZ: -1.85, endX: 0.06, endZ: 2.1 },
      cameraRadius: 9.8,
    };
  }
  if (safeAspect < 1.2) {
    const sofa = { x: -1.68, z: 0.25 };
    return {
      sofa,
      sofaSeat: { x: sofa.x - 0.04, y: 0.45, z: sofa.z + 0.09 },
      lamp: { x: 1.62, y: 0, z: -0.72, scale: 0.94 },
      rug: { x: 1.05, z: -1.25, scale: 0.88 },
      bluePath: { startX: 0.86, startZ: -1.95, endX: 0.1, endZ: 1.72 },
      cameraRadius: 7.65,
    };
  }
  const sofa = { x: -2.14, z: 0.42 };
  return {
    sofa,
    sofaSeat: { x: sofa.x - 0.04, y: 0.45, z: sofa.z + 0.09 },
    lamp: { x: 2.02, y: 0, z: -0.68, scale: 0.98 },
    rug: { x: 1.26, z: -1.25, scale: 1.0 },
    bluePath: { startX: 1.02, startZ: -1.95, endX: 0.14, endZ: 1.58 },
    cameraRadius: 6.75,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function resolveDropSpot(
  catId: "tabby" | "blue",
  dropX: number,
  dropZ: number,
  sofaSeat: SofaSeatTarget,
  aspect: number,
): DropResolution {
  const maxX = aspect < 0.85 ? 1.45 : 2.65;
  const clampedX = clamp(dropX, -maxX, maxX);
  const clampedZ = clamp(dropZ, -1.25, 1.55);

  if (catId === "tabby") {
    const dx = clampedX - sofaSeat.x;
    const dz = clampedZ - sofaSeat.z;
    if (Math.abs(dx) < 0.68 && dz > -0.55 && dz < 0.42) {
      return {
        x: sofaSeat.x + clamp(dx * 0.35, -0.16, 0.16),
        y: sofaSeat.y,
        z: sofaSeat.z,
        onSofa: true,
      };
    }
  }

  return {
    x: clampedX,
    y: 0,
    z: clampedZ,
    onSofa: false,
  };
}

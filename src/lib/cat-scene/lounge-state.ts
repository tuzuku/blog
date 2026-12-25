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
 * Computes calm, healing 3D placement for the dusk-to-lamp About page:
 * - Corner orange striped cat bed + sleeping/stretching American Shorthair tabby (bottom-left corner)
 * - Vintage pleated table lamp + interactive hanging pull-cord (right-midground)
 * - British Shorthair blue cat crouching in midground -> bounding straight to lower-center foreground
 * - Leaves upper-left / upper-center warm space cleanly open for the fading-in About Me editorial copy
 */
export function computeLoungePlacement(aspect: number): LoungePlacement {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.6;
  if (safeAspect < 0.85) {
    const sofa = { x: -0.98, z: -0.22 };
    return {
      sofa,
      sofaSeat: { x: sofa.x - 0.04, y: 0.44, z: sofa.z + 0.09 },
      lamp: { x: 0.94, y: 0, z: -0.52, scale: 0.84 },
      bluePath: { startX: 0.06, startZ: -5.2, endX: 0.02, endZ: 3.15 },
      cameraRadius: 9.8,
    };
  }
  if (safeAspect < 1.2) {
    const sofa = { x: -1.68, z: 0.25 };
    return {
      sofa,
      sofaSeat: { x: sofa.x - 0.04, y: 0.45, z: sofa.z + 0.09 },
      lamp: { x: 1.58, y: 0, z: -0.62, scale: 0.94 },
      bluePath: { startX: 0.12, startZ: -5.2, endX: 0.0, endZ: 2.75 },
      cameraRadius: 7.65,
    };
  }
  const sofa = { x: -2.18, z: 0.42 };
  return {
    sofa,
    sofaSeat: { x: sofa.x - 0.04, y: 0.45, z: sofa.z + 0.09 },
    lamp: { x: 2.02, y: 0, z: -0.58, scale: 1.0 },
    bluePath: { startX: 0.14, startZ: -5.2, endX: 0.0, endZ: 2.58 },
    cameraRadius: 6.75,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Resolves where a dragged tabby settles on release:
 * - Releasing near the orange cat bed snuggles her softly back onto the cushion.
 * - Releasing away from the bed sets her cleanly on the floor.
 */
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

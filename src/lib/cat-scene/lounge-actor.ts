import * as THREE from "three";
import { createSoftShadowTexture } from "./textures";
import type { GhibliPaperPalette } from "./types";

export type InteractiveActorId = "sofa" | "tabby" | "blue";

export interface LoungeActorConfig {
  id: InteractiveActorId;
  texture: THREE.Texture;
  palette: GhibliPaperPalette;
  width: number;
  height: number;
  position: { x: number; y: number; z: number };
  /** UV center of the subtle localized breathing expansion (chest / exposed belly). */
  breathCenter: [number, number];
  breathAmp: number;
  breathSpeed: number;
  breathPhaseOffset: number;
  /** UV center & radius of the head zone for localized happy head-scratch nuzzle. */
  headUvCenter?: [number, number];
  /** Local-space offset of the clickable/hoverable head-scratch hit zone. */
  headHitOffset?: { x: number; y: number; w: number; h: number };
  darkLift: number;
  shadowScaleX?: number;
  shadowScaleZ?: number;
  /** Optional small vertical offset for bottom anchor tuning. */
  anchorOffsetY?: number;
}

export interface LoungeActor {
  readonly id: InteractiveActorId;
  readonly root: THREE.Group;
  readonly bodyHitTarget: THREE.Mesh;
  readonly headHitTarget: THREE.Mesh | null;
  getPosition(): { x: number; y: number; z: number };
  getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3;
  setTargetPosition(x: number, y: number, z: number, immediate?: boolean): void;
  setDragging(dragging: boolean): void;
  setLampGlow(glow: number): void;
  triggerHeadScratch(boost?: number): void;
  nudge(): void;
  update(timeSec: number, dt: number, camera: THREE.Camera): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

/**
 * Interactive Studio Ghibli actor supporting:
 * - Dynamic dim-room -> warm amber tungsten lamplight shading
 * - Gentle localized chest/belly breathing
 * - Tactile head-scratching ("挠头") with happy head-nuzzle squish & purr wiggle
 * - Smooth drag-and-drop with air lift & soft landing cushion bounce
 */
export function createLoungeActor(config: LoungeActorConfig): LoungeActor {
  const {
    id,
    texture,
    palette,
    width,
    height,
    position,
    breathCenter,
    breathAmp,
    breathSpeed,
    breathPhaseOffset,
    headUvCenter = [0.5, 0.72],
    headHitOffset,
    darkLift,
    shadowScaleX = 1.0,
    shadowScaleZ = 0.68,
    anchorOffsetY = 0.47,
  } = config;

  const root = new THREE.Group();
  root.name = `lounge-${id}`;

  const shadowTex = createSoftShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(width * shadowScaleX, shadowScaleZ);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    color: palette.shadowColor,
    transparent: true,
    opacity: palette.shadowOpacity,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;
  shadowMesh.renderOrder = id === "sofa" ? 1 : 3;
  root.add(shadowMesh);

  // Subdivided plane so breathing & head-scratch nuzzle deform organically
  const spriteGeo = new THREE.PlaneGeometry(width, height, 14, 14);
  spriteGeo.translate(0, height * anchorOffsetY, 0);

  const spriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: texture },
      uTint: { value: new THREE.Color(palette.spriteTint) },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmKey: { value: new THREE.Color(palette.warmLampTint) },
      uLampGlow: { value: 0 },
      uLift: { value: palette.isDark ? darkLift : 0.0 },
      uBreath: { value: 0 },
      uBreathCenter: {
        value: new THREE.Vector2(breathCenter[0], breathCenter[1]),
      },
      uScratch: { value: 0 },
      uScratchWave: { value: 0 },
      uHeadCenter: {
        value: new THREE.Vector2(headUvCenter[0], headUvCenter[1]),
      },
    },
    vertexShader: /* glsl */ `
      uniform float uBreath;
      uniform vec2 uBreathCenter;
      uniform float uScratch;
      uniform float uScratchWave;
      uniform vec2 uHeadCenter;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Soft localized organic breathing swell across chest/belly
        vec2 db = uv - uBreathCenter;
        float breathMask = exp(-dot(db, db) * 14.0);
        pos.y += breathMask * uBreath;
        pos.z += breathMask * uBreath * 0.45;

        // Happy head-scratch ("挠头") gentle nuzzle tilt & cozy cheek-rub wiggle!
        vec2 dh = uv - uHeadCenter;
        float headMask = exp(-dot(dh, dh) * 12.0);
        pos.x += headMask * sin(uScratchWave) * 0.032 * uScratch;
        pos.y -= headMask * (0.022 + 0.012 * cos(uScratchWave * 1.4)) * uScratch;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform vec3 uDimTint;
      uniform vec3 uWarmKey;
      uniform float uLampGlow;
      uniform float uLift;
      uniform float uScratch;
      uniform vec2 uHeadCenter;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.05) discard;

        // Dusk twilight-blue dimness -> soft localized right-side warm key light with cozy left shadow
        vec3 dimCol = tex.rgb * uDimTint * 0.56 + vec3(uLift * 0.32);
        float rightWarmRim = smoothstep(0.18, 0.95, vUv.x) * smoothstep(0.1, 0.95, vUv.y);
        vec3 litCol = tex.rgb * uTint * mix(vec3(0.68, 0.62, 0.56), vec3(0.95, 0.84, 0.66), rightWarmRim)
          + vec3(uLift * 0.55, uLift * 0.48, uLift * 0.36);
        litCol += tex.rgb * uWarmKey * rightWarmRim * 0.14;

        vec3 col = mix(dimCol, litCol, clamp(uLampGlow, 0.0, 1.0));

        // Subtle warm rosy glow on cheeks while enjoying head scratches!
        vec2 dh = vUv - (uHeadCenter - vec2(0.0, 0.04));
        float blush = exp(-dot(dh, dh) * 42.0) * uScratch * 0.16;
        col = mix(col, col + vec3(0.42, 0.14, 0.10), blush);

        gl_FragColor = vec4(col, tex.a);
        #include <colorspace_fragment>
      }
    `,
  });

  const pivot = new THREE.Group();
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  pivot.add(spriteMesh);

  const bodyHitGeo = new THREE.PlaneGeometry(width * 0.86, height * 0.86);
  bodyHitGeo.translate(0, height * anchorOffsetY, 0.02);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const bodyHitTarget = new THREE.Mesh(bodyHitGeo, hitMat);
  bodyHitTarget.userData = { actorId: id, zone: "body" };
  pivot.add(bodyHitTarget);

  let headHitTarget: THREE.Mesh | null = null;
  let headHitGeo: THREE.BufferGeometry | null = null;
  if (headHitOffset) {
    headHitGeo = new THREE.PlaneGeometry(headHitOffset.w, headHitOffset.h);
    headHitGeo.translate(headHitOffset.x, headHitOffset.y, 0.04);
    headHitTarget = new THREE.Mesh(headHitGeo, hitMat);
    headHitTarget.userData = { actorId: id, zone: "head" };
    pivot.add(headHitTarget);
  }

  root.add(pivot);

  let curX = position.x;
  let curY = position.y;
  let curZ = position.z;
  let targetX = position.x;
  let targetY = position.y;
  let targetZ = position.z;
  let isDragging = false;
  let dragLift = 0;
  let scratchEnergy = 0;
  let scratchPhase = 0;
  let nudgeTimer = 0;
  let lampGlow = 0;
  let activeShadowOpacity = palette.shadowOpacity;

  const syncDepthOrder = (): void => {
    const liftBoost = isDragging ? 400 : 0;
    const baseOrder = id === "sofa" ? 10 : 14;
    spriteMesh.renderOrder =
      baseOrder + Math.round((curZ + 14) * 50) + liftBoost;
  };

  root.position.set(curX, 0, curZ);
  pivot.position.y = curY;
  syncDepthOrder();

  return {
    id,
    root,
    bodyHitTarget,
    headHitTarget,

    getPosition() {
      return { x: curX, y: curY, z: curZ };
    },

    getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      const hx = headHitOffset?.x ?? 0;
      const hy = headHitOffset?.y ?? height * 0.72;
      return out.set(curX + hx, curY + dragLift + hy + 0.16, curZ + 0.08);
    },

    setTargetPosition(
      x: number,
      y: number,
      z: number,
      immediate = false,
    ): void {
      targetX = x;
      targetY = y;
      targetZ = z;
      if (immediate) {
        curX = x;
        curY = y;
        curZ = z;
        root.position.set(curX, 0, curZ);
        pivot.position.y = curY + dragLift;
        syncDepthOrder();
      }
    },

    setDragging(dragging: boolean): void {
      if (isDragging && !dragging) {
        nudgeTimer = 0.55;
      }
      isDragging = dragging;
      syncDepthOrder();
    },

    setLampGlow(glow: number): void {
      lampGlow = glow;
      if (spriteMat.uniforms.uLampGlow) {
        spriteMat.uniforms.uLampGlow.value = glow;
      }
    },

    triggerHeadScratch(boost = 0.95): void {
      scratchEnergy = Math.min(1, Math.max(scratchEnergy, boost));
    },

    nudge(): void {
      nudgeTimer = 0.6;
    },

    update(timeSec: number, dt: number, camera: THREE.Camera): void {
      const moveDamp = 1 - Math.exp(-(isDragging ? 18 : 10) * dt);
      curX += (targetX - curX) * moveDamp;
      curY += (targetY - curY) * moveDamp;
      curZ += (targetZ - curZ) * moveDamp;

      const desiredLift = isDragging ? 0.22 : 0;
      dragLift += (desiredLift - dragLift) * (1 - Math.exp(-14 * dt));

      root.position.set(curX, 0, curZ);
      pivot.position.y = curY + dragLift;
      syncDepthOrder();

      const shadowBaseY = curY > 0.15 && !isDragging ? curY + 0.02 : 0.008;
      shadowMesh.position.y = shadowBaseY;
      const airFactor = Math.max(0.55, 1 - dragLift * 0.95);
      shadowMesh.scale.set(airFactor, airFactor, 1);
      shadowMat.opacity =
        activeShadowOpacity * airFactor * (0.52 + lampGlow * 0.48);

      const camDx = camera.position.x - curX;
      const camDz = camera.position.z - curZ;
      pivot.rotation.y = Math.atan2(camDx, camDz);

      const breathWave =
        Math.sin(timeSec * breathSpeed + breathPhaseOffset) * breathAmp;
      if (spriteMat.uniforms.uBreath) {
        spriteMat.uniforms.uBreath.value = breathWave;
      }

      if (scratchEnergy > 0.002) {
        scratchPhase += dt * 11.5;
        scratchEnergy = Math.max(0, scratchEnergy - dt * 0.85);
      } else {
        scratchEnergy = 0;
      }
      if (spriteMat.uniforms.uScratch) {
        spriteMat.uniforms.uScratch.value = scratchEnergy;
      }
      if (spriteMat.uniforms.uScratchWave) {
        spriteMat.uniforms.uScratchWave.value = scratchPhase;
      }

      let sx = 1;
      let sy = 1;
      let tiltZ = 0;

      if (isDragging) {
        sx = 0.97;
        sy = 1.04;
        tiltZ = (targetX - curX) * -0.18;
      } else if (nudgeTimer > 0) {
        nudgeTimer = Math.max(0, nudgeTimer - dt);
        const p = 1 - nudgeTimer / 0.6;
        const squish = Math.sin(p * Math.PI * 2.5) * Math.exp(-p * 4.2) * 0.055;
        sx = 1 + squish;
        sy = 1 - squish;
      }

      if (scratchEnergy > 0) {
        sx += scratchEnergy * 0.018;
        sy -= scratchEnergy * 0.015;
        tiltZ += Math.sin(scratchPhase * 0.65) * 0.032 * scratchEnergy;
      }

      pivot.scale.set(sx, sy, 1);
      pivot.rotation.z = tiltZ;
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      activeShadowOpacity = nextPalette.shadowOpacity;
      shadowMat.color.set(nextPalette.shadowColor);
      shadowMat.opacity = nextPalette.shadowOpacity;
      (spriteMat.uniforms.uTint?.value as THREE.Color | undefined)?.set(
        nextPalette.spriteTint,
      );
      (spriteMat.uniforms.uDimTint?.value as THREE.Color | undefined)?.set(
        nextPalette.dimSpriteTint,
      );
      (spriteMat.uniforms.uWarmKey?.value as THREE.Color | undefined)?.set(
        nextPalette.warmLampTint,
      );
      if (spriteMat.uniforms.uLift) {
        spriteMat.uniforms.uLift.value = nextPalette.isDark ? darkLift : 0.0;
      }
    },

    dispose(): void {
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      spriteGeo.dispose();
      spriteMat.dispose();
      bodyHitGeo.dispose();
      headHitGeo?.dispose();
      hitMat.dispose();
    },
  };
}

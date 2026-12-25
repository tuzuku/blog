import * as THREE from "three";
import type { BlueCatPoseSample } from "./lamp-state";
import { createSoftShadowTexture, createWarmGlowTexture } from "./textures";
import type { GhibliPaperPalette } from "./types";

export interface BlueCatActorConfig {
  motionStripTexture: THREE.Texture;
  palette: GhibliPaperPalette;
}

export interface BlueCatActor {
  readonly root: THREE.Group;
  readonly bodyHitTarget: THREE.Mesh;
  readonly headHitTarget: THREE.Mesh;
  getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3;
  triggerHeadScratch(boost?: number): void;
  nudge(): void;
  spawnArrivalPuff(): void;
  update(
    pose: BlueCatPoseSample,
    lampGlow: number,
    timeSec: number,
    dt: number,
    camera: THREE.Camera,
  ): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

interface ArrivalPuff {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  active: boolean;
}

// Cell aspect from blue-motion-strip.webp (400x440 per cell)
const BLUE_WIDTH = 1.24;
const BLUE_HEIGHT = 1.36;

/**
 * Chubby grey-blue British Shorthair cat ("圆润蓝猫"):
 * - Uses ONE cohesive sprite sheet throughout (crouch -> tail-up -> light alternating trots -> seated curious lookup),
 *   guaranteeing 100% consistent round cheeks, smooth grey-blue short fur, and Studio Ghibli linework!
 * - Subtle localized vertex head-tilt & tail-tip sway when seated in mid-foreground looking up at the camera.
 */
export function createBlueCatActor(config: BlueCatActorConfig): BlueCatActor {
  const { motionStripTexture, palette } = config;

  const root = new THREE.Group();
  root.name = "blue-cat-runner";

  const shadowTex = createSoftShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(BLUE_WIDTH * 0.88, 0.68);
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
  shadowMesh.renderOrder = 6;
  root.add(shadowMesh);

  const spriteGeo = new THREE.PlaneGeometry(BLUE_WIDTH, BLUE_HEIGHT, 16, 16);
  spriteGeo.translate(0, BLUE_HEIGHT * 0.47, 0);

  const spriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMotionMap: { value: motionStripTexture },
      uFrameIndex: { value: 0 },
      uLampGlow: { value: 0 },
      uDepthLit: { value: 0.72 },
      uEyeGlint: { value: 0 },
      uLift: { value: palette.isDark ? 0.045 : 0.02 },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmTint: { value: new THREE.Color(palette.spriteTint) },
      uLampKeyColor: { value: new THREE.Color(palette.warmLampTint) },
      uDeepFogColor: { value: new THREE.Color(palette.roomDarkInner) },
      uBreath: { value: 0 },
      uCuriousTilt: { value: 0 },
      uTailSway: { value: 0 },
      uScratch: { value: 0 },
      uScratchWave: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uBreath;
      uniform float uCuriousTilt;
      uniform float uTailSway;
      uniform float uScratch;
      uniform float uScratchWave;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Soft belly/chest breathing
        vec2 db = uv - vec2(0.5, 0.32);
        float breathMask = exp(-dot(db, db) * 14.0);
        pos.y += breathMask * uBreath;
        pos.z += breathMask * uBreath * 0.35;

        // Gentle curious head tilt & slight chin lift looking up at the camera when seated!
        // Head center in Frame 1 is around uv (0.50, 0.48), upright tail tip above uv.y > 0.64
        vec2 headPivot = vec2(0.50, 0.45);
        vec2 dhTilt = uv - headPivot;
        float headRegion = exp(-dot(dhTilt, dhTilt) * 18.0) * smoothstep(0.72, 0.56, uv.y);
        if (abs(uCuriousTilt) > 0.001) {
          float c = cos(uCuriousTilt);
          float s = sin(uCuriousTilt);
          vec2 localH = vec2(pos.x, pos.y - 0.62);
          vec2 rotatedH = vec2(localH.x * c - localH.y * s, localH.x * s + localH.y * c);
          pos.xy = mix(pos.xy, vec2(rotatedH.x, rotatedH.y + 0.64), headRegion * 0.85);
        }

        // Gentle happy upright tail tip sway above the ears (uv.y > 0.62)
        float tailMask = smoothstep(0.58, 0.88, uv.y) * exp(-pow((uv.x - 0.5) * 4.5, 2.0));
        pos.x += tailMask * uTailSway * 0.045;

        // Joyful head-scratch ("挠头") cheek-rub wiggle
        vec2 dh = uv - vec2(0.50, 0.48);
        float headMask = exp(-dot(dh, dh) * 16.0);
        pos.x += headMask * sin(uScratchWave) * 0.032 * uScratch;
        pos.y -= headMask * (0.02 + 0.01 * cos(uScratchWave * 1.4)) * uScratch;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMotionMap;
      uniform float uFrameIndex;
      uniform float uLampGlow;
      uniform float uDepthLit;
      uniform float uEyeGlint;
      uniform float uLift;
      uniform vec3 uDimTint;
      uniform vec3 uWarmTint;
      uniform vec3 uLampKeyColor;
      uniform vec3 uDeepFogColor;
      uniform float uScratch;
      varying vec2 vUv;

      void main() {
        // 5 equal horizontal cells in blue-motion-strip.webp (0.2 width each)
        float clampedU = clamp(vUv.x, 0.002, 0.998);
        vec2 stripUv = vec2((uFrameIndex + clampedU) * 0.2, vUv.y);
        vec4 tex = texture2D(uMotionMap, stripUv);

        if (tex.a < 0.05) discard;

        // Dusk twilight-blue dimness -> gentle localized warm-yellow rim light (zero washout!)
        vec3 dimCol = tex.rgb * uDimTint * 0.74 + vec3(uLift * 0.45);
        float rightWarmKey = smoothstep(0.18, 0.95, vUv.x) * smoothstep(0.12, 0.92, vUv.y);
        vec3 litCol = tex.rgb * uWarmTint * vec3(0.95, 0.90, 0.80) + vec3(uLift * 0.65, uLift * 0.6, uLift * 0.52);
        litCol += tex.rgb * uLampKeyColor * rightWarmKey * 0.16;

        vec3 baseCol = mix(dimCol, litCol, clamp(uLampGlow, 0.0, 1.0));
        vec3 col = mix(uDeepFogColor * 0.82, baseCol, clamp(uDepthLit, 0.62, 1.0));

        // Subtle warm twilight reflection in copper eyes while crouched in dusk
        if (uEyeGlint > 0.01) {
          float leftEye = exp(-dot(vUv - vec2(0.415, 0.41), vUv - vec2(0.415, 0.41)) * 1800.0);
          float rightEye = exp(-dot(vUv - vec2(0.545, 0.41), vUv - vec2(0.545, 0.41)) * 1800.0);
          col += vec3(0.95, 0.74, 0.36) * (leftEye + rightEye) * uEyeGlint * 0.32;
        }

        // Cozy rosy cheek blush when enjoying head scratches!
        vec2 dh = vUv - vec2(0.50, 0.44);
        float blush = exp(-dot(dh, dh) * 34.0) * uScratch * 0.16;
        col = mix(col, col + vec3(0.42, 0.15, 0.11), blush);

        gl_FragColor = vec4(col, tex.a);
        #include <colorspace_fragment>
      }
    `,
  });

  const pivot = new THREE.Group();
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  pivot.add(spriteMesh);

  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const bodyHitGeo = new THREE.PlaneGeometry(
    BLUE_WIDTH * 0.78,
    BLUE_HEIGHT * 0.72,
  );
  bodyHitGeo.translate(0, BLUE_HEIGHT * 0.36, 0.02);
  const bodyHitTarget = new THREE.Mesh(bodyHitGeo, hitMat);
  bodyHitTarget.userData = { actorId: "blue", zone: "body" };
  pivot.add(bodyHitTarget);

  const headHitGeo = new THREE.PlaneGeometry(0.72, 0.52);
  headHitGeo.translate(0, BLUE_HEIGHT * 0.5, 0.05);
  const headHitTarget = new THREE.Mesh(headHitGeo, hitMat);
  headHitTarget.userData = { actorId: "blue", zone: "head" };
  pivot.add(headHitTarget);

  root.add(pivot);

  // Tiny soft landing dust puffs when settling into mid-foreground sit
  const puffTex = createWarmGlowTexture();
  const puffGeo = new THREE.PlaneGeometry(0.24, 0.24);
  const puffGroup = new THREE.Group();
  const puffMaterials: THREE.MeshBasicMaterial[] = [];
  const puffs: ArrivalPuff[] = [];

  for (let i = 0; i < 4; i += 1) {
    const pMat = new THREE.MeshBasicMaterial({
      map: puffTex,
      color: "#e6cf9e",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    puffMaterials.push(pMat);
    const mesh = new THREE.Mesh(puffGeo, pMat);
    mesh.visible = false;
    puffGroup.add(mesh);
    puffs.push({
      mesh,
      age: 0,
      life: 0.45,
      vx: 0,
      vy: 0,
      vz: 0,
      active: false,
    });
  }
  root.add(puffGroup);

  let curX = 1.02;
  let curY = 0;
  let curZ = -1.95;
  let scratchEnergy = 0;
  let scratchPhase = 0;
  let nudgeTimer = 0;
  let activeShadowOpacity = palette.shadowOpacity;

  return {
    root,
    bodyHitTarget,
    headHitTarget,

    getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      return out.set(curX, curY + BLUE_HEIGHT * 0.62, curZ + 0.08);
    },

    triggerHeadScratch(boost = 0.95): void {
      scratchEnergy = Math.min(1, Math.max(scratchEnergy, boost));
    },

    nudge(): void {
      nudgeTimer = 0.52;
    },

    spawnArrivalPuff(): void {
      for (let i = 0; i < puffs.length; i += 1) {
        const p = puffs[i];
        if (!p) continue;
        const side = i % 2 === 0 ? -1 : 1;
        p.active = true;
        p.age = 0;
        p.life = 0.4 + (i % 2) * 0.1;
        p.vx = side * (0.28 + (i % 2) * 0.12);
        p.vy = 0.12 + (i % 2) * 0.06;
        p.vz = 0.08;
        p.mesh.position.set(side * 0.18, 0.06, 0.06);
        p.mesh.scale.setScalar(0.32);
        p.mesh.visible = true;
      }
    },

    update(
      pose: BlueCatPoseSample,
      lampGlow: number,
      timeSec: number,
      dt: number,
      camera: THREE.Camera,
    ): void {
      curX = pose.x;
      curY = pose.y;
      curZ = pose.z;

      root.position.set(curX, 0, curZ);
      pivot.position.y = curY;

      const camDx = camera.position.x - curX;
      const camDz = camera.position.z - curZ;
      pivot.rotation.y = Math.atan2(camDx, camDz);

      const depthOrder = 16 + Math.round((curZ + 14) * 50);
      spriteMesh.renderOrder = depthOrder;
      for (const p of puffs) {
        p.mesh.renderOrder = depthOrder + 4;
      }

      const interactive = pose.useLookUpSprite;
      bodyHitTarget.visible = interactive;
      headHitTarget.visible = interactive;

      const airShrink = Math.max(0.75, 1 - curY * 1.4);
      shadowMesh.scale.set(airShrink, airShrink, 1);
      shadowMat.opacity =
        activeShadowOpacity * airShrink * (0.55 + lampGlow * 0.45);

      const breathWave = pose.useLookUpSprite
        ? Math.sin(timeSec * 1.65 + 0.8) * 0.015
        : Math.sin(timeSec * 1.3) * 0.009;
      const tailSway = pose.useLookUpSprite
        ? Math.sin(timeSec * 1.9) * 0.65
        : Math.sin(timeSec * 4.5) * 0.35;

      if (scratchEnergy > 0.002) {
        scratchPhase += dt * 11.5;
        scratchEnergy = Math.max(0, scratchEnergy - dt * 0.85);
      } else {
        scratchEnergy = 0;
      }

      let sx = pose.scaleX;
      let sy = pose.scaleY;
      let tiltZ = pose.tiltZ;

      if (nudgeTimer > 0) {
        nudgeTimer = Math.max(0, nudgeTimer - dt);
        const np = 1 - nudgeTimer / 0.52;
        const squish =
          Math.sin(np * Math.PI * 2.4) * Math.exp(-np * 4.2) * 0.055;
        sx *= 1 + squish;
        sy *= 1 - squish;
      }

      if (scratchEnergy > 0) {
        sx += scratchEnergy * 0.018;
        sy -= scratchEnergy * 0.014;
        tiltZ += Math.sin(scratchPhase * 0.65) * 0.032 * scratchEnergy;
      }

      pivot.scale.set(sx, sy, 1);
      pivot.rotation.z = tiltZ;

      if (spriteMat.uniforms.uFrameIndex) {
        spriteMat.uniforms.uFrameIndex.value = pose.frameIndex;
      }
      if (spriteMat.uniforms.uLampGlow) {
        spriteMat.uniforms.uLampGlow.value = lampGlow;
      }
      if (spriteMat.uniforms.uDepthLit) {
        spriteMat.uniforms.uDepthLit.value = pose.depthLit;
      }
      if (spriteMat.uniforms.uEyeGlint) {
        spriteMat.uniforms.uEyeGlint.value = pose.eyeGlint;
      }
      if (spriteMat.uniforms.uBreath) {
        spriteMat.uniforms.uBreath.value = breathWave;
      }
      if (spriteMat.uniforms.uCuriousTilt) {
        spriteMat.uniforms.uCuriousTilt.value = pose.curiousTilt;
      }
      if (spriteMat.uniforms.uTailSway) {
        spriteMat.uniforms.uTailSway.value = tailSway;
      }
      if (spriteMat.uniforms.uScratch) {
        spriteMat.uniforms.uScratch.value = scratchEnergy;
      }
      if (spriteMat.uniforms.uScratchWave) {
        spriteMat.uniforms.uScratchWave.value = scratchPhase;
      }

      for (const p of puffs) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const t = p.age / p.life;
        p.mesh.position.x += p.vx * dt * (1 - t * 0.65);
        p.mesh.position.y += p.vy * dt * (1 - t * 0.4);
        p.mesh.position.z += p.vz * dt;
        p.mesh.quaternion.copy(camera.quaternion);
        p.mesh.scale.setScalar(0.32 + t * 0.65);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * (1 - t) * 0.24 * (0.4 + lampGlow * 0.6);
      }
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      activeShadowOpacity = nextPalette.shadowOpacity;
      shadowMat.color.set(nextPalette.shadowColor);
      (spriteMat.uniforms.uDimTint?.value as THREE.Color | undefined)?.set(
        nextPalette.dimSpriteTint,
      );
      (spriteMat.uniforms.uWarmTint?.value as THREE.Color | undefined)?.set(
        nextPalette.spriteTint,
      );
      (spriteMat.uniforms.uLampKeyColor?.value as THREE.Color | undefined)?.set(
        nextPalette.warmLampTint,
      );
      (spriteMat.uniforms.uDeepFogColor?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDarkInner,
      );
      if (spriteMat.uniforms.uLift) {
        spriteMat.uniforms.uLift.value = nextPalette.isDark ? 0.045 : 0.02;
      }
    },

    dispose(): void {
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      spriteGeo.dispose();
      spriteMat.dispose();
      bodyHitGeo.dispose();
      headHitGeo.dispose();
      hitMat.dispose();
      puffTex.dispose();
      puffGeo.dispose();
      for (const mat of puffMaterials) {
        mat.dispose();
      }
    },
  };
}

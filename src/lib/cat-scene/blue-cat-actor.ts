import * as THREE from "three";
import type { BlueCatPoseSample } from "./lamp-state";
import { createSoftShadowTexture, createWarmGlowTexture } from "./textures";
import type { GhibliPaperPalette } from "./types";

export interface BlueCatActorConfig {
  motionStripTexture: THREE.Texture;
  lookUpTexture: THREE.Texture;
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

// Exact cell aspect from blue-motion-strip.webp (400x440 per cell) & blue-lookup.webp (400x440)
const BLUE_WIDTH = 1.24;
const BLUE_HEIGHT = 1.36;

/**
 * British Shorthair charcoal-blue cat ("蓝猫"):
 * - Dusk standby: quietly crouching in the midground ("房间中景处蹲着一只蓝猫")
 * - On lamp switch: instantly shoots tail straight up ("兴奋地竖起尾巴") and bounds straight
 *   toward the foreground viewer across 4 lively front-running frames!
 * - Arrival: skids gently to a stop at the bottom foreground ("停在画面下方好奇地抬头看向用户"),
 *   breathing softly with curious head-tilt and head-scratch ("挠头") purr hearts!
 */
export function createBlueCatActor(config: BlueCatActorConfig): BlueCatActor {
  const { motionStripTexture, lookUpTexture, palette } = config;

  const root = new THREE.Group();
  root.name = "blue-cat-runner";

  const shadowTex = createSoftShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(BLUE_WIDTH * 0.9, 0.7);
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

  const spriteGeo = new THREE.PlaneGeometry(BLUE_WIDTH, BLUE_HEIGHT, 14, 14);
  spriteGeo.translate(0, BLUE_HEIGHT * 0.47, 0);

  const spriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMotionMap: { value: motionStripTexture },
      uLookUpMap: { value: lookUpTexture },
      uFrameIndex: { value: 0 },
      uUseLookUp: { value: 0 },
      uLampGlow: { value: 0 },
      uDepthLit: { value: 0.5 },
      uEyeGlint: { value: 0 },
      uLift: { value: palette.isDark ? 0.055 : 0.02 },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmTint: { value: new THREE.Color(palette.spriteTint) },
      uLampKeyColor: { value: new THREE.Color(palette.warmLampTint) },
      uDeepFogColor: { value: new THREE.Color(palette.roomDarkInner) },
      uBreath: { value: 0 },
      uScratch: { value: 0 },
      uScratchWave: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uBreath;
      uniform float uScratch;
      uniform float uScratchWave;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Soft belly/chest breathing once arrived close up
        vec2 db = uv - vec2(0.5, 0.36);
        float breathMask = exp(-dot(db, db) * 13.0);
        pos.y += breathMask * uBreath;
        pos.z += breathMask * uBreath * 0.4;

        // Joyful head-scratch ("挠头") cheek-rub wiggle
        vec2 dh = uv - vec2(0.49, 0.72);
        float headMask = exp(-dot(dh, dh) * 11.0);
        pos.x += headMask * sin(uScratchWave) * 0.034 * uScratch;
        pos.y -= headMask * (0.022 + 0.012 * cos(uScratchWave * 1.4)) * uScratch;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMotionMap;
      uniform sampler2D uLookUpMap;
      uniform float uFrameIndex;
      uniform float uUseLookUp;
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
        vec4 tex;
        if (uUseLookUp > 0.5) {
          tex = texture2D(uLookUpMap, vUv);
        } else {
          // 5 equal horizontal cells in blue-motion-strip.webp (0.2 width each)
          float clampedU = clamp(vUv.x, 0.002, 0.998);
          vec2 stripUv = vec2((uFrameIndex + clampedU) * 0.2, vUv.y);
          tex = texture2D(uMotionMap, stripUv);
        }

        if (tex.a < 0.05) discard;

        // Plush charcoal-blue fur lifts gently so details read clearly both in dusk & pale-yellow lamplight
        vec3 dimCol = tex.rgb * uDimTint * 0.78 + vec3(uLift * 0.45);
        float rightWarmKey = smoothstep(0.14, 0.92, vUv.x) * smoothstep(0.12, 0.95, vUv.y);
        vec3 litCol = tex.rgb * uWarmTint * vec3(1.06, 0.98, 0.84) + vec3(uLift * 0.8, uLift * 0.74, uLift * 0.62);
        litCol += tex.rgb * uLampKeyColor * rightWarmKey * 0.22;

        vec3 baseCol = mix(dimCol, litCol, clamp(uLampGlow, 0.0, 1.0));

        // Subtle atmospheric depth separation between midground crouch and foreground close-up
        vec3 col = mix(uDeepFogColor * 0.85, baseCol, clamp(uDepthLit, 0.45, 1.0));

        // Subtle copper-amber dusk eye highlight while quietly crouching in the midground
        if (uEyeGlint > 0.01) {
          float leftEye = exp(-dot(vUv - vec2(0.415, 0.41), vUv - vec2(0.415, 0.41)) * 1800.0);
          float rightEye = exp(-dot(vUv - vec2(0.545, 0.41), vUv - vec2(0.545, 0.41)) * 1800.0);
          col += vec3(1.0, 0.76, 0.34) * (leftEye + rightEye) * uEyeGlint * 0.36;
        }

        // Cozy warm cheek blush when enjoying head scratches!
        vec2 dh = vUv - vec2(0.48, 0.64);
        float blush = exp(-dot(dh, dh) * 32.0) * uScratch * 0.17;
        col = mix(col, col + vec3(0.45, 0.16, 0.12), blush);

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
    BLUE_WIDTH * 0.82,
    BLUE_HEIGHT * 0.86,
  );
  bodyHitGeo.translate(0, BLUE_HEIGHT * 0.46, 0.02);
  const bodyHitTarget = new THREE.Mesh(bodyHitGeo, hitMat);
  bodyHitTarget.userData = { actorId: "blue", zone: "body" };
  pivot.add(bodyHitTarget);

  const headHitGeo = new THREE.PlaneGeometry(0.78, 0.6);
  headHitGeo.translate(0, BLUE_HEIGHT * 0.72, 0.05);
  const headHitTarget = new THREE.Mesh(headHitGeo, hitMat);
  headHitTarget.userData = { actorId: "blue", zone: "head" };
  pivot.add(headHitTarget);

  root.add(pivot);

  // Soft warm landing dust puffs when the blue cat stops in front of you
  const puffTex = createWarmGlowTexture();
  const puffGeo = new THREE.PlaneGeometry(0.32, 0.32);
  const puffGroup = new THREE.Group();
  const puffMaterials: THREE.MeshBasicMaterial[] = [];
  const puffs: ArrivalPuff[] = [];

  for (let i = 0; i < 6; i += 1) {
    const pMat = new THREE.MeshBasicMaterial({
      map: puffTex,
      color: "#fbe4a6",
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
      life: 0.52,
      vx: 0,
      vy: 0,
      vz: 0,
      active: false,
    });
  }
  root.add(puffGroup);

  let curX = 0.18;
  let curY = 0;
  let curZ = -5.2;
  let scratchEnergy = 0;
  let scratchPhase = 0;
  let nudgeTimer = 0;
  let activeShadowOpacity = palette.shadowOpacity;

  return {
    root,
    bodyHitTarget,
    headHitTarget,

    getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      return out.set(curX, curY + BLUE_HEIGHT * 0.79, curZ + 0.08);
    },

    triggerHeadScratch(boost = 0.95): void {
      scratchEnergy = Math.min(1, Math.max(scratchEnergy, boost));
    },

    nudge(): void {
      nudgeTimer = 0.55;
    },

    spawnArrivalPuff(): void {
      for (let i = 0; i < puffs.length; i += 1) {
        const p = puffs[i];
        if (!p) continue;
        const side = i % 2 === 0 ? -1 : 1;
        const spread = 0.24 + Math.floor(i / 2) * 0.15;
        p.active = true;
        p.age = 0;
        p.life = 0.46 + (i % 3) * 0.11;
        p.vx = side * (0.4 + (i % 3) * 0.14);
        p.vy = 0.16 + (i % 2) * 0.1;
        p.vz = 0.12;
        p.mesh.position.set(side * spread * 0.55, 0.08, 0.06);
        p.mesh.scale.setScalar(0.35);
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

      const airShrink = Math.max(0.55, 1 - curY * 1.15);
      shadowMesh.scale.set(airShrink, airShrink, 1);
      shadowMat.opacity =
        activeShadowOpacity *
        airShrink *
        (0.42 + lampGlow * 0.58) *
        (0.45 + pose.depthLit * 0.55);

      const breathWave = pose.useLookUpSprite
        ? Math.sin(timeSec * 1.85 + 0.8) * 0.018
        : Math.sin(timeSec * 1.35) * 0.01;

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
        const np = 1 - nudgeTimer / 0.55;
        const squish =
          Math.sin(np * Math.PI * 2.5) * Math.exp(-np * 4.2) * 0.065;
        sx *= 1 + squish;
        sy *= 1 - squish;
      }

      if (scratchEnergy > 0) {
        sx += scratchEnergy * 0.02;
        sy -= scratchEnergy * 0.016;
        tiltZ += Math.sin(scratchPhase * 0.65) * 0.036 * scratchEnergy;
      }

      pivot.scale.set(sx, sy, 1);
      pivot.rotation.z = tiltZ;

      if (spriteMat.uniforms.uFrameIndex) {
        spriteMat.uniforms.uFrameIndex.value = pose.frameIndex;
      }
      if (spriteMat.uniforms.uUseLookUp) {
        spriteMat.uniforms.uUseLookUp.value = pose.useLookUpSprite ? 1 : 0;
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
        p.mesh.scale.setScalar(0.35 + t * 0.82);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * (1 - t) * 0.42 * (0.4 + lampGlow * 0.6);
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
        spriteMat.uniforms.uLift.value = nextPalette.isDark ? 0.055 : 0.02;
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

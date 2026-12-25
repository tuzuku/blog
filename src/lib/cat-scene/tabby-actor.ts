import * as THREE from "three";
import type { TabbyPoseSample } from "./lamp-state";
import { createSoftShadowTexture } from "./textures";
import type { GhibliPaperPalette } from "./types";

export interface TabbyActorConfig {
  wakeupStripTexture: THREE.Texture;
  palette: GhibliPaperPalette;
  position: { x: number; y: number; z: number };
}

export interface TabbyActor {
  readonly root: THREE.Group;
  readonly bodyHitTarget: THREE.Mesh;
  readonly headHitTarget: THREE.Mesh;
  getPosition(): { x: number; y: number; z: number };
  getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3;
  setTargetPosition(x: number, y: number, z: number, immediate?: boolean): void;
  setDragging(dragging: boolean): void;
  triggerHeadScratch(boost?: number): void;
  nudge(): void;
  update(
    pose: TabbyPoseSample,
    lampGlow: number,
    timeSec: number,
    dt: number,
    camera: THREE.Camera,
  ): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

interface SleepZParticle {
  mesh: THREE.Mesh;
  phase: number;
}

// Exact cell aspect from tabby-wakeup-strip.webp (460x420 per cell => 1.0952)
const TABBY_WIDTH = 1.56;
const TABBY_HEIGHT = 1.42;

function createSleepZTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas for sleep Z icon");
  }
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(28, 28);
  ctx.lineTo(68, 28);
  ctx.lineTo(28, 68);
  ctx.lineTo(68, 68);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * American Shorthair silver tabby ("美短") residing in the corner orange cat bed:
 * - Dusk standby: curled up peacefully asleep with slow breathing & soft floating dusk "z"s
 * - On lamp switch: ears twitch -> slowly opens golden eyes -> full arched-back lazy cat stretch ("伸懒腰")
 * - Awake settled: rests comfortably in original tabby-sit.webp prototype with head-scratching & drag support!
 */
export function createTabbyActor(config: TabbyActorConfig): TabbyActor {
  const { wakeupStripTexture, palette, position } = config;

  const root = new THREE.Group();
  root.name = "tabby-bed-cat";

  const shadowTex = createSoftShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(TABBY_WIDTH * 0.72, 0.56);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    color: palette.shadowColor,
    transparent: true,
    opacity: palette.shadowOpacity,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  shadowMesh.renderOrder = 4;
  root.add(shadowMesh);

  const spriteGeo = new THREE.PlaneGeometry(TABBY_WIDTH, TABBY_HEIGHT, 16, 16);
  spriteGeo.translate(0, TABBY_HEIGHT * 0.45, 0);

  const spriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uStripMap: { value: wakeupStripTexture },
      uFrameA: { value: 0 },
      uFrameB: { value: 0 },
      uBlend: { value: 0 },
      uLampGlow: { value: 0 },
      uTint: { value: new THREE.Color(palette.spriteTint) },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmKey: { value: new THREE.Color(palette.warmLampTint) },
      uLift: { value: palette.isDark ? 0.04 : 0.0 },
      uBreath: { value: 0 },
      uEarTwitch: { value: 0 },
      uStretch: { value: 0 },
      uScratch: { value: 0 },
      uScratchWave: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uBreath;
      uniform float uEarTwitch;
      uniform float uStretch;
      uniform float uScratch;
      uniform float uScratchWave;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Gentle breathing swell centered on chest/side
        vec2 db = uv - vec2(0.46, 0.34);
        float breathMask = exp(-dot(db, db) * 11.0);
        pos.y += breathMask * uBreath;
        pos.z += breathMask * uBreath * 0.35;

        // Localized ear-twitch flick right on the sleeping tabby's ears!
        vec2 de = uv - vec2(0.66, 0.56);
        float earMask = exp(-dot(de, de) * 42.0);
        pos.x += earMask * uEarTwitch * 0.042;
        pos.y += earMask * abs(uEarTwitch) * 0.036;

        // Luxurious lazy stretch elongation: front paws reach right-forward, arched back lifts!
        float frontMask = smoothstep(0.45, 0.92, uv.x) * smoothstep(0.65, 0.05, uv.y);
        float backArch = exp(-dot(uv - vec2(0.32, 0.55), uv - vec2(0.32, 0.55)) * 14.0);
        pos.x += frontMask * uStretch * 0.095;
        pos.y += backArch * uStretch * 0.068;

        // Happy head-scratch ("挠头") nuzzle wiggle once awake
        vec2 dh = uv - vec2(0.6, 0.72);
        float headMask = exp(-dot(dh, dh) * 13.0);
        pos.x += headMask * sin(uScratchWave) * 0.032 * uScratch;
        pos.y -= headMask * (0.022 + 0.012 * cos(uScratchWave * 1.4)) * uScratch;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uStripMap;
      uniform float uFrameA;
      uniform float uFrameB;
      uniform float uBlend;
      uniform float uLampGlow;
      uniform vec3 uTint;
      uniform vec3 uDimTint;
      uniform vec3 uWarmKey;
      uniform float uLift;
      uniform float uScratch;
      varying vec2 vUv;

      vec4 sampleCell(float idx, vec2 uv) {
        float clampedU = clamp(uv.x, 0.002, 0.998);
        return texture2D(uStripMap, vec2((idx + clampedU) * 0.25, uv.y));
      }

      void main() {
        vec4 texA = sampleCell(uFrameA, vUv);
        vec4 tex;
        if (uBlend > 0.004 && abs(uFrameA - uFrameB) > 0.5) {
          vec4 texB = sampleCell(uFrameB, vUv);
          // Premultiplied-style alpha blend for crisp zero-halo crossfade between poses
          float outA = mix(texA.a, texB.a, uBlend);
          vec3 premul = mix(texA.rgb * texA.a, texB.rgb * texB.a, uBlend);
          tex = vec4(outA > 0.001 ? premul / outA : texA.rgb, outA);
        } else {
          tex = texA;
        }

        if (tex.a < 0.05) discard;

        // Dusk twilight-blue dimness -> gentle directional warm side-light from right lamp
        // Left edge retains comfortable dark room shadow so lighting feels genuinely localized!
        vec3 dimCol = tex.rgb * uDimTint * 0.6 + vec3(uLift * 0.35);
        float rightWarmKey = smoothstep(0.18, 0.95, vUv.x) * smoothstep(0.08, 0.95, vUv.y);
        vec3 litCol = tex.rgb * uTint * mix(vec3(0.70, 0.66, 0.62), vec3(0.96, 0.88, 0.72), rightWarmKey)
          + vec3(uLift * 0.55, uLift * 0.5, uLift * 0.4);
        litCol += tex.rgb * uWarmKey * rightWarmKey * 0.14;

        vec3 col = mix(dimCol, litCol, clamp(uLampGlow, 0.0, 1.0));

        // Rosy cheek blush when enjoying head scratches
        vec2 dh = vUv - vec2(0.6, 0.68);
        float blush = exp(-dot(dh, dh) * 40.0) * uScratch * 0.16;
        col = mix(col, col + vec3(0.42, 0.14, 0.10), blush);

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
    TABBY_WIDTH * 0.74,
    TABBY_HEIGHT * 0.78,
  );
  bodyHitGeo.translate(0, TABBY_HEIGHT * 0.44, 0.02);
  const bodyHitTarget = new THREE.Mesh(bodyHitGeo, hitMat);
  bodyHitTarget.userData = { actorId: "tabby", zone: "body" };
  pivot.add(bodyHitTarget);

  const headHitGeo = new THREE.PlaneGeometry(0.64, 0.52);
  headHitGeo.translate(0.14, TABBY_HEIGHT * 0.68, 0.05);
  const headHitTarget = new THREE.Mesh(headHitGeo, hitMat);
  headHitTarget.userData = { actorId: "tabby", zone: "head" };
  pivot.add(headHitTarget);

  root.add(pivot);

  // Delicate floating sleepy "z" motes drifting softly upward while curled up asleep in dusk
  const zTex = createSleepZTexture();
  const zGeo = new THREE.PlaneGeometry(0.13, 0.13);
  const zMaterials: THREE.MeshBasicMaterial[] = [];
  const zParticles: SleepZParticle[] = [];
  const zGroup = new THREE.Group();

  for (let i = 0; i < 3; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      map: zTex,
      color: "#d4d0e6",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    zMaterials.push(mat);
    const mesh = new THREE.Mesh(zGeo, mat);
    mesh.renderOrder = 900;
    zGroup.add(mesh);
    zParticles.push({ mesh, phase: i / 3 });
  }
  root.add(zGroup);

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
  let sleepVisibility = 1;
  let activeShadowOpacity = palette.shadowOpacity;

  const syncDepthOrder = (): void => {
    const liftBoost = isDragging ? 400 : 0;
    const order = 14 + Math.round((curZ + 14) * 50) + liftBoost;
    spriteMesh.renderOrder = order;
    for (const p of zParticles) {
      p.mesh.renderOrder = order + 8;
    }
  };

  root.position.set(curX, 0, curZ);
  pivot.position.y = curY;
  syncDepthOrder();

  return {
    root,
    bodyHitTarget,
    headHitTarget,

    getPosition() {
      return { x: curX, y: curY, z: curZ };
    },

    getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      return out.set(
        curX + 0.14,
        curY + dragLift + TABBY_HEIGHT * 0.78,
        curZ + 0.08,
      );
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

    triggerHeadScratch(boost = 0.95): void {
      scratchEnergy = Math.min(1, Math.max(scratchEnergy, boost));
    },

    nudge(): void {
      nudgeTimer = 0.55;
    },

    update(
      pose: TabbyPoseSample,
      lampGlow: number,
      timeSec: number,
      dt: number,
      camera: THREE.Camera,
    ): void {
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
        activeShadowOpacity * airFactor * (0.5 + lampGlow * 0.5);

      const camDx = camera.position.x - curX;
      const camDz = camera.position.z - curZ;
      pivot.rotation.y = Math.atan2(camDx, camDz);

      // Update sprite frame blend & shader deformations
      if (spriteMat.uniforms.uFrameA)
        spriteMat.uniforms.uFrameA.value = pose.frameA;
      if (spriteMat.uniforms.uFrameB)
        spriteMat.uniforms.uFrameB.value = pose.frameB;
      if (spriteMat.uniforms.uBlend)
        spriteMat.uniforms.uBlend.value = pose.blend;
      if (spriteMat.uniforms.uLampGlow)
        spriteMat.uniforms.uLampGlow.value = lampGlow;
      if (spriteMat.uniforms.uEarTwitch) {
        spriteMat.uniforms.uEarTwitch.value = pose.earTwitch;
      }
      if (spriteMat.uniforms.uStretch) {
        spriteMat.uniforms.uStretch.value = pose.stretchFactor;
      }

      const breathWave =
        Math.sin(timeSec * pose.breathSpeed + 0.3) * pose.breathAmp;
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

      let sx = pose.scaleX;
      let sy = pose.scaleY;
      let tiltZ = pose.tiltZ;

      if (isDragging) {
        sx = 0.97;
        sy = 1.04;
        tiltZ = (targetX - curX) * -0.18;
      } else if (nudgeTimer > 0) {
        nudgeTimer = Math.max(0, nudgeTimer - dt);
        const np = 1 - nudgeTimer / 0.55;
        const squish =
          Math.sin(np * Math.PI * 2.5) * Math.exp(-np * 4.2) * 0.055;
        sx *= 1 + squish;
        sy *= 1 - squish;
      }

      if (scratchEnergy > 0) {
        sx += scratchEnergy * 0.018;
        sy -= scratchEnergy * 0.015;
        tiltZ += Math.sin(scratchPhase * 0.65) * 0.032 * scratchEnergy;
      }

      pivot.scale.set(sx, sy, 1);
      pivot.rotation.z = tiltZ;

      // Animate soft floating dusk "z" motes while sleeping
      const sleepTarget = pose.isSleeping && !isDragging ? 1 : 0;
      sleepVisibility +=
        (sleepTarget - sleepVisibility) * (1 - Math.exp(-6 * dt));

      for (const zp of zParticles) {
        const mat = zp.mesh.material as THREE.MeshBasicMaterial;
        if (sleepVisibility < 0.02) {
          zp.mesh.visible = false;
          continue;
        }
        zp.mesh.visible = true;
        const cycle = (timeSec * 0.24 + zp.phase) % 1;
        zp.mesh.position.set(
          0.34 + Math.sin(cycle * Math.PI * 2) * 0.09 + cycle * 0.16,
          curY + 0.62 + cycle * 0.62,
          0.12,
        );
        zp.mesh.quaternion.copy(camera.quaternion);
        const s = 0.55 + cycle * 0.65;
        zp.mesh.scale.setScalar(s);
        const alpha =
          (cycle < 0.2 ? cycle / 0.2 : Math.max(0, 1 - (cycle - 0.35) / 0.65)) *
          0.34 *
          sleepVisibility;
        mat.opacity = alpha;
      }
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      activeShadowOpacity = nextPalette.shadowOpacity;
      shadowMat.color.set(nextPalette.shadowColor);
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
        spriteMat.uniforms.uLift.value = nextPalette.isDark ? 0.04 : 0.0;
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
      zTex.dispose();
      zGeo.dispose();
      for (const mat of zMaterials) {
        mat.dispose();
      }
    },
  };
}

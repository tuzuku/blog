import * as THREE from "three";
import {
  createLightConeTexture,
  createSoftShadowTexture,
  createWarmGlowTexture,
} from "./textures";
import type { GhibliPaperPalette } from "./types";

export interface DeskLampActorConfig {
  texture: THREE.Texture;
  palette: GhibliPaperPalette;
  position: { x: number; y: number; z: number };
  scale: number;
}

export interface DeskLampActor {
  readonly root: THREE.Group;
  readonly cordHitTarget: THREE.Mesh;
  readonly lampHitTarget: THREE.Mesh;
  setPlacement(x: number, y: number, z: number, scale: number): void;
  getLampScreenPos(camera: THREE.Camera, out: THREE.Vector2): THREE.Vector2;
  getCordTipScreenPos(camera: THREE.Camera, out: THREE.Vector2): THREE.Vector2;
  getFloorPos(out: THREE.Vector2): THREE.Vector2;
  update(
    timeSec: number,
    dt: number,
    lampGlow: number,
    cordPull: number,
    cordSway: number,
    cordHoverGlow: number,
    camera: THREE.Camera,
  ): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

interface DustMote {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  ampX: number;
  ampY: number;
  size: number;
}

const LAMP_BASE_WIDTH = 1.41;
const LAMP_BASE_HEIGHT = 2.48;
const CORD_SEGMENTS = 12;
const CORD_REST_LENGTH = 0.72;
const CORD_MAX_EXTRA_PULL = 0.44;

/**
 * Vintage Studio Ghibli table lamp ("复古台灯") with:
 * - Warm pale-yellow pleated lampshade glow & soft light halo ("温暖的浅黄色灯光")
 * - Interactive 3D dangling pull-cord with subtle highlight shimmer & tactile hover feedback
 * - Soft volumetric downward beam and floating golden dust motes
 */
export function createDeskLampActor(
  config: DeskLampActorConfig,
): DeskLampActor {
  const { texture, palette, position, scale } = config;

  const root = new THREE.Group();
  root.name = "vintage-desk-lamp";
  root.position.set(position.x, position.y, position.z);
  root.scale.setScalar(scale);

  const shadowTex = createSoftShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(LAMP_BASE_WIDTH * 0.94, 0.8);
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
  shadowMesh.renderOrder = 2;
  root.add(shadowMesh);

  const pivot = new THREE.Group();
  root.add(pivot);

  const coneTex = createLightConeTexture();
  const coneGeo = new THREE.PlaneGeometry(3.65, 2.65);
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.set(0, 0.22, -0.05);
  pivot.add(coneMesh);

  const glowTex = createWarmGlowTexture();
  const haloGeo = new THREE.PlaneGeometry(3.6, 3.6);
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: palette.lampGlowColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.set(0, LAMP_BASE_HEIGHT * 0.68, -0.08);
  pivot.add(haloMesh);

  const lampGeo = new THREE.PlaneGeometry(LAMP_BASE_WIDTH, LAMP_BASE_HEIGHT);
  lampGeo.translate(0, LAMP_BASE_HEIGHT * 0.49, 0);

  const lampMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: texture },
      uLampGlow: { value: 0 },
      uTime: { value: 0 },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmTint: { value: new THREE.Color(palette.warmLampTint) },
      uCoreColor: { value: new THREE.Color(palette.lampCoreColor) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uLampGlow;
      uniform float uTime;
      uniform vec3 uDimTint;
      uniform vec3 uWarmTint;
      uniform vec3 uCoreColor;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.05) discard;

        float shimmer = 1.0 + sin(uTime * 3.4) * 0.012 + sin(uTime * 7.5) * 0.006;
        float glow = clamp(uLampGlow * shimmer, 0.0, 1.04);

        // vUv.y > 0.545 is the pleated linen lampshade; below is antique brass stem & walnut base
        float isShade = smoothstep(0.532, 0.562, vUv.y);
        float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float inkPreserve = smoothstep(0.15, 0.42, luma);

        // Dusk standby: quiet dim silhouette
        vec3 dimCol = tex.rgb * uDimTint * 0.78;

        // Warm pale-yellow lit shade preserving every delicate pleat!
        vec2 bulbDelta = (vUv - vec2(0.50, 0.67)) * vec2(1.42, 2.1);
        float bulbCore = exp(-dot(bulbDelta, bulbDelta) * 2.2);
        vec3 shadeLit = tex.rgb * vec3(1.06, 0.92, 0.56);
        shadeLit += uWarmTint * (0.24 + bulbCore * 0.34) * inkPreserve;
        shadeLit += uCoreColor * bulbCore * 0.22 * inkPreserve;
        shadeLit *= mix(0.84, 1.04, clamp(bulbCore + 0.34, 0.0, 1.0));

        // Warm pale-yellow glow reflecting down along the brass stem & walnut base
        float underRim = smoothstep(0.18, 0.54, vUv.y);
        vec3 baseLit = tex.rgb * mix(vec3(0.88, 0.76, 0.56), vec3(1.16, 1.02, 0.70), underRim);

        vec3 litCol = mix(baseLit, shadeLit, isShade);
        vec3 finalCol = mix(dimCol, litCol, clamp(glow, 0.0, 1.0));

        gl_FragColor = vec4(finalCol, tex.a);
        #include <colorspace_fragment>
      }
    `,
  });

  const lampMesh = new THREE.Mesh(lampGeo, lampMat);
  pivot.add(lampMesh);

  // Interactive 3D hanging pull-cord on the inner-left edge under the shade
  const cordAnchorX = -0.24;
  const cordAnchorY = LAMP_BASE_HEIGHT * 0.558;
  const cordAnchorZ = 0.05;

  const cordPositions = new Float32Array((CORD_SEGMENTS + 1) * 2 * 3);
  const cordIndices: number[] = [];
  for (let i = 0; i < CORD_SEGMENTS; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    cordIndices.push(a, b, c, b, d, c);
  }
  const cordGeo = new THREE.BufferGeometry();
  cordGeo.setAttribute("position", new THREE.BufferAttribute(cordPositions, 3));
  cordGeo.setIndex(cordIndices);

  const cordMat = new THREE.MeshBasicMaterial({
    color: "#d4c39c",
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const cordMesh = new THREE.Mesh(cordGeo, cordMat);
  pivot.add(cordMesh);

  const beadGroup = new THREE.Group();
  beadGroup.position.set(
    cordAnchorX,
    cordAnchorY - CORD_REST_LENGTH,
    cordAnchorZ + 0.01,
  );

  const beadRingGeo = new THREE.CircleGeometry(0.058, 20);
  const beadOutlineMat = new THREE.MeshBasicMaterial({
    color: "#3d2a18",
    depthWrite: false,
  });
  const beadOutline = new THREE.Mesh(beadRingGeo, beadOutlineMat);
  beadOutline.scale.set(0.92, 1.24, 1);
  beadGroup.add(beadOutline);

  const beadFillGeo = new THREE.CircleGeometry(0.046, 20);
  const beadFillMat = new THREE.MeshBasicMaterial({
    color: "#f2cf7e",
    depthWrite: false,
  });
  const beadFill = new THREE.Mesh(beadFillGeo, beadFillMat);
  beadFill.scale.set(0.9, 1.22, 1);
  beadFill.position.z = 0.004;
  beadGroup.add(beadFill);

  const beadSpecGeo = new THREE.CircleGeometry(0.016, 12);
  const beadSpecMat = new THREE.MeshBasicMaterial({
    color: "#fff8df",
    depthWrite: false,
  });
  const beadSpec = new THREE.Mesh(beadSpecGeo, beadSpecMat);
  beadSpec.position.set(-0.012, 0.018, 0.008);
  beadGroup.add(beadSpec);

  // Subtle inviting glow halo on the pull bead — intensifies softly on hover!
  const beadHaloGeo = new THREE.PlaneGeometry(0.46, 0.46);
  const beadHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: "#ffe49e",
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beadHalo = new THREE.Mesh(beadHaloGeo, beadHaloMat);
  beadHalo.position.z = -0.005;
  beadGroup.add(beadHalo);

  pivot.add(beadGroup);

  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const cordHitGeo = new THREE.PlaneGeometry(0.68, 1.38);
  const cordHitTarget = new THREE.Mesh(cordHitGeo, hitMat);
  cordHitTarget.position.set(
    cordAnchorX,
    cordAnchorY - CORD_REST_LENGTH * 0.62,
    cordAnchorZ + 0.06,
  );
  cordHitTarget.userData = { actorId: "lamp", zone: "cord" };
  pivot.add(cordHitTarget);

  const lampHitGeo = new THREE.PlaneGeometry(
    LAMP_BASE_WIDTH * 0.94,
    LAMP_BASE_HEIGHT * 0.56,
  );
  const lampHitTarget = new THREE.Mesh(lampHitGeo, hitMat);
  lampHitTarget.position.set(0, LAMP_BASE_HEIGHT * 0.74, 0.04);
  lampHitTarget.userData = { actorId: "lamp", zone: "shade" };
  pivot.add(lampHitTarget);

  // Floating warm dust motes drifting lazily in the pale-yellow beam
  const dustGroup = new THREE.Group();
  dustGroup.name = "warm-dust-motes";
  const dustGeo = new THREE.PlaneGeometry(0.085, 0.085);
  const dustMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: "#ffebb3",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMotes: DustMote[] = [];
  for (let i = 0; i < 24; i += 1) {
    const frac = i / 24;
    const angle = i * 2.39996;
    const radius = 0.5 + (i % 5) * 0.48;
    const isNearLamp = i < 12;
    const baseX = isNearLamp
      ? Math.cos(angle) * radius * 0.78
      : (frac - 0.5) * 4.6;
    const baseY = isNearLamp
      ? 0.35 + ((i * 0.37) % 1.45)
      : 0.25 + ((i * 0.43) % 1.85);
    const baseZ = isNearLamp
      ? Math.sin(angle) * radius * 0.6
      : -4.6 + ((i * 0.73) % 7.0);

    const moteMesh = new THREE.Mesh(dustGeo, dustMat);
    const size = 0.52 + (i % 4) * 0.26;
    moteMesh.scale.setScalar(size);
    moteMesh.position.set(baseX, baseY, baseZ);
    dustGroup.add(moteMesh);
    dustMotes.push({
      mesh: moteMesh,
      baseX,
      baseY,
      baseZ,
      phase: i * 1.17,
      speed: 0.34 + (i % 5) * 0.1,
      ampX: 0.1 + (i % 3) * 0.06,
      ampY: 0.08 + (i % 4) * 0.05,
      size,
    });
  }
  root.add(dustGroup);

  const tmpWorld = new THREE.Vector3();
  let curPos = { x: position.x, y: position.y, z: position.z };
  let activeShadowOpacity = palette.shadowOpacity;

  const updateCordGeometry = (cordPull: number, cordSway: number): void => {
    const length = CORD_REST_LENGTH + cordPull * CORD_MAX_EXTRA_PULL;
    const halfThick = 0.017;
    const posAttr = cordGeo.attributes.position as THREE.BufferAttribute;

    let tipX = cordAnchorX;
    let tipY = cordAnchorY - length;

    for (let i = 0; i <= CORD_SEGMENTS; i += 1) {
      const t = i / CORD_SEGMENTS;
      const taut = Math.min(1, Math.max(0, cordPull * 1.3));
      const curveBend =
        Math.sin(t * Math.PI) * cordSway * 0.18 * (1 - taut * 0.65);
      const swayOffset = Math.sin(cordSway) * length * t + curveBend;
      const dropY = Math.cos(cordSway * 0.65) * length * t;

      const cx = cordAnchorX + swayOffset;
      const cy = cordAnchorY - dropY;

      posAttr.setXYZ(i * 2, cx - halfThick, cy, cordAnchorZ);
      posAttr.setXYZ(i * 2 + 1, cx + halfThick, cy, cordAnchorZ);

      if (i === CORD_SEGMENTS) {
        tipX = cx;
        tipY = cy;
      }
    }

    posAttr.needsUpdate = true;
    beadGroup.position.set(tipX, tipY - 0.025, cordAnchorZ + 0.01);
    beadGroup.rotation.z = cordSway * 0.7;

    cordHitTarget.position.set(
      (cordAnchorX + tipX) * 0.5,
      (cordAnchorY + tipY) * 0.5 - 0.08,
      cordAnchorZ + 0.06,
    );
  };

  updateCordGeometry(0, 0);

  return {
    root,
    cordHitTarget,
    lampHitTarget,

    setPlacement(x: number, y: number, z: number, nextScale: number): void {
      curPos = { x, y, z };
      root.position.set(x, y, z);
      root.scale.setScalar(nextScale);
    },

    getLampScreenPos(camera: THREE.Camera, out: THREE.Vector2): THREE.Vector2 {
      tmpWorld.set(0, LAMP_BASE_HEIGHT * 0.68, 0);
      pivot.localToWorld(tmpWorld);
      tmpWorld.project(camera);
      return out.set((tmpWorld.x + 1) * 0.5, (tmpWorld.y + 1) * 0.5);
    },

    getCordTipScreenPos(
      camera: THREE.Camera,
      out: THREE.Vector2,
    ): THREE.Vector2 {
      tmpWorld.copy(beadGroup.position);
      pivot.localToWorld(tmpWorld);
      tmpWorld.project(camera);
      return out.set((tmpWorld.x + 1) * 0.5, (tmpWorld.y + 1) * 0.5);
    },

    getFloorPos(out: THREE.Vector2): THREE.Vector2 {
      return out.set(curPos.x, curPos.z);
    },

    update(
      timeSec: number,
      _dt: number,
      lampGlow: number,
      cordPull: number,
      cordSway: number,
      cordHoverGlow: number,
      camera: THREE.Camera,
    ): void {
      const camDx = camera.position.x - curPos.x;
      const camDz = camera.position.z - curPos.z;
      pivot.rotation.y = Math.atan2(camDx, camDz);

      if (lampMat.uniforms.uLampGlow) {
        lampMat.uniforms.uLampGlow.value = lampGlow;
      }
      if (lampMat.uniforms.uTime) {
        lampMat.uniforms.uTime.value = timeSec;
      }

      const depthBase = Math.round((curPos.z + 14) * 50);
      haloMesh.renderOrder = depthBase + 6;
      coneMesh.renderOrder = depthBase + 7;
      lampMesh.renderOrder = depthBase + 12;
      beadHalo.renderOrder = depthBase + 14;
      cordMesh.renderOrder = depthBase + 15;
      beadOutline.renderOrder = depthBase + 16;
      beadFill.renderOrder = depthBase + 17;
      beadSpec.renderOrder = depthBase + 18;

      const shimmer =
        1 + Math.sin(timeSec * 3.4) * 0.015 + Math.sin(timeSec * 7.1) * 0.008;
      coneMat.opacity = Math.max(0, lampGlow * 0.34 * shimmer);
      haloMat.opacity = Math.max(0, lampGlow * 0.6 * shimmer);

      // Subtle inviting highlight in dusk + crisp hover feedback on the pull-cord bead!
      const offPulse = 0.55 + 0.45 * Math.sin(timeSec * 2.4);
      const baseHalo =
        lampGlow < 0.5
          ? (1 - lampGlow * 2) * (0.28 + offPulse * 0.3)
          : 0.05 * lampGlow;
      beadHaloMat.opacity = Math.min(0.88, baseHalo + cordHoverGlow * 0.36);
      const haloScale =
        (lampGlow < 0.5 ? 0.85 + offPulse * 0.22 : 0.48) + cordHoverGlow * 0.3;
      beadHalo.scale.setScalar(haloScale);

      const beadScale = 1 + cordHoverGlow * 0.14;
      beadGroup.scale.setScalar(beadScale);

      cordMat.color.set(
        cordHoverGlow > 0.25 || lampGlow > 0.3 ? "#f5dfa6" : "#ccc0a6",
      );
      beadFillMat.color.set(
        cordHoverGlow > 0.25
          ? "#ffe79e"
          : lampGlow > 0.3
            ? "#f6d482"
            : "#e3c57b",
      );

      shadowMat.opacity = activeShadowOpacity * (0.62 + lampGlow * 0.38);

      updateCordGeometry(cordPull, cordSway);

      dustMat.opacity = Math.max(0, (lampGlow - 0.12) / 0.88) * 0.46;
      if (dustMat.opacity > 0.01) {
        for (const mote of dustMotes) {
          mote.mesh.position.set(
            mote.baseX +
              Math.sin(timeSec * mote.speed + mote.phase) * mote.ampX,
            mote.baseY +
              Math.cos(timeSec * mote.speed * 0.85 + mote.phase) * mote.ampY,
            mote.baseZ,
          );
          mote.mesh.renderOrder =
            Math.round((curPos.z + mote.baseZ + 14) * 50) + 19;
          mote.mesh.quaternion.copy(camera.quaternion);
          const twinkle =
            0.72 + 0.28 * Math.sin(timeSec * (mote.speed * 2.4) + mote.phase);
          mote.mesh.scale.setScalar(mote.size * twinkle);
        }
      }
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      activeShadowOpacity = nextPalette.shadowOpacity;
      shadowMat.color.set(nextPalette.shadowColor);
      haloMat.color.set(nextPalette.lampGlowColor);
      (lampMat.uniforms.uDimTint?.value as THREE.Color | undefined)?.set(
        nextPalette.dimSpriteTint,
      );
      (lampMat.uniforms.uWarmTint?.value as THREE.Color | undefined)?.set(
        nextPalette.warmLampTint,
      );
      (lampMat.uniforms.uCoreColor?.value as THREE.Color | undefined)?.set(
        nextPalette.lampCoreColor,
      );
    },

    dispose(): void {
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      coneTex.dispose();
      coneGeo.dispose();
      coneMat.dispose();
      glowTex.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      lampGeo.dispose();
      lampMat.dispose();
      cordGeo.dispose();
      cordMat.dispose();
      beadRingGeo.dispose();
      beadOutlineMat.dispose();
      beadFillGeo.dispose();
      beadFillMat.dispose();
      beadSpecGeo.dispose();
      beadSpecMat.dispose();
      beadHaloGeo.dispose();
      beadHaloMat.dispose();
      cordHitGeo.dispose();
      lampHitGeo.dispose();
      hitMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
    },
  };
}

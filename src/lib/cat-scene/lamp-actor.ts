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
  readonly lampHitTarget: THREE.Mesh;
  setPlacement(x: number, y: number, z: number, scale: number): void;
  getLampScreenPos(camera: THREE.Camera, out: THREE.Vector2): THREE.Vector2;
  getFloorPos(out: THREE.Vector2): THREE.Vector2;
  update(
    timeSec: number,
    dt: number,
    lampGlow: number,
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

/**
 * Vintage Studio Ghibli table lamp ("复古台灯") tuned for low-brightness, glare-free warmth:
 * - Soft, muted warm-yellow pleated lampshade glow (zero overexposure, preserves every hand-painted pleat)
 * - Gentle localized warm aura & downward cone around the lamp only, keeping room perimeter comfortably dark
 * - Delicate warm dust motes drifting softly right inside the localized lamp aura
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

  // Soft, low-opacity localized downward warm cone (never glaring or overexposed)
  const coneTex = createLightConeTexture();
  const coneGeo = new THREE.PlaneGeometry(3.15, 2.35);
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.set(0, 0.28, -0.05);
  pivot.add(coneMesh);

  // Localized low-brightness warm halo tightly encircling the pleated shade
  const glowTex = createWarmGlowTexture();
  const haloGeo = new THREE.PlaneGeometry(2.95, 2.95);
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

        float shimmer = 1.0 + sin(uTime * 2.2) * 0.008;
        float glow = clamp(uLampGlow * shimmer, 0.0, 1.0);

        float isShade = smoothstep(0.532, 0.562, vUv.y);
        float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float inkPreserve = smoothstep(0.14, 0.42, luma);

        // Dusk standby: quiet dim twilight-blue shaded lamp
        vec3 dimCol = tex.rgb * uDimTint * 0.7;

        // Soft, low-brightness faint warm-yellow lampshade (glare-free, zero overexposure!)
        vec2 bulbDelta = (vUv - vec2(0.50, 0.66)) * vec2(1.48, 2.25);
        float bulbCore = exp(-dot(bulbDelta, bulbDelta) * 2.5);
        vec3 shadeLit = tex.rgb * vec3(0.96, 0.80, 0.48);
        shadeLit += uWarmTint * (0.12 + bulbCore * 0.19) * inkPreserve;
        shadeLit += uCoreColor * bulbCore * 0.09 * inkPreserve;
        // Soft shoulder compression to guarantee zero white blowout on any pleat
        shadeLit = min(shadeLit, vec3(0.94, 0.80, 0.50));

        // Gentle warm reflection down along antique brass stem & walnut base
        float underRim = smoothstep(0.18, 0.54, vUv.y);
        vec3 baseLit = tex.rgb * mix(vec3(0.68, 0.58, 0.44), vec3(0.98, 0.82, 0.54), underRim);

        vec3 litCol = mix(baseLit, shadeLit, isShade);
        vec3 finalCol = mix(dimCol, litCol, glow);

        gl_FragColor = vec4(finalCol, tex.a);
        #include <colorspace_fragment>
      }
    `,
  });

  const lampMesh = new THREE.Mesh(lampGeo, lampMat);
  pivot.add(lampMesh);

  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lampHitGeo = new THREE.PlaneGeometry(
    LAMP_BASE_WIDTH * 0.94,
    LAMP_BASE_HEIGHT * 0.62,
  );
  const lampHitTarget = new THREE.Mesh(lampHitGeo, hitMat);
  lampHitTarget.position.set(0, LAMP_BASE_HEIGHT * 0.68, 0.04);
  lampHitTarget.userData = { actorId: "lamp", zone: "shade" };
  pivot.add(lampHitTarget);

  // Subtle localized warm dust motes drifting softly right around the table lamp
  const dustGroup = new THREE.Group();
  dustGroup.name = "warm-dust-motes";
  const dustGeo = new THREE.PlaneGeometry(0.068, 0.068);
  const dustMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: "#f2d699",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMotes: DustMote[] = [];
  for (let i = 0; i < 14; i += 1) {
    const angle = i * 2.39996;
    const radius = 0.35 + (i % 4) * 0.36;
    const baseX = Math.cos(angle) * radius * 0.88;
    const baseY = 0.38 + ((i * 0.34) % 1.45);
    const baseZ = Math.sin(angle) * radius * 0.55;

    const moteMesh = new THREE.Mesh(dustGeo, dustMat);
    const size = 0.48 + (i % 3) * 0.22;
    moteMesh.scale.setScalar(size);
    moteMesh.position.set(baseX, baseY, baseZ);
    dustGroup.add(moteMesh);
    dustMotes.push({
      mesh: moteMesh,
      baseX,
      baseY,
      baseZ,
      phase: i * 1.17,
      speed: 0.28 + (i % 4) * 0.08,
      ampX: 0.07 + (i % 3) * 0.04,
      ampY: 0.06 + (i % 3) * 0.04,
      size,
    });
  }
  root.add(dustGroup);

  const tmpWorld = new THREE.Vector3();
  let curPos = { x: position.x, y: position.y, z: position.z };
  let activeShadowOpacity = palette.shadowOpacity;

  return {
    root,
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

    getFloorPos(out: THREE.Vector2): THREE.Vector2 {
      return out.set(curPos.x, curPos.z);
    },

    update(
      timeSec: number,
      _dt: number,
      lampGlow: number,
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

      const shimmer = 1 + Math.sin(timeSec * 2.2) * 0.01;
      coneMat.opacity = Math.max(0, lampGlow * 0.17 * shimmer);
      haloMat.opacity = Math.max(0, lampGlow * 0.28 * shimmer);

      shadowMat.opacity = activeShadowOpacity * (0.65 + lampGlow * 0.35);

      dustMat.opacity = Math.max(0, (lampGlow - 0.15) / 0.85) * 0.28;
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
            Math.round((curPos.z + mote.baseZ + 14) * 50) + 16;
          mote.mesh.quaternion.copy(camera.quaternion);
          const twinkle =
            0.75 + 0.25 * Math.sin(timeSec * (mote.speed * 2.1) + mote.phase);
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
      lampHitGeo.dispose();
      hitMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
    },
  };
}

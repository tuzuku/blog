import * as THREE from "three";
import type { GhibliPaperPalette } from "./types";

export interface RoomAtmosphere {
  readonly root: THREE.Group;
  setRugPosition(x: number, z: number, scale: number): void;
  update(
    lampGlow: number,
    timeSec: number,
    lampScreenPos: THREE.Vector2,
    lampFloorPos: THREE.Vector2,
  ): void;
  applyTheme(palette: GhibliPaperPalette): void;
  dispose(): void;
}

/**
 * Creates a soft, hand-painted Studio Ghibli woven floor rug texture for the right side of the room
 * ("右侧地毯") where the chubby British Shorthair blue cat rests before trotting forward.
 */
function createWovenRugTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas for rug texture");
  }

  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.44;
  const ry = h * 0.4;

  // Soft outer floor shadow edge
  const shadowGrad = ctx.createRadialGradient(
    cx,
    cy,
    rx * 0.55,
    cx,
    cy,
    rx * 1.08,
  );
  shadowGrad.addColorStop(0, "rgba(22, 16, 12, 0.34)");
  shadowGrad.addColorStop(1, "rgba(22, 16, 12, 0)");
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, rx * 1.06, ry * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Base warm oatmeal-linen woven oval rug
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const baseGrad = ctx.createRadialGradient(cx - 18, cy - 12, 12, cx, cy, rx);
  baseGrad.addColorStop(0, "#b8a48c");
  baseGrad.addColorStop(0.75, "#9c8770");
  baseGrad.addColorStop(1, "#846f5a");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle hand-woven horizontal wool texture threads
  ctx.strokeStyle = "rgba(62, 46, 34, 0.12)";
  ctx.lineWidth = 2;
  for (let y = 24; y < h - 24; y += 7) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Concentric muted terracotta & sage-cream woven border bands
  ctx.strokeStyle = "rgba(138, 86, 62, 0.48)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.84, ry * 0.82, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(226, 210, 186, 0.36)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.74, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Hand-drawn soft sepia-ink outer rim matching Ghibli storybook outlines
  ctx.strokeStyle = "rgba(56, 42, 32, 0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full-viewport atmospheric dusk room + localized soft warm-yellow lamp pool + right-side woven rug:
 * - Dusk standby (lamp OFF): dim quiet twilight with low-saturation twilight-blue light filtering
 *   softly from an upper-left window ("窗外透着低饱和度的暮色蓝光").
 * - Lit room (lamp ON): gentle, low-brightness localized warm-yellow halo ONLY around the lamp
 *   (no overexposure, no harsh glare), preserving comfortable dark ambient shadows around the room!
 */
export function createRoomAtmosphere(
  palette: GhibliPaperPalette,
): RoomAtmosphere {
  const root = new THREE.Group();
  root.name = "room-atmosphere";

  const backdropGeo = new THREE.PlaneGeometry(2, 2);
  const backdropMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uLampGlow: { value: 0 },
      uTime: { value: 0 },
      uLampScreenPos: { value: new THREE.Vector2(0.78, 0.56) },
      uDarkOuter: { value: new THREE.Color(palette.roomDarkOuter) },
      uDarkInner: { value: new THREE.Color(palette.roomDarkInner) },
      uDuskAccent: { value: new THREE.Color(palette.roomDuskAccent) },
      uWarmOuter: { value: new THREE.Color(palette.roomWarmOuter) },
      uWarmInner: { value: new THREE.Color(palette.roomWarmInner) },
      uLampGlowCol: { value: new THREE.Color(palette.lampGlowColor) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLampGlow;
      uniform float uTime;
      uniform vec2 uLampScreenPos;
      uniform vec3 uDarkOuter;
      uniform vec3 uDarkInner;
      uniform vec3 uDuskAccent;
      uniform vec3 uWarmOuter;
      uniform vec3 uWarmInner;
      uniform vec3 uLampGlowCol;
      varying vec2 vUv;

      void main() {
        // Gentle, serene breathing warmth without jitter
        float shimmer = 1.0 + sin(uTime * 2.2) * 0.008;
        float glow = clamp(uLampGlow * shimmer, 0.0, 1.0);

        // 1. Quiet dim twilight room with low-saturation dusk-blue window glow from upper-left
        vec2 centerVec = (vUv - vec2(0.48, 0.48)) * vec2(1.12, 1.0);
        float roomVignette = smoothstep(0.06, 0.96, length(centerVec));
        vec3 duskRoom = mix(uDarkInner, uDarkOuter, roomVignette);

        // Soft diagonal twilight-blue light filtering in from an implied upper-left window
        vec2 winOrigin = (vUv - vec2(0.14, 0.92)) * vec2(1.05, 1.35);
        float windowWash = exp(-length(winOrigin) * 1.45);
        // Subtle diffused diagonal window-pane softness
        float diagBeam = exp(-pow((vUv.x * 0.85 + (1.0 - vUv.y) * 0.58 - 0.36) * 2.8, 2.0))
          * smoothstep(0.18, 0.92, vUv.y);
        float duskBlueFactor = clamp(windowWash * 0.58 + diagBeam * 0.24, 0.0, 0.72);
        duskRoom = mix(duskRoom, uDuskAccent, duskBlueFactor * 0.62);

        // 2. Soft, low-brightness LOCALIZED warm-yellow lamp halo (zero overexposure!)
        //    Room perimeter retains comfortable dark twilight-umber shadows even when lamp is ON.
        vec2 lampDelta = (vUv - uLampScreenPos) * vec2(1.25, 1.08);
        float lampDist = length(lampDelta);
        float localPool = exp(-lampDist * 2.05);
        float innerSoftHalo = exp(-lampDist * 4.2);

        // Retain faint twilight blue in the far upper-left shadows while warming the lamp neighborhood
        vec3 baseShadow = mix(duskRoom, uWarmOuter, 0.42 * glow);
        vec3 localizedWarm = mix(baseShadow, uWarmInner, localPool * 0.88 * glow);
        localizedWarm += uLampGlowCol * innerSoftHalo * 0.22 * glow;

        // Subtle warm bounce reaching the lower-center & sofa gently without brightening corners
        float bounce = exp(-length((vUv - vec2(0.54, 0.44)) * vec2(1.2, 1.4)) * 2.1);
        localizedWarm += uLampGlowCol * bounce * 0.06 * glow;

        vec3 col = localizedWarm;

        // Ultra-fine paper grain
        float grain = fract(sin(dot(vUv * 412.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (grain - 0.5) * 0.0035;

        gl_FragColor = vec4(col, 0.96);
        #include <colorspace_fragment>
      }
    `,
  });

  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropMesh.frustumCulled = false;
  backdropMesh.renderOrder = -100;
  root.add(backdropMesh);

  // Receding floor plane with gentle dusk-blue window spill & localized low-brightness warm pool
  const floorGeo = new THREE.PlaneGeometry(18, 20);
  floorGeo.rotateX(-Math.PI / 2);

  const floorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uLampGlow: { value: 0 },
      uTime: { value: 0 },
      uLampFloorPos: { value: new THREE.Vector2(1.98, -0.68) },
      uWarmColor: { value: new THREE.Color(palette.lampGlowColor) },
      uCoreColor: { value: new THREE.Color(palette.lampCoreColor) },
      uDuskFloor: { value: new THREE.Color(palette.roomDuskAccent) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLampGlow;
      uniform float uTime;
      uniform vec2 uLampFloorPos;
      uniform vec3 uWarmColor;
      uniform vec3 uCoreColor;
      uniform vec3 uDuskFloor;
      varying vec3 vWorldPos;

      void main() {
        float x = vWorldPos.x;
        float z = vWorldPos.z;

        // Localized warm floor pool tightly centered around the table lamp & right-side rug
        vec2 dLamp = vec2((x - uLampFloorPos.x) * 0.78, (z - uLampFloorPos.y) * 0.76);
        float lampPool = exp(-dot(dLamp, dLamp) * 0.36);

        // Soft low-saturation dusk-blue window reflection on the left-mid floor
        vec2 dWin = vec2((x + 1.4) * 0.48, (z + 1.2) * 0.42);
        float duskSpill = exp(-dot(dWin, dWin) * 0.35);

        // Subtle wooden floor plank lines for quiet grounded perspective
        float plankLine = smoothstep(0.93, 0.99, abs(sin(x * 3.5)));
        float crossSeam = smoothstep(0.95, 0.995, abs(sin(z * 1.4 + floor(x * 1.15) * 1.7)));
        float woodGrain = plankLine * 0.12 + crossSeam * 0.06;

        float depthFade = smoothstep(-10.5, -1.8, z) * smoothstep(5.5, 2.6, z);
        float sideFade = smoothstep(7.8, 2.0, abs(x));
        float baseMask = depthFade * sideFade;

        float shimmer = 1.0 + sin(uTime * 2.2) * 0.008;
        float duskAlpha = baseMask * (0.1 + duskSpill * 0.14) * (1.0 - woodGrain * 0.45);
        float warmAlpha = baseMask * lampPool * 0.36 * uLampGlow * shimmer;

        vec3 warmCol = mix(uWarmColor * 0.85, uCoreColor * 0.88, clamp(lampPool * 0.45, 0.0, 1.0));
        warmCol *= (1.0 - woodGrain * 0.35);
        vec3 duskCol = uDuskFloor * (0.92 - woodGrain * 0.35);

        float mixFactor = clamp(lampPool * uLampGlow * 1.35, 0.0, 1.0);
        vec3 finalCol = mix(duskCol, warmCol, mixFactor);
        float finalAlpha = clamp(duskAlpha * (1.0 - mixFactor * 0.5) + warmAlpha, 0.0, 0.48);

        if (finalAlpha < 0.004) discard;
        gl_FragColor = vec4(finalCol, finalAlpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, 0.002, -3.0);
  floorMesh.renderOrder = -50;
  root.add(floorMesh);

  // Right-side woven floor rug ("右侧地毯") resting smoothly under the lamp & blue cat start spot
  const rugTex = createWovenRugTexture();
  const rugGeo = new THREE.PlaneGeometry(3.4, 2.25);
  rugGeo.rotateX(-Math.PI / 2);
  const rugMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: rugTex },
      uLampGlow: { value: 0 },
      uDimTint: { value: new THREE.Color(palette.dimSpriteTint) },
      uWarmTint: { value: new THREE.Color(palette.spriteTint) },
      uLampColor: { value: new THREE.Color(palette.warmLampTint) },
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
      uniform vec3 uDimTint;
      uniform vec3 uWarmTint;
      uniform vec3 uLampColor;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.02) discard;

        // Soft localized warm highlight on the rug near the lamp (upper-right of rug)
        float nearLamp = exp(-dot(vUv - vec2(0.66, 0.56), vUv - vec2(0.66, 0.56)) * 3.2);
        vec3 dimCol = tex.rgb * uDimTint * 0.56;
        vec3 litCol = tex.rgb * uWarmTint * (0.64 + nearLamp * 0.28)
          + tex.rgb * uLampColor * nearLamp * 0.14;
        vec3 col = mix(dimCol, litCol, clamp(uLampGlow, 0.0, 1.0));

        gl_FragColor = vec4(col, tex.a * 0.92);
        #include <colorspace_fragment>
      }
    `,
  });

  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.position.set(1.22, 0.005, -1.25);
  rugMesh.renderOrder = -20;
  root.add(rugMesh);

  return {
    root,

    setRugPosition(x: number, z: number, scale: number): void {
      rugMesh.position.set(x, 0.005, z);
      rugMesh.scale.setScalar(scale);
    },

    update(
      lampGlow: number,
      timeSec: number,
      lampScreenPos: THREE.Vector2,
      lampFloorPos: THREE.Vector2,
    ): void {
      if (backdropMat.uniforms.uLampGlow) {
        backdropMat.uniforms.uLampGlow.value = lampGlow;
      }
      if (backdropMat.uniforms.uTime) {
        backdropMat.uniforms.uTime.value = timeSec;
      }
      if (backdropMat.uniforms.uLampScreenPos) {
        (backdropMat.uniforms.uLampScreenPos.value as THREE.Vector2).copy(
          lampScreenPos,
        );
      }

      if (floorMat.uniforms.uLampGlow) {
        floorMat.uniforms.uLampGlow.value = lampGlow;
      }
      if (floorMat.uniforms.uTime) {
        floorMat.uniforms.uTime.value = timeSec;
      }
      if (floorMat.uniforms.uLampFloorPos) {
        (floorMat.uniforms.uLampFloorPos.value as THREE.Vector2).copy(
          lampFloorPos,
        );
      }

      if (rugMat.uniforms.uLampGlow) {
        rugMat.uniforms.uLampGlow.value = lampGlow;
      }
    },

    applyTheme(nextPalette: GhibliPaperPalette): void {
      (backdropMat.uniforms.uDarkOuter?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDarkOuter,
      );
      (backdropMat.uniforms.uDarkInner?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDarkInner,
      );
      (backdropMat.uniforms.uDuskAccent?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDuskAccent,
      );
      (backdropMat.uniforms.uWarmOuter?.value as THREE.Color | undefined)?.set(
        nextPalette.roomWarmOuter,
      );
      (backdropMat.uniforms.uWarmInner?.value as THREE.Color | undefined)?.set(
        nextPalette.roomWarmInner,
      );
      (
        backdropMat.uniforms.uLampGlowCol?.value as THREE.Color | undefined
      )?.set(nextPalette.lampGlowColor);

      (floorMat.uniforms.uWarmColor?.value as THREE.Color | undefined)?.set(
        nextPalette.lampGlowColor,
      );
      (floorMat.uniforms.uCoreColor?.value as THREE.Color | undefined)?.set(
        nextPalette.lampCoreColor,
      );
      (floorMat.uniforms.uDuskFloor?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDuskAccent,
      );

      (rugMat.uniforms.uDimTint?.value as THREE.Color | undefined)?.set(
        nextPalette.dimSpriteTint,
      );
      (rugMat.uniforms.uWarmTint?.value as THREE.Color | undefined)?.set(
        nextPalette.spriteTint,
      );
      (rugMat.uniforms.uLampColor?.value as THREE.Color | undefined)?.set(
        nextPalette.warmLampTint,
      );
    },

    dispose(): void {
      backdropGeo.dispose();
      backdropMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      rugTex.dispose();
      rugGeo.dispose();
      rugMat.dispose();
    },
  };
}

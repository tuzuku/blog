import * as THREE from "three";
import type { GhibliPaperPalette } from "./types";

export interface RoomAtmosphere {
  readonly root: THREE.Group;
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
 * Full-viewport dusk-to-warm-lamplight room atmosphere & receding 3D floor plane:
 * - Dusk standby (lamp OFF): dim, serene twilight indigo-slate indoor mood ("昏暗、静谧的黄昏室内色调").
 * - Lit room (lamp ON): warm pale-yellow tungsten glow ("温暖的浅黄色灯光") with soft floor pool & shadows.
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
      uLampScreenPos: { value: new THREE.Vector2(0.75, 0.56) },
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
        float flicker = 1.0 + sin(uTime * 3.4) * 0.01 + sin(uTime * 7.1) * 0.006;
        float glow = clamp(uLampGlow * flicker, 0.0, 1.04);

        // Serene quiet dusk indoor gradient ("昏暗、静谧的黄昏室内色调")
        vec2 centerVec = (vUv - vec2(0.5, 0.46)) * vec2(1.12, 1.0);
        float dimVignette = smoothstep(0.08, 0.94, length(centerVec));
        vec3 duskRoom = mix(uDarkInner, uDarkOuter, dimVignette);
        // Soft twilight window hush across upper wall so dusk feels atmospheric and poetic
        float duskSkyWash = smoothstep(0.32, 0.96, vUv.y) * (1.0 - smoothstep(0.1, 0.95, abs(vUv.x - 0.36)));
        duskRoom = mix(duskRoom, uDuskAccent, duskSkyWash * 0.34);

        // Warm pale-yellow illuminated room ("温暖的浅黄色灯光")
        vec2 lampDelta = (vUv - uLampScreenPos) * vec2(1.18, 0.96);
        float lampDist = length(lampDelta);
        float broadWarmth = exp(-lampDist * 1.28);
        float softHalo = exp(-lampDist * 3.1);

        vec3 warmRoom = mix(
          uWarmOuter,
          uWarmInner,
          clamp(broadWarmth * 0.9 + (1.0 - dimVignette) * 0.32, 0.0, 1.0)
        );
        warmRoom += uLampGlowCol * softHalo * 0.34;
        // Subtle gentle healing warmth spreading over upper-left About Me reading zone
        float readingWarmth = exp(-length((vUv - vec2(0.34, 0.68)) * vec2(1.2, 1.5)) * 1.6);
        warmRoom += uLampGlowCol * readingWarmth * 0.1;

        vec3 col = mix(duskRoom, warmRoom, smoothstep(0.0, 1.0, glow));

        // Ultra-fine storybook paper texture grain
        float grain = fract(sin(dot(vUv * 412.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (grain - 0.5) * 0.004;

        gl_FragColor = vec4(col, 0.95);
        #include <colorspace_fragment>
      }
    `,
  });

  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropMesh.frustumCulled = false;
  backdropMesh.renderOrder = -100;
  root.add(backdropMesh);

  // Receding 3D warm wooden floor plane grounding perspective & soft lamp floor pool
  const floorGeo = new THREE.PlaneGeometry(18, 20);
  floorGeo.rotateX(-Math.PI / 2);

  const floorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uLampGlow: { value: 0 },
      uTime: { value: 0 },
      uLampFloorPos: { value: new THREE.Vector2(1.88, -0.58) },
      uWarmColor: { value: new THREE.Color(palette.lampGlowColor) },
      uCoreColor: { value: new THREE.Color(palette.lampCoreColor) },
      uDarkFloor: { value: new THREE.Color(palette.roomDarkInner) },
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
      uniform vec3 uDarkFloor;
      varying vec3 vWorldPos;

      void main() {
        float x = vWorldPos.x;
        float z = vWorldPos.z;

        vec2 dLamp = vec2((x - uLampFloorPos.x) * 0.72, (z - uLampFloorPos.y) * 0.68);
        float lampPool = exp(-dot(dLamp, dLamp) * 0.22);

        // Soft warm pale-yellow spill extending across the blue cat's approach path & corner cat bed
        float runwayBand = exp(-pow(x * 0.34, 2.0)) * smoothstep(-10.5, 1.0, z) * smoothstep(5.5, 2.2, z);

        // Subtle perspective wood floor planks converging smoothly into depth
        float plankLine = smoothstep(0.92, 0.99, abs(sin(x * 3.6)));
        float crossSeam = smoothstep(0.95, 0.995, abs(sin(z * 1.4 + floor(x * 1.15) * 1.7)));
        float woodGrain = plankLine * 0.13 + crossSeam * 0.07;

        float depthFade = smoothstep(-12.0, -2.0, z) * smoothstep(5.8, 3.0, z);
        float sideFade = smoothstep(8.2, 2.2, abs(x));
        float baseMask = depthFade * sideFade;

        float dimAlpha = baseMask * (0.16 + runwayBand * 0.09) * (1.0 - woodGrain * 0.5);
        vec3 dimCol = uDarkFloor * 1.08;

        float shimmer = 1.0 + sin(uTime * 3.4) * 0.012;
        float warmIntensity = (lampPool * 0.78 + runwayBand * 0.44) * uLampGlow * shimmer;
        vec3 warmCol = mix(uWarmColor, uCoreColor, clamp(lampPool * 0.62, 0.0, 1.0));
        warmCol *= (1.0 - woodGrain * 0.38);

        vec3 finalCol = mix(dimCol, warmCol, clamp(uLampGlow * 0.94, 0.0, 1.0));
        float finalAlpha = clamp(dimAlpha * (1.0 - uLampGlow * 0.45) + warmIntensity * baseMask * 0.56, 0.0, 0.7);

        if (finalAlpha < 0.004) discard;
        gl_FragColor = vec4(finalCol, finalAlpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, 0.002, -3.5);
  floorMesh.renderOrder = -50;
  root.add(floorMesh);

  return {
    root,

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
      (floorMat.uniforms.uDarkFloor?.value as THREE.Color | undefined)?.set(
        nextPalette.roomDarkInner,
      );
    },

    dispose(): void {
      backdropGeo.dispose();
      backdropMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
    },
  };
}

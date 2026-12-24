import * as THREE from "three";
import type { ThemeMode } from "../../scripts/theme";
import { type CatRig, createCatRig } from "./cat-rig";
import { CatChoreographyEngine } from "./choreography";
import { createComicFxSystem } from "./fx";
import { getStagePalette } from "./palettes";
import { createPaperMatTexture, createToonGradientMap } from "./textures";
import type { CatId, SceneStatus } from "./types";

export interface CatStageOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  reducedMotion: boolean;
  onStatusChange?: (status: SceneStatus) => void;
}

export interface CatStageHandle {
  setTheme(theme: ThemeMode): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  tossRandomBall(): void;
  triggerDuel(): void;
  dispose(): void;
}

export function mountCatChaseStage(
  options: CatStageOptions,
): CatStageHandle | null {
  const { container, initialTheme, reducedMotion, onStatusChange } = options;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "default",
    });
  } catch {
    return null;
  }

  let palette = getStagePalette(initialTheme);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const initialWidth = Math.max(container.clientWidth, 320);
  const initialHeight = Math.max(container.clientHeight, 260);
  const camera = new THREE.PerspectiveCamera(
    33,
    initialWidth / initialHeight,
    0.1,
    40,
  );

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initialWidth, initialHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const canvas = renderer.domElement;
  canvas.className = "block h-full w-full touch-pan-y select-none";
  canvas.setAttribute("aria-hidden", "true");
  container.replaceChildren(canvas);

  // Soft editorial studio lighting tuned for 3-step toon materials
  const ambientLight = new THREE.AmbientLight(
    palette.ambientColor,
    palette.ambientIntensity,
  );
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(
    palette.keyLightColor,
    palette.keyLightIntensity,
  );
  keyLight.position.set(4.5, 7.2, 5.4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(
    palette.rimLightColor,
    palette.rimLightIntensity,
  );
  rimLight.position.set(-5.2, 4.0, -4.5);
  scene.add(rimLight);

  // Shared 3-step cel gradient texture
  const gradientMap = createToonGradientMap();

  // Hand-sketched circular warm paper floor mat
  let matTex = createPaperMatTexture(palette);
  const matGeo = new THREE.CircleGeometry(3.05, 64);
  const matMaterial = new THREE.MeshBasicMaterial({ map: matTex });
  const matMesh = new THREE.Mesh(matGeo, matMaterial);
  matMesh.rotation.x = -Math.PI / 2;
  matMesh.position.y = 0;
  scene.add(matMesh);

  // Build both British Shorthair cats & comic FX
  const blueCat: CatRig = createCatRig("blue", palette, gradientMap);
  const bicolorCat: CatRig = createCatRig("bicolor", palette, gradientMap);
  scene.add(blueCat.root);
  scene.add(bicolorCat.root);

  const fx = createComicFxSystem(palette, gradientMap);
  scene.add(fx.root);

  // Choreography engine
  const engine = new CatChoreographyEngine();
  let lastStatusLabel = "";
  const emitStatus = (status: SceneStatus): void => {
    if (status.label !== lastStatusLabel) {
      lastStatusLabel = status.label;
      onStatusChange?.(status);
    }
  };

  // Camera orbit state (balanced 3/4 editorial framing showing full circular paper mat)
  let azimuth = 0.32;
  let targetAzimuth = 0.32;
  let elevation = 0.56;
  let targetElevation = 0.56;
  const cameraRadius = 8.1;
  const lookTarget = new THREE.Vector3(0, 0.28, 0.04);

  const updateCamera = (dt: number): void => {
    const damp = 1 - Math.exp(-9 * dt);
    azimuth += (targetAzimuth - azimuth) * damp;
    elevation += (targetElevation - elevation) * damp;
    const horiz = Math.cos(elevation) * cameraRadius;
    camera.position.set(
      Math.sin(azimuth) * horiz,
      Math.sin(elevation) * cameraRadius + 0.22,
      Math.cos(azimuth) * horiz,
    );
    camera.lookAt(lookTarget);
  };

  // Initial pose render so even paused / reduced-motion shows a lively frame
  const initialStep = engine.step(0.016);
  blueCat.applyPose(initialStep.poses.blue);
  bicolorCat.applyPose(initialStep.poses.bicolor);
  updateCamera(1);
  fx.update(0.016, initialStep.ball, camera);
  emitStatus(initialStep.status);
  renderer.render(scene, camera);

  // Interaction: drag to orbit gently, click floor to toss yarn ball, click cat to boop!
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  let dragging = false;
  let pointerMoved = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let activePointerId: number | null = null;
  let tossCounter = 0;

  let disposed = false;
  let paused = reducedMotion;
  let isVisible = true;
  let rafId: number | null = null;
  let lastFrameMs = 0;

  const renderSingleFrame = (): void => {
    if (disposed) return;
    updateCamera(0.05);
    const snap = engine.getSnapshot();
    blueCat.applyPose(snap.poses.blue);
    bicolorCat.applyPose(snap.poses.bicolor);
    fx.update(0, snap.ball, camera);
    renderer.render(scene, camera);
  };

  const handleClickInteraction = (clientX: number, clientY: number): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const catHits = raycaster.intersectObjects(
      [blueCat.hitTarget, bicolorCat.hitTarget],
      false,
    );
    const hitCatId = catHits[0]?.object.userData?.catId as CatId | undefined;
    if (hitCatId === "blue" || hitCatId === "bicolor") {
      engine.pokeCat(hitCatId);
      emitStatus(engine.getStatus());
      if (paused) {
        const out = engine.step(0.032);
        blueCat.applyPose(out.poses.blue);
        bicolorCat.applyPose(out.poses.bicolor);
        fx.spawnEvents(out.events);
        fx.update(0.032, out.ball, camera);
        renderer.render(scene, camera);
      }
      return;
    }

    if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
      if (Math.hypot(hitPoint.x, hitPoint.z) <= 3.1) {
        engine.tossBallTo(hitPoint.x, hitPoint.z);
        emitStatus(engine.getStatus());
        if (paused) {
          const out = engine.step(0.032);
          blueCat.applyPose(out.poses.blue);
          bicolorCat.applyPose(out.poses.bicolor);
          fx.spawnEvents(out.events);
          fx.update(0.032, out.ball, camera);
          renderer.render(scene, camera);
        }
      }
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    dragging = true;
    pointerMoved = 0;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    activePointerId = event.pointerId;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging || event.pointerId !== activePointerId) return;
    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    pointerMoved += Math.hypot(dx, dy);

    targetAzimuth -= dx * 0.0075;
    targetElevation = Math.max(
      0.28,
      Math.min(0.95, targetElevation + dy * 0.005),
    );
    if (paused) {
      renderSingleFrame();
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!dragging || event.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }
    if (pointerMoved < 6) {
      handleClickInteraction(event.clientX, event.clientY);
    }
  };

  const onPointerCancel = (): void => {
    dragging = false;
    activePointerId = null;
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);

  // Resize tracking
  const handleResize = (): void => {
    if (disposed) return;
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 220);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    if (paused) {
      renderSingleFrame();
    }
  };

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  // Animation loop with visibility & viewport gating
  const shouldRunLoop = (): boolean =>
    !disposed && !paused && isVisible && !document.hidden;

  const tick = (nowMs: number): void => {
    rafId = null;
    if (!shouldRunLoop()) return;

    const dt =
      lastFrameMs === 0 ? 0.016 : Math.min((nowMs - lastFrameMs) / 1000, 0.05);
    lastFrameMs = nowMs;

    // Gentle idle turntable breathing when user isn't dragging
    if (!dragging) {
      targetAzimuth += dt * 0.065;
    }

    const out = engine.step(dt);
    blueCat.applyPose(out.poses.blue);
    bicolorCat.applyPose(out.poses.bicolor);
    fx.spawnEvents(out.events);
    updateCamera(dt);
    fx.update(dt, out.ball, camera);
    emitStatus(out.status);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const ensureLoopState = (): void => {
    if (shouldRunLoop()) {
      if (rafId === null) {
        lastFrameMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    } else if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries.some((entry) => entry.isIntersecting);
      ensureLoopState();
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(container);

  const onVisibilityChange = (): void => {
    ensureLoopState();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  ensureLoopState();

  return {
    setTheme(theme: ThemeMode): void {
      if (disposed) return;
      palette = getStagePalette(theme);
      scene.background = new THREE.Color(palette.background);
      ambientLight.color.set(palette.ambientColor);
      ambientLight.intensity = palette.ambientIntensity;
      keyLight.color.set(palette.keyLightColor);
      keyLight.intensity = palette.keyLightIntensity;
      rimLight.color.set(palette.rimLightColor);
      rimLight.intensity = palette.rimLightIntensity;

      const prevMatTex = matTex;
      matTex = createPaperMatTexture(palette);
      matMaterial.map = matTex;
      matMaterial.needsUpdate = true;
      prevMatTex.dispose();

      blueCat.applyTheme(palette);
      bicolorCat.applyTheme(palette);
      fx.applyTheme(palette);

      if (paused) {
        renderSingleFrame();
      }
    },

    setPaused(nextPaused: boolean): void {
      if (disposed) return;
      paused = nextPaused;
      ensureLoopState();
    },

    isPaused(): boolean {
      return paused;
    },

    tossRandomBall(): void {
      if (disposed) return;
      tossCounter += 1;
      const angle = tossCounter * 2.15 + 0.6;
      const radius = 0.85 + (tossCounter % 3) * 0.42;
      engine.tossBallTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      emitStatus(engine.getStatus());
      if (paused) {
        paused = false;
        ensureLoopState();
      }
    },

    triggerDuel(): void {
      if (disposed) return;
      engine.triggerDuel();
      emitStatus(engine.getStatus());
      if (paused) {
        paused = false;
        ensureLoopState();
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);

      blueCat.dispose();
      bicolorCat.dispose();
      fx.dispose();
      matGeo.dispose();
      matMaterial.dispose();
      matTex.dispose();
      gradientMap.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

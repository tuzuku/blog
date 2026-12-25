import * as THREE from "three";
import type { ThemeMode } from "../../scripts/theme";
import { createBlueCatActor } from "./blue-cat-actor";
import { createDeskLampActor } from "./lamp-actor";
import {
  beginCordPull,
  createInitialSceneState,
  endCordPull,
  getLampPhase,
  sampleBlueCatPose,
  sampleTabbyPose,
  setCordHovered,
  stepSceneState,
  triggerQuickCordPull,
  updateCordDrag,
} from "./lamp-state";
import { createLoungeActor, type LoungeActor } from "./lounge-actor";
import { computeLoungePlacement, resolveDropSpot } from "./lounge-state";
import { getGhibliPalette } from "./palettes";
import { createPurrFxSystem } from "./purr-fx";
import { createRoomAtmosphere } from "./room-atmosphere";
import { createTabbyActor } from "./tabby-actor";
import type { BlueCatPhase, LampPhase, TabbyPhase } from "./types";

export interface CatStageStateSnapshot {
  lampPhase: LampPhase;
  tabbyPhase: TabbyPhase;
  bluePhase: BlueCatPhase;
  /** Normalized 0..1 screen coordinates of the hanging pull-cord bead (x: left->right, y: bottom->top) */
  cordTipScreenX: number;
  cordTipScreenY: number;
}

export interface CatStageOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  reducedMotion: boolean;
  onStateChange?: (snapshot: CatStageStateSnapshot) => void;
}

export interface CatStageHandle {
  setTheme(theme: ThemeMode): void;
  pullLampCord(): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  dispose(): void;
}

const ASSET_URLS = {
  sofa: "/images/ghibli-cats/cat-bed-orange.webp",
  tabbyWakeupStrip: "/images/ghibli-cats/tabby-wakeup-strip.webp",
  deskLamp: "/images/ghibli-cats/desk-lamp.webp",
  blueMotionStrip: "/images/ghibli-cats/blue-motion-strip.webp",
  blueLookUp: "/images/ghibli-cats/blue-lookup.webp",
} as const;

function loadTexture(
  loader: THREE.TextureLoader,
  url: string,
  onReady: () => void,
): THREE.Texture {
  const tex = loader.load(url, () => {
    onReady();
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

export function mountCatChaseStage(
  options: CatStageOptions,
): CatStageHandle | null {
  const { container, initialTheme, reducedMotion, onStateChange } = options;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "default",
    });
  } catch {
    return null;
  }

  let palette = getGhibliPalette(initialTheme);
  const scene = new THREE.Scene();

  const initialWidth = Math.max(container.clientWidth, 320);
  const initialHeight = Math.max(container.clientHeight, 320);
  const camera = new THREE.PerspectiveCamera(
    36,
    initialWidth / initialHeight,
    0.1,
    45,
  );

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initialWidth, initialHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const canvas = renderer.domElement;
  canvas.className = "block h-full w-full touch-none select-none";
  canvas.setAttribute("aria-hidden", "true");
  container.replaceChildren(canvas);

  let disposed = false;
  let paused = reducedMotion;
  let isVisible = true;
  let rafId: number | null = null;
  let lastFrameMs = 0;
  let elapsedSec = 0;

  let pendingStaticRender = false;
  const requestStaticRender = (): void => {
    if (disposed || !paused || pendingStaticRender) return;
    pendingStaticRender = true;
    window.requestAnimationFrame(() => {
      pendingStaticRender = false;
      if (!disposed) renderSingleFrame();
    });
  };

  const loader = new THREE.TextureLoader();
  const sofaTex = loadTexture(loader, ASSET_URLS.sofa, requestStaticRender);
  const tabbyStripTex = loadTexture(
    loader,
    ASSET_URLS.tabbyWakeupStrip,
    requestStaticRender,
  );
  const lampTex = loadTexture(loader, ASSET_URLS.deskLamp, requestStaticRender);
  const blueMotionTex = loadTexture(
    loader,
    ASSET_URLS.blueMotionStrip,
    requestStaticRender,
  );
  const blueLookUpTex = loadTexture(
    loader,
    ASSET_URLS.blueLookUp,
    requestStaticRender,
  );

  let placement = computeLoungePlacement(camera.aspect);
  const sceneState = createInitialSceneState();

  // 0. Dusk-to-warm-pale-yellow atmospheric room backdrop & perspective floor
  const roomAtmosphere = createRoomAtmosphere(palette);
  scene.add(roomAtmosphere.root);

  // 1. Original orange striped plush cat bed in the bottom-left corner
  const sofaActor: LoungeActor = createLoungeActor({
    id: "sofa",
    texture: sofaTex,
    palette,
    width: 2.15,
    height: 1.89,
    position: { x: placement.sofa.x, y: 0, z: placement.sofa.z },
    breathCenter: [0.5, 0.5],
    breathAmp: 0,
    breathSpeed: 1,
    breathPhaseOffset: 0,
    darkLift: 0.03,
    shadowScaleX: 0.96,
    shadowScaleZ: 0.85,
  });
  scene.add(sofaActor.root);

  // 2. Original silver tabby ("美短") sleeping in the cat bed -> ear twitch -> open eyes -> stretch -> sit!
  const tabbyActor = createTabbyActor({
    wakeupStripTexture: tabbyStripTex,
    palette,
    position: {
      x: placement.sofaSeat.x,
      y: placement.sofaSeat.y,
      z: placement.sofaSeat.z,
    },
  });
  scene.add(tabbyActor.root);

  // 3. Vintage Studio Ghibli table lamp ("复古台灯") with interactive pull-cord & hover highlight
  const lampActor = createDeskLampActor({
    texture: lampTex,
    palette,
    position: {
      x: placement.lamp.x,
      y: placement.lamp.y,
      z: placement.lamp.z,
    },
    scale: placement.lamp.scale,
  });
  scene.add(lampActor.root);

  // 4. Original British Shorthair blue cat ("蓝猫") crouching in midground -> tail up -> runs to foreground -> looks up curiously!
  const blueCatActor = createBlueCatActor({
    motionStripTexture: blueMotionTex,
    lookUpTexture: blueLookUpTex,
    palette,
  });
  scene.add(blueCatActor.root);

  // 5. Floating purr hearts & notes for head-scratching ("挠头")
  const purrFx = createPurrFxSystem(palette);
  scene.add(purrFx.root);

  let tabbyOnSofa = true;

  let azimuth = 0.01;
  let targetAzimuth = 0.01;
  let elevation = 0.21;
  let targetElevation = 0.21;
  let hoverX = 0;
  let hoverY = 0;
  const lookTarget = new THREE.Vector3(0.0, 0.78, -0.2);

  const lampScreenPos = new THREE.Vector2();
  const cordTipScreenPos = new THREE.Vector2();
  const lampFloorPos = new THREE.Vector2();

  let lastReportedLamp: LampPhase | null = null;
  let lastReportedTabby: TabbyPhase | null = null;
  let lastReportedBlue: BlueCatPhase | null = null;
  let lastReportedCordX = -1;
  let lastReportedCordY = -1;

  const notifyStateIfChanged = (force = false): void => {
    if (!onStateChange) return;
    const lp = getLampPhase(sceneState);
    const tp = sceneState.tabbyPhase;
    const bp = sceneState.bluePhase;
    lampActor.getCordTipScreenPos(camera, cordTipScreenPos);
    const cx = Math.round(cordTipScreenPos.x * 1000) / 1000;
    const cy = Math.round(cordTipScreenPos.y * 1000) / 1000;
    if (
      force ||
      lp !== lastReportedLamp ||
      tp !== lastReportedTabby ||
      bp !== lastReportedBlue ||
      Math.abs(cx - lastReportedCordX) > 0.01 ||
      Math.abs(cy - lastReportedCordY) > 0.01
    ) {
      lastReportedLamp = lp;
      lastReportedTabby = tp;
      lastReportedBlue = bp;
      lastReportedCordX = cx;
      lastReportedCordY = cy;
      onStateChange({
        lampPhase: lp,
        tabbyPhase: tp,
        bluePhase: bp,
        cordTipScreenX: cx,
        cordTipScreenY: cy,
      });
    }
  };

  const updateCamera = (dt: number): void => {
    const damp = 1 - Math.exp(-5.5 * dt);
    azimuth += (targetAzimuth + hoverX * 0.045 - azimuth) * damp;

    // Gentle empathetic camera crouch as the blue cat bounds right up to gaze at the user
    const arrivalDip =
      !reducedMotion && sceneState.blueProgress > 0.45
        ? ((sceneState.blueProgress - 0.45) / 0.55) * 0.026
        : 0;
    const landingNod =
      !reducedMotion && sceneState.blueArrivalBounce > 0
        ? Math.sin((1 - sceneState.blueArrivalBounce) * Math.PI) * 0.014
        : 0;

    elevation +=
      (targetElevation - arrivalDip - landingNod + hoverY * 0.022 - elevation) *
      damp;

    const radius = placement.cameraRadius;
    const horiz = Math.cos(elevation) * radius;
    camera.position.set(
      Math.sin(azimuth) * horiz,
      Math.sin(elevation) * radius + 0.42,
      Math.cos(azimuth) * horiz,
    );
    camera.lookAt(lookTarget);
  };

  const syncSceneActors = (dt: number): void => {
    stepSceneState(sceneState, dt, reducedMotion);

    if (sceneState.blueJustArrived && !reducedMotion) {
      blueCatActor.spawnArrivalPuff();
    }

    updateCamera(dt);

    const glow = sceneState.lampGlow;
    sofaActor.setLampGlow(glow);

    lampActor.update(
      elapsedSec,
      dt,
      glow,
      sceneState.cordPull,
      sceneState.cordSway,
      sceneState.cordHoverGlow,
      camera,
    );
    lampActor.getLampScreenPos(camera, lampScreenPos);
    lampActor.getFloorPos(lampFloorPos);
    roomAtmosphere.update(glow, elapsedSec, lampScreenPos, lampFloorPos);

    const tabbyPose = sampleTabbyPose(sceneState);
    tabbyActor.update(tabbyPose, glow, elapsedSec, dt, camera);

    const bluePose = sampleBlueCatPose(sceneState, placement.bluePath);
    blueCatActor.update(bluePose, glow, elapsedSec, dt, camera);

    sofaActor.update(elapsedSec, dt, camera);
    purrFx.update(dt, camera);

    notifyStateIfChanged(false);
  };

  const renderSingleFrame = (): void => {
    if (disposed) return;
    syncSceneActors(0);
    renderer.render(scene, camera);
  };

  // Initial dusk frame (lamp OFF, tabby sleeping in corner cat bed, blue cat crouching in midground)
  updateCamera(1);
  syncSceneActors(0.016);
  notifyStateIfChanged(true);
  renderer.render(scene, camera);

  // --- Pointer Interaction: Pull-Cord Hover/Drag/Click, Head-Scratch ("挠头"), & Tabby Drag ---
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const scratchPosVec = new THREE.Vector3();

  let activePointerId: number | null = null;
  let pullingCord = false;
  let pressedLampShade = false;
  let pressedCatId: "tabby" | "blue" | null = null;
  let pressedZone: "head" | "body" | null = null;
  let pressedSofa = false;
  let draggingTabby = false;
  let draggingCamera = false;
  let pointerMoved = 0;
  let startPointerX = 0;
  let startPointerY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragOffsetX = 0;
  let dragOffsetZ = 0;
  let hoverRubDistance = 0;
  let lastHoverX = 0;
  let lastHoverY = 0;
  let purrEmitCooldown = 0;

  const setNdcFromEvent = (event: PointerEvent): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    hoverX = pointerNdc.x;
    hoverY = pointerNdc.y;
    raycaster.setFromCamera(pointerNdc, camera);
    return true;
  };

  const emitHeadScratch = (
    catId: "tabby" | "blue",
    forceBurst = false,
  ): void => {
    if (catId === "blue") {
      blueCatActor.triggerHeadScratch(1.0);
      if (forceBurst || purrEmitCooldown <= 0) {
        purrEmitCooldown = 0.28;
        blueCatActor.getHeadWorldPosition(scratchPosVec);
        purrFx.spawnPurr(scratchPosVec.x, scratchPosVec.y, scratchPosVec.z);
      }
    } else {
      tabbyActor.triggerHeadScratch(1.0);
      if (forceBurst || purrEmitCooldown <= 0) {
        purrEmitCooldown = 0.28;
        tabbyActor.getHeadWorldPosition(scratchPosVec);
        purrFx.spawnPurr(scratchPosVec.x, scratchPosVec.y, scratchPosVec.z);
      }
    }
    if (paused) {
      renderSingleFrame();
    }
  };

  const headTargets = [blueCatActor.headHitTarget, tabbyActor.headHitTarget];
  const allTargets = [
    lampActor.cordHitTarget,
    lampActor.lampHitTarget,
    ...headTargets,
    blueCatActor.bodyHitTarget,
    tabbyActor.bodyHitTarget,
    sofaActor.bodyHitTarget,
  ];

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !setNdcFromEvent(event)) return;

    activePointerId = event.pointerId;
    pointerMoved = 0;
    startPointerX = event.clientX;
    startPointerY = event.clientY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    pullingCord = false;
    pressedLampShade = false;
    pressedCatId = null;
    pressedZone = null;
    pressedSofa = false;
    draggingTabby = false;
    draggingCamera = false;

    const hits = raycaster.intersectObjects(allTargets, false);
    const visibleHit = hits.find((h) => h.object.visible);
    const first = visibleHit?.object;
    const actorId = first?.userData?.actorId as
      | "lamp"
      | "tabby"
      | "blue"
      | "sofa"
      | undefined;
    const zone = first?.userData?.zone as
      | "cord"
      | "shade"
      | "head"
      | "body"
      | undefined;

    if (actorId === "lamp" && zone === "cord") {
      pullingCord = true;
      beginCordPull(sceneState);
      canvas.style.cursor = "grabbing";
    } else if (actorId === "lamp" && zone === "shade") {
      pressedLampShade = true;
      canvas.style.cursor = "pointer";
    } else if (actorId === "blue") {
      pressedCatId = "blue";
      pressedZone = zone === "head" ? "head" : "body";
    } else if (actorId === "tabby") {
      pressedCatId = "tabby";
      pressedZone = zone === "head" ? "head" : "body";
      const curPos = tabbyActor.getPosition();
      if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
        dragOffsetX = curPos.x - hitPoint.x;
        dragOffsetZ = curPos.z - hitPoint.z;
      } else {
        dragOffsetX = 0;
        dragOffsetZ = 0;
      }
    } else if (actorId === "sofa") {
      pressedSofa = true;
    } else {
      draggingCamera = true;
    }

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!setNdcFromEvent(event)) return;

    if (activePointerId === null) {
      const rubDelta = Math.hypot(
        event.clientX - lastHoverX,
        event.clientY - lastHoverY,
      );
      lastHoverX = event.clientX;
      lastHoverY = event.clientY;

      const lampHits = raycaster.intersectObjects(
        [lampActor.cordHitTarget, lampActor.lampHitTarget],
        false,
      );
      const hitCord = lampHits[0]?.object.userData?.zone === "cord";
      setCordHovered(sceneState, hitCord);
      if (lampHits.length > 0) {
        canvas.style.cursor = hitCord ? "grab" : "pointer";
        return;
      }

      const headHits = raycaster
        .intersectObjects(headTargets, false)
        .filter((h) => h.object.visible);
      const hitHeadActor = headHits[0]?.object.userData?.actorId as
        | "tabby"
        | "blue"
        | undefined;
      if (
        hitHeadActor &&
        (hitHeadActor === "blue" || sceneState.tabbyPhase === "awake")
      ) {
        canvas.style.cursor = "pointer";
        hoverRubDistance += Math.min(rubDelta, 40);
        if (hoverRubDistance > 8) {
          hoverRubDistance = 0;
          emitHeadScratch(hitHeadActor);
        }
        return;
      }

      const bodyHits = raycaster
        .intersectObjects(
          [blueCatActor.bodyHitTarget, tabbyActor.bodyHitTarget],
          false,
        )
        .filter((h) => h.object.visible);
      if (bodyHits.length > 0) {
        const bodyId = bodyHits[0]?.object.userData?.actorId;
        canvas.style.cursor =
          bodyId === "tabby" && sceneState.tabbyPhase === "awake"
            ? "grab"
            : "pointer";
        return;
      }

      canvas.style.cursor = "default";
      return;
    }

    if (event.pointerId !== activePointerId) return;

    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    pointerMoved += Math.hypot(dx, dy);

    if (pullingCord) {
      const totalDy = event.clientY - startPointerY;
      const totalDx = event.clientX - startPointerX;
      const pullNorm = Math.max(0, totalDy / 72);
      const lateralSway = THREE.MathUtils.clamp(totalDx / 180, -0.32, 0.32);
      updateCordDrag(sceneState, pullNorm, lateralSway, reducedMotion);
      if (paused) {
        renderSingleFrame();
      }
      return;
    }

    if (pressedCatId === "tabby" && sceneState.tabbyPhase === "awake") {
      if (!draggingTabby && pointerMoved >= 7) {
        draggingTabby = true;
        tabbyActor.setDragging(true);
        canvas.style.cursor = "grabbing";
        tabbyOnSofa = false;
      }
      if (draggingTabby && raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
        const nextX = THREE.MathUtils.clamp(
          hitPoint.x + dragOffsetX,
          -2.65,
          2.65,
        );
        const nextZ = THREE.MathUtils.clamp(
          hitPoint.z + dragOffsetZ,
          -1.25,
          1.55,
        );
        tabbyActor.setTargetPosition(nextX, 0, nextZ);
        if (paused) {
          renderSingleFrame();
        }
      }
    } else if (draggingCamera) {
      targetAzimuth = THREE.MathUtils.clamp(
        targetAzimuth - dx * 0.0024,
        -0.32,
        0.32,
      );
      targetElevation = THREE.MathUtils.clamp(
        targetElevation + dy * 0.0018,
        0.14,
        0.4,
      );
      if (paused) {
        renderSingleFrame();
      }
    }
  };

  const finishPointer = (event: PointerEvent): void => {
    if (event.pointerId !== activePointerId) return;

    if (pullingCord) {
      const wasQuickClick = pointerMoved < 10 && !sceneState.toggledDuringDrag;
      endCordPull(sceneState);
      if (wasQuickClick) {
        triggerQuickCordPull(sceneState, reducedMotion);
      }
    } else if (pressedLampShade && pointerMoved < 10) {
      triggerQuickCordPull(sceneState, reducedMotion);
    } else if (pressedCatId === "blue" && pointerMoved < 10) {
      emitHeadScratch("blue", true);
      if (pressedZone === "body") {
        blueCatActor.nudge();
      }
    } else if (pressedCatId === "tabby") {
      if (draggingTabby) {
        tabbyActor.setDragging(false);
        const cur = tabbyActor.getPosition();
        const settled = resolveDropSpot(
          "tabby",
          cur.x,
          cur.z,
          placement.sofaSeat,
          camera.aspect,
        );
        tabbyActor.setTargetPosition(settled.x, settled.y, settled.z);
        tabbyOnSofa = settled.onSofa;
        if (settled.onSofa) {
          sofaActor.nudge();
        }
      } else if (pointerMoved < 10) {
        emitHeadScratch("tabby", true);
        if (pressedZone === "body") {
          tabbyActor.nudge();
        }
      }
    } else if (pressedSofa && pointerMoved < 7) {
      sofaActor.nudge();
      if (tabbyOnSofa) {
        tabbyActor.nudge();
      }
    }

    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }

    activePointerId = null;
    pullingCord = false;
    pressedLampShade = false;
    pressedCatId = null;
    pressedZone = null;
    pressedSofa = false;
    draggingTabby = false;
    draggingCamera = false;
    canvas.style.cursor = "default";
    if (paused) {
      renderSingleFrame();
    }
  };

  const onPointerLeave = (): void => {
    hoverX = 0;
    hoverY = 0;
    hoverRubDistance = 0;
    setCordHovered(sceneState, false);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);
  canvas.addEventListener("pointerleave", onPointerLeave);

  const handleResize = (): void => {
    if (disposed) return;
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    placement = computeLoungePlacement(camera.aspect);
    sofaActor.setTargetPosition(placement.sofa.x, 0, placement.sofa.z, true);
    lampActor.setPlacement(
      placement.lamp.x,
      placement.lamp.y,
      placement.lamp.z,
      placement.lamp.scale,
    );
    if (tabbyOnSofa) {
      tabbyActor.setTargetPosition(
        placement.sofaSeat.x,
        placement.sofaSeat.y,
        placement.sofaSeat.z,
        true,
      );
    }
    notifyStateIfChanged(true);
    if (paused) {
      renderSingleFrame();
    }
  };

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  const shouldRunLoop = (): boolean =>
    !disposed && !paused && isVisible && !document.hidden;

  const tick = (nowMs: number): void => {
    rafId = null;
    if (!shouldRunLoop()) return;

    const dt =
      lastFrameMs === 0 ? 0.016 : Math.min((nowMs - lastFrameMs) / 1000, 0.05);
    lastFrameMs = nowMs;
    elapsedSec += dt;
    if (purrEmitCooldown > 0) {
      purrEmitCooldown = Math.max(0, purrEmitCooldown - dt);
    }

    syncSceneActors(dt);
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
    { threshold: 0.02 },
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
      palette = getGhibliPalette(theme);
      roomAtmosphere.applyTheme(palette);
      lampActor.applyTheme(palette);
      tabbyActor.applyTheme(palette);
      blueCatActor.applyTheme(palette);
      sofaActor.applyTheme(palette);
      purrFx.applyTheme(palette);
      if (paused) {
        renderSingleFrame();
      }
    },

    pullLampCord(): void {
      if (disposed) return;
      triggerQuickCordPull(sceneState, reducedMotion);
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
      canvas.removeEventListener("pointerup", finishPointer);
      canvas.removeEventListener("pointercancel", finishPointer);
      canvas.removeEventListener("pointerleave", onPointerLeave);

      roomAtmosphere.dispose();
      lampActor.dispose();
      tabbyActor.dispose();
      blueCatActor.dispose();
      sofaActor.dispose();
      purrFx.dispose();
      sofaTex.dispose();
      tabbyStripTex.dispose();
      lampTex.dispose();
      blueMotionTex.dispose();
      blueLookUpTex.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

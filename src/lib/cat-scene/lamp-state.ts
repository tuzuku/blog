import type { BlueCatPhase, LampPhase, TabbyPhase } from "./types";

export const PULL_TRIGGER_THRESHOLD = 0.54;

//美短唤醒时间轴: 抖动耳朵 -> 缓缓睁眼 -> 舒展伸懒腰 -> 惬意坐起
export const TABBY_EAR_TWITCH_END = 0.46;
export const TABBY_WAKE_END = 1.12;
export const TABBY_STRETCH_END = 2.48;

// 蓝猫联动时间轴: 立刻兴奋竖起尾巴 -> 远处奔跑向前景 -> 停在下方好奇抬头
export const BLUE_TAIL_UP_DURATION = 0.36;
export const BLUE_RUN_DURATION = 1.92;
export const BLUE_RETREAT_DURATION = 0.82;

export interface SceneChoreographyState {
  lampOn: boolean;
  /** Smoothly interpolated warm pale-yellow lamplight intensity (0 = quiet dusk, 1 = warm lit). */
  lampGlow: number;
  /** Current normalized downward pull of the cord (0 = resting, 1 = fully pulled). */
  cordPull: number;
  cordPullVelocity: number;
  /** Horizontal pendulum sway of the pull-cord in radians. */
  cordSway: number;
  cordSwayVelocity: number;
  /** Hover highlight state on the pull-cord (0..1) for inviting micro-interaction feedback. */
  cordHovered: boolean;
  cordHoverGlow: number;
  isPullingCord: boolean;
  toggledDuringDrag: boolean;
  autoPullTimer: number;
  autoPullToggled: boolean;

  /** Tabby wake-up & stretch choreography */
  tabbyPhase: TabbyPhase;
  tabbyTimer: number;

  /** Blue cat midground-crouch -> tail-up -> foreground run -> curious look-up choreography */
  bluePhase: BlueCatPhase;
  blueTailTimer: number;
  blueProgress: number;
  blueStridePhase: number;
  blueArrivalBounce: number;
  blueJustArrived: boolean;

  justToggledLamp: boolean;
  timeSec: number;
}

export interface TabbyPoseSample {
  /** Base frame index (0: sleep, 1: wake, 2: stretch, 3: sit) */
  frameA: number;
  /** Target frame index for smooth crossfade */
  frameB: number;
  /** Crossfade factor 0..1 */
  blend: number;
  /** Localized ear-twitch impulse (-1..1) during wake trigger */
  earTwitch: number;
  /** Organic stretch elongation factor (0..1) during lazy cat stretch */
  stretchFactor: number;
  /** Slow deep breathing when sleeping vs gentle awake breathing */
  breathAmp: number;
  breathSpeed: number;
  scaleX: number;
  scaleY: number;
  tiltZ: number;
  /** True while peacefully sleeping so subtle sleepy ZZZ motes can drift up */
  isSleeping: boolean;
}

export interface BlueCatPoseSample {
  x: number;
  y: number;
  z: number;
  /** Frame index in blue-motion-strip.webp (0: crouch, 1: tailUp, 2: strideL, 3: boundAir, 4: strideR) */
  frameIndex: number;
  /** True once arrived at lower foreground to display curious blue-lookup.webp */
  useLookUpSprite: boolean;
  /** 0..1 depth illumination (dimmer in midground dusk, warm & clear in foreground lamplight) */
  depthLit: number;
  tiltZ: number;
  scaleX: number;
  scaleY: number;
  /** Gentle curious head-tilt / ear perk wave while looking up at the user */
  curiousTilt: number;
  /** Faint dusk eye glint while crouching in the dim midground */
  eyeGlint: number;
}

export function createInitialSceneState(): SceneChoreographyState {
  return {
    lampOn: false,
    lampGlow: 0,
    cordPull: 0,
    cordPullVelocity: 0,
    cordSway: 0,
    cordSwayVelocity: 0,
    cordHovered: false,
    cordHoverGlow: 0,
    isPullingCord: false,
    toggledDuringDrag: false,
    autoPullTimer: 0,
    autoPullToggled: false,
    tabbyPhase: "sleeping",
    tabbyTimer: 0,
    bluePhase: "crouching",
    blueTailTimer: 0,
    blueProgress: 0,
    blueStridePhase: 0,
    blueArrivalBounce: 0,
    blueJustArrived: false,
    justToggledLamp: false,
    timeSec: 0,
  };
}

export function getLampPhase(state: SceneChoreographyState): LampPhase {
  return state.lampOn ? "on" : "off";
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyLampSwitch(
  state: SceneChoreographyState,
  reducedMotion: boolean,
): void {
  state.lampOn = !state.lampOn;
  state.justToggledLamp = true;
  state.cordSwayVelocity += (state.lampOn ? 1 : -1) * 1.75;

  if (state.lampOn) {
    if (reducedMotion) {
      state.lampGlow = 1;
      state.tabbyPhase = "awake";
      state.tabbyTimer = TABBY_STRETCH_END + 0.1;
      state.bluePhase = "looking_up";
      state.blueProgress = 1;
      state.blueTailTimer = BLUE_TAIL_UP_DURATION;
      state.blueArrivalBounce = 0;
    } else {
      // Trigger synchronized dual-cat choreography!
      if (state.tabbyPhase === "sleeping") {
        state.tabbyPhase = "ear_twitch";
        state.tabbyTimer = 0;
      }
      if (state.bluePhase !== "looking_up") {
        state.bluePhase = "tail_up";
        state.blueTailTimer = 0;
        state.blueArrivalBounce = 0;
      }
    }
  } else if (reducedMotion) {
    state.lampGlow = 0;
    state.tabbyPhase = "sleeping";
    state.tabbyTimer = 0;
    state.bluePhase = "crouching";
    state.blueProgress = 0;
    state.blueTailTimer = 0;
    state.blueArrivalBounce = 0;
  } else {
    state.tabbyPhase = "sleeping";
    state.tabbyTimer = 0;
    if (state.blueProgress > 0.02) {
      state.bluePhase = "retreating";
    } else {
      state.bluePhase = "crouching";
      state.blueProgress = 0;
    }
    state.blueTailTimer = 0;
  }
}

export function setCordHovered(
  state: SceneChoreographyState,
  hovered: boolean,
): void {
  if (hovered && !state.cordHovered && !state.isPullingCord) {
    // Tactile micro-sway impulse when cursor brushes over the pull-cord!
    state.cordSwayVelocity += 0.45;
  }
  state.cordHovered = hovered;
}

export function beginCordPull(state: SceneChoreographyState): void {
  state.isPullingCord = true;
  state.toggledDuringDrag = false;
  state.autoPullTimer = 0;
  state.autoPullToggled = false;
  state.cordPullVelocity = 0;
}

export function updateCordDrag(
  state: SceneChoreographyState,
  pullAmount: number,
  lateralDrag: number,
  reducedMotion: boolean,
): void {
  if (!state.isPullingCord) return;
  state.cordPull = clamp(pullAmount, 0, 1);
  state.cordSway = clamp(lateralDrag, -0.35, 0.35);
  state.cordSwayVelocity = 0;

  if (!state.toggledDuringDrag && state.cordPull >= PULL_TRIGGER_THRESHOLD) {
    state.toggledDuringDrag = true;
    applyLampSwitch(state, reducedMotion);
  }
}

export function endCordPull(state: SceneChoreographyState): void {
  if (!state.isPullingCord) return;
  state.isPullingCord = false;
  state.cordPullVelocity = -3.8 * state.cordPull;
}

export function triggerQuickCordPull(
  state: SceneChoreographyState,
  reducedMotion: boolean,
): void {
  if (reducedMotion) {
    applyLampSwitch(state, true);
    state.cordPull = 0;
    return;
  }
  state.isPullingCord = false;
  state.autoPullTimer = 0.001;
  state.autoPullToggled = false;
}

/**
 * Advances pull-cord physics, warm pale-yellow lamp illumination, tabby wake-up/stretch,
 * and blue cat tail-up foreground sprint in one unified deterministic step.
 */
export function stepSceneState(
  state: SceneChoreographyState,
  dt: number,
  reducedMotion: boolean,
): void {
  const safeDt = clamp(dt, 0, 0.05);
  state.timeSec += safeDt;
  state.blueJustArrived = false;
  state.justToggledLamp = false;

  // 1. Pull-cord hover glow & physical spring rebound
  const hoverTarget = state.cordHovered || state.isPullingCord ? 1 : 0;
  state.cordHoverGlow +=
    (hoverTarget - state.cordHoverGlow) * (1 - Math.exp(-10 * safeDt));

  if (state.autoPullTimer > 0) {
    state.autoPullTimer += safeDt;
    const pullDownDur = 0.15;
    if (state.autoPullTimer < pullDownDur) {
      const p = state.autoPullTimer / pullDownDur;
      state.cordPull = (1 - (1 - p) * (1 - p)) * 0.88;
      if (!state.autoPullToggled && state.cordPull >= PULL_TRIGGER_THRESHOLD) {
        state.autoPullToggled = true;
        applyLampSwitch(state, reducedMotion);
      }
    } else {
      if (!state.autoPullToggled) {
        state.autoPullToggled = true;
        applyLampSwitch(state, reducedMotion);
      }
      state.autoPullTimer = 0;
      state.cordPullVelocity = -3.9;
    }
  } else if (!state.isPullingCord) {
    // Snappy elastic spring rebound with subtle overshoot
    const k = 165;
    const c = 14.5;
    const acc = -k * state.cordPull - c * state.cordPullVelocity;
    state.cordPullVelocity += acc * safeDt;
    state.cordPull += state.cordPullVelocity * safeDt;
    if (state.cordPull < -0.075) {
      state.cordPull = -0.075;
      state.cordPullVelocity *= -0.38;
    }
    if (
      Math.abs(state.cordPull) < 0.0015 &&
      Math.abs(state.cordPullVelocity) < 0.005
    ) {
      state.cordPull = 0;
      state.cordPullVelocity = 0;
    }
  }

  if (!state.isPullingCord) {
    const idleAmp = !state.lampOn ? (state.cordHovered ? 0.042 : 0.026) : 0.008;
    const idleTarget = Math.sin(state.timeSec * 1.8) * idleAmp;
    const swayAcc =
      -36 * (state.cordSway - idleTarget) - 4.4 * state.cordSwayVelocity;
    state.cordSwayVelocity += swayAcc * safeDt;
    state.cordSway += state.cordSwayVelocity * safeDt;
  }

  // 2. Smooth pale-yellow tungsten illumination bloom
  const targetGlow = state.lampOn ? 1 : 0;
  if (reducedMotion) {
    state.lampGlow = targetGlow;
  } else {
    const rate = state.lampOn ? 7.8 : 6.8;
    state.lampGlow +=
      (targetGlow - state.lampGlow) * (1 - Math.exp(-rate * safeDt));
    if (Math.abs(targetGlow - state.lampGlow) < 0.002) {
      state.lampGlow = targetGlow;
    }
  }

  // 3. Tabby wake-up sequence inside corner cat bed:
  //    sleeping -> ear_twitch -> waking (open eyes) -> stretching (伸懒腰) -> awake
  if (state.lampOn && state.tabbyPhase !== "awake") {
    state.tabbyTimer += safeDt;
    if (state.tabbyTimer < TABBY_EAR_TWITCH_END) {
      state.tabbyPhase = "ear_twitch";
    } else if (state.tabbyTimer < TABBY_WAKE_END) {
      state.tabbyPhase = "waking";
    } else if (state.tabbyTimer < TABBY_STRETCH_END) {
      state.tabbyPhase = "stretching";
    } else {
      state.tabbyPhase = "awake";
    }
  }

  // 4. Blue cat synchronized sequence:
  //    crouching (midground) -> tail_up (兴奋竖尾巴) -> running (跑向前景) -> looking_up (下方好奇抬头)
  if (state.bluePhase === "tail_up") {
    state.blueTailTimer += safeDt;
    if (state.blueTailTimer >= BLUE_TAIL_UP_DURATION) {
      state.bluePhase = "running";
      state.blueStridePhase = 0.05;
    }
  } else if (state.bluePhase === "running") {
    state.blueProgress = Math.min(
      1,
      state.blueProgress + safeDt / BLUE_RUN_DURATION,
    );
    const brakeFactor =
      state.blueProgress > 0.84
        ? 1 - ((state.blueProgress - 0.84) / 0.16) * 0.45
        : 1;
    state.blueStridePhase += safeDt * 2.55 * brakeFactor;

    if (state.blueProgress >= 1) {
      state.blueProgress = 1;
      state.bluePhase = "looking_up";
      state.blueArrivalBounce = 1;
      state.blueJustArrived = true;
    }
  } else if (state.bluePhase === "retreating") {
    state.blueProgress = Math.max(
      0,
      state.blueProgress - safeDt / BLUE_RETREAT_DURATION,
    );
    state.blueStridePhase += safeDt * 2.1;
    if (state.blueProgress <= 0) {
      state.blueProgress = 0;
      state.bluePhase = "crouching";
    }
  }

  if (state.blueArrivalBounce > 0) {
    state.blueArrivalBounce = Math.max(
      0,
      state.blueArrivalBounce - safeDt * 1.85,
    );
  }
}

/**
 * Evaluates the silver tabby's current wake/stretch sprite crossfade, ear-twitch, and stretch motion.
 */
export function sampleTabbyPose(
  state: SceneChoreographyState,
): TabbyPoseSample {
  const t = state.tabbyTimer;

  if (state.tabbyPhase === "sleeping") {
    return {
      frameA: 0,
      frameB: 0,
      blend: 0,
      earTwitch: 0,
      stretchFactor: 0,
      breathAmp: 0.024,
      breathSpeed: 1.05,
      scaleX: 1,
      scaleY: 1,
      tiltZ: 0,
      isSleeping: true,
    };
  }

  if (state.tabbyPhase === "ear_twitch") {
    // Crisp playful double ear-flick right as the lamp light hits!
    const p = clamp(t / TABBY_EAR_TWITCH_END, 0, 1);
    const flick1 = Math.sin(clamp(p / 0.42, 0, 1) * Math.PI);
    const flick2 = Math.sin(clamp((p - 0.46) / 0.42, 0, 1) * Math.PI) * 0.78;
    const earTwitch = flick1 - flick2;
    return {
      frameA: 0,
      frameB: 1,
      blend: p > 0.72 ? ((p - 0.72) / 0.28) * 0.25 : 0,
      earTwitch,
      stretchFactor: 0,
      breathAmp: 0.018,
      breathSpeed: 1.4,
      scaleX: 1 + Math.abs(earTwitch) * 0.014,
      scaleY: 1 + Math.abs(earTwitch) * 0.018,
      tiltZ: earTwitch * 0.022,
      isSleeping: false,
    };
  }

  if (state.tabbyPhase === "waking") {
    // Slowly lifts head & opens golden eyes (frame 0 -> 1 smoothly)
    const p = clamp(
      (t - TABBY_EAR_TWITCH_END) / (TABBY_WAKE_END - TABBY_EAR_TWITCH_END),
      0,
      1,
    );
    const smoothOpen = 1 - (1 - Math.min(1, p * 1.65)) ** 2;
    const prepStretch = p > 0.76 ? (p - 0.76) / 0.24 : 0;
    return {
      frameA: prepStretch > 0 ? 1 : 0,
      frameB: prepStretch > 0 ? 2 : 1,
      blend: prepStretch > 0 ? prepStretch * 0.35 : 0.25 + smoothOpen * 0.75,
      earTwitch: 0,
      stretchFactor: prepStretch * 0.2,
      breathAmp: 0.016,
      breathSpeed: 1.6,
      scaleX: 1 + prepStretch * 0.03,
      scaleY: 1 - prepStretch * 0.02,
      tiltZ: Math.sin(p * Math.PI) * 0.018,
      isSleeping: false,
    };
  }

  if (state.tabbyPhase === "stretching") {
    // Delicious full arched-back lazy cat stretch (frame 2) tapering gently into upright sit (frame 3)!
    const p = clamp(
      (t - TABBY_WAKE_END) / (TABBY_STRETCH_END - TABBY_WAKE_END),
      0,
      1,
    );
    // Smooth bell curve peaking in the middle of the stretch for luxurious elongation
    const stretchCurve = Math.sin(clamp(p / 0.82, 0, 1) * Math.PI);
    const settleBlend = p > 0.76 ? (p - 0.76) / 0.24 : 0;
    const enterBlend = p < 0.14 ? p / 0.14 : 1;

    return {
      frameA: settleBlend > 0 ? 2 : p < 0.14 ? 1 : 2,
      frameB: settleBlend > 0 ? 3 : 2,
      blend: settleBlend > 0 ? settleBlend : enterBlend,
      earTwitch: 0,
      stretchFactor: stretchCurve,
      breathAmp: 0.015,
      breathSpeed: 1.75,
      scaleX: 1 + stretchCurve * 0.085,
      scaleY: 1 - stretchCurve * 0.04 + Math.sin(p * Math.PI * 2) * 0.012,
      tiltZ: -stretchCurve * 0.038,
      isSleeping: false,
    };
  }

  // Settled awake sitting pose (original untouched tabby-sit.webp!)
  return {
    frameA: 3,
    frameB: 3,
    blend: 0,
    earTwitch: 0,
    stretchFactor: 0,
    breathAmp: 0.016,
    breathSpeed: 1.72,
    scaleX: 1,
    scaleY: 1,
    tiltZ: 0,
    isSleeping: false,
  };
}

/**
 * Evaluates the British Shorthair blue cat's 3D path, tail-up pop, front-running frame,
 * bounding arc, and foreground curious look-up idle.
 */
export function sampleBlueCatPose(
  state: SceneChoreographyState,
  path: { startX: number; startZ: number; endX: number; endZ: number },
): BlueCatPoseSample {
  const p = clamp(state.blueProgress, 0, 1);

  // Depth-calibrated Z curve: eager sprint forward, cushioned skid-stop right at the bottom foreground
  const easedZ =
    p < 0.82
      ? (p / 0.82) ** 0.94 * 0.92
      : 0.92 + (1 - Math.max(0, 1 - (p - 0.82) / 0.18) ** 2.15) * 0.08;

  const z = path.startZ + (path.endZ - path.startZ) * easedZ;

  // Natural gentle horizontal approach curve converging straight to center-bottom
  const weaveAmp =
    state.bluePhase === "running"
      ? Math.sin(p * Math.PI) * 0.14 * (1 - p * 0.45)
      : 0;
  const x =
    path.startX +
    (path.endX - path.startX) * easedZ +
    Math.sin(p * Math.PI * 2.6) * weaveAmp;

  // Map running stride to frames [1 (tailUp push), 2 (strideL), 3 (boundAir), 4 (strideR)]
  const cycleFrac = ((state.blueStridePhase % 1) + 1) % 1;
  const runCycleFrames = [1, 2, 3, 4] as const;
  const runFrame = runCycleFrames[Math.min(3, Math.floor(cycleFrac * 4))] ?? 1;

  let frameIndex = 0; // Frame 0: calm midground crouch
  let y = 0;
  let tiltZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let curiousTilt = 0;

  if (state.bluePhase === "tail_up") {
    // Excited vertical tail pop + eager springy anticipation hop!
    frameIndex = 1;
    const tp = clamp(state.blueTailTimer / BLUE_TAIL_UP_DURATION, 0, 1);
    const pop = Math.sin(tp * Math.PI);
    y = pop * 0.14;
    scaleX = 1 - pop * 0.055;
    scaleY = 1 + pop * 0.09;
    tiltZ = Math.sin(tp * Math.PI * 2) * 0.032;
  } else if (state.bluePhase === "running") {
    frameIndex = runFrame;
    const hopWave = Math.max(0, Math.sin((cycleFrac - 0.15) * Math.PI * 1.15));
    const endTaper = p > 0.86 ? (1 - p) / 0.14 : 1;
    y = hopWave * (0.16 + 0.1 * Math.sin(p * Math.PI)) * endTaper;
    tiltZ =
      Math.sin(cycleFrac * Math.PI * 2) *
      0.048 *
      (1 - Math.max(0, p - 0.84) * 6);
    scaleX = 1 - hopWave * 0.04;
    scaleY = 1 + hopWave * 0.052;
  } else if (state.bluePhase === "retreating") {
    frameIndex = runFrame;
    const hopWave = Math.max(0, Math.sin(cycleFrac * Math.PI));
    y = hopWave * 0.1;
  } else if (state.bluePhase === "looking_up") {
    frameIndex = 1;
    if (state.blueArrivalBounce > 0) {
      const bp = 1 - state.blueArrivalBounce;
      const squish = Math.sin(bp * Math.PI * 2.4) * Math.exp(-bp * 3.8) * 0.09;
      scaleX = 1 + squish;
      scaleY = 1 - squish;
    }
    // Subtle curious head-tilt sway as it gazes upward at the user!
    curiousTilt = Math.sin(state.timeSec * 1.15) * 0.026;
    tiltZ = curiousTilt;
  }

  // Depth illumination: softly recessed in midground dusk, brightly warmed as it reaches foreground
  const depthLit = clamp(0.46 + p ** 0.8 * 0.54, 0.46, 1);
  const eyeGlint =
    state.bluePhase === "crouching" && state.lampGlow < 0.35
      ? (1 - state.lampGlow / 0.35) *
        (0.45 + 0.35 * Math.sin(state.timeSec * 1.9))
      : 0;

  return {
    x,
    y,
    z,
    frameIndex,
    useLookUpSprite: state.bluePhase === "looking_up",
    depthLit,
    tiltZ,
    scaleX,
    scaleY,
    curiousTilt,
    eyeGlint,
  };
}

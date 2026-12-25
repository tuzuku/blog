import type { BlueCatPhase, LampPhase, TabbyPhase } from "./types";

export const PULL_TRIGGER_THRESHOLD = 0.5;

// 美短慵懒苏醒时间轴：轻抖耳朵 -> 慢慢醒来微眯双眼 -> 慵懒伸直前爪弓背伸懒腰 -> 惬意坐定
export const TABBY_EAR_TWITCH_END = 0.56;
export const TABBY_WAKE_END = 1.62;
export const TABBY_STRETCH_END = 3.52;

// 蓝猫右侧地毯联动时间轴：竖起尾巴 -> 轻快小碎步小跑几步 -> 停在中近景坐下好奇抬头
export const BLUE_TAIL_UP_DURATION = 0.38;
export const BLUE_RUN_DURATION = 1.72;
export const BLUE_RETREAT_DURATION = 0.85;

export interface SceneChoreographyState {
  lampOn: boolean;
  /** Smoothly interpolated low-brightness warm-yellow lamplight (0 = twilight dusk, 1 = soft warm glow). */
  lampGlow: number;
  /** Current normalized downward pull of the foreground cord (0 = resting, 1 = fully pulled). */
  cordPull: number;
  cordPullVelocity: number;
  /** Gentle pendulum sway of the pull-cord in radians. */
  cordSway: number;
  cordSwayVelocity: number;
  cordHovered: boolean;
  cordHoverGlow: number;
  isPullingCord: boolean;
  toggledDuringDrag: boolean;
  autoPullTimer: number;
  autoPullToggled: boolean;

  tabbyPhase: TabbyPhase;
  tabbyTimer: number;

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
  frameA: number;
  frameB: number;
  blend: number;
  earTwitch: number;
  stretchFactor: number;
  breathAmp: number;
  breathSpeed: number;
  scaleX: number;
  scaleY: number;
  tiltZ: number;
  isSleeping: boolean;
}

export interface BlueCatPoseSample {
  x: number;
  y: number;
  z: number;
  /** Frame index in blue-motion-strip.webp (0: crouch, 1: tailUp/sit, 2: trotL, 4: trotR) */
  frameIndex: number;
  /** True once settled in mid-foreground sitting curiously looking up at the camera */
  useLookUpSprite: boolean;
  depthLit: number;
  tiltZ: number;
  scaleX: number;
  scaleY: number;
  /** Gentle curious head-tilt wave once seated looking up at camera */
  curiousTilt: number;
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
  state.cordSwayVelocity += (state.lampOn ? 1 : -1) * 1.45;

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
    state.cordSwayVelocity += 0.36;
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
  state.cordSway = clamp(lateralDrag, -0.28, 0.28);
  state.cordSwayVelocity = 0;

  if (!state.toggledDuringDrag && state.cordPull >= PULL_TRIGGER_THRESHOLD) {
    state.toggledDuringDrag = true;
    applyLampSwitch(state, reducedMotion);
  }
}

export function endCordPull(state: SceneChoreographyState): void {
  if (!state.isPullingCord) return;
  state.isPullingCord = false;
  state.cordPullVelocity = -3.6 * state.cordPull;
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
 * Advances foreground pull-cord spring rebound, gentle unhurried lamplight bloom,
 * silver tabby lazy wake/stretch, and blue cat light trotting steps.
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

  const hoverTarget = state.cordHovered || state.isPullingCord ? 1 : 0;
  state.cordHoverGlow +=
    (hoverTarget - state.cordHoverGlow) * (1 - Math.exp(-9 * safeDt));

  // 1. Gentle pull-down & damped spring rebound ("拉绳被向下轻轻一拉并回弹")
  if (state.autoPullTimer > 0) {
    state.autoPullTimer += safeDt;
    const pullDownDur = 0.2;
    if (state.autoPullTimer < pullDownDur) {
      const p = state.autoPullTimer / pullDownDur;
      state.cordPull = (1 - (1 - p) * (1 - p)) * 0.82;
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
      state.cordPullVelocity = -3.4;
    }
  } else if (!state.isPullingCord) {
    const k = 148;
    const c = 14.2;
    const acc = -k * state.cordPull - c * state.cordPullVelocity;
    state.cordPullVelocity += acc * safeDt;
    state.cordPull += state.cordPullVelocity * safeDt;
    if (state.cordPull < -0.065) {
      state.cordPull = -0.065;
      state.cordPullVelocity *= -0.35;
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
    const idleAmp = !state.lampOn ? (state.cordHovered ? 0.028 : 0.016) : 0.006;
    const idleTarget = Math.sin(state.timeSec * 1.5) * idleAmp;
    const swayAcc =
      -34 * (state.cordSway - idleTarget) - 4.6 * state.cordSwayVelocity;
    state.cordSwayVelocity += swayAcc * safeDt;
    state.cordSway += state.cordSwayVelocity * safeDt;
  }

  // 2. Smooth, unhurried, gentle lighting fade ("全程光影过渡平缓自然")
  const targetGlow = state.lampOn ? 1 : 0;
  if (reducedMotion) {
    state.lampGlow = targetGlow;
  } else {
    const rate = state.lampOn ? 3.2 : 3.8;
    state.lampGlow +=
      (targetGlow - state.lampGlow) * (1 - Math.exp(-rate * safeDt));
    if (Math.abs(targetGlow - state.lampGlow) < 0.002) {
      state.lampGlow = targetGlow;
    }
  }

  // 3. Silver tabby slow, languid wake-up & stretch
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

  // 4. Blue cat: raises tail -> light brisk trotting steps -> sits in mid-foreground looking up!
  if (state.bluePhase === "tail_up") {
    state.blueTailTimer += safeDt;
    if (state.blueTailTimer >= BLUE_TAIL_UP_DURATION) {
      state.bluePhase = "running";
      state.blueStridePhase = 0.08;
    }
  } else if (state.bluePhase === "running") {
    state.blueProgress = Math.min(
      1,
      state.blueProgress + safeDt / BLUE_RUN_DURATION,
    );
    // Brisk, light pitter-patter trotting cadence (~3.05 steps/sec, easing softly into sitting stop)
    const brakeFactor =
      state.blueProgress > 0.8
        ? 1 - ((state.blueProgress - 0.8) / 0.2) * 0.5
        : 1;
    state.blueStridePhase += safeDt * 3.05 * brakeFactor;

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
    state.blueStridePhase += safeDt * 2.4;
    if (state.blueProgress <= 0) {
      state.blueProgress = 0;
      state.bluePhase = "crouching";
    }
  }

  if (state.blueArrivalBounce > 0) {
    state.blueArrivalBounce = Math.max(
      0,
      state.blueArrivalBounce - safeDt * 2.1,
    );
  }
}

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
      breathAmp: 0.022,
      breathSpeed: 0.95,
      scaleX: 1,
      scaleY: 1,
      tiltZ: 0,
      isSleeping: true,
    };
  }

  if (state.tabbyPhase === "ear_twitch") {
    const p = clamp(t / TABBY_EAR_TWITCH_END, 0, 1);
    const flick1 = Math.sin(clamp(p / 0.44, 0, 1) * Math.PI);
    const flick2 = Math.sin(clamp((p - 0.48) / 0.42, 0, 1) * Math.PI) * 0.72;
    const earTwitch = flick1 - flick2;
    return {
      frameA: 0,
      frameB: 1,
      blend: p > 0.7 ? ((p - 0.7) / 0.3) * 0.28 : 0,
      earTwitch,
      stretchFactor: 0,
      breathAmp: 0.017,
      breathSpeed: 1.25,
      scaleX: 1 + Math.abs(earTwitch) * 0.01,
      scaleY: 1 + Math.abs(earTwitch) * 0.014,
      tiltZ: earTwitch * 0.016,
      isSleeping: false,
    };
  }

  if (state.tabbyPhase === "waking") {
    // Slowly wakes up & drowsily squints golden eyes ("慢慢醒来，微眯双眼")
    const p = clamp(
      (t - TABBY_EAR_TWITCH_END) / (TABBY_WAKE_END - TABBY_EAR_TWITCH_END),
      0,
      1,
    );
    const smoothOpen = 1 - (1 - Math.min(1, p * 2.2)) ** 2;
    return {
      frameA: 0,
      frameB: 1,
      blend: Math.min(1, 0.28 + smoothOpen * 0.72),
      earTwitch: 0,
      stretchFactor: 0,
      breathAmp: 0.016,
      breathSpeed: 1.4,
      scaleX: 1,
      scaleY: 1,
      tiltZ: Math.sin(p * Math.PI) * 0.014,
      isSleeping: false,
    };
  }

  if (state.tabbyPhase === "stretching") {
    // Unhurried, languid front-paw extension & arched-back stretch ("慵懒地伸直前爪、弓起背伸了个懒腰")
    const p = clamp(
      (t - TABBY_WAKE_END) / (TABBY_STRETCH_END - TABBY_WAKE_END),
      0,
      1,
    );
    const stretchCurve = Math.sin(clamp(p / 0.84, 0, 1) * Math.PI);
    const enterBlend = p < 0.09 ? p / 0.09 : 1;
    const settleBlend = p > 0.88 ? (p - 0.88) / 0.12 : 0;

    return {
      frameA: settleBlend > 0 ? 2 : p < 0.09 ? 1 : 2,
      frameB: settleBlend > 0 ? 3 : 2,
      blend: settleBlend > 0 ? settleBlend : enterBlend,
      earTwitch: 0,
      stretchFactor: stretchCurve,
      breathAmp: 0.015,
      breathSpeed: 1.5,
      scaleX: 1 + stretchCurve * 0.075,
      scaleY: 1 - stretchCurve * 0.036 + Math.sin(p * Math.PI * 2) * 0.01,
      tiltZ: -stretchCurve * 0.032,
      isSleeping: false,
    };
  }

  return {
    frameA: 3,
    frameB: 3,
    blend: 0,
    earTwitch: 0,
    stretchFactor: 0,
    breathAmp: 0.015,
    breathSpeed: 1.6,
    scaleX: 1,
    scaleY: 1,
    tiltZ: 0,
    isSleeping: false,
  };
}

/**
 * Evaluates the chubby British Shorthair blue cat's motion:
 * - Starts calmly crouched on the right-side woven rug
 * - Raises its tail straight up
 * - Takes brisk, light little trotting steps (alternating 1 -> 2 -> 1 -> 4 with dainty hops!)
 * - Sits neatly in mid-foreground preserving 100% identical round face & smooth blue-grey fur!
 */
export function sampleBlueCatPose(
  state: SceneChoreographyState,
  path: { startX: number; startZ: number; endX: number; endZ: number },
): BlueCatPoseSample {
  const p = clamp(state.blueProgress, 0, 1);

  // Smooth ease-in-out cubic/sine path so the short trot feels unhurried, light, and natural
  const eased = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;

  const z = path.startZ + (path.endZ - path.startZ) * eased;
  const weaveAmp =
    state.bluePhase === "running" ? Math.sin(p * Math.PI) * 0.08 : 0;
  const x =
    path.startX +
    (path.endX - path.startX) * eased +
    Math.sin(p * Math.PI * 2.2) * weaveAmp;

  // Light pitter-patter trotting cycle ("迈着轻快的小碎步"):
  // 1 (tail-up gather) -> 2 (left front paw step) -> 1 (gather) -> 4 (right front paw step)
  // Keeps every paw step grounded, dainty, and 100% consistent in shape & style!
  const cycleFrac = ((state.blueStridePhase % 1) + 1) % 1;
  const trotFrames = [1, 2, 1, 4] as const;
  const trotFrame = trotFrames[Math.min(3, Math.floor(cycleFrac * 4))] ?? 1;

  let frameIndex = 0; // Frame 0: crouched on right rug
  let y = 0;
  let tiltZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let curiousTilt = 0;

  if (state.bluePhase === "tail_up") {
    frameIndex = 1;
    const tp = clamp(state.blueTailTimer / BLUE_TAIL_UP_DURATION, 0, 1);
    const pop = Math.sin(tp * Math.PI);
    y = pop * 0.075;
    scaleX = 1 - pop * 0.035;
    scaleY = 1 + pop * 0.06;
    tiltZ = Math.sin(tp * Math.PI * 2) * 0.022;
  } else if (state.bluePhase === "running") {
    frameIndex = trotFrame;
    // Dainty light pitter-patter step bounce (twice per cycle — once per alternating front paw!)
    const stepBounce = Math.abs(Math.sin(cycleFrac * Math.PI * 2));
    const endTaper = p > 0.82 ? (1 - p) / 0.18 : 1;
    y = stepBounce * 0.058 * endTaper;
    tiltZ = Math.sin(cycleFrac * Math.PI * 2) * 0.034 * endTaper;
    scaleX = 1 - stepBounce * 0.018;
    scaleY = 1 + stepBounce * 0.024;
  } else if (state.bluePhase === "retreating") {
    frameIndex = trotFrame;
    y = Math.abs(Math.sin(cycleFrac * Math.PI * 2)) * 0.045;
  } else if (state.bluePhase === "looking_up") {
    // Stay directly on Frame 1 of blue-motion-strip.webp (exact same smooth blue-grey fur & round face!)
    // enhanced with a gentle curious head tilt & soft seated settle!
    frameIndex = 1;
    if (state.blueArrivalBounce > 0) {
      const bp = 1 - state.blueArrivalBounce;
      const squish = Math.sin(bp * Math.PI * 2.0) * Math.exp(-bp * 4.2) * 0.055;
      scaleX = 1 + squish;
      scaleY = 1 - squish;
    }
    // Gentle curious head tilt looking up at the camera ("好奇地抬头看向镜头")
    curiousTilt = 0.055 + Math.sin(state.timeSec * 1.1) * 0.022;
    tiltZ = 0;
  }

  const depthLit = clamp(0.68 + p * 0.32, 0.68, 1);
  const eyeGlint =
    state.bluePhase === "crouching" && state.lampGlow < 0.35
      ? (1 - state.lampGlow / 0.35) *
        (0.32 + 0.25 * Math.sin(state.timeSec * 1.7))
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

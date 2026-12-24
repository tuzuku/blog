export type CatId = "blue" | "bicolor";

export type ChoreographyPhase =
  | "chase"
  | "stalk-pounce"
  | "bap-duel"
  | "tumble-spin"
  | "role-swap"
  | "catch-breath"
  | "ball-scramble";

export type CatMood = "playful" | "focused" | "duel" | "startled" | "rest";

export interface CatPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Positive pitches chest upward (rearing up for cat boxing); negative bows chest down. */
  rearUp: number;
  /** Positive leans toward cat's left (+X); negative leans right (-X). */
  bodyRoll: number;
  /** Subtle elastic deformation: > 0 stretches vertically, < 0 squashes vertically. */
  squash: number;
  stridePhase: number;
  strideAmp: number;
  /** 0..1 forward/upward boxing extension for front left paw. */
  swatLeft: number;
  /** 0..1 forward/upward boxing extension for front right paw. */
  swatRight: number;
  /** -1..1 playful rump wiggle during pre-pounce crouch. */
  hipWiggle: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** 0 = perked ears, 1 = flattened airplane ears ("飞机耳"). */
  earFlatten: number;
  tailLift: number;
  tailWagPhase: number;
  tailWagAmp: number;
  mood: CatMood;
  /** 0 = eyes open, 1 = closed blink. */
  blink: number;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  radius: number;
}

export type SimEvent =
  | { type: "dust"; x: number; z: number; scale: number }
  | { type: "bap-spark"; x: number; y: number; z: number; accent: boolean }
  | { type: "startle"; catId: CatId; x: number; y: number; z: number }
  | { type: "ball-kick"; x: number; y: number; z: number };

export interface SceneStatus {
  phase: ChoreographyPhase;
  chaser: CatId;
  label: string;
}

export interface StagePalette {
  background: string;
  matFill: string;
  matRing: string;
  matAccent: string;
  inkOutline: string;
  sketchLine: string;
  shadowColor: string;
  shadowOpacity: number;
  ambientColor: string;
  ambientIntensity: number;
  keyLightColor: string;
  keyLightIntensity: number;
  rimLightColor: string;
  rimLightIntensity: number;
  blueCoat: string;
  blueCoatShade: string;
  blueCoatHighlight: string;
  bicolorBlue: string;
  bicolorWhite: string;
  bicolorShade: string;
  blueNose: string;
  bicolorNose: string;
  blueEye: string;
  bicolorEye: string;
  pupil: string;
  cheekBlush: string;
  yarnFill: string;
  yarnStripe: string;
  dustFill: string;
}

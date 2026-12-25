export interface GhibliPaperPalette {
  isDark: boolean;
  spriteTint: string;
  dimSpriteTint: string;
  warmLampTint: string;
  shadowColor: string;
  shadowOpacity: number;
  roomDarkOuter: string;
  roomDarkInner: string;
  roomDuskAccent: string;
  roomWarmOuter: string;
  roomWarmInner: string;
  lampGlowColor: string;
  lampCoreColor: string;
}

export type LampPhase = "off" | "on";

export type TabbyPhase =
  | "sleeping"
  | "ear_twitch"
  | "waking"
  | "stretching"
  | "awake";

export type BlueCatPhase =
  | "crouching"
  | "tail_up"
  | "running"
  | "looking_up"
  | "retreating";

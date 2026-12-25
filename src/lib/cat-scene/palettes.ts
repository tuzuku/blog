import type { ThemeMode } from "../../scripts/theme";
import type { GhibliPaperPalette } from "./types";

/**
 * Calibrated for the healing dusk-to-lamplight mood:
 * - Dusk standby (lamp OFF): tranquil, dim twilight slate-indigo indoor palette ("昏暗、静谧的黄昏室内色调")
 * - Lit room (lamp ON): warm pale-yellow healing glow with soft shadows ("温暖的浅黄色灯光（暖光光晕、柔和阴影）")
 */
export const PAPER_LIGHT_PALETTE: GhibliPaperPalette = {
  isDark: false,
  spriteTint: "#fff9ec",
  dimSpriteTint: "#747284",
  warmLampTint: "#fbe19c",
  shadowColor: "#281b0e",
  shadowOpacity: 0.24,
  roomDarkOuter: "#171822",
  roomDarkInner: "#2c2b38",
  roomDuskAccent: "#3f384a",
  roomWarmOuter: "#362818",
  roomWarmInner: "#997845",
  lampGlowColor: "#f7d582",
  lampCoreColor: "#fff5cc",
};

export const PAPER_DARK_PALETTE: GhibliPaperPalette = {
  isDark: true,
  spriteTint: "#f8efd9",
  dimSpriteTint: "#616072",
  warmLampTint: "#f2ce78",
  shadowColor: "#110a04",
  shadowOpacity: 0.42,
  roomDarkOuter: "#0f1018",
  roomDarkInner: "#1e1e29",
  roomDuskAccent: "#2c2736",
  roomWarmOuter: "#21170c",
  roomWarmInner: "#75582c",
  lampGlowColor: "#ebc267",
  lampCoreColor: "#ffebad",
};

export function getGhibliPalette(theme: ThemeMode): GhibliPaperPalette {
  return theme === "dark" ? PAPER_DARK_PALETTE : PAPER_LIGHT_PALETTE;
}

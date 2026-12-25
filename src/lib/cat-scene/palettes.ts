import type { ThemeMode } from "../../scripts/theme";
import type { GhibliPaperPalette } from "./types";

/**
 * Restrained, healing dusk-to-localized-warm-lamp palettes:
 * - Dusk standby (lamp OFF): dim quiet twilight with low-saturation window dusk-blue light
 * - Lit room (lamp ON): soft, low-brightness faint warm-yellow lamp halo (zero overexposure),
 *   keeping comfortable dark shadows around the room perimeter!
 */
export const PAPER_LIGHT_PALETTE: GhibliPaperPalette = {
  isDark: false,
  spriteTint: "#f5e9d4",
  dimSpriteTint: "#6c788a",
  warmLampTint: "#d9b06c",
  shadowColor: "#14100b",
  shadowOpacity: 0.28,
  roomDarkOuter: "#131721",
  roomDarkInner: "#212938",
  roomDuskAccent: "#36465f",
  roomWarmOuter: "#161519",
  roomWarmInner: "#4e3c24",
  lampGlowColor: "#d6a95c",
  lampCoreColor: "#f0d394",
};

export const PAPER_DARK_PALETTE: GhibliPaperPalette = {
  isDark: true,
  spriteTint: "#eee0c8",
  dimSpriteTint: "#5a6678",
  warmLampTint: "#cda15b",
  shadowColor: "#0a0805",
  shadowOpacity: 0.44,
  roomDarkOuter: "#0d1018",
  roomDarkInner: "#19202e",
  roomDuskAccent: "#2b394f",
  roomWarmOuter: "#100f13",
  roomWarmInner: "#3f301c",
  lampGlowColor: "#c89a4e",
  lampCoreColor: "#e6c684",
};

export function getGhibliPalette(theme: ThemeMode): GhibliPaperPalette {
  return theme === "dark" ? PAPER_DARK_PALETTE : PAPER_LIGHT_PALETTE;
}

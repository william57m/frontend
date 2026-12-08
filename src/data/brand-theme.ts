import brandThemes from "../../themes/homebear.yaml";
import type { ThemeSettings } from "../types";
import type { Themes } from "./ws-themes";

export const BRAND_THEME_NAME = "Homebear";

export const withBrandTheme = (themes: Themes): Themes => ({
  ...themes,
  default_theme: BRAND_THEME_NAME,
  default_dark_theme: BRAND_THEME_NAME,
  themes: { ...themes.themes, [BRAND_THEME_NAME]: brandThemes.Homebear },
});

export const getBrandThemeSettings = (
  settings?: Partial<ThemeSettings> | null
): ThemeSettings => ({
  theme: BRAND_THEME_NAME,
  dark: settings?.dark,
});

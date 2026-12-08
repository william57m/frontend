import { describe, expect, it } from "vitest";
import {
  BRAND_THEME_NAME,
  getBrandThemeSettings,
  withBrandTheme,
} from "../../src/data/brand-theme";
import type { Themes } from "../../src/data/ws-themes";
import { getThemeVariables } from "../../src/data/ws-themes";

describe("built-in brand theme", () => {
  it("provides both modes without backend themes and preserves other themes", () => {
    const backend: Themes = {
      default_theme: "default",
      default_dark_theme: null,
      themes: {},
      darkMode: false,
      theme: "default",
    };
    const themes = withBrandTheme(backend);
    expect(themes.default_theme).toBe(BRAND_THEME_NAME);
    expect(themes.default_dark_theme).toBe(BRAND_THEME_NAME);
    const theme = themes.themes[BRAND_THEME_NAME];
    expect(getThemeVariables(theme, false)["primary-color"]).toBe(
      "var(--homebear-green-brand)"
    );
    expect(getThemeVariables(theme, true)["primary-color"]).toBe(
      "var(--homebear-green-pale)"
    );
    expect(backend.themes).toEqual({});

    const custom = {
      "primary-color": "#ff0000",
      "accent-color": "#0000ff",
      "text-primary-color": "#ffffff",
    };
    const merged = withBrandTheme({
      ...backend,
      themes: { other: custom, [BRAND_THEME_NAME]: custom },
    });
    expect(merged.themes.other).toBe(custom);
    expect(merged.themes[BRAND_THEME_NAME]).toBe(theme);
  });

  it.each([undefined, false, true])(
    "discards old theme/color overrides while preserving mode %s",
    (dark) => {
      expect(
        getBrandThemeSettings({
          theme: "old-theme",
          primaryColor: "#ff0000",
          accentColor: "#0000ff",
          dark,
        })
      ).toEqual({ theme: BRAND_THEME_NAME, dark });
    }
  );

  it("defaults new users to automatic mode", () => {
    expect(getBrandThemeSettings(null)).toEqual({
      theme: BRAND_THEME_NAME,
      dark: undefined,
    });
  });
});

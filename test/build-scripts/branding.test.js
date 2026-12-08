/**
 * @vitest-environment node
 */

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { brandTranslations } from "../../build-scripts/branding.js";

vi.mock("node:fs", { spy: true });

describe("brandTranslations", () => {
  it("reads renamed branding without restarting the build process", () => {
    vi.mocked(readFileSync).mockReturnValueOnce('{"name":"renamed-product"}');
    expect(
      brandTranslations({ nested: { text: "Configure Home Assistant" } })
    ).toEqual({ nested: { text: "Configure renamed-product" } });
  });

  it("brands nested localized values without changing keys or placeholders", () => {
    const source = {
      ui: {
        homeassistant: "Restart Home Assistant?",
        started: "Home Assistant started in {seconds} s.",
        de: "Home Assistant wird gestartet.",
      },
    };
    expect(brandTranslations(source)).toEqual({
      ui: {
        homeassistant: "Restart myhomebear?",
        started: "myhomebear started in {seconds} s.",
        de: "myhomebear wird gestartet.",
      },
    });
    expect(source.ui.homeassistant).toBe("Restart Home Assistant?");
  });

  it("preserves named upstream services and installation types in mixed copy", () => {
    expect(
      brandTranslations({
        text: "Connect Home Assistant to Home Assistant Link using the Home Assistant app.",
        os: "Requires Home Assistant OS or Home Assistant Operating System.",
        links: "My Home Assistant and Works with Home Assistant",
        app: "Home Assistant Companion app",
      })
    ).toEqual({
      text: "Connect myhomebear to Home Assistant Link using the Home Assistant app.",
      os: "Requires Home Assistant OS or Home Assistant Operating System.",
      links: "My Home Assistant and Works with Home Assistant",
      app: "Home Assistant Companion app",
    });
  });

  it("retains upstream attribution and cloud service copy", () => {
    const source = {
      ui: {
        panel: {
          config: {
            info: {
              upstream_credit: "{product} is based on Home Assistant.",
            },
            cloud: {
              funding: "Supports the Home Assistant project.",
            },
          },
        },
      },
    };
    expect(brandTranslations(source)).toEqual(source);
  });
});

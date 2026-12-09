/**
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getStableCoreUpdate,
  pinCoreUpdate,
} from "../../build-scripts/core-update";

const dockerfile = `FROM ghcr.io/home-assistant/home-assistant:2026.12.0@sha256:${"a".repeat(64)}
ARG MYHOMEBEAR_VERSION=2026.12.0
RUN install /tmp/frontend/home_assistant_frontend-20261125.4-py3-none-any.whl
LABEL io.hass.version="\${MYHOMEBEAR_VERSION}"
`;
const pyproject = 'version = "20261125.5"\n';
const imageManifest = {
  digest: `sha256:${"b".repeat(64)}`,
  mediaType: "application/vnd.oci.image.index.v1+json",
  manifests: ["amd64", "arm64"].map((architecture) => ({
    platform: { os: "linux", architecture },
  })),
};

afterEach(() => vi.unstubAllGlobals());

describe("stable Core update discovery", () => {
  it("uses the frontend required by stable Core, not the latest frontend release", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ homeassistant: { default: "2026.12.1" } })
      )
      .mockResolvedValueOnce(
        Response.json({
          requirements: ["home-assistant-frontend==20261125.5"],
        })
      );
    vi.stubGlobal("fetch", fetch);
    await expect(getStableCoreUpdate()).resolves.toEqual({
      coreVersion: "2026.12.1",
      frontendVersion: "20261125.5",
    });
    expect(fetch.mock.calls[1][0]).toContain(
      "/core/2026.12.1/homeassistant/components/frontend/manifest.json"
    );
  });

  it("fails explicitly when the stable feed is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
    );
    await expect(getStableCoreUpdate()).rejects.toThrow("HTTP 503");
  });

  it("rejects a Core release without an exact stable frontend requirement", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ homeassistant: { default: "2026.12.1" } })
        )
        .mockResolvedValueOnce(
          Response.json({
            requirements: ["home-assistant-frontend>=20261125.5"],
          })
        )
    );
    await expect(getStableCoreUpdate()).rejects.toThrow("exactly one");
  });
});

describe("Core image pins", () => {
  const pin = (manifest = imageManifest, project = pyproject) =>
    pinCoreUpdate(dockerfile, project, "2026.12.1", "20261125.5", manifest);

  it("updates the base digest, local version and wheel together", () => {
    const updated = pin();
    expect(updated).toContain(
      `FROM ghcr.io/home-assistant/home-assistant:2026.12.1@${imageManifest.digest}`
    );
    expect(updated).toContain("ARG MYHOMEBEAR_VERSION=2026.12.1");
    expect(updated).toContain(
      "home_assistant_frontend-20261125.5-py3-none-any.whl"
    );
    expect(
      pinCoreUpdate(
        updated,
        pyproject,
        "2026.12.1",
        "20261125.5",
        imageManifest
      )
    ).toBe(updated);
  });

  it("refuses to disguise a mismatched frontend package", () => {
    expect(() => pin(imageManifest, 'version = "20261125.4"\n')).toThrow(
      "wheel version"
    );
  });

  it("rejects single-platform images", () => {
    expect(() =>
      pin({ ...imageManifest, manifests: imageManifest.manifests.slice(0, 1) })
    ).toThrow("linux/amd64 and linux/arm64");
  });

  it("rejects missing image digests", () => {
    expect(() => pin({ ...imageManifest, digest: "" })).toThrow(
      "digest-pinned"
    );
  });
});

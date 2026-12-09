/**
 * @vitest-environment node
 */

import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertUnpublished,
  getCorePreview,
  getCoreRelease,
  validateCorePreview,
} from "../../build-scripts/core-release";

const dockerfile = `FROM ghcr.io/home-assistant/home-assistant:2026.12.0@sha256:${"a".repeat(64)}
RUN uv pip install /tmp/frontend/home_assistant_frontend-20261125.4-py3-none-any.whl`;
const pyproject = '[project]\nversion = "20261125.4"\n';

afterEach(() => vi.unstubAllGlobals());

describe("Core release metadata", () => {
  it("uses the exact upstream Core version as the image version", () => {
    expect(
      getCoreRelease("myhomebear-2026.12.0", dockerfile, pyproject)
    ).toMatchObject({
      version: "2026.12.0",
      coreVersion: "2026.12.0",
      frontendVersion: "20261125.4",
    });
  });

  it.each([
    "2026.12.0",
    "myhomebear-2026.12",
    "myhomebear-2026.12.0.post0",
    "myhomebear-2026.12.0.post01",
    "myhomebear-2026.12.0.post1",
    "myhomebear-2026.12.0\ninjected=value",
  ])("rejects malformed or ambiguous release tag %s", (tag) => {
    expect(() => getCoreRelease(tag, dockerfile, pyproject)).toThrow();
  });

  it("rejects a tag for a different Core version", () => {
    expect(() =>
      getCoreRelease("myhomebear-2026.12.1", dockerfile, pyproject)
    ).toThrow("Tag targets Core");
  });

  it("rejects a frontend package that does not match the Dockerfile", () => {
    expect(() =>
      getCoreRelease(
        "myhomebear-2026.12.0",
        dockerfile,
        pyproject.replace("20261125.4", "20261125.5")
      )
    ).toThrow("wheel version");
  });

  it("rejects an unpinned base image", () => {
    expect(() =>
      getCoreRelease(
        "myhomebear-2026.12.0",
        dockerfile.replace(/@sha256:[a-f0-9]+/, ""),
        pyproject
      )
    ).toThrow("digest-pinned");
  });
});

describe("Core preview metadata", () => {
  const sha = "0123456789abcdef".repeat(2) + "01234567";

  it("isolates each candidate run from stable and other preview tags", () => {
    const preview = getCorePreview(sha, "12345", dockerfile, pyproject);
    expect(preview).toMatchObject({
      version: "2026.12.0-preview-0123456789ab-12345",
      coreVersion: "2026.12.0",
      frontendVersion: "20261125.4",
    });
    expect(
      getCorePreview(sha, "12346", dockerfile, pyproject).version
    ).not.toBe(preview.version);
    expect(
      getCorePreview("f".repeat(40), "12345", dockerfile, pyproject).version
    ).not.toBe(preview.version);
  });

  describe("tested preview reuse", () => {
    const preview = {
      ...getCorePreview(sha, "12345", dockerfile, pyproject),
      sourceCommit: sha,
      imageDigest: `sha256:${"b".repeat(64)}`,
      wheelSha256: "c".repeat(64),
    };
    const validate = (record = preview, runId = "12345") =>
      validateCorePreview(record, sha, runId, dockerfile, pyproject);

    it("selects only the original wheel artifact and exact tested image digest", () => {
      expect(validate()).toEqual({
        artifactName: "myhomebear-2026.12.0-preview-0123456789ab-12345",
        previewDigest: preview.imageDigest,
        wheelSha256: preview.wheelSha256,
      });
    });

    it.each([
      ["sourceCommit", "f".repeat(40)],
      ["coreVersion", "2026.12.1"],
      ["frontendVersion", "20261125.5"],
      ["baseImage", dockerfile.split("\n")[0]],
      ["imageDigest", "latest"],
      ["imageDigest", [preview.imageDigest]],
      ["wheelSha256", ""],
      ["wheelSha256", [preview.wheelSha256]],
    ])("rejects mismatched preview %s", (key, value) => {
      expect(() => validate({ ...preview, [key]: value })).toThrow(
        "Preview provenance"
      );
    });

    it("rejects provenance from another workflow run", () => {
      expect(() => validate(preview, "12346")).toThrow("Preview provenance");
    });

    it("records the actual wheel and exports verified reuse metadata through the CLI", () => {
      const directory = realpathSync(
        mkdtempSync(join(tmpdir(), "homebear-preview-"))
      );
      try {
        mkdirSync(join(directory, "build-scripts"));
        mkdirSync(join(directory, "dist"));
        const cli = join(directory, "build-scripts/core-release.mjs");
        copyFileSync("build-scripts/core-release.js", cli);
        writeFileSync(join(directory, "Dockerfile.core"), dockerfile);
        writeFileSync(join(directory, "pyproject.toml"), pyproject);
        const wheel = Buffer.from("the exact tested frontend wheel");
        writeFileSync(
          join(
            directory,
            "dist/home_assistant_frontend-20261125.4-py3-none-any.whl"
          ),
          wheel
        );
        const output = join(directory, "output");
        const options = {
          encoding: "utf8",
          env: { ...process.env, GITHUB_OUTPUT: output },
        };
        const record = execFileSync(
          process.execPath,
          [cli, "record-preview", sha, "12345", preview.imageDigest],
          options
        );
        const wheelSha256 = createHash("sha256").update(wheel).digest("hex");
        expect(JSON.parse(record).wheelSha256).toBe(wheelSha256);
        const provenance = join(directory, "myhomebear-preview.json");
        writeFileSync(provenance, record);
        const reused = JSON.parse(
          execFileSync(
            process.execPath,
            [cli, "validate-preview", provenance, sha, "12345"],
            options
          )
        );
        expect(reused).toEqual({ ...validate(), wheelSha256 });
        expect(readFileSync(output, "utf8")).toContain(
          `previewDigest=${preview.imageDigest}\nwheelSha256=${wheelSha256}\n`
        );
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  });

  it.each([
    ["0123456789ab", "12345"],
    [sha, "latest"],
    [sha, "12345\ninjected=value"],
  ])("rejects ambiguous preview identities (%s, %s)", (commit, runId) => {
    expect(() => getCorePreview(commit, runId, dockerfile, pyproject)).toThrow(
      "full candidate commit SHA and workflow run ID"
    );
  });

  it("preserves the Core/frontend compatibility check for previews", () => {
    expect(() =>
      getCorePreview(
        sha,
        "12345",
        dockerfile,
        pyproject.replace("20261125.4", "20261125.5")
      )
    ).toThrow("wheel version");
  });
});

describe("Core release publication guard", () => {
  const check = () =>
    assertUnpublished(
      "ghcr.io/william57m/myhomebear-core",
      "2026.12.0",
      "test-user",
      "test-token"
    );

  const mockRegistry = (status) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ token: "registry-token" }))
      .mockResolvedValueOnce(new Response(null, { status }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("allows publication only when the tag is absent", async () => {
    mockRegistry(404);
    await expect(check()).resolves.toBeUndefined();
  });

  it.each(["arm64", "amd64"])(
    "guards the separate %s image before publishing the combined tag",
    async (architecture) => {
      mockRegistry(404);
      await expect(
        assertUnpublished(
          "ghcr.io/william57m/myhomebear-core",
          `2026.12.0-${architecture}`,
          "test-user",
          "test-token"
        )
      ).resolves.toBeUndefined();
    }
  );

  it.each(["", "-arm64"])(
    "guards immutable candidate preview tags with suffix %s",
    async (suffix) => {
      mockRegistry(404);
      await expect(
        assertUnpublished(
          "ghcr.io/william57m/myhomebear-core",
          `2026.12.0-preview-0123456789ab-12345${suffix}`,
          "test-user",
          "test-token"
        )
      ).resolves.toBeUndefined();
    }
  );

  it.each(["2026.12.0-preview", "2026.12.0-preview-0123456789ab-latest"])(
    "rejects ambiguous preview tag %s before contacting the registry",
    async (version) => {
      const fetch = mockRegistry(404);
      await expect(
        assertUnpublished(
          "ghcr.io/william57m/myhomebear-core",
          version,
          "test-user",
          "test-token"
        )
      ).rejects.toThrow("candidate preview version");
      expect(fetch).not.toHaveBeenCalled();
    }
  );

  it("rejects unsupported architecture suffixes without contacting the registry", async () => {
    const fetch = mockRegistry(404);
    await expect(
      assertUnpublished(
        "ghcr.io/william57m/myhomebear-core",
        "2026.12.0-armv7",
        "test-user",
        "test-token"
      )
    ).rejects.toThrow("stable Core version");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses to overwrite a published tag", async () => {
    mockRegistry(200);
    await expect(check()).rejects.toThrow("already exists");
  });

  it.each([401, 403, 429, 500])(
    "does not mistake registry error %s for a missing tag",
    async (status) => {
      mockRegistry(status);
      await expect(check()).rejects.toThrow(`HTTP ${status}`);
    }
  );

  it("stops immediately when registry authentication fails", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    await expect(check()).rejects.toThrow("authentication failed");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

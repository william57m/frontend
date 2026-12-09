import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const getCoreRelease = (tag, dockerfile, pyproject) => {
  const release = /^myhomebear-(\d{4}\.\d{1,2}\.\d+)$/.exec(tag);
  const base =
    /^FROM (ghcr\.io\/home-assistant\/home-assistant:(\d{4}\.\d{1,2}\.\d+)@sha256:[a-f0-9]{64})$/m.exec(
      dockerfile
    );
  const frontend = /^version\s*=\s*"(\d{8}\.\d+)"\s*$/m.exec(pyproject);

  if (!release || !base || !frontend) {
    throw new Error(
      "Expected a myhomebear-YYYY.M.P tag, a digest-pinned Core base, and a stable frontend version."
    );
  }
  if (release[1] !== base[2]) {
    throw new Error(
      `Tag targets Core ${release[1]}, but the image uses ${base[2]}.`
    );
  }
  if (
    !dockerfile.includes(
      `/tmp/frontend/home_assistant_frontend-${frontend[1]}-py3-none-any.whl`
    )
  ) {
    throw new Error("Dockerfile wheel version does not match pyproject.toml.");
  }
  return {
    version: release[1],
    coreVersion: base[2],
    frontendVersion: frontend[1],
    baseImage: base[1],
  };
};

export const getCorePreview = (sha, runId, dockerfile, pyproject) => {
  if (!/^[a-f0-9]{40}$/.test(sha) || !/^[1-9]\d*$/.test(runId)) {
    throw new Error(
      "A full candidate commit SHA and workflow run ID are required."
    );
  }
  const coreVersion =
    /^FROM ghcr\.io\/home-assistant\/home-assistant:(\d{4}\.\d{1,2}\.\d+)@/m.exec(
      dockerfile
    )?.[1];
  const release = getCoreRelease(
    `myhomebear-${coreVersion}`,
    dockerfile,
    pyproject
  );
  return {
    ...release,
    version: `${release.coreVersion}-preview-${sha.slice(0, 12)}-${runId}`,
  };
};

export const validateCorePreview = (
  preview,
  sha,
  runId,
  dockerfile,
  pyproject
) => {
  const expected = getCorePreview(sha, runId, dockerfile, pyproject);
  if (
    !preview ||
    preview.sourceCommit !== sha ||
    !["version", "coreVersion", "frontendVersion", "baseImage"].every(
      (key) => preview[key] === expected[key]
    ) ||
    typeof preview.imageDigest !== "string" ||
    !/^sha256:[a-f0-9]{64}$/.test(preview.imageDigest) ||
    typeof preview.wheelSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(preview.wheelSha256)
  ) {
    throw new Error(
      "Preview provenance does not match the release commit, versions, base image, or checksums."
    );
  }
  return {
    artifactName: `myhomebear-${expected.version}`,
    previewDigest: preview.imageDigest,
    wheelSha256: preview.wheelSha256,
  };
};

export const assertUnpublished = async (image, version, username, password) => {
  if (
    !/^ghcr\.io\/[a-z0-9][a-z0-9._/-]*$/.test(image) ||
    !/^\d{4}\.\d{1,2}\.\d+(?:-preview-[a-f0-9]{12}-[1-9]\d*)?(?:-(?:arm64|amd64))?$/.test(
      version
    ) ||
    !username ||
    !password
  ) {
    throw new Error(
      "A GHCR image, stable Core version or candidate preview version, and registry credentials are required."
    );
  }
  const repository = image.slice("ghcr.io/".length);
  const query = new URLSearchParams({
    service: "ghcr.io",
    scope: `repository:${repository}:pull`,
  });
  const authorization = Buffer.from(`${username}:${password}`).toString(
    "base64"
  );
  const authentication = await fetch(`https://ghcr.io/token?${query}`, {
    headers: { Authorization: `Basic ${authorization}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!authentication.ok) {
    throw new Error(
      `GHCR authentication failed: HTTP ${authentication.status}.`
    );
  }
  const { token } = await authentication.json();
  if (typeof token !== "string" || !token) {
    throw new Error("GHCR did not return a registry token.");
  }
  const manifest = await fetch(
    `https://ghcr.io/v2/${repository}/manifests/${version}`,
    {
      method: "HEAD",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json",
      },
      signal: AbortSignal.timeout(30_000),
    }
  );
  if (manifest.status === 404) {
    return;
  }
  if (manifest.ok) {
    throw new Error(
      `${image}:${version} already exists. Published Core versions cannot be overwritten.`
    );
  }
  throw new Error(`Cannot check existing release: HTTP ${manifest.status}.`);
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , command, ...args] = process.argv;
  const output = (values) => {
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(
        process.env.GITHUB_OUTPUT,
        Object.entries(values)
          .map(([key, value]) => `${key}=${value}\n`)
          .join("")
      );
    }
    process.stdout.write(`${JSON.stringify(values, null, 2)}\n`);
  };
  if (command === "metadata" || command === "preview-metadata") {
    const dockerfile = readFileSync(
      new URL("../Dockerfile.core", import.meta.url),
      "utf8"
    );
    const pyproject = readFileSync(
      new URL("../pyproject.toml", import.meta.url),
      "utf8"
    );
    const release =
      command === "metadata"
        ? getCoreRelease(args[0], dockerfile, pyproject)
        : getCorePreview(args[0], args[1], dockerfile, pyproject);
    output(release);
  } else if (command === "record-preview" || command === "validate-preview") {
    const dockerfile = readFileSync(
      new URL("../Dockerfile.core", import.meta.url),
      "utf8"
    );
    const pyproject = readFileSync(
      new URL("../pyproject.toml", import.meta.url),
      "utf8"
    );
    if (command === "record-preview") {
      const release = getCorePreview(args[0], args[1], dockerfile, pyproject);
      const wheel = readFileSync(
        new URL(
          `../dist/home_assistant_frontend-${release.frontendVersion}-py3-none-any.whl`,
          import.meta.url
        )
      );
      const preview = {
        ...release,
        sourceCommit: args[0],
        imageDigest: args[2],
        wheelSha256: createHash("sha256").update(wheel).digest("hex"),
      };
      validateCorePreview(preview, args[0], args[1], dockerfile, pyproject);
      process.stdout.write(`${JSON.stringify(preview, null, 2)}\n`);
    } else {
      output(
        validateCorePreview(
          JSON.parse(readFileSync(args[0], "utf8")),
          args[1],
          args[2],
          dockerfile,
          pyproject
        )
      );
    }
  } else if (command === "check-unpublished") {
    await assertUnpublished(
      args[0],
      args[1],
      process.env.GITHUB_ACTOR,
      process.env.GITHUB_TOKEN
    );
  } else {
    throw new Error(
      "Expected metadata, preview-metadata, record-preview, validate-preview, or check-unpublished."
    );
  }
}

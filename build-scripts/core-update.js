import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { getCoreRelease } from "./core-release.js";

const coreVersionPattern = /^\d{4}\.\d{1,2}\.\d+$/;
const frontendVersionPattern = /^\d{8}\.\d+$/;

export const getStableCoreUpdate = async () => {
  const stableResponse = await fetch(
    "https://version.home-assistant.io/stable.json",
    { signal: AbortSignal.timeout(30_000) }
  );
  if (!stableResponse.ok) {
    throw new Error(`Cannot fetch stable Core: HTTP ${stableResponse.status}.`);
  }
  const stable = await stableResponse.json();
  const coreVersion = stable.homeassistant?.default;
  if (
    typeof coreVersion !== "string" ||
    !coreVersionPattern.test(coreVersion)
  ) {
    throw new Error("Stable update feed has no valid Core version.");
  }
  const manifestResponse = await fetch(
    `https://raw.githubusercontent.com/home-assistant/core/${coreVersion}/homeassistant/components/frontend/manifest.json`,
    { signal: AbortSignal.timeout(30_000) }
  );
  if (!manifestResponse.ok) {
    throw new Error(
      `Cannot fetch Core frontend requirement: HTTP ${manifestResponse.status}.`
    );
  }
  const manifest = await manifestResponse.json();
  const requirements = manifest.requirements?.filter(
    (requirement) =>
      typeof requirement === "string" &&
      /^home-assistant-frontend==\d{8}\.\d+$/.test(requirement)
  );
  if (requirements?.length !== 1) {
    throw new Error(
      "Core must specify exactly one stable frontend requirement."
    );
  }
  return {
    coreVersion,
    frontendVersion: requirements[0].split("==")[1],
  };
};

export const pinCoreUpdate = (
  dockerfile,
  pyproject,
  coreVersion,
  frontendVersion,
  imageManifest
) => {
  if (
    !coreVersionPattern.test(coreVersion) ||
    !frontendVersionPattern.test(frontendVersion) ||
    !/^sha256:[a-f0-9]{64}$/.test(imageManifest.digest) ||
    ![
      "application/vnd.oci.image.index.v1+json",
      "application/vnd.docker.distribution.manifest.list.v2+json",
    ].includes(imageManifest.mediaType) ||
    !["amd64", "arm64"].every((architecture) =>
      imageManifest.manifests?.some(
        ({ platform }) =>
          platform?.os === "linux" && platform.architecture === architecture
      )
    )
  ) {
    throw new Error(
      "Expected stable versions and a digest-pinned image index supporting linux/amd64 and linux/arm64."
    );
  }
  const oldCore =
    /^FROM ghcr\.io\/home-assistant\/home-assistant:(\d{4}\.\d{1,2}\.\d+)@sha256:[a-f0-9]{64}$/m.exec(
      dockerfile
    )?.[1];
  if (
    !oldCore ||
    !/^ARG MYHOMEBEAR_VERSION=\d{4}\.\d{1,2}\.\d+$/m.test(dockerfile)
  ) {
    throw new Error("Cannot update an unrecognized Core Dockerfile.");
  }
  const updated = dockerfile
    .replace(
      /^FROM .+$/m,
      `FROM ghcr.io/home-assistant/home-assistant:${coreVersion}@${imageManifest.digest}`
    )
    .replace(
      /^ARG MYHOMEBEAR_VERSION=.+$/m,
      `ARG MYHOMEBEAR_VERSION=${coreVersion}`
    )
    .replace(
      /home_assistant_frontend-\d{8}\.\d+-py3-none-any\.whl/,
      `home_assistant_frontend-${frontendVersion}-py3-none-any.whl`
    );
  getCoreRelease(`myhomebear-${coreVersion}`, updated, pyproject);
  return updated;
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , command, ...args] = process.argv;
  if (command === "discover") {
    const update = await getStableCoreUpdate();
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      Object.entries(update)
        .map(([key, value]) => `${key}=${value}\n`)
        .join("")
    );
    process.stdout.write(`${JSON.stringify(update, null, 2)}\n`);
  } else if (command === "pin") {
    const updated = pinCoreUpdate(
      readFileSync("Dockerfile.core", "utf8"),
      readFileSync("pyproject.toml", "utf8"),
      args[0],
      args[1],
      JSON.parse(readFileSync(args[2], "utf8"))
    );
    writeFileSync("Dockerfile.core", updated);
  } else {
    throw new Error(
      "Expected discover or pin <core-version> <frontend-version> <image-manifest.json>."
    );
  }
}

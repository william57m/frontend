/**
 * @vitest-environment node
 */

import { spawnSync, execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { load } from "js-yaml";
import { afterEach, describe, expect, it } from "vitest";

const workflow = load(
  readFileSync(".github/workflows/myhomebear-upstream.yaml", "utf8")
);
const detectionScript = workflow.jobs.prepare.steps.find(
  (step) => step.id === "detect"
).run;
const script = workflow.jobs.prepare.steps.find(
  (step) => step.id === "rebase"
).run;
const promotionScript = workflow.jobs.promote.steps.find(
  (step) => step.id === "promote"
).run;
const previewInstructions = workflow.jobs["preview-ready"].steps.find(
  (step) => step.id === "preview-instructions"
).run;
const directories = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("Mac preview instructions", () => {
  it.each([true, false])(
    "prints runnable, isolated Docker commands only with a published digest (ready: %s)",
    (ready) => {
      const directory = mkdtempSync(join(tmpdir(), "homebear-instructions-"));
      directories.push(directory);
      const summary = join(directory, "summary");
      writeFileSync(summary, "");
      const image = `ghcr.io/william57m/myhomebear-core@sha256:${"a".repeat(64)}`;
      const result = spawnSync("bash", ["-e", "-c", previewInstructions], {
        env: {
          ...process.env,
          PREVIEW_IMAGE: ready ? image : "",
          VERSION: "2026.12.1-preview-0123456789ab-12345",
          REVISION: "0123456789abcdef".repeat(2) + "01234567",
          GITHUB_RUN_ID: "12345",
          GITHUB_STEP_SUMMARY: summary,
        },
        encoding: "utf8",
      });
      const text = readFileSync(summary, "utf8");
      if (!ready) {
        expect(result.status).not.toBe(0);
        expect(text).toBe("");
        return;
      }
      expect(result.status).toBe(0);
      const commands = text.match(/```bash\n([\s\S]*?)```/)[1];
      const invoked = execFileSync(
        "bash",
        ["-e", "-c", 'docker() { printf "%s\\n" "$@"; }\n' + commands],
        { encoding: "utf8" }
      );
      expect(invoked).toContain(`pull\n--platform\nlinux/arm64\n${image}\n`);
      expect(invoked).toContain(
        "run\n-d\n--name\nmyhomebear-preview-0123456789ab-12345\n--platform\nlinux/arm64\n-p\n127.0.0.1:8123:8123\n-v\nmyhomebear-preview-0123456789ab-12345-config:/config\n" +
          image
      );
    }
  );
});

const fixture = () => {
  const directory = mkdtempSync(join(tmpdir(), "homebear-upstream-"));
  directories.push(directory);
  const upstream = join(directory, "upstream");
  const origin = join(directory, "origin.git");
  const checkout = join(directory, "checkout");
  const output = join(directory, "output");
  const detectionOutput = join(directory, "detection-output");
  const summary = join(directory, "summary");
  const imageManifest = join(directory, "image.json");
  writeFileSync(
    imageManifest,
    JSON.stringify({
      digest: `sha256:${"a".repeat(64)}`,
      mediaType: "application/vnd.oci.image.index.v1+json",
      manifests: ["amd64", "arm64"].map((architecture) => ({
        platform: { os: "linux", architecture },
      })),
    })
  );
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_ALLOW_PROTOCOL: "file",
    GIT_AUTHOR_NAME: "Update test",
    GIT_AUTHOR_EMAIL: "update@example.test",
    GIT_COMMITTER_NAME: "Update test",
    GIT_COMMITTER_EMAIL: "update@example.test",
  };
  const git = (cwd, ...args) =>
    execFileSync(
      "git",
      cwd === origin ? ["--git-dir", origin, ...args] : args,
      {
        cwd,
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    ).trim();
  git(directory, "init", "--initial-branch=dev", upstream);
  writeFileSync(join(upstream, "shared.txt"), "original\n");
  writeFileSync(join(upstream, "pyproject.toml"), 'version = "20261125.4"\n');
  git(upstream, "add", ".");
  git(upstream, "commit", "-m", "Upstream base");
  git(upstream, "tag", "20261125.4");
  git(directory, "clone", "--bare", upstream, origin);
  git(directory, "clone", origin, checkout);
  git(checkout, "switch", "-c", "homebear-branding");
  mkdirSync(join(checkout, "build-scripts"));
  for (const name of ["core-update.js", "core-release.js"]) {
    writeFileSync(
      join(checkout, "build-scripts", name),
      readFileSync(`build-scripts/${name}`)
    );
  }
  writeFileSync(
    join(checkout, "Dockerfile.core"),
    `FROM ghcr.io/home-assistant/home-assistant:2026.12.0@sha256:${"a".repeat(64)}
ARG MYHOMEBEAR_VERSION=2026.12.0
RUN install /tmp/frontend/home_assistant_frontend-20261125.4-py3-none-any.whl
`
  );
  writeFileSync(join(checkout, "branding.txt"), "myhomebear\n");
  git(checkout, "add", ".");
  git(checkout, "commit", "-m", "Branding");
  git(checkout, "push", "origin", "homebear-branding");
  const source = git(checkout, "rev-parse", "HEAD");
  git(
    checkout,
    "config",
    `url.${upstream}.insteadOf`,
    "https://github.com/home-assistant/frontend.git"
  );
  writeFileSync(join(upstream, "shared.txt"), "updated upstream\n");
  writeFileSync(join(upstream, "pyproject.toml"), 'version = "20261125.5"\n');
  git(upstream, "commit", "-am", "Upstream update");
  git(upstream, "tag", "20261125.5");
  const target = git(upstream, "rev-parse", "HEAD");
  const run = (
    version = "20261125.5",
    coreVersion = "2026.12.1",
    event = "workflow_dispatch"
  ) => {
    writeFileSync(output, "");
    writeFileSync(detectionOutput, "");
    writeFileSync(summary, "");
    const detected = spawnSync("bash", ["-c", detectionScript], {
      cwd: checkout,
      env: {
        ...env,
        FRONTEND_VERSION: version,
        CORE_VERSION: coreVersion,
        GITHUB_EVENT_NAME: event,
        GITHUB_OUTPUT: detectionOutput,
        GITHUB_STEP_SUMMARY: summary,
      },
      encoding: "utf8",
    });
    const values = Object.fromEntries(
      readFileSync(detectionOutput, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => line.split("="))
    );
    if (detected.status !== 0 || !values.version) {
      return detected;
    }
    return spawnSync("bash", ["-c", script], {
      cwd: checkout,
      env: {
        ...env,
        UPSTREAM_SHA: values.sha,
        CORE_VERSION: coreVersion,
        FRONTEND_VERSION: version,
        CORE_IMAGE_MANIFEST: imageManifest,
        REPOSITORY: "test/frontend",
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      },
      encoding: "utf8",
    });
  };
  const promote = (candidateSha) => {
    git(checkout, "switch", "--detach", candidateSha);
    return spawnSync("bash", ["-c", promotionScript], {
      cwd: checkout,
      env: {
        ...env,
        SOURCE_SHA: source,
        CANDIDATE_SHA: candidateSha,
        CORE_VERSION: "2026.12.1",
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      },
      encoding: "utf8",
    });
  };
  return {
    checkout,
    origin,
    output,
    summary,
    source,
    target,
    git,
    run,
    promote,
    env,
  };
};

describe("upstream update preparation", () => {
  it("pushes the rebased commit for CI without changing the branding branch", () => {
    const { checkout, origin, output, source, target, git, run } = fixture();
    const result = run();
    expect(result.status, result.stderr).toBe(0);
    const candidate = git(checkout, "rev-parse", "HEAD");
    expect(readFileSync(output, "utf8")).toBe(
      `sha=${candidate}\nsource=${source}\n`
    );
    expect(git(checkout, "rev-parse", "HEAD^^")).toBe(target);
    expect(readFileSync(join(checkout, "Dockerfile.core"), "utf8")).toContain(
      "home-assistant:2026.12.1@sha256:"
    );
    expect(readFileSync(join(checkout, "Dockerfile.core"), "utf8")).toContain(
      "home_assistant_frontend-20261125.5-py3-none-any.whl"
    );
    expect(readFileSync(join(checkout, "branding.txt"), "utf8")).toBe(
      "myhomebear\n"
    );
    expect(git(origin, "rev-parse", "refs/heads/homebear-branding")).toBe(
      source
    );
    expect(
      git(
        origin,
        "rev-parse",
        `refs/heads/homebear-update/core-2026.12.1-${source.slice(0, 12)}`
      )
    ).toBe(candidate);
  });

  it("reuses the existing exact candidate for CI and approval without overwriting it", () => {
    const { checkout, origin, output, summary, source, git, run } = fixture();
    expect(run().status).toBe(0);
    const candidate = git(checkout, "rev-parse", "HEAD");
    git(checkout, "switch", "homebear-branding");
    expect(run().status).toBe(0);
    expect(readFileSync(output, "utf8")).toBe(
      `sha=${candidate}\nsource=${source}\n`
    );
    expect(readFileSync(summary, "utf8")).toContain("Reusing");
    expect(git(checkout, "rev-parse", "HEAD")).not.toBe(candidate);
    expect(
      git(
        origin,
        "rev-parse",
        `refs/heads/homebear-update/core-2026.12.1-${source.slice(0, 12)}`
      )
    ).toBe(candidate);
  });

  it("aborts conflicts without publishing a partial update", () => {
    const { checkout, origin, output, summary, git, run } = fixture();
    writeFileSync(join(checkout, "shared.txt"), "customized\n");
    git(checkout, "commit", "-am", "Conflicting customization");
    const source = git(checkout, "rev-parse", "HEAD");
    const result = run();
    expect(result.status).toBe(1);
    expect(readFileSync(output, "utf8")).toBe("");
    expect(readFileSync(summary, "utf8")).toContain("shared.txt");
    expect(git(checkout, "rev-parse", "HEAD")).toBe(source);
    expect(
      git(
        origin,
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/homebear-update"
      )
    ).toBe("");
  });

  it("stops a scheduled check when stable Core and its frontend are already included", () => {
    const { checkout, output, summary, git, run } = fixture();
    expect(run("20261125.5", "2026.12.1", "schedule").status).toBe(0);
    const candidate = git(checkout, "rev-parse", "HEAD");
    git(checkout, "switch", "-C", "homebear-branding", candidate);
    expect(run("20261125.5", "2026.12.1", "schedule").status).toBe(0);
    expect(readFileSync(output, "utf8")).toBe("");
    expect(readFileSync(summary, "utf8")).toContain(
      "No new stable Core release"
    );
  });

  it("still creates a manual preview when the frontend and Core are already current", () => {
    const { checkout, output, git, run } = fixture();
    expect(run().status).toBe(0);
    const candidate = git(checkout, "rev-parse", "HEAD");
    git(checkout, "switch", "-C", "homebear-branding", candidate);
    expect(run().status).toBe(0);
    expect(readFileSync(output, "utf8")).toBe(
      `sha=${candidate}\nsource=${candidate}\n`
    );
  });

  it("rejects malformed release inputs before running git operations", () => {
    const { checkout, source, git, run } = fixture();
    const result = run("20261125.5\ninjected=value");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      "Expected a stable upstream frontend version"
    );
    expect(git(checkout, "rev-parse", "HEAD")).toBe(source);
  });

  it("prepares Core-only updates even when the frontend is already current", () => {
    const { checkout, output, git, run } = fixture();
    expect(run().status).toBe(0);
    const candidate = git(checkout, "rev-parse", "HEAD");
    git(checkout, "switch", "-C", "homebear-branding", candidate);
    const result = run("20261125.5", "2026.12.2", "schedule");
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(output, "utf8")).toContain("sha=");
    expect(git(checkout, "rev-parse", "HEAD^")).toBe(candidate);
    expect(readFileSync(join(checkout, "Dockerfile.core"), "utf8")).toContain(
      "home-assistant:2026.12.2@sha256:"
    );
  });

  it("uses Core's pinned frontend even when a newer standalone frontend exists", () => {
    const { checkout, output, target, git, run } = fixture();
    const upstream = join(checkout, "..", "upstream");
    writeFileSync(join(upstream, "pyproject.toml"), 'version = "20261125.7"\n');
    git(upstream, "commit", "-am", "Frontend ahead of stable Core");
    git(upstream, "tag", "20261125.7");
    const result = run("20261125.5", "2026.12.2", "schedule");
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(output, "utf8")).toContain("sha=");
    expect(git(checkout, "rev-parse", "HEAD^^")).toBe(target);
    expect(readFileSync(join(checkout, "pyproject.toml"), "utf8")).toContain(
      'version = "20261125.5"'
    );
  });
});

describe("approved candidate release", () => {
  it("promotes and tags only the tested SHA even if the candidate branch has changed", () => {
    const { checkout, origin, git, run, promote } = fixture();
    expect(run().status).toBe(0);
    const tested = git(checkout, "rev-parse", "HEAD");
    writeFileSync(join(checkout, "untested.txt"), "not approved\n");
    git(checkout, "add", ".");
    git(checkout, "commit", "-m", "Unapproved change");
    git(checkout, "push", "origin", "HEAD");
    const result = promote(tested);
    expect(result.status, result.stderr).toBe(0);
    expect(git(origin, "rev-parse", "refs/heads/homebear-branding")).toBe(
      tested
    );
    expect(git(origin, "rev-parse", "refs/tags/myhomebear-2026.12.1")).toBe(
      tested
    );
  });

  it("refuses to overwrite branding changes made while approval was pending", () => {
    const { checkout, origin, git, run, promote } = fixture();
    expect(run().status).toBe(0);
    const tested = git(checkout, "rev-parse", "HEAD");
    git(checkout, "switch", "homebear-branding");
    writeFileSync(join(checkout, "new-branding.txt"), "new work\n");
    git(checkout, "add", ".");
    git(checkout, "commit", "-m", "New branding work");
    git(checkout, "push", "origin", "homebear-branding");
    const current = git(checkout, "rev-parse", "HEAD");
    const result = promote(tested);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("stale info");
    expect(git(origin, "rev-parse", "refs/heads/homebear-branding")).toBe(
      current
    );
    expect(
      git(
        origin,
        "for-each-ref",
        "--format=%(refname)",
        "refs/tags/myhomebear-*"
      )
    ).toBe("");
  });

  it("does not promote or overwrite an existing release tag for another commit", () => {
    const { checkout, origin, source, git, run, promote } = fixture();
    expect(run().status).toBe(0);
    const tested = git(checkout, "rev-parse", "HEAD");
    git(checkout, "tag", "myhomebear-2026.12.1", source);
    git(checkout, "push", "origin", "refs/tags/myhomebear-2026.12.1");
    const result = promote(tested);
    expect(result.status).not.toBe(0);
    expect(git(origin, "rev-parse", "refs/heads/homebear-branding")).toBe(
      source
    );
    expect(git(origin, "rev-parse", "refs/tags/myhomebear-2026.12.1")).toBe(
      source
    );
  });

  it("can resume dispatch after promotion and tagging already succeeded", () => {
    const { checkout, origin, git, run, promote } = fixture();
    expect(run().status).toBe(0);
    const tested = git(checkout, "rev-parse", "HEAD");
    expect(promote(tested).status).toBe(0);
    const result = promote(tested);
    expect(result.status, result.stderr).toBe(0);
    expect(git(origin, "rev-parse", "refs/heads/homebear-branding")).toBe(
      tested
    );
    expect(git(origin, "rev-parse", "refs/tags/myhomebear-2026.12.1")).toBe(
      tested
    );
  });
});

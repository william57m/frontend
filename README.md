# myhomebear Frontend

This is the myhomebear fork of the [Home Assistant](https://home-assistant.io)
frontend. The branding changes are rebased onto each new upstream release,
keeping the frontend matched to its corresponding Home Assistant Core version.
It is not an official Home Assistant or Open Home Foundation product.

## Branding

The product name is defined in [branding.json](src/resources/branding.json).
Page titles, application-name metadata, the sidebar, and About use it directly.
The translation build applies it to product references after locale merging and
before hashing, preserving translation keys, placeholders, and named upstream
services. Cloud service copy and upstream attribution remain unchanged.
Product-specific locale overrides, such as [fr.json](src/translations/fr.json),
use the English key structure and are merged after downloaded translations,
including regional translations, before branding and hashing. Translation
downloads do not overwrite these tracked files.
During app development, changing the product name also rebuilds translated
product references. Restart the development server to regenerate HTML titles
and metadata after a rename.
Named installation types, hardware, and technical protocol identifiers remain
upstream names. Some specialized screens still contain hardcoded upstream text.
The supplied homebear bear/house symbol replaces the launch, login, onboarding,
and in-app logo, favicons, pinned-tab mask, and installed-app icons.
Transparent [green](public/static/images/homebear-logo-light.svg) and
[white](public/static/images/homebear-logo-dark.svg) SVGs preserve the supplied
geometry with its traced white background removed. The
[adaptive SVG](public/static/images/homebear-logo.svg) follows the system color
scheme on static pages; the launch screen and in-app logo follow the applied
Home Assistant theme once it is available. App icons use a white background;
maskable icons keep the entire mark inside the central safe circle.
Windows tiles use a white mark on transparent PNGs with a brand-green tile color.
Favicons fit the mark to the full canvas height without stretching, leaving
only the side space required by its taller-than-wide proportions.
When changing artwork, regenerate all raster sizes in `public/static/icons/`
and keep the standalone landing page's matching assets in sync.
The sidebar wordmark uses the website's Sofia Pro Soft Medium font, bundled
locally for offline use, with the same browser-synthesized bold styling.
This commercial font is included with the product owner's confirmation of
redistribution rights; retain the applicable license when distributing builds.
The launch-screen Foundation lockup is removed; About retains upstream credits.
The loading logo slightly grows and restores its lower bar, then its upper bar,
without fading or changing colors. The bear and house remain still.
Reduced-motion preferences disable the animation.

The [Homebear theme](themes/homebear.yaml) is bundled into the frontend and
applies to all users without backend theme installation. Profile appearance
settings expose only Auto, Light, and Dark. Previous theme/color choices are
ignored, while the saved mode is preserved. Recovery and safe mode retain their
upstream diagnostic colors. Explicit dashboard/card theme overrides remain
available.

The login page uses the same bundled theme, following the system's light or dark
mode. Its help button is hidden, with the original link and code retained.
Onboarding also hides the vision/community/app links, help link, and Home
Assistant Link backup option. Their components, links, and handlers are retained;
local backup upload remains available.
The Settings dashboard tip is hidden, with its content and handlers retained.
The dashboard section keeps its own bottom spacing independently of the tip.

This repository does not change Core's PWA manifest, backend-provided text,
native Companion Apps, Supervisor, or OS update channels.
Those require separate integration work. Do not ship this frontend
with arbitrary Core versions: use the corresponding upstream frontend release,
apply the branding changes, and validate before publishing a new product build.

[![Screenshot of the frontend](https://raw.githubusercontent.com/home-assistant/frontend/master/docs/screenshot.png)](https://demo.home-assistant.io/)

- [View demo of Home Assistant](https://demo.home-assistant.io/)
- [More information about Home Assistant](https://home-assistant.io)
- [Frontend development instructions](https://contributors.home-assistant.io/frontend/development/)

## Development

- Initial setup: `script/setup`
- Development: [Instructions](https://contributors.home-assistant.io/frontend/development/)
- Production build: `pnpm build`
- Gallery: `cd gallery && script/develop_gallery`

## Core image

[Dockerfile.core](Dockerfile.core) layers the branded frontend onto the official
Core image, pinned by version and digest. It replaces only the frontend Python
package; Core and its dependencies remain unchanged. The frontend package keeps
the upstream version required by Core's exact dependency pin. Use a distinct image
tag for each product build; the example below is a local ARM64 test image.

Stop any running frontend development server before building. Fetch translations
first (the setup task may request GitHub authorization); otherwise a local build
can silently include English only. Check that the generated frontend contains
the expected languages before packaging.

For the commands below, replace `YYYY.M.P` with the Core version pinned in
[Dockerfile.core](Dockerfile.core). Published image versions match the original
Core version exactly; only one release can be published per Core version.

```bash
CORE_VERSION="YYYY.M.P"
MYHOMEBEAR_VERSION="${CORE_VERSION}"

node_modules/.bin/gulp setup-and-fetch-nightly-translations
SKIP_FETCH_NIGHTLY_TRANSLATIONS=1 pnpm build
python3 -m pip wheel --no-deps --wheel-dir dist .
docker build --platform linux/arm64 -f Dockerfile.core \
  --build-arg MYHOMEBEAR_VERSION="${MYHOMEBEAR_VERSION}" \
  -t "myhomebear-core:${MYHOMEBEAR_VERSION}" dist
```

Only the contents of `dist/` are sent as the Docker build context. BuildKit mounts
the wheel during installation without keeping an extra wheel copy in the image.
The image inherits upstream startup behavior and uses `/config` for persistent
configuration. Do not mount an existing installation's configuration for a smoke
test; use a separate, empty configuration instead.

For each upstream update, match Core to its required frontend version, rebase the
branding changes, and update the base version/digest and wheel filename in
[Dockerfile.core](Dockerfile.core), keeping the package version in
[pyproject.toml](pyproject.toml) consistent, before rebuilding and testing.
A local build does not publish an image, install
it on HAOS, or configure a vendor update channel.

### Preparing upstream Core and frontend updates

[Prepare myhomebear update](.github/workflows/myhomebear-upstream.yaml)
checks the latest upstream frontend release daily at 07:23 UTC. If that release
is already included in `homebear-branding`, the scheduled run stops without
building anything. Run **Actions > Prepare myhomebear update > Run workflow**
to force a fresh candidate and preview, even when already current. The optional
frontend version input selects a specific upstream release.

After detecting the frontend release, preparation resolves the latest stable Core
and verifies that it requires exactly that frontend version. If the frontend is
ahead of stable Core, or the selected version does not match, preparation fails
explicitly rather than building an incompatible image. It does not search older
Core releases for a match.

The workflow must be committed and pushed before use. For the daily schedule,
set the repository's default branch to `homebear-branding` in GitHub settings:
GitHub runs scheduled workflows only from the default branch. Manual runs can
select `homebear-branding` once the workflow is available on the default branch.
The workflow needs permission to write repository contents and dispatch Actions
workflows. In **Settings >
Environments**, configure the `myhomebear-update` environment with your account
as a **Required reviewer** and disable administrator bypass. Leave **Prevent
self-review** disabled if you need to approve runs you started yourself. An
environment name alone does not require approval; promotion fails explicitly
if no required reviewers are configured.

Each update rebases a copy of `homebear-branding` onto the required frontend
release in `homebear-update/core-<core-version>-<source-commit>`, then commits the
matching base version, multiarchitecture image digest, local version label, and
wheel filename in [Dockerfile.core](Dockerfile.core). The image must support both
`linux/amd64` and `linux/arm64`. Builds retain immutable pins: they never use a
floating `latest` tag. Use a manual run for Core-only updates when the required
frontend version has not changed.

The update workflow owns frontend detection, preview instructions, and approval.
It runs frontend CI against the exact candidate, then calls the shared
[Core build workflow](.github/workflows/myhomebear-build.yaml) to use the normal production
frontend package build and bundle-size checks instead of a duplicate CI test
build. It builds Core on a native ARM64 runner, runs the same package and HTTP
startup smoke tests as a stable release, and publishes only a private test tag:
`<core-version>-preview-<candidate-sha-prefix>-<workflow-run-id>-arm64`.
This Linux ARM64 container runs on Apple Silicon Macs, including M4, using Docker
Desktop. Preview mode never publishes the stable or multiarchitecture tags.
Its image version label is the matching Core version, allowing the tested image
to be promoted without rebuilding it.

Only after the tested image has been pushed, its registry digest confirmed, and
its provenance saved, the update workflow's **Mac preview image ready** summary includes copy-paste Docker pull/run
commands, the local URL, and log/stop/start commands. The commands pin the
published digest and use a candidate-specific container name and configuration
volume, keeping your existing installation untouched. If port 8123 is already
in use, follow the summary's alternate-port instructions. Private GHCR images
require local Docker registry authentication with read access to the package.
No local frontend checkout or build is needed.

The preparation summary still links to the candidate branch and comparison.
An existing candidate
for the same release and source commit is never overwritten; subsequent runs
reuse its exact commit and run CI again before offering approval. Conflicts
fail explicitly and list the affected files without pushing a partial rebase.

Review the changes, wait for the preview image, and test it locally before
releasing the candidate. After CI succeeds, the **Approve and release candidate**
job waits for approval. In the workflow run, select **Review deployments**,
select `myhomebear-update`, then **Approve and deploy**. GitHub calls this a
deployment approval. This job atomically promotes the exact tested commit to
`homebear-branding` and creates `myhomebear-<core-version>`, then starts
**Release myhomebear Core** on that tag. For example, approving Core `2026.12.1`
creates `myhomebear-2026.12.1` and starts publishing the image version
`2026.12.1`. It does not deploy to an appliance.

A rebase rewrites commit IDs: promotion uses an explicit `--force-with-lease`
against the original source commit, not a blind force push. If the branding
branch changed while approval was pending, neither the branch nor the release
tag is updated; prepare a new candidate instead. An existing tag pointing to a
different commit also blocks both updates. Branch and tag rules must permit
these updates by the workflow. No pull request is created. The workflow
remains active while awaiting approval, so later scheduled checks wait until the
pending run is approved, rejected, or cancelled.

Preparation does not publish anything; the preview publishes only its isolated
test image, without promoting the branch or creating a release tag. The approval
job cannot start before the preview succeeds. Approval starts the separate stable
release workflow, whose image package/startup checks must succeed before
shipping. Check **Release myhomebear Core** for publication results: a successful
update workflow means the release was requested, not that images are ready.
Tags pushed with `GITHUB_TOKEN` do not trigger another workflow automatically,
so the approval job explicitly uses `workflow_dispatch` on the new tag.

### Tagged releases

[Release myhomebear Core](.github/workflows/myhomebear-release.yaml) builds and
publishes `linux/arm64` and `linux/amd64` images to
`ghcr.io/william57m/myhomebear-core` when a tag matching
`myhomebear-YYYY.M.P` is pushed by a user, or when dispatched on that tag by the
approval job. Normally, approving a candidate is sufficient; no manual tag is
needed. To publish a manually reviewed commit without the update workflow:

```bash
git tag -a "myhomebear-${MYHOMEBEAR_VERSION}" \
  -m "myhomebear Core ${CORE_VERSION}"
git push origin "myhomebear-${MYHOMEBEAR_VERSION}"
```

Commit and push the workflow, Dockerfile, and intended frontend changes before
tagging. Review and understand the tagged changes before publishing. The workflow
does not create commits, tags, or GitHub Releases itself; the update workflow's
approval job creates the release tag.

If promotion and tagging succeeded but dispatch failed, rerun the failed approval
job, or dispatch the release directly without changing the tag. Set
`UPSTREAM_RUN_ID` to the original update run's numeric ID from its Actions URL:

```bash
gh workflow run myhomebear-release.yaml --repo william57m/frontend \
  --ref "myhomebear-${MYHOMEBEAR_VERSION}" \
  --field "preview-run-id=${UPSTREAM_RUN_ID}"
```

One-time repository setup:

1. Enable GitHub Actions in this fork.
2. In the existing GHCR package's **Package settings > Manage Actions access**,
   grant `william57m/frontend` **Write** access. The workflow uses its temporary
   `GITHUB_TOKEN` with `packages: write`; no personal publishing token is needed.
3. Keep the package private. The workflow does not change its visibility.
4. The default token is also used to fetch public upstream translation artifacts.
   If GitHub denies cross-repository artifact access, add an Actions secret named
   `UPSTREAM_TRANSLATIONS_TOKEN` with read access to the official frontend's
   Actions artifacts. Translation failures stop the release rather than silently
   publishing English only.

The workflow first calls the existing [CI workflow](.github/workflows/ci.yaml)
on the exact tagged commit. Its dependency, lint, formatting, TypeScript, Lit,
license, map sprite, and unit-test checks must pass before packaging can start.
The CI test build is skipped for this release path: the shared build workflow
validates the tag against the digest-pinned Core base and frontend package version.
After candidate approval, it downloads the original preview's frontend package
and verifies the source commit, Core/frontend versions, base image, original run,
image digest, and wheel checksum. It reuses the exact tested ARM64 image digest,
builds AMD64 from the same wheel, and reruns the package/startup checks on both.
It does not rebuild the frontend or fetch newer translations during promotion.
If the preview artifacts have expired or fail verification, release fails;
prepare a fresh preview instead of silently publishing a different build.

A user-pushed tag, or manual dispatch without `preview-run-id`, instead
uses the upstream [script/release](script/release) process to build both modern
and legacy frontend bundles and package the Python wheel and source archive.
The same entrypoint bundle-size check runs against that production build before
the package is uploaded. Normal CI runs still include their own build and
bundle-size check. Browser E2E and backend tests are not added to this release.
A matrix builds or reuses and tests Core on separate native ARM64 and AMD64
runners. Both use the same verified wheel and pinned multiarchitecture base
image. Before pushing each architecture image, the workflow checks its platform,
Core's exact frontend dependency, branded HTML, translations, compressed bundles,
and HTTP startup using an isolated test configuration.

The example publishes:

```text
ghcr.io/william57m/myhomebear-core:<core-version>
```

This is one multiarchitecture tag: Docker and Supervisor automatically select
the image for the host. It covers:

- Raspberry Pi 5 with a 64-bit OS: `linux/arm64`.
- Apple Silicon Mac with Docker Desktop: `linux/arm64`.
- Intel Mac with Docker Desktop: `linux/amd64`.
- Typical Intel/AMD Proxmox VM or Linux host: `linux/amd64`.

macOS uses Docker's Linux VM; there is no native macOS Core container. An HAOS VM
uses the guest's architecture. This builds Core containers, not HAOS SD-card
images, macOS applications, or Proxmox `.qcow2` installers. For a local Intel/AMD
build, change the example's `--platform` to `linux/amd64`.

The workflow also publishes explicit `:<core-version>-arm64` and
`:<core-version>-amd64` tags. The combined tag is published only
after both architecture jobs pass. If one fails, a tested architecture tag may already
exist, but the combined release tag is not published. Rerunning failed jobs can
finish the release. Do not rerun successful publication jobs: existing image
tags cannot be overwritten through this pipeline.

Core's Python version and the frontend package version remain at their matched
upstream versions. The image's `io.hass.version` label is set to the Core
version `${MYHOMEBEAR_VERSION}`, matching the combined registry tag. Always use
that combined version with Supervisor rather than an architecture-suffixed tag.
Supervisor uses the label to record the installed image and select its tag on
restart.
Simply changing the registry tag without changing this label is not sufficient.

The workflow refuses to overwrite an existing image tag, including on reruns.
This naming scheme does not support branding-only rereleases of the same Core
version. Such changes must wait for the next Core release; do not overwrite a
published version. Existing older `.postN` images are left untouched. Protect
the `myhomebear-*` tags with
a GitHub tag ruleset and limit package write access; the pipeline's check does
not make GHCR itself immutable. No mutable `latest` tag is published.

The Actions run retains the frontend wheel and source archive, a wheel SHA-256 checksum, release
version/base-image metadata, and the upstream translation artifact identity.
The image includes source-repository and commit labels, and its registry digest
is recorded in the run summary. Translation inputs come from the latest official
nightly artifact at build time, so the commit alone does not fully determine
those inputs; use the recorded artifact identity when auditing a release.

On a backed-up test HAOS installation with GHCR pull credentials configured,
set `MYHOMEBEAR_VERSION` to the published Core version you want to install:

```bash
ha core options --image ghcr.io/william57m/myhomebear-core
ha core update --version "${MYHOMEBEAR_VERSION}" --backup
```

Changing the image version label has been checked against Supervisor's version
handling, but each release still needs a real HAOS update/restart/rollback test.
This workflow's container smoke test is not a substitute for that device test.

### Production scope

Layering a branded frontend onto a matching, digest-pinned official Core image
avoids rebuilding the entire backend and keeps upstream startup behavior. It is
a suitable packaging foundation, not a complete appliance release system:

- Stock Supervisor still discovers upstream Home Assistant releases. Vendor
  revisions require explicit installation until a vendor update feed is built.
  Do not enable unattended Core updates against the private repository.
- Validate updates, backups, rollback, and hardware behavior on representative
  HAOS devices before customer rollout. Keep previous images available; Core
  downgrades may also require restoring a compatible configuration/database.
- Customers need scoped registry pull credentials. Do not distribute a personal
  GitHub token or bake registry credentials into an image.
- For a commercial fleet, add release approvals/staged rollout, image signing
  and vulnerability/dependency checks, a security maintenance policy, and
  retained release inputs. Review upstream notices and the commercial font's
  redistribution license.
- Factory-branded HAOS installation/recovery and a vendor update channel remain
  separate work. The workflow does not modify HAOS or Supervisor.

## Frontend development

### Classic environment

A complete guide can be found at the following [link](https://www.home-assistant.io/developers/frontend/). It describes a short guide for the build of project.

## License

Home Assistant is open-source and Apache 2 licensed. Feel free to browse the repository, learn and reuse parts in your own projects.

We use [BrowserStack](https://www.browserstack.com) to test Home Assistant on a large variety of devices.

[![Home Assistant - A project from the Open Home Foundation](https://www.openhomefoundation.org/badges/home-assistant.png)](https://www.openhomefoundation.org/)

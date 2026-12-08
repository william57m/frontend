# myhomebear Frontend

This is the myhomebear fork of the [Home Assistant](https://home-assistant.io)
frontend, based on release `20261125.4` for Home Assistant Core `2026.12.0`.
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
native Companion Apps, container images, Supervisor, or OS update channels.
Those require separate packaging/integration work. Do not ship this frontend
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

## Frontend development

### Classic environment

A complete guide can be found at the following [link](https://www.home-assistant.io/developers/frontend/). It describes a short guide for the build of project.

## License

Home Assistant is open-source and Apache 2 licensed. Feel free to browse the repository, learn and reuse parts in your own projects.

We use [BrowserStack](https://www.browserstack.com) to test Home Assistant on a large variety of devices.

[![Home Assistant - A project from the Open Home Foundation](https://www.openhomefoundation.org/badges/home-assistant.png)](https://www.openhomefoundation.org/)

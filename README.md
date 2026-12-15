# Mediatheka website

The Website workflow builds the current `Mediatheka/Mediatheka` main branch on each push to this site's main branch. Run the workflow manually on main to update the screenshots after an application change without editing the website. The build log records the application commit.

In the website repository's Settings → Pages, select **GitHub Actions** as the deployment source before enabling the workflow. Only the deploy job has Pages write access. It publishes the generated `_site` artifact without writing back to either repository.

## Preview locally

Use Node.js 24 and a sibling checkout of Mediatheka. Run these commands from the website root.

```fish
npm ci --prefix ../Mediatheka/frontend
npm ci --prefix tools
tools/node_modules/.bin/playwright-core install --only-shell chromium
bash tools/build.sh ../Mediatheka
python3 -m http.server 8080 --bind 127.0.0.1 --directory _site
```

The build renders the checked-out frontend against its loopback fixture server. The sample library uses [credited demo media](CREDITS.md). Chromium checks four views on desktop and mobile in both themes, then renders the social preview from the gallery. Failed captures stop deployment.

The tracked images support direct static previews. To refresh them after checking a local build, copy the generated WebP files and social preview from `_site/images` to `images`. The app README uses a separate copy of `videos-light.webp` at `docs/videos.webp` in the application repository.

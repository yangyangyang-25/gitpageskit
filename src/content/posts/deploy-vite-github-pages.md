---
title: "Deploy a Vite Static Site to GitHub Pages"
description: "Set the base path in vite.config, build to a clean output directory, and publish through the Pages artifact workflow."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Static Site Deployments"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Deploy a Vite Static Site to GitHub Pages"
seoDescription: "Set the base path in vite.config, build to a clean output directory, and publish through the Pages artifact workflow."
---

Vite assumes the site is served from the domain root. GitHub Pages serves a project site from a subpath. That single mismatch produces the most common Vite deployment failure: a blank page with a console full of 404s for `/assets/...`.

This tutorial configures the base path correctly, handles the two other settings that matter, and verifies the output before deploying.

## Prerequisites

- A Vite project that builds locally
- A GitHub repository with Actions enabled
- Node 20 or newer

## Set `base` from the repository name

Vite's `base` option prefixes every generated asset URL. For a project site it must equal the repository path with a trailing slash.

```js
// vite.config.js
import { defineConfig } from "vite";

export default defineConfig({
  base: "/my-site/"
});
```

Three details cause problems.

The trailing slash is required. `base: "/my-site"` produces asset URLs like `/my-siteassets/app.js`, which 404.

For a user site or a custom domain, `base` should be `/`. Leaving the repository prefix in place after attaching a domain breaks every asset.

The value is case-sensitive on the host. A repository named `My-Site` produces a path with that case, and `/my-site/` will not match.

## Build and inspect the output

Before deploying, confirm the built HTML references the prefixed paths.

```bash
npm run build
grep -o 'src="[^"]*"' dist/index.html | head -5
```

Every path should begin with `/my-site/`. If they begin with `/assets/`, the config change did not take effect — usually because the file is `vite.config.ts` and the edit went into a stray `vite.config.js`, or because a framework wrapper supplies its own config.

Check the output directory name as well. Vite defaults to `dist`; some templates change it to `build` or `public`. The workflow's `path` must match.

## Handle client-side routing if you have it

A single-page app that routes on the client will 404 on a deep link, because Pages looks for a file at that path and finds none.

Two options exist and neither is ideal.

Copy `index.html` to `404.html` during the build, so Pages serves the app shell for unknown paths. This works and it means every missing URL returns 200, which is a soft 404 for search engines.

Or generate real HTML files per route at build time. That requires either a static site generator or a prerender step, and it is the correct answer for a content site.

For a content site, the second option is the one to choose. A Vite app with client-side routing is the wrong shape for pages that need to be indexed individually.

```bash
# Check whether the build produced real routes or a single shell
find dist -name "index.html" | wc -l
```

One file means every route shares the shell. More than one means routes were prerendered.

## Write the workflow

```yaml
name: deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

`actions/configure-pages@v5` reads the repository's Pages configuration and exposes the base path, which is useful when the base is derived from the repository rather than hardcoded.

## Add `.nojekyll` to the public directory

Vite copies `public/` into the output verbatim, so a `.nojekyll` file there ends up in the published root.

```bash
touch public/.nojekyll
npm run build
ls dist/.nojekyll
```

Without it, a directory starting with an underscore is not published. Vite's default output does not use one, but plugins and asset configurations sometimes do.

## Decide whether the app should be a single page at all

Vite is a build tool, not an architecture. The same configuration serves a single-page application and a multi-page static site, and the choice determines whether the deployment works on Pages.

A single-page app routes on the client. Every URL returns the same HTML shell, which means every URL has the same title, the same description, and the same canonical. For a content site that is a defect: search engines see one page with many URLs.

A multi-page build emits one HTML file per route. Each has its own metadata, and Pages serves it directly. That is the shape a content site needs.

```js
// Multi-page entry points
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        about: "about/index.html"
      }
    }
  }
});
```

If the project is genuinely an application — a dashboard, a tool — the single-page shape is correct and Pages can host it with the `404.html` fallback. If it is a publication, use a generator that emits real pages.

## Treat the preview URL as a different environment

A preview deployment from a pull request is served from a hostname that is not the production domain. If the build embeds the origin at build time, the preview will contain production URLs, and any absolute link will point at the live site rather than the preview.

That is fine for reading and wrong for testing a canonical change. When verifying origin-dependent behaviour, use the production deploy after review rather than the preview.

## Check the asset size before the first deploy

A Vite build that includes a large dependency produces a bundle that is technically correct and slow. Look at the output before publishing.

```bash
du -sh dist
find dist/assets -type f -size +200k -exec ls -lh {} +
```

Anything above a few hundred kilobytes in a single file is worth investigating, because it will be on the critical path for every page that imports it.

<figure class="evidence-figure"><img src="/images/evidence/deploy-vite-github-pages/evidence.png" alt="Vite build output showing generated assets and prefixed paths"><figcaption>Recorded build for this site. The generated asset paths carry the configured base, which is the single setting that determines whether a project site loads its own JavaScript.</figcaption></figure>

## Verification

After the deploy, open the site and confirm four things. The page renders rather than showing a blank body. The console shows no 404s for assets. A deep link either returns a real page or is known to be a client route. And the site is served from the expected path.

Then check the built HTML one more time for a path that starts with `/assets/` instead of the base. That is the failure that looks like a build problem and is a configuration problem.

## Limitations and recommendation

Vite produces a static bundle, so anything requiring a server — API routes, form handling, server-side redirects — is out of scope. Pages does not provide those either.

The recommendation is to set `base` from the repository name, verify it in the built HTML rather than in the dev server, and prefer prerendered routes over a client-side router for anything that needs to be indexed.

Continue with [fixing base path problems](/blog/github-pages-base-path/) and [verifying build output before deploy](/blog/github-pages-build-output/).

---
title: "Deploy Astro to GitHub Pages Correctly"
description: "Configure the artifact workflow, base path, and custom domain so an Astro build serves every asset from the right URL."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Static Site Deployments"
articleType: "pillar"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Deploy Astro to GitHub Pages Correctly"
seoDescription: "Configure the artifact workflow, base path, and custom domain so an Astro build serves every asset from the right URL."
---

GitHub Pages has three constraints that determine whether an Astro deployment works: it serves from a fixed path shape, it does not let you set response headers, and it has no redirect engine. Each of those is manageable, and each produces a specific failure when ignored.

This guide covers the deployment end to end, in the order the decisions have to be made: URL shape, build configuration, workflow, domain, and verification.

## Decide the URL shape before the build

GitHub Pages serves two shapes, and the difference determines the `base` value in the Astro config.

A user or organisation site is served at `https://username.github.io/` from a repository named `username.github.io`. Base is `/`.

A project site is served at `https://username.github.io/repository/` from any other repository. Base is `/repository`.

```js
// astro.config.mjs — project site
import { defineConfig } from "astro/config";
export default defineConfig({
  site: "https://username.github.io",
  base: "/repository",
  trailingSlash: "always"
});
```

Getting this wrong produces the most recognisable failure on GitHub Pages: the homepage loads as unstyled HTML and every image is a broken icon. The markup asked for `/_astro/style.css` while the file is at `/repository/_astro/style.css`.

With a custom domain attached, the base becomes `/` again even though the repository name has not changed. That switch is the second most common cause of a broken deploy, and it happens at the moment a site starts working — which makes it easy to attribute to the domain rather than the config.

## Use the artifact workflow, not a publish branch

The modern approach builds an artifact and deploys it, without committing output to a branch. That keeps the repository history clean and removes the class of failure where the build output and the source disagree.

```yaml
name: deploy
on:
  push:
    branches: [main]
  workflow_dispatch:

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

Four details are load-bearing. `permissions.pages: write` and `id-token: write` are required by the deploy action, and omitting them produces an error message that does not mention Pages. `actions/configure-pages@v5` supplies the base path metadata the artifact needs. `concurrency` prevents two pushes from racing. And the `environment` block is what surfaces the deployed URL in the run summary.

## Point the repository at Actions, not a branch

In repository settings, Pages must be configured to deploy from GitHub Actions. If it still says "deploy from a branch," the artifact workflow runs successfully, reports a URL, and the site continues serving the old branch content.

The tell is specific: a green run, a deployment step that prints a URL, and a site that shows yesterday's content. Check the Pages source before debugging anything else, because no amount of rebuilding fixes a misdirected deployment.

## Keep base-relative paths out of components

Any absolute path written into a component breaks when the base changes. Build paths from `import.meta.env.BASE_URL`, which Astro populates from the config.

```astro
---
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
---
<img src={`${base}/images/evidence/example.png`} alt="Example artifact" width="1200" height="675" />
```

The same applies to canonical URLs, which must include the base for a project site. Building them from `Astro.url` alone produces a canonical that omits the repository prefix and therefore points at a 404.

## Attach the custom domain in the right order

The sequence that avoids a certificate warning:

Add the domain in repository settings first, which writes a `CNAME` file into the published output. Create the DNS records second. Wait for the DNS check to pass. Enable HTTPS enforcement last.

Reversing the order requests a certificate for a hostname that does not yet resolve, and the resulting warning persists until the certificate is reissued.

```bash
dig +short example.com A
dig +short www.example.com CNAME
```

Four `A` records for the apex pointing at GitHub's addresses, or a `CNAME` for `www` pointing at `username.github.io`. Proxying through a CDN is compatible once the certificate exists; it interferes with issuance.

## Handle the `.nojekyll` requirement

GitHub Pages runs published files through Jekyll unless a `.nojekyll` file exists at the root. Jekyll ignores directories whose names begin with an underscore, which is exactly what Astro emits for assets.

The symptom is distinctive and easy to misdiagnose: the HTML returns 200, the page renders as unstyled text, and every asset under `_astro/` returns 404. That looks identical to a base path problem and has nothing to do with it.

```bash
touch public/.nojekyll
```

Adding the file to `public/` copies it into the build output, where Pages reads it. Confirm after a deploy:

```bash
curl -sI https://example.com/.nojekyll | head -1
```

A 200 means the file is published. A 404 means it is missing or the deployment predates it.

## Keep the build reproducible

A deployment is only verifiable if the same commit produces the same output. Three settings make that true.

Pin the Node version in `.nvmrc` and reference it from the workflow, so CI and local builds agree.

Use `npm ci` rather than `npm install`, so the lockfile is authoritative and a mismatch fails the build instead of silently updating it.

Commit the lockfile. A repository without one produces a different dependency tree on every install, which makes a build failure impossible to reproduce.

```bash
npm ci --dry-run
git status --short package-lock.json
```

The second command should print nothing after a clean install. A modified lockfile means the install changed dependency resolution, which is a change that should be committed deliberately rather than discovered in CI.

## Check the artifact size before blaming the build

Pages has a published site limit of 1 GB, and an artifact that approaches it usually does so because of images. A build that succeeds locally and fails to publish is often not a build failure at all but an artifact that exceeded a limit.

```bash
du -sh dist
find dist -type f -size +500k -exec ls -lh {} + | head
```

The second command lists the individual files large enough to matter. On a content site the answers are almost always images that were never resized, and fixing one of them can cut the artifact by a hundred megabytes.

Check the size after every content push rather than after a failed deploy. The limit is not a cliff you want to discover at the moment you are trying to ship.

## Accept what Pages cannot do

Two limitations shape what a site can be.

No custom response headers means no `Content-Security-Policy`, no `Strict-Transport-Security` you control, and no per-path cache policy. Hashed assets and HTML share whatever GitHub sends.

No redirect file means consolidating URLs requires meta-refresh HTML pages at the old paths, or a proxy in front. A site that removes articles regularly should know this before choosing Pages.

Both limitations are acceptable for a site with a stable URL structure and no security-header requirement. They are disqualifying for a site that needs either.

## Record the deployed commit somewhere durable

The workflow's run list is a temporary record. Writing the commit into a file in the repository, or into the run summary, means the answer to "which commit is live" survives the retention window. That matters when a bug report arrives two weeks after the deploy that introduced it, and the run has already been cleaned up.

A single line in a release note is enough. The value is not the file but the habit of writing it before closing the laptop.

## Verification

A green workflow means the artifact uploaded. Four checks confirm the site actually serves it.

```bash
curl -sI https://example.com/ | head -8
curl -s https://example.com/blog/example-article/ | grep -o "<title>[^<]*</title>"
curl -s https://example.com/blog/example-article/ | grep -o 'rel="canonical" href="[^"]*"'
curl -sI https://example.com/missing-path/ | head -1
```

The first shows status and headers. The second confirms content. The third confirms the canonical uses the custom domain rather than the `github.io` hostname. The fourth confirms a missing path returns 404 rather than the homepage — a soft 404 hides broken links indefinitely.

<figure class="evidence-figure"><img src="/images/evidence/deploy-astro-github-pages/evidence.png" alt="Astro build output showing generated routes before a GitHub Pages deployment"><figcaption>Recorded build for this site. The route list is produced before the artifact is uploaded, so a route missing here will be missing in production regardless of the deployment status shown in Actions.</figcaption></figure>

## Limitations and recommendation

GitHub Pages is the cheapest option and the least configurable. It suits a documentation site, a personal blog, or a project page whose URLs will not change.

The recommendation is to decide the final domain before the first indexed page and to build every URL from one helper. Moving from a project site to a custom domain is a migration rather than a setting: every canonical, sitemap entry, and absolute URL changes at once.

Continue with [fixing 404 errors on GitHub Pages](/blog/github-pages-404-fix/) and [understanding the Actions workflow](/blog/github-pages-actions-workflow/).

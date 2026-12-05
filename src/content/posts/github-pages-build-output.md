---
title: "Verify Build Output Before GitHub Pages Deploy"
description: "Check routes, asset paths, canonical tags, and file sizes in dist so a deployment never publishes a broken build."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Static Site Deployments"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Verify Build Output Before GitHub Pages Deploy"
seoDescription: "Check routes, asset paths, canonical tags, and file sizes in dist so a deployment never publishes a broken build."
---

A deploy publishes whatever is in the output directory. If that directory is missing a route, has root-relative assets, or contains a stale canonical, the deployment succeeds and the site is wrong.

Five checks on `dist` catch almost all of it, and they run in under a minute.

## Prerequisites

- A build that completes
- A shell in the repository root
- Knowledge of the intended base path

## Check 1: the expected routes exist

```bash
npm run build
find dist -name "index.html" | sed 's|dist||;s|index.html||' | sort | head -20
```

Compare the list against what the site should publish. A missing article means a draft flag, a collection glob, or a `getStaticPaths` filter. A missing archive means a route file was not generated.

The check is a comparison, not a judgement: you need to know the expected count. For a content site that is published articles plus static pages plus intended archives.

```bash
echo "routes: $(find dist -name 'index.html' | wc -l)"
```

## Check 2: every asset path carries the base

This is the check that prevents the most visible failure.

```bash
grep -o 'href="/[^"]*"' dist/index.html | head -5
grep -o 'src="/[^"]*"' dist/index.html | head -5
```

For a project site served from `/repo/`, every path should begin with `/repo/`. A path that starts with `/_astro/` or `/assets/` will 404 in production.

The same check applies to CSS-internal URLs, which is easy to miss:

```bash
grep -o 'url([^)]*)' dist/assets/*.css | head -5
```

A font referenced as `/fonts/inter.woff2` inside the stylesheet has the same problem as an asset in the HTML, and it is invisible until the page renders in the wrong typeface.

## Check 3: the canonical matches the intended origin

```bash
grep -o 'rel="canonical" href="[^"]*"' dist/index.html | head -1
grep -o 'rel="canonical" href="[^"]*"' dist/blog/*/index.html | head -3
```

Every canonical should use the production origin, including the base path for a project site. A canonical pointing at `localhost` or at the `github.io` hostname when a custom domain is configured is a defect that survives the deploy.

```bash
grep -rl "localhost" dist --include="*.html" | head
```

That command finding anything means the build read a development value. It is worth running on every build, because the value comes from an environment variable that CI may not set.

## Check 4: the sitemap and feed match the route list

```bash
grep -c "<loc>" dist/sitemap-0.xml
grep -o "<item>" dist/rss.xml | wc -l
```

Both should equal the published article count plus intended static pages. A sitemap that is much larger than the route list advertises URLs that will 404; a sitemap that is smaller omits pages that exist.

For a project site, confirm the sitemap URLs include the base path:

```bash
grep -o "<loc>[^<]*" dist/sitemap-0.xml | head -3
```

## Check the HTML size before the asset size

A page's HTML should be small. When it is not, the cause is usually inlined CSS, inline SVG icons, or a serialised data blob for a client-side feature.

```bash
find dist -name "index.html" -exec du -b {} + | sort -rn | head -5
```

Above roughly sixty kilobytes for an article page, something is being inlined that should be a separate cached file. That is a build configuration change and it usually recovers more bytes than any image optimization on the page.

The check also catches a template that renders the full navigation, the full footer, and a full list of related posts on every page — which is legitimate, and worth knowing the cost of.

## Check that no source file leaked into the output

A build that copies a directory wholesale can publish files that were never meant to be public: a draft, a `README`, a `.env` file, or a source map.

```bash
find dist -name "*.map" -o -name ".env*" -o -name "*.md" | head
```

A source map in production is not a security problem by itself, but it publishes your source and adds bytes. A `.env` file in the output is a serious problem, because it contains whatever was in the file at build time.

Add an exclusion to the build or to the artifact upload rather than relying on the directory being clean.

## Check that internal links resolve inside the output

A link audit against `dist` is exact on a static site, because a link resolves only if a file exists.

```bash
grep -rho 'href="/[^"#]*"' dist --include="*.html" | sed 's/href="//;s/"//' | sort -u | while read -r p; do
  [ -f "dist${p%/}/index.html" ] || [ -f "dist$p" ] || echo "MISSING $p"
done
```

Anything printed is a link to a page that will not exist after deployment. On Pages there is no server routing to hide it, so a missing file is a 404 for every reader who follows the link.

## Check 5: the artifact size is plausible

```bash
du -sh dist
find dist -type f -size +500k -exec ls -lh {} + | head
```

A single file above half a megabyte on a content site is usually an unoptimized image. The check is not about the Pages limit — 1 GB is generous — but about what the size says: a 400 MB artifact is a site that will be slow to load and slow to deploy.

Recording the size each build makes a tenfold jump visible immediately.

## Check 6: a 404 page exists and returns the right status

```bash
ls dist/404.html
```

GitHub Pages serves `404.html` for missing paths, with a 404 status. Without the file, visitors get GitHub's generic error page, which offers no navigation back into the site.

Do not confuse this with a fallback that returns 200. A `404.html` is served with a 404 status by Pages; a client-side router that catches all paths returns 200 and produces soft 404s.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-build-output/evidence.png" alt="Build output directory listing generated routes and assets before deployment"><figcaption>Recorded build for this site. The output directory is what gets published, so every check here is a check on the deployed site rather than on the source that produced it.</figcaption></figure>

## Verification

Run all six checks and confirm each produces the expected result rather than an empty output you interpret as success.

Then introduce one deliberate defect — rename a route directory, or change an asset path to the root — rebuild, and confirm the relevant check catches it. A check that has never failed is untested.

## Limitations and recommendation

These checks verify the build, not the host. A correct `dist` can still be deployed to the wrong branch, or served with a stale cache. Post-deploy verification is a separate step.

The recommendation is to script the six checks and run them before the artifact upload. They take seconds, they fail loudly, and each one corresponds to a failure that has actually reached production on some site.

Continue with [the Actions build checklist](/blog/github-actions-static-site-build/) and [fixing 404 errors](/blog/github-pages-404-fix/).

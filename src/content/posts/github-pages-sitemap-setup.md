---
title: "Sitemap Setup for GitHub Pages Sites"
description: "Generate a sitemap that uses the correct base path, submit it, and keep it honest as pages are added and removed."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Static Site Deployments"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Sitemap Setup for GitHub Pages Sites"
seoDescription: "Generate a sitemap that uses the correct base path, submit it, and keep it honest as pages are added and removed."
---

A sitemap on a project site has one extra failure mode: every URL must include the repository prefix. A sitemap that lists `https://username.github.io/blog/post/` while the site is served from `/repo/blog/post/` is advertising 404s.

This tutorial covers generating the file with the right base, verifying the URLs, and keeping it aligned with the actual page set.

## Prerequisites

- A build that produces a sitemap, or the ability to add one
- The correct `site` and `base` values in the framework config
- Access to search console

## Generate from the same origin the site uses

The sitemap must be generated from the same configuration that produces the pages. If the origin is hardcoded in the sitemap plugin and read from config elsewhere, the two will diverge.

```js
// astro.config.mjs
export default defineConfig({
  site: "https://username.github.io",
  base: "/repo",
  integrations: [sitemap()]
});
```

The integration combines `site` and `base` to produce absolute URLs. That is why setting `site` alone is not enough for a project site.

For a custom domain, both change: `site` becomes the domain and `base` becomes `/`.

## Verify the URLs before submitting

```bash
npm run build
grep -o "<loc>[^<]*" dist/sitemap-0.xml | sed 's|<loc>||' | head -5
```

Every URL should begin with the production origin and the base. Two specific defects to look for: a URL missing the base, and a URL pointing at the `github.io` hostname when a custom domain is configured.

```bash
grep -c "localhost" dist/sitemap-0.xml
grep -c "github.io" dist/sitemap-0.xml
```

The first should be zero. The second should be zero if a custom domain is in use, and non-zero otherwise.

## Decide what belongs in the sitemap

A sitemap is an inventory of pages you want indexed. That is not the same as every generated page.

Include articles, static pages, and category archives if they are useful landing pages. Exclude the 404 page, paginated archive pages beyond the first, and tag pages that exist for navigation only.

```js
sitemap({
  filter: (page) => !page.includes("/404") && !page.includes("/tag/")
})
```

The filter is a decision, not a default. Leaving the default includes everything the build generates, which on a site with a loose taxonomy means dozens of thin pages.

## Confirm the count reconciles

```bash
echo "articles: $(ls src/content/posts/*.md* | wc -l)"
echo "sitemap: $(grep -c "<loc>" dist/sitemap-0.xml)"
```

The sitemap count should equal articles plus intended static pages plus included archives. A large gap in either direction is a signal: too many means thin pages are included, too few means pages are missing.

Check the missing case specifically, because it is silent:

```bash
for f in src/content/posts/*.md; do
  slug=$(basename "$f" .md)
  grep -q "/blog/$slug/" dist/sitemap-0.xml || echo "not in sitemap: $slug"
done
```

## Handle the index file

Once a site exceeds the per-file limit, the integration emits a sitemap index that references child files. Both are valid for submission; submit the index.

```bash
ls dist/sitemap*
```

If `sitemap-index.xml` exists, submit that URL rather than `sitemap-0.xml`. Submitting a child file works until a second child appears, at which point half the site is unlisted.

## Check the sitemap is served, not just generated

A file in `dist` is not necessarily a file the host serves. The two failures that apply are a missing `.nojekyll` and a path that the host treats specially.

```bash
curl -sI https://example.com/sitemap-index.xml | head -3
curl -sI https://example.com/sitemap-0.xml | head -3
```

Both should return 200 with an XML content type. A 404 on one and a 200 on the other means the index references a file that was not published — usually because a previous build left the index and a later build produced a different child name.

That mismatch is worth checking after any configuration change to the sitemap plugin, because the index is generated from the child names at build time.

## Keep the sitemap out of the cache

A sitemap fetched from a CDN may be a cached copy from before the last content change. Fetch it with a cache-busting query when verifying, and expect the search console to fetch its own copy on its own schedule.

## Check the sitemap against the route list

The sitemap should describe pages that exist. Comparing it against the build output catches both directions of error.

```bash
find dist -name "index.html" | sed 's|dist||;s|index.html||' | sort > /tmp/routes.txt
grep -o "<loc>[^<]*" dist/sitemap-0.xml | sed 's|<loc>https://[^/]*||' | sort > /tmp/locs.txt
comm -23 /tmp/locs.txt /tmp/routes.txt
```

Anything printed is a sitemap URL with no corresponding page. On a static site that is a guaranteed 404, and it is the defect search console reports as a soft error weeks later.

## Submit and verify in search console

Submit the sitemap URL once, at the property that matches the site's actual origin. A project site needs its own property, because the `github.io` domain property aggregates every project site on the account.

After submission, check the reported count against your own. A sitemap that search console reports as having errors usually contains URLs that redirect or return 404 — both of which point back to a base path or origin problem.

## Keep it aligned after removals

Removing an article should remove its sitemap entry and add a redirect. Pages has no redirect engine, so the old URL will 404 after removal, and a sitemap that still lists it is advertising a dead page.

```bash
curl -s https://example.com/sitemap-0.xml | grep -o "<loc>[^<]*" | sed 's|<loc>||' | while read -r u; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$u")
  [ "$code" = "200" ] || echo "$code $u"
done
```

That loop takes a minute on a small site and catches every advertised URL that does not resolve.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-sitemap-setup/evidence.png" alt="Generated sitemap URLs verified against the deployed site"><figcaption>Recorded verification for this site. Checking each advertised URL against its status code is what turns a sitemap from a claim into an inventory.</figcaption></figure>

## Verification

Confirm four things. Every sitemap URL uses the production origin and base. Every URL returns 200. The count matches the intended inventory. And the submitted URL is the index file when one exists.

Then confirm the sitemap is not cached in a way that hides a change. Fetch it with a cache-busting query and compare.

## Limitations and recommendation

A sitemap does not guarantee indexing, and it does not replace internal links. Its value is discovery for pages that are otherwise hard to reach.

The recommendation is to generate from the same config that builds the pages, filter deliberately, and check the advertised URLs against their status codes after every content change. The check is mechanical and it catches the failure that a search console report surfaces weeks later.

Continue with [verifying build output](/blog/github-pages-build-output/) and [fixing 404 errors](/blog/github-pages-404-fix/).

---
title: "Fix GitHub Pages 404 Errors"
description: "Trace a 404 to its cause: base path, missing artifact, wrong Pages source, or a route that was never generated."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Troubleshooting"
articleType: "pillar"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Fix GitHub Pages 404 Errors"
seoDescription: "Trace a 404 to its cause: base path, missing artifact, wrong Pages source, or a route that was never generated."
---

A 404 on GitHub Pages has four possible causes, and they are distinguishable in about two minutes if you check them in order. Checking them out of order is what turns a five-minute fix into an afternoon.

The order below goes from the most common and cheapest to check, to the least common.

## Cause 1: the base path does not match the serving path

This is the most common cause by a wide margin, and it produces a distinctive pattern: the homepage loads but unstyled, and every link 404s.

```bash
curl -s https://username.github.io/repo/ | grep -o 'href="/[^"]*"' | head -5
```

If the output contains `href="/_astro/style.css"` while the site is served from `/repo/`, the markup is asking for a file at the domain root. The file exists at `/repo/_astro/style.css`.

Three configurations exist and only one is right:

| Served at | `base` |
| --- | --- |
| `username.github.io/` | `/` |
| `username.github.io/repo/` | `/repo` |
| `example.com/` with custom domain | `/` |

The trap is the third row: attaching a custom domain does not change the repository name, but it does change the serving path to the domain root. Leaving `base: "/repo"` in place produces 404s for every asset on a site that was working an hour earlier.

## Cause 2: the route was never generated

A page that exists in the source but not in the build returns 404. That happens with a dynamic route whose `getStaticPaths` did not include the slug, a draft filter that excluded it, or a file extension the collection does not cover.

```bash
npm run build
find dist -name "index.html" | sed 's|dist||;s|index.html||' | sort | head -20
```

If the expected path is absent from that list, the problem is in the build, not the deployment. Check the collection glob and the draft flag before touching anything in the repository settings.

A specific variant: an `.mdx` file in a collection whose glob is `*.md`. The file is ignored, no error is raised, and the route silently does not exist.

## Cause 3: the artifact did not upload, or Pages is serving a branch

The workflow can succeed while Pages serves something else. Two configurations produce this.

Pages is set to deploy from a branch rather than from Actions. The artifact uploads, the deploy step reports a URL, and the site continues serving the branch.

The deploy job did not run because the build job failed on a step that did not fail the workflow — a step with `continue-on-error: true` will let the pipeline proceed with a broken artifact.

```bash
gh run list --workflow=deploy --limit 3
gh run view <run-id> --log | tail -40
```

Look for the deploy job in the run. If it is absent, `needs: build` did not pass, and the artifact is not the one being served.

## Cause 4: a file or directory that cannot be served

A few paths are reserved or problematic on GitHub Pages.

A file starting with an underscore in the published root is ignored by Jekyll processing unless a `.nojekyll` file is present. Astro emits `_astro/` for assets, which is exactly this case.

```bash
touch public/.nojekyll
```

Without that file, `_astro/style.css` is not served, and every page that references it renders unstyled while the HTML itself returns 200. That combination — page loads, assets 404 — looks identical to a base path problem and has a completely different fix.

Also check for a path that differs only by case. GitHub Pages serves from a case-sensitive file system, so a link to `/Blog/` on a directory named `blog` returns 404 even though it works on a case-insensitive laptop.

## Watch for the link that works locally and fails in production

A link written as `/blog/example` works on a local dev server that resolves both forms and fails on Pages if the site is served from a subpath. The difference is the base path, and the failure appears only after deployment.

The check is to build and serve the output the way the host will, not the way the dev server does.

```bash
npm run build
npx serve dist -l 4321
```

Then open the site at the path it will actually use. If the project site will be served from `/repo/`, serving `dist` at the root does not reproduce the failure, because the prefix is missing. That mismatch is why a base path bug survives local testing.

The reliable test is a string check on the built HTML:

```bash
grep -o 'href="/[^"]*"' dist/index.html | head -5
```

Every path should begin with the configured base. A path that starts at the domain root when the base is `/repo` is the bug, visible without a server.

## Check the trailing slash form

GitHub Pages serves a directory index at both `/blog/post` and `/blog/post/`, and it redirects one to the other. The redirect is a round trip, and if internal links use the wrong form, every navigation pays it.

More importantly, if the site's canonical uses one form and the sitemap the other, the two disagree.

```bash
curl -sI https://example.com/blog/example | grep -iE "^(HTTP|location)"
curl -sI https://example.com/blog/example/ | grep -iE "^(HTTP|location)"
```

One of the two should return 200 and the other a redirect. Whichever returns 200 is the canonical form, and every internal link should use it.

## Reproduce with a local server before changing the host

A local static server resolves paths the same way Pages does for the common cases, which makes it a useful test before touching repository settings.

```bash
npm run build
npx serve dist -l 4321
curl -sI http://localhost:4321/blog/example/ | head -3
curl -sI http://localhost:4321/_astro/app.css | head -3
```

If the asset 404s locally too, the problem is in the build output, not the deployment. If it resolves locally and fails in production, the difference is the base path or the host's handling of underscore directories.

That single comparison halves the search space, and it takes less time than reading the workflow logs.

## Distinguish the 404 page from the 404 status

GitHub Pages serves a custom `404.html` if one exists, with a 404 status. A page that renders your site's layout but returns 200 is a soft 404, and it is worse than a hard one because crawlers treat it as a valid page.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/definitely-missing/
```

The answer must be 404. A 200 means a fallback route is catching everything, which hides broken links from you and from search engines.

## Check the sitemap against reality

A sitemap that lists URLs returning 404 is a signal that the build and the deployment disagree.

```bash
curl -s https://example.com/sitemap-0.xml | grep -o "<loc>[^<]*" | sed 's|<loc>||' | head -5
curl -sI https://example.com/blog/example/ | head -1
```

If the sitemap advertises the `github.io` hostname while the site is served from a custom domain, the sitemap is describing URLs that redirect or 404. That is a configuration problem in `site`, not in the deployment.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-404-fix/evidence.png" alt="Build output and generated routes inspected while diagnosing GitHub Pages 404 errors"><figcaption>Recorded build for this site. Comparing the generated route list with the URLs that fail separates a build problem from a serving-path problem, which are the two causes that look identical in a browser.</figcaption></figure>

## Write down which cause it was

The four causes recur across projects. Keeping a one-line note of which one applied, and what confirmed it, turns a repeated investigation into a lookup. After three projects the note is more useful than any general checklist, because it records the order that actually held in practice.

The notes also reveal which cause is common in your own work. Most people find they hit one cause repeatedly — usually the base path — and can check that one first in future.

## Verification

After the fix, confirm four things. The previously failing URL returns 200. Its assets load, which means `_astro` is being served. The canonical uses the production origin including the base. And a genuinely missing path still returns 404 rather than a fallback page.

Test in a private window with the cache disabled. GitHub Pages serves through a CDN with its own cache lifetime, and a fixed build can appear broken for several minutes.

## Limitations and recommendation

GitHub Pages has no redirect engine and no server-side routing. A 404 that comes from a changed URL cannot be fixed on the host; it needs a redirect elsewhere or a meta-refresh page at the old path.

The recommendation is to check the four causes in the order above and to add `.nojekyll` to every repository that publishes an `_astro` directory. That single empty file prevents a failure that looks exactly like a base path bug and is much less obvious.

Continue with [base path problems on GitHub Pages](/blog/github-pages-base-path/) and [debugging a failed workflow](/blog/github-pages-failed-workflow/).

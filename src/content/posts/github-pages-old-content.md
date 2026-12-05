---
title: "Why GitHub Pages Shows Old Content"
description: "Separate a stale deployment from a stale cache, and find which layer is serving yesterday's page."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Troubleshooting"
articleType: "troubleshooting"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Why GitHub Pages Shows Old Content"
seoDescription: "Separate a stale deployment from a stale cache, and find which layer is serving yesterday's page."
---

## The symptom

A commit was pushed, the workflow succeeded, and the site still shows the previous version. A hard refresh sometimes helps and sometimes does not.

Three layers can serve old content: the deployment, the CDN, and the browser. Each has a different check.

## Layer 1: is the deployment the one you think

```bash
gh api repos/{owner}/{repo}/pages/builds/latest --jq '{commit: .commit, status: .status, updated: .updated_at}'
```

That returns the commit Pages believes is live. Compare it with the commit you pushed.

If they differ, the deployment did not happen. The usual causes are a workflow that did not trigger, a deploy job that was skipped, or a Pages source that is still set to a branch.

If they match, the deployment is correct and the problem is downstream.

## Layer 2: is the CDN serving a cached response

```bash
curl -sI https://example.com/ | grep -iE "age|cache-control|etag|last-modified"
```

An `age` header in the thousands means the response has been cached for hours. That is the CDN serving an old copy.

GitHub Pages caches HTML briefly and assets by their hashed name. A hashed asset with a new name cannot be stale; HTML can.

Bypass the cache to confirm:

```bash
curl -s "https://example.com/?v=$(date +%s)" | grep -o "<title>[^<]*</title>"
```

If the query-string version shows new content and the plain URL does not, the deployment is correct and the CDN has not invalidated.

## Layer 3: is the browser holding a cached document

A browser cache survives a normal refresh. A hard refresh bypasses it, which is why the symptom sometimes disappears when someone tries again.

Test in a private window, or with the cache disabled in devtools. If the private window shows new content and the normal window does not, the browser is the layer.

The reason this matters: a `Cache-Control` header on HTML with a long max-age makes every reader see the old page until it expires. Pages does not let you set that header, but a service worker can produce the same effect.

## Check the deploy job actually ran

A workflow can complete with a successful build and a skipped deploy. The run appears green and nothing was published.

```bash
gh run view <run-id> --json jobs --jq '.jobs[] | {name, conclusion}'
```

A deploy job with a conclusion of `skipped` means its `if` condition or its `needs` dependency prevented it. That is not a failure and it produces no error, which is why it goes unnoticed.

The common cause is an `if` on the deploy job that requires the default branch, combined with a push to a different branch that still triggered the workflow.

## Ask whether the deploy was ever triggered

A push that does not match the workflow's branch filter produces no run at all. The repository shows a new commit and the site shows the old one, with nothing in Actions to explain it.

## Check the time on the server

A response header carries a `date`, and comparing it with your local clock catches a system that is serving a snapshot rather than a live edge.

```bash
curl -sI https://example.com/ | grep -i "^date"
```

A date that is hours behind is unusual for a CDN and points at an intermediary, which changes which layer to investigate.

## Check the branch Pages is building

A branch deployment builds from a configured branch, which is not necessarily the one you pushed to.

```bash
gh api repos/{owner}/{repo}/pages --jq '.source'
```

The output names the branch and folder. A push to `main` while Pages builds from `gh-pages` produces a site that updates only when that branch is updated, which for an artifact workflow never happens.

## Check for a service worker

A service worker caches aggressively and survives a normal reload. It is the most common cause of a site that shows old content for one user and new content for another.

```bash
curl -s https://example.com/ | grep -c "serviceWorker"
```

If a service worker is registered, unregister it in devtools under Application, then reload. If the content updates, the worker was serving the stale cache.

A static content site rarely needs a service worker, and removing it eliminates a whole class of staleness.

## Check the Pages source setting

The single most confusing cause: the workflow runs, reports a URL, and Pages is configured to deploy from a branch. The artifact is uploaded and ignored.

```bash
gh api repos/{owner}/{repo}/pages --jq '{source: .build_type, branch: .source.branch, path: .source.path}'
```

A `build_type` of `legacy` means branch deployment. `workflow` means Actions.

If it is `legacy`, the site serves whatever is committed at the configured branch and folder, regardless of what the workflow produced.

## Check whether the build output was committed by mistake

A repository that commits `dist` and also deploys an artifact can produce a site that serves the committed files when the source is set to a branch.

```bash
git ls-files dist | head -3
```

Files listed there are tracked. If the Pages source is a branch, those are what is being served — and they are only as fresh as the last commit that included them.

## The decision table

| Pages commit matches push | Cached header present | Likely layer |
| --- | --- | --- |
| No | — | Deployment or source setting |
| Yes | age > 0 | CDN |
| Yes | no age | Browser or service worker |

Working down the table takes about two minutes and avoids the usual cycle of pushing the same commit again and hoping.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-old-content/evidence.png" alt="Deployment commit and cache headers inspected when Pages serves old content"><figcaption>Recorded inspection for this site. Comparing the deployed commit with the pushed commit identifies whether the problem is in publishing or in caching, which have unrelated fixes.</figcaption></figure>

## Verification

After the fix, confirm three things. The Pages build API reports the pushed commit. A cache-busted request returns the new content. And a private window without a service worker shows the same.

Then confirm the Pages source is set to GitHub Actions, so the next push does not silently publish a branch instead of the artifact.

## Limitations and recommendation

Pages does not expose a cache purge. Invalidation happens on its own schedule, which is why a correct deployment can appear stale for minutes.

The recommendation is to check the deployed commit first, then the cache headers, then the browser. That order moves from the layer you can fix to the layer you can only wait out.

Continue with [debugging a failed workflow](/blog/github-pages-failed-workflow/) and [repository settings](/blog/github-pages-repository-settings/).

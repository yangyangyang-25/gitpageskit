---
title: "GitHub Pages Usage Limits in Practice"
description: "The 1 GB site limit, the 100 GB monthly bandwidth guidance, and the 10 builds per hour rule: which limits are enforced, which are soft, and what breaks first."
pubDate: 2026-12-05
modDate: 2026-12-05
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "tutorial"
tags: ["GitHub Pages"]
draft: false
seoTitle: "GitHub Pages Usage Limits in Practice"
seoDescription: "The 1 GB site limit, the 100 GB monthly bandwidth guidance, and the 10 builds per hour rule: which limits are enforced, which are soft, and what breaks first."
---

```bash
du -sh dist && find dist -type f | wc -l
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-usage-limits/evidence.png" alt="Terminal output showing the built site size and file count" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. Size and file count are the two numbers the published limits apply to, and both are visible before the deploy rather than after it.</figcaption></figure>

GitHub Pages has published limits, and the useful thing about them is which ones are enforced by the platform and which ones are guidance that triggers a conversation when exceeded.

A static site is unlikely to hit any of them. A site that stores images or generated PDFs can hit the size limit quickly, and a repository that builds on every push can hit the build rate limit without noticing.

## The size limit is the one that bites

A published site is limited to 1 GB. That is the total of the deployed files, not the repository size, and it excludes history.

For a text site, 1 GB is enormous: a thousand articles with images at 100 KB each is 100 MB. For a site that publishes photo galleries or downloadable assets, it is a few hundred files.

The measurement is the output directory, which is available before the deploy.

```bash
du -sh dist
```

A build that crosses 500 MB is worth a decision about hosting the large assets elsewhere, because the limit applies to the deployment rather than to the repository, and a rebuild that adds a directory can cross it in one commit.

## Bandwidth is soft, and it still matters

The published guidance is 100 GB per month and 100,000 requests per hour, described as soft limits. Exceeding them does not immediately break the site; it triggers a review, and the outcome depends on whether the traffic looks like normal use or like an unintended load.

For a content site, 100 GB is a large number of page views, because each page is small and cached by the browser. For a site that serves video or large images, it is a small number, and the first traffic spike is the one that reveals it.

The mitigation is to move large media to a host built for it and keep Pages for HTML and small assets. That also keeps the size limit comfortable.

The bandwidth number is also a useful proxy for whether the site is being scraped. A content site with modest traffic that suddenly consumes a large share of its monthly allowance is usually serving a crawler rather than readers, and the fix is a cache or a rate limit at the edge rather than a bigger plan.

## The build rate limit is the one people hit

Pages allows a limited number of builds per hour for branch-based deployments, historically ten. The artifact-based path through Actions is governed by the workflow rather than by that limit.

A repository that deploys on every push to a shared branch can exceed ten builds in an hour during active work. The symptom is a deployment that queues and never runs, with no error in the log.

Two habits prevent it. Restrict production deploys to the default branch, so feature work does not consume the quota. And add a concurrency group so a burst of pushes cancels the superseded runs rather than queueing all of them.

```yaml
concurrency:
  group: pages
  cancel-in-progress: true
```

That block alone removes most of the wasted builds, because only the last push in a burst needs to deploy.

## Repository size is a different limit

The repository itself has a recommended size of 1 GB and a hard limit on individual files. A large file committed once stays in history and counts against the clone size forever, even after it is deleted.

That is the failure mode of a site that stores images in the repository: the deployed site is small, the clone is enormous, and every contributor pays for it.

The fix is to keep source images outside the repository or to use Git LFS, which Pages does not serve. For a static site, the simplest arrangement is to optimise images at build time from a source that is not tracked.

## What the limits imply for architecture

Three architectural decisions follow from the limits.

Keep the repository for text and small assets, and host large media elsewhere. Keep the deployed output under a few hundred megabytes so a rebuild has room. And deploy from the default branch with a concurrency group, so the build quota is spent on commits that matter.

None of those are restrictions a content site will notice. All of them are restrictions a media-heavy site will hit in its first month.

## Verification

Check four things before a deploy that adds content.

The output directory size is under the budget you set. The file count has not jumped by an order of magnitude. The workflow has a concurrency group. And the deploy runs only on the default branch unless a preview is intentional.

```bash
find dist -type f -size +5M -exec ls -lh {} \; | head
```

Any file above a few megabytes in the output is a candidate for external hosting, and it is the file most likely to push the site toward the limit.

## Limitations and recommendation

This guide covers the published limits for GitHub Pages. It does not cover the terms of service for commercial use, or the behaviour of a site that exceeds a soft limit under unusual traffic.

The recommendation is to measure the output directory before every large content addition, keep media out of the repository, and deploy from the default branch with concurrency enabled. The limits are generous for text and tight for media.

Continue with the [repository settings guide](/blog/github-pages-repository-settings/) and the [build output guide](/blog/github-pages-build-output/).

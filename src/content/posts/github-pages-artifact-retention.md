---
title: "Artifact Retention and Storage in Actions"
description: "Every workflow run leaves artifacts behind. What the retention setting controls, how storage is counted, and the cleanup that stops a repository growing quietly."
pubDate: 2026-12-10
modDate: 2026-12-10
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "tutorial"
tags: ["GitHub Pages", "GitHub Actions"]
draft: false
seoTitle: "Artifact Retention and Storage in Actions"
seoDescription: "Every workflow run leaves artifacts behind. What the retention setting controls, how storage is counted, and the cleanup that stops a repository growing quietly."
---

```bash
grep -n "upload-pages-artifact\|retention-days" .github/workflows/deploy.yml | head -3
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-artifact-retention/evidence.png" alt="Terminal output showing the artifact upload step in the workflow" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The upload step is where an artifact enters storage, and where a retention setting would be declared.</figcaption></figure>

An artifact is a file or a directory a workflow uploads for later use. A Pages deployment uploads the built site as an artifact, and every run leaves one behind.

For a small site the storage is negligible. For a repository that deploys often, or that uploads a build output on every pull request, it becomes a line item that nobody watches until a quota is reached.

## What retention actually means

Artifacts are deleted automatically after a retention period, measured in days. The default is 90 for a repository, configurable per repository and per upload step.

The setting is a maximum, not a schedule. An artifact created today with a 90-day retention is deleted in 90 days, which means a repository that deploys ten times a day holds about 900 artifacts at steady state.

That is the arithmetic worth doing. Each deployment artifact might be a few megabytes; multiplied by 900 it is a few gigabytes, which is the point where storage becomes visible.

## Lower the default for deployment artifacts

A deployment artifact has a short useful life. Once the deployment succeeds, the artifact exists for audit and for a rollback that is usually handled by the Pages system rather than by re-downloading it.

Seven days is a reasonable retention for a deployment artifact. It covers a week of investigation and reduces steady-state storage by an order of magnitude.

```yaml
- uses: actions/upload-pages-artifact@v3
  with:
    path: ./dist
    retention-days: 7
```

The same setting exists at the repository level, which is the better place when every workflow produces artifacts of the same kind.

## Test reports are different

A test report or a coverage file is useful for longer, because a trend over a month is more informative than a single run. Those can keep the default.

The distinction is whether the artifact is a snapshot of a deployment or a record of a measurement. Deployment snapshots are replaceable; measurements are not.

A repository that treats both the same either keeps too many deployment artifacts or loses the history it needs, and the difference only shows up when someone asks what changed in a metric last month.

## Cleanup beyond retention

Retention handles the steady state. Two other things grow without it.

A workflow that uploads an artifact with the same name on every run creates a new artifact each time unless it overwrites. Naming the artifact with the commit SHA makes the accumulation visible rather than confusing.

And a failed run still uploads, if the upload step is not conditional. A build that fails after producing output leaves an artifact of a broken build, which is storage with no value.

## Caches accumulate differently

An artifact is created deliberately by an upload step. A cache is created implicitly by a caching action, and it is not deleted by retention in the same way: caches are evicted when the repository exceeds its limit, least recently used first.

That means a cache can sit for months without being used, consuming quota that artifacts then cannot use. The two share a budget, so reducing artifact retention without looking at caches may not recover the space expected.

The cache list is visible in the repository settings, sorted by size and last use. A cache that has not been restored in a month is a candidate for deletion, and a cache key that never changes is a candidate for a fix.

## When storage becomes a cost

Storage is free up to a limit and billed above it. For a small repository the limit is generous, and the practical trigger for action is not the bill but the moment a workflow starts failing because it cannot upload.

The failure message is rarely about storage. It reports a failed upload, which sends the investigation toward permissions or network before anyone checks the quota, and the real cause is found an hour later in a settings page that nobody opens.

Keeping the deployment artifact small is the durable fix. A build that uploads a directory containing source maps, test fixtures, and cached images is uploading several times what the deployment needs.

## The quota is shared

Artifact storage counts against the repository or organisation's Actions storage, alongside package storage in some plans. A repository that is small in Git terms can consume a surprising amount through artifacts.

The number to watch is not the repository size but the storage report, which lists artifacts and caches separately. A cache that never expires is a separate accumulation problem with its own eviction rules.

## Verification

Check four things after setting retention.

The upload step declares a retention shorter than the default. The storage report shows artifact usage falling after the change takes effect. A failed run does not leave an artifact. And the deployment still works, which confirms the artifact is consumed before it expires.

```bash
curl -s https://example.github.io/repo/ -o /dev/null -w "%{http_code}\n"
```

The deployed site is the check that matters: retention only affects the stored copy, not the published output.

## Limitations and recommendation

This guide covers artifact retention for a Pages deployment. It does not cover cache eviction, which follows different rules, or the storage limits of a specific plan.

The recommendation is to set a short retention on deployment artifacts, keep longer retention for measurements, and check the storage report quarterly. Artifacts are cheap individually and expensive in aggregate.

Continue with the [Actions workflow guide](/blog/github-pages-actions-workflow/) and [repository settings](/blog/github-pages-repository-settings/).

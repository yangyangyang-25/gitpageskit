---
title: "Cache npm Installs in GitHub Actions"
description: "Cut a static site build from three minutes to forty seconds: how setup-node caching works, what invalidates it, and when a manual cache key is worth the extra control."
pubDate: 2026-12-05
modDate: 2026-12-05
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions", "GitHub Pages"]
draft: false
seoTitle: "Cache npm Installs in GitHub Actions"
seoDescription: "Cut a static site build from three minutes to forty seconds: how setup-node caching works, what invalidates it, and when a manual cache key is worth the extra control."
---

```bash
grep -n "cache\|node-version" .github/workflows/deploy.yml
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-cache-npm-actions/evidence.png" alt="Terminal output showing the cache and runtime settings in the deploy workflow" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The cache setting belongs on the same step that installs the runtime, which is why it is a parameter rather than a separate action.</figcaption></figure>

A static site build spends most of its time installing dependencies. On a clean runner that is one to three minutes for a typical Astro or Vite project; with a warm cache it is ten to twenty seconds.

GitHub Actions caches are scoped to a repository and keyed by a string. The whole optimisation is choosing a key that changes when the dependencies change and stays stable when they do not.

## The one-line version

`actions/setup-node` accepts a `cache` input. Setting it to `npm` caches the global npm directory and keys the cache on the lockfile hash automatically.

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 20
    cache: npm
```

That single line is enough for most projects, and it is the version worth starting with. It removes the install time from every run that does not change dependencies, and it requires no key management.

The key it uses is derived from `package-lock.json`. A change to the lockfile produces a new cache; a change to source files does not. That is the correct behaviour, and it is why committing the lockfile matters for build speed as well as reproducibility.

## What invalidates the cache

Four things, and only one of them is a real change.

A **lockfile change** produces a new key, which is intended. A dependency bump should reinstall.

A **runner image update** can change the Node version resolution and the cache path, which invalidates the cache without any repository change. That is the price of a managed runner.

A **cache eviction** happens after seven days of no access, or when the repository exceeds its cache size limit. A project that deploys weekly sits close to that boundary.

A **branch scope** means a cache created on one branch is not visible to another. The default branch is the exception: its cache is available to pull requests, which is why the first build on a new branch is fast if `main` has been built recently.

## When to key manually

The automatic key is right for a single-package repository. It is wrong in two cases.

A **monorepo** with several lockfiles needs a key that includes all of them, or a change in one package will not invalidate the cache used by another.

A **build that installs outside npm**, such as one that downloads a browser for testing, needs a separate cache with its own path and key. `actions/cache` handles that, and the key should include the version of the tool being downloaded.

```yaml
- uses: actions/cache@v4
  with:
    path: ~/.cache/ms-playwright
    key: playwright-${{ hashFiles('package-lock.json') }}
```

The `hashFiles` expression is the part that matters. A key without it produces a cache that never updates, which is worse than no cache because it silently serves stale dependencies.

## Do not cache the build output

Caching `dist` looks like an optimisation and is not. The build is what produces the output, and skipping it means deploying whatever was in the cache, which may be from a different commit.

The one legitimate exception is a build that takes several minutes and has a deterministic output for a given input. Even then, the cache key has to include the source hash, at which point the cache only helps when nothing changed, and a build with nothing changed does not need to run at all.

## Read the timing, not the log

The workflow log shows a cache step with "cache hit" or "cache miss". The number that matters is the total job duration.

A cache hit that saves thirty seconds on install but adds ten seconds restoring an archive is a net win of twenty seconds. A cache that restores a 400 MB archive to save a fifteen-second install is a loss.

For most static sites the npm cache is a few tens of megabytes compressed and the install is the dominant cost, so the trade is clearly positive. For a project with two dependencies it is not, and the honest answer is to skip the cache.

A useful measurement is the ratio between install time and total job time. Above half, caching is worth the complexity. Below a fifth, the build is doing something else that takes longer, and that something is the better target.

## Verification

Check four things after adding caching.

The first run after the change reports a cache miss and the same duration as before. The second run reports a hit and completes faster. A lockfile change produces a miss, which confirms the key is derived from it. And the deployed output matches a local build of the same commit.

```bash
grep -c "cache: npm" .github/workflows/deploy.yml
```

A zero means the setting is absent, which is common after a workflow is rewritten by hand.

One security note belongs here. A cache created by a workflow triggered from a fork is not available to the base repository by default, which is deliberate: a cache is executable content for the install step, and a poisoned cache would run on the next trusted build. Do not work around that restriction to speed up pull requests.

## Limitations and recommendation

This guide covers dependency caching for a static site build on GitHub Actions. It does not cover Docker layer caching, remote build caches for monorepos, or the artifact storage limits of the repository.

The recommendation is to start with `cache: npm` on `setup-node`, add a manual cache only for a tool that npm does not manage, and always include `hashFiles` in a manual key. A cache with a static key is a stale dependency waiting to happen.

Continue with the [Actions workflow guide](/blog/github-pages-actions-workflow/) and [failed workflow troubleshooting](/blog/github-pages-failed-workflow/).

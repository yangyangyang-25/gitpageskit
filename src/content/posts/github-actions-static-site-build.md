---
title: "GitHub Actions Static Site Build Checklist"
description: "The settings that make a static build reproducible in CI: Node version, lockfile install, artifact path, and cache keys."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions", "GitPagesKit"]
draft: false
seoTitle: "GitHub Actions Static Site Build Checklist"
seoDescription: "The settings that make a static build reproducible in CI: Node version, lockfile install, artifact path, and cache keys."
---

A static build that works locally and fails in CI is almost always a version or lockfile difference. Both are preventable with four settings, and all four are one line each.

This checklist covers those four settings, then the three failure modes they prevent.

## Prerequisites

- A repository that builds with a single command
- A lockfile committed to the repository
- Node 20 or newer

## Pin the Node version in one place

The most common CI failure on a static site is a dependency that requires a newer runtime than the runner provides, producing an error deep inside a transitive package rather than a clear version message.

```bash
node --version > .nvmrc
```

Then reference that file from the workflow:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
```

Hardcoding `node-version: 20` in the workflow creates a second source of truth. The first time someone upgrades locally, the two disagree, and the resulting failure appears only in CI.

## Install from the lockfile

`npm install` resolves dependencies and may update the lockfile. `npm ci` installs exactly what the lockfile specifies and fails if it disagrees with `package.json`.

```yaml
      - run: npm ci
```

That failure is the point. A lockfile that has drifted from `package.json` means the build is not reproducible, and discovering it during a deploy is worse than discovering it during install.

For pnpm or yarn, the equivalent flags are `--frozen-lockfile` and `--immutable`. The principle is the same: fail rather than resolve.

## Cache the download cache, not `node_modules`

Caching `node_modules` saves time and occasionally serves a stale tree after a dependency change. Caching the package manager's download cache and letting `npm ci` rebuild the tree is safer and nearly as fast.

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
```

`cache: npm` keys on the lockfile hash, so a dependency change invalidates the cache and a source-only change does not. A hand-written cache keyed on `package.json` misses lockfile-only changes, which are exactly the ones that break a build.

## Confirm the output directory

The artifact path must match what the build produces. Three names are common: `dist`, `build`, and `public`. A mismatch produces a workflow where the upload step succeeds and the deploy step reports no artifact.

```yaml
      - run: npm run build
      - run: ls -la dist
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
```

The `ls` step is not decoration. It fails the job at the point where the problem is visible, rather than at the deploy step where the error message is about a missing artifact.

## Fail fast on the checks that matter

A build job that runs a type check, a test suite, and a build in sequence gives three chances to fail. Ordering them cheapest first means a typo costs seconds rather than minutes.

```yaml
      - run: npm run check
      - run: npm test
      - run: npm run build
```

If a check is advisory, put it in a separate workflow. Mixing blocking and non-blocking checks in one job teaches people to re-run the job rather than read the failure.

## Decide what the workflow is allowed to touch

A build workflow needs read access to the repository and nothing else until the deploy step. Splitting build and deploy into separate jobs makes that explicit: the build job gets `contents: read`, the deploy job gets `pages: write` and `id-token: write`.

```yaml
permissions:
  contents: read
```

That block at the workflow level applies to every job unless a job overrides it. Setting the minimum at the top and widening only where needed is the pattern that keeps a compromised dependency from gaining write access to the repository.

The alternative — `write-all` — is common in copy-pasted workflows and grants far more than a static build requires.

## Keep the workflow in the repository, not in a note

A workflow that lives only in a document is recreated from memory each time. Keeping it at `.github/workflows/deploy.yml` means it is reviewed with the code that depends on it, and a change to the build command updates both in one commit.

## Handle the environment variables that affect the build

A static build often reads configuration at build time: a site URL, an analytics id, a feature flag. Those values must exist in CI or the build produces a site configured for the wrong environment.

```yaml
      - run: npm run build
        env:
          SITE_URL: https://example.com
```

The failure mode to watch for is a build that silently falls back to a default when a variable is missing. That produces a site whose canonical URLs point at `localhost` or at a placeholder domain, which is invisible until someone checks the sitemap.

Add an assertion instead of a fallback:

```js
if (!process.env.SITE_URL) throw new Error("SITE_URL is required");
```

## Record the artifact size

A build that grows from 40 MB to 400 MB between two runs indicates an image pipeline problem or an accidental inclusion of source files. Recording the size makes the change visible.

```yaml
      - run: du -sh dist
```

That line in the log is enough. It costs nothing and it answers the question "when did the artifact get ten times larger" without a bisect.

<figure class="evidence-figure"><img src="/images/evidence/github-actions-static-site-build/evidence.png" alt="GitHub Actions build log showing install, build, and artifact steps"><figcaption>Recorded workflow for this site. The steps run cheapest first, so a configuration or type error fails before the build spends time on image processing.</figcaption></figure>

## Verification

Confirm the checklist by breaking each setting deliberately and observing the failure.

Remove the lockfile and confirm `npm ci` fails. Change the artifact path to a directory that does not exist and confirm the job fails at the `ls` step rather than at deploy. Unset `SITE_URL` and confirm the build fails rather than producing a site with placeholder URLs.

Each of those failures is the setting doing its job.

## Limitations and recommendation

These settings make a build reproducible. They do not make it fast, and they do not verify the deployed result. A separate post-deploy check is still needed for headers, redirects, and served content.

The recommendation is to apply all four settings before the first deploy rather than after the first failure. They cost four lines and they prevent the class of CI problem that is hardest to diagnose, because the local build always succeeds.

Continue with [workflow permissions for Pages](/blog/github-pages-permissions/) and [debugging a failed workflow](/blog/github-pages-failed-workflow/).

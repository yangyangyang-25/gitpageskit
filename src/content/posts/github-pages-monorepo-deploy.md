---
title: "Deploying One Package from a Monorepo"
description: "GitHub Pages builds from the repository root by default. How to deploy a single package, keep its lockfile authoritative, and avoid the path bugs that follow."
pubDate: 2026-12-10
modDate: 2026-12-10
author: "Jun Yang"
category: "Static Site Deployments"
articleType: "tutorial"
tags: ["GitHub Pages", "GitHub Actions"]
draft: false
seoTitle: "Deploying One Package from a Monorepo"
seoDescription: "GitHub Pages builds from the repository root by default. How to deploy a single package, keep its lockfile authoritative, and avoid the path bugs that follow."
---

```bash
ls -d */ 2>/dev/null | head -5
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-monorepo-deploy/evidence.png" alt="Terminal output listing the top level directories of the repository" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. A monorepo deploy is a decision about which of these directories the workflow treats as the project root.</figcaption></figure>

A repository with one site and a repository with five packages look the same to GitHub Pages: it runs the workflow from the root. Everything after that is a path problem.

The failures are consistent. The install runs at the root and the package has no dependencies. The build writes to a path the upload step does not know about. Or the base path in the built HTML points at the wrong directory.

## Two layouts, two approaches

The first layout has the site at the root and other packages beside it. The build command stays at the root, and the upload path is whatever the site emits.

The second has every package under a directory, including the site. That is the layout that needs explicit configuration, and it is the one worth planning for because it is the layout most repositories drift into once a second package appears.

For the second, three settings have to agree: the working directory for the install, the working directory for the build, and the path that is uploaded. A mismatch in any of them produces a successful workflow with an empty deployment.

## Use defaults.working-directory

The `defaults` block sets the working directory for every `run` step in a job, which is the cleanest way to keep the three settings aligned.

```yaml
defaults:
  run:
    working-directory: apps/site
```

With that in place, `npm ci` and `npm run build` both execute inside the package, and the relative path in the upload step is resolved from the repository root, not from the working directory.

That last detail is the one that catches people: `path: ./dist` in an upload action refers to the repository root, while `run: ls dist` refers to the working directory. The two can disagree while both look correct.

## Lockfiles in a workspace

A workspace repository has one lockfile at the root, not one per package. Running `npm ci` inside a package without the root lockfile either fails or installs a different tree.

The fix is to install at the root and build in the package. That means two steps with different working directories, which is why the `defaults` shortcut is not always the right answer.

```yaml
- run: npm ci
  working-directory: .
- run: npm run build --workspace=apps/site
```

The workspace flag keeps the build targeted while the install stays authoritative. It is more explicit and it matches how the project behaves locally.

## Path filters keep the quota for real changes

A monorepo where every push triggers a deploy of the site spends build minutes on changes to packages the site does not use.

A path filter on the workflow limits the trigger to the directories that matter.

```yaml
on:
  push:
    branches: ["main"]
    paths:
      - "apps/site/**"
      - "packages/ui/**"
      - ".github/workflows/deploy.yml"
```

The third entry is not optional. Without it, a change to the workflow itself does not trigger the run that would prove the change works.

The failure mode of a filter is a missing path: a shared package that the site imports but the filter does not list. The site then deploys with stale output, which looks like a cache problem.

## Base paths are a separate problem

A project site on GitHub Pages is served from `/<repo>/`, not from the domain root. Every absolute path in the built output has to include that prefix.

A monorepo makes this worse because the site's own configuration may already have a base path for a different host. Two prefixes stacked produce URLs that 404 in a way that looks like a missing file.

The check is one URL in the built HTML. If it starts with the repository name, the base is configured. If it starts with `/assets`, it is not.

## What the workflow should verify

Three assertions catch most monorepo mistakes before the deploy.

The install step produces a `node_modules` in the expected place. The build log names the output directory and the page count. And the upload path contains an `index.html`.

A workflow that uploads an empty directory succeeds, because the action does not require content. That is the failure that wastes the most time, since every step reports success and the only symptom is a site that still shows yesterday's build.

## Where the output actually lands

A build run from a working directory writes its output relative to that directory. A build invoked from the root with a workspace flag writes relative to the package.

The upload step resolves its path from the repository root in either case, so the path has to be written in full: `apps/site/dist` rather than `dist`.

That is the mismatch that produces an empty deployment. The build log shows the correct page count, the upload succeeds, and the site serves nothing, because the two steps disagreed about where `dist` is.

## Verification

Check four things after configuring the deploy.

The build log shows the expected page count rather than zero. The deployed URL serves the site rather than a directory listing. Asset URLs in the HTML include the repository prefix. And a change to a package that is not deployed does not trigger a deploy, if path filters are configured.

```bash
curl -s https://example.github.io/repo/ | grep -o 'href="/[^"]*"' | head -3
```

Paths that do not start with the repository name are the ones that will 404 on a project site.

## Limitations and recommendation

This guide covers deploying one package from a monorepo to GitHub Pages. It does not cover deploying several sites from one repository, which needs separate workflows and separate Pages configurations.

The recommendation is to install at the root, build the package explicitly, and assert that the upload path contains an index file. A monorepo deploy fails quietly, so the checks have to be explicit.

Continue with the [Actions workflow guide](/blog/github-pages-actions-workflow/) and [build output troubleshooting](/blog/github-pages-build-output/).

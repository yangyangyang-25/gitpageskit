---
title: "GitHub Pages Actions Workflow Explained"
description: "Read the deploy workflow line by line: permissions, artifact upload, concurrency, environments, and the failure each setting prevents."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Actions"
articleType: "pillar"
tags: ["GitHub Actions", "GitPagesKit"]
draft: false
seoTitle: "GitHub Pages Actions Workflow Explained"
seoDescription: "Read the deploy workflow line by line: permissions, artifact upload, concurrency, environments, and the failure each setting prevents."
---

Most GitHub Pages workflow problems come from four lines that people copy without understanding: the permissions block, the configure step, the concurrency group, and the environment declaration. Each exists because of a specific failure.

This guide reads a working workflow line by line and explains what breaks when each part is missing.

## The trigger

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
```

`push` on the default branch is the normal trigger. `workflow_dispatch` adds a manual button, which is useful for redeploying without a commit — after a domain change, for example.

Do not add `pull_request` to a deploy workflow. A pull request from a fork would deploy unreviewed code to production. Preview deployments need a separate workflow with read-only permissions and a different target.

## The permissions block

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

Three scopes, each required.

`contents: read` allows the checkout. The default token often has more, and reducing it is good practice rather than a requirement.

`pages: write` allows the deploy action to publish to Pages. Without it, the deploy step fails with a message about permissions that does not mention Pages.

`id-token: write` allows the action to request an OIDC token, which is how the deploy authenticates without a stored secret. Omitting it produces a failure at the same step, with a different message.

The pattern to avoid is `permissions: write-all`. It works, and it grants the workflow the ability to modify code, issues, and releases in order to deploy a static file.

## Concurrency

```yaml
concurrency:
  group: pages
  cancel-in-progress: true
```

Without this, two pushes in quick succession start two deploys. The second may finish first, and the site ends up serving the older commit — a failure that is invisible in the run list because both runs are green.

`cancel-in-progress: true` kills the earlier run when a newer one starts. For a deploy workflow that is the right behaviour: the newest commit is the one that should be live.

## The build job

```yaml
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
```

`node-version-file: .nvmrc` keeps CI and local development on the same runtime. Hardcoding a version in the workflow creates a second source of truth that drifts.

`npm ci` installs from the lockfile and fails if the lockfile and `package.json` disagree. `npm install` would silently update the lockfile, producing a build that does not match the repository.

`actions/configure-pages@v5` reads the repository's Pages configuration and makes it available to the build, which matters for a project site whose base path is derived from the repository name.

`upload-pages-artifact` packages the directory as a Pages artifact. It is not a generic upload action; the artifact format is specific to Pages.

## The deploy job

```yaml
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

`needs: build` is the gate. Without it, the deploy runs in parallel with the build and uploads whatever artifact exists, which is usually the previous one.

The `environment` block does two things: it associates the deployment with the `github-pages` environment, which is where protection rules and deployment history live, and it surfaces the URL in the run summary.

The `id` on the deploy step is what makes `steps.deployment.outputs.page_url` resolvable. Renaming the step without updating the reference produces an empty URL, which is cosmetic until someone relies on it.

## Cache dependencies, not the build output

Caching `node_modules` between runs saves time and occasionally serves a stale dependency tree. Caching the package manager's download cache and letting `npm ci` rebuild the tree is the safer trade, and `setup-node` does it correctly when given `cache: npm`.

Caching `dist` is worse: a stale artifact can be uploaded if the build step is skipped or fails partially, and the site then serves output that does not correspond to the commit.

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
```

The key is derived from the lockfile hash, so a dependency change invalidates it and a code-only change does not. That is the behaviour you want.

## Pin action versions deliberately

Actions referenced by a major tag, such as `actions/checkout@v4`, receive patch and minor updates automatically. That is convenient and it means a deploy can change behaviour without a commit.

For a deploy workflow the trade is worth understanding. Pinning to a full commit SHA gives complete reproducibility and requires manual updates. Using a major tag gives automatic security patches and occasional surprises.

The middle ground most repositories settle on: major tags for first-party actions from GitHub, full SHAs for third-party actions that handle credentials.

```yaml
      - uses: actions/checkout@v4
      - uses: actions/upload-pages-artifact@v3
```

Both are first-party and both are maintained. A random third-party action that uploads to a bucket would warrant a SHA.

## Read a failure before re-running

A failed run has a log, and the log names the step. Re-running without reading it produces the same failure and consumes a build minute.

```bash
gh run view <run-id> --log-failed
```

The `--log-failed` flag prints only the failing steps, which is usually a few dozen lines rather than thousands. The three failures that account for most Pages deploy problems are a missing permission, a build that exits non-zero, and an artifact path that does not exist.

An artifact path failure has a specific tell: the upload step succeeds and the deploy step reports that no artifact was found. That means `path: dist` pointed at a directory the build did not create — usually because the build output goes somewhere else, or because the build silently failed and the workflow continued.

## Add a step summary that names the deployed commit

A run's page is easy to misread when several are queued. Writing the commit and the deployed URL into the step summary makes the run self-describing.

```yaml
      - name: summary
        run: |
          echo "### Deployed" >> $GITHUB_STEP_SUMMARY
          echo "- commit: ${{ github.sha }}" >> $GITHUB_STEP_SUMMARY
          echo "- url: ${{ steps.deployment.outputs.page_url }}" >> $GITHUB_STEP_SUMMARY
```

That summary is the fastest way to answer "which commit is live" without opening the site and inspecting it.

## What the workflow does not do

Four things people expect from a deploy workflow and will not find here.

It does not run tests. A separate workflow should, triggered on pull requests, and the deploy should depend on it if the repository uses branch protection.

It does not set response headers, because Pages does not support them.

It does not create redirects. Pages has no redirect file; consolidation requires meta-refresh pages or a proxy.

It does not verify the deployed site. The workflow's success means the artifact uploaded, not that the site serves it correctly. A post-deploy smoke test is a separate step, and it is worth adding.

```yaml
      - name: smoke test
        run: |
          code=$(curl -s -o /dev/null -w "%{http_code}" https://example.com/)
          [ "$code" = "200" ] || exit 1
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-actions-workflow/evidence.png" alt="GitHub Actions run output for a Pages deployment showing build and deploy jobs"><figcaption>Recorded workflow run for this site. The build job produces the artifact and the deploy job consumes it; a green build with a missing deploy job means the artifact was never published.</figcaption></figure>

## Keep the workflow file readable

A workflow is read more often than it is written. One job per concern, named steps, and comments only where a setting is non-obvious is enough. A single job with twenty unnamed steps is a file nobody will debug at the moment it fails.

## Verification

Confirm the workflow behaves as described by checking four things in a run. The build job uploads an artifact whose size is plausible for the site. The deploy job runs after it and reports a URL. The site serves the commit from that run. And a deliberately broken build fails the workflow before the deploy job starts.

That last check is the one people skip, and it is the one that proves the gate exists.

## Limitations and recommendation

This workflow deploys a static artifact. It does not give you preview environments per pull request, header control, or redirects; those need a different host or an additional service in front.

The recommendation is to keep the workflow to build and deploy, add a separate verification workflow that runs on pull requests, and add a smoke test after deploy. Those three pieces cover the failures that actually occur, and each is small enough to read.

Continue with [workflow permissions for Pages](/blog/github-pages-permissions/) and [debugging a failed workflow](/blog/github-pages-failed-workflow/).

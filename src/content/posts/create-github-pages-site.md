---
title: "Create a GitHub Pages Site from a New Repository"
description: "Create the repository with the right name, add a minimal static page, and publish it without the usual first-deploy failures."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Create a GitHub Pages Site from a New Repository"
seoDescription: "Create the repository with the right name, add a minimal static page, and publish it without the usual first-deploy failures."
---

The repository name decides the site's URL, and the URL decides the base path for every asset. That is why creating the repository is the step where most first deployments go wrong: a name chosen casually becomes a path prefix that the build has to account for.

This tutorial creates a repository, publishes a minimal page, and verifies the result before adding any framework.

## Prerequisites

- A GitHub account
- Git installed locally
- No framework yet, deliberately

## Decide the name before creating anything

Two names produce different sites.

A repository named exactly `username.github.io` becomes a user site at `https://username.github.io/`, served from the domain root.

Any other name becomes a project site at `https://username.github.io/repository-name/`, served from a subpath.

If the site will eventually use a custom domain, either name works, but the project site will need a base path until the domain is attached. If the site is a one-off project page, the project site name is fine and requires no special configuration beyond the base path.

The name is also the URL, so changing it later changes every published URL. Decide once.

## Create the repository with a README

A repository with an initial commit is easier to work with than an empty one, because the default branch exists immediately.

```bash
gh repo create my-site --public --add-readme --clone
cd my-site
```

The `--add-readme` flag creates the initial commit on the default branch. Without it, the repository exists but has no branch, and the Pages settings will offer to publish from a branch that does not exist.

## Add a minimal page and verify it locally

Before involving a build tool, confirm that Pages serves a plain HTML file. That isolates hosting problems from build problems.

```bash
cat > index.html <<'HTML'
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>First page</title>
  </head>
  <body>
    <h1>It works</h1>
  </body>
</html>
HTML
```

Commit and push, then enable Pages in settings. For this test, choose "deploy from a branch" and select the default branch with the root folder. A plain HTML file needs no build.

The site should be live within a minute. If it is not, the problem is repository settings rather than anything in the file.

## Switch to the artifact workflow only when a build exists

The branch deployment is fine for a single file and wrong for a generated site, because it publishes whatever is committed rather than what the build produces.

Once a framework is involved, switch the Pages source to GitHub Actions and add a workflow. The switch is a setting plus a file, and doing it in that order avoids a period where the source points at Actions but no workflow exists, which produces a deployment with no artifact.

```yaml
name: deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: mkdir -p dist && cp index.html dist/
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - uses: actions/deploy-pages@v4
```

That workflow publishes the same file through the artifact path, which proves the pipeline before a framework is introduced.

## Add `.nojekyll` before the first framework build

GitHub Pages runs published files through Jekyll unless a `.nojekyll` file exists. Jekyll ignores directories starting with an underscore, and most frameworks emit exactly such a directory for assets.

```bash
touch .nojekyll
```

Add it to the published root. The symptom of omitting it is specific: HTML returns 200, the page is unstyled, and every asset under `_astro/` or `_next/` returns 404.

## Check the URL shape against the settings

After the first successful deploy, confirm the served path matches what the build assumes.

```bash
curl -sI https://username.github.io/my-site/ | head -1
curl -s https://username.github.io/my-site/ | grep -o 'src="[^"]*"' | head -3
```

If the page references `/assets/app.js` while being served from `/my-site/`, the base path is missing. That is the failure this tutorial exists to prevent, and it appears the moment a framework build replaces the hand-written HTML.

## Understand what the free plan actually gives you

For a public repository, Pages is free with soft limits: one gigabyte of published site, a hundred gigabytes of bandwidth per month, and ten builds per hour. Those numbers are generous for a content site and restrictive for anything with media.

The build limit is the one that surprises people during a busy afternoon. Ten builds per hour sounds like plenty until a workflow fails four times in a row and each retry counts. Batching fixes into one commit rather than pushing five times is a practical response.

Private repositories need a paid plan. That matters for an internal documentation site, which is otherwise an obvious Pages candidate.

## Know when Pages is the wrong choice

Pages is a file server with a fixed configuration. Three requirements disqualify it.

A site that needs response headers — a content security policy, HSTS, or per-path caching — cannot be served correctly, because there is no mechanism to set them.

A site that consolidates URLs regularly needs a redirect engine, and Pages has none. Meta-refresh pages work for a handful of URLs and become unmanageable at scale.

A site with more than a gigabyte of published files exceeds the limit. That is roughly a thousand high-resolution screenshots, which a long-running tutorial site can reach.

Recognising these before building is cheaper than migrating later.

## Record the decisions in the README

Three facts belong in the repository's README, because they are the ones a future contributor will guess wrong: the intended URL shape, the base path value, and whether a custom domain is planned.

A single paragraph is enough, and it prevents the class of change where someone "fixes" the base path because the site looks broken on a preview URL.

<figure class="evidence-figure"><img src="/images/evidence/create-github-pages-site/evidence.png" alt="Repository and Pages settings for a newly created static site"><figcaption>Recorded setup for this site. The published source and the branch name are the two settings that determine what Pages serves; a mismatch between them produces a green workflow and a stale site.</figcaption></figure>

## Verification

Confirm four things after the first framework deploy. The root URL returns 200. The stylesheet and script load, which means the base path is correct and `_nojekyll` handling is in place. A deep path such as an article URL returns 200. And a missing path returns 404 rather than the homepage.

Then confirm the Pages source is set to GitHub Actions in settings, so a later push does not silently publish a branch instead of the artifact.

## Limitations and recommendation

This sequence publishes one page. It does not cover custom domains, redirects, or headers, each of which has its own constraints on Pages.

The recommendation is to start with a plain HTML file, prove the hosting path, then introduce the framework. Debugging a base path problem is much easier when you have already seen a correct deployment of the same repository.

Continue with [project site versus user site](/blog/github-pages-project-site/) and [deploying Astro to GitHub Pages](/blog/deploy-astro-github-pages/).

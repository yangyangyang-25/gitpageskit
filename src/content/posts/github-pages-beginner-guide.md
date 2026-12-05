---
title: "GitHub Pages Beginner Guide for Static Sites"
description: "Understand what GitHub Pages serves, how the URL is formed, and what the free tier does and does not support."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "pillar"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "GitHub Pages Beginner Guide for Static Sites"
seoDescription: "Understand what GitHub Pages serves, how the URL is formed, and what the free tier does and does not support."
---

GitHub Pages hosts static files from a repository and serves them at a URL derived from the account and repository names. That is the whole product, and almost every confusion about it comes from not knowing which of those two names determines the path.

This guide covers the mental model, the URL shapes, the deployment options, and the limits that decide whether Pages fits a project.

## What Pages actually serves

Pages serves files, not an application. There is no server-side code, no request-time rendering, and no database. A request for a path maps to a file in the published output, with a small set of special cases for directory indexes and the 404 page.

That model has three consequences worth internalising early.

A page that does not exist as a file cannot be served, which means routing must be resolved at build time. Frameworks that generate static HTML fit perfectly; those that expect a server do not.

Response headers are fixed. You cannot set `Cache-Control`, `Content-Security-Policy`, or `Strict-Transport-Security` per path.

Redirects require workarounds. There is no redirects file, so a moved URL needs a meta-refresh page at the old path or a proxy in front.

## Two URL shapes, one setting apart

The URL shape is the first thing to determine, because it sets the base path for every asset.

A user site uses a repository named exactly `username.github.io` and is served at `https://username.github.io/`. The base path is `/`.

A project site uses any other repository name and is served at `https://username.github.io/repository/`. The base path is `/repository/`.

```text
user site:    repo "alice.github.io"      -> https://alice.github.io/
project site: repo "alice.github.io/blog" -> https://alice.github.io/blog/
```

Both are free. The difference is the path prefix, which every asset URL and canonical must include for a project site.

A custom domain removes the prefix entirely: the site is served from the domain root regardless of the repository name. That switch is where most broken deployments come from, because the repository name does not change but the serving path does.

## Publishing options

Three ways to get files into the published site.

**Deploy from a branch.** Push the built output to a branch, typically `gh-pages` or `main` under a `/docs` folder. Simple, and it puts build output in version control.

**Deploy from Actions with an artifact.** Build in a workflow, upload the artifact, deploy it. Keeps the repository clean and makes the build reproducible.

**Use a starter workflow.** GitHub provides templates for common static site generators. They are the same artifact pattern with the build command filled in.

The artifact approach is the one to prefer for a generated site, because the alternative commits build output and creates a class of failure where the committed output and the source disagree.

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

Those three scopes are required for the artifact workflow, and their absence produces failures that do not mention Pages in the error message.

## Expect the first deploy to look broken

The first deployment almost always has one of two problems, and both are configuration rather than code. The assets do not load because the base path is wrong, or the site shows a README because the publish source is still set to a branch.

Neither indicates that Pages is unsuitable. Both are fixed by one setting, and knowing they are the normal first experience saves an hour of doubt.

## Understand the build-and-publish split

Two things happen before a page is live, and confusing them is the source of most beginner frustration.

The build turns source into files: Markdown into HTML, components into markup, assets into hashed files. It runs in your repository or in a workflow, and its output is a directory.

The publish copies that directory to GitHub's servers. It runs in the Pages pipeline, and it does not read your source at all.

When a page is wrong, the question is which of the two produced the wrong result. A local build that produces the correct output but a live site that does not means the publish is serving something else — a different branch, a different artifact, or a cached version. A local build that is already wrong means no amount of deploying will help.

```bash
npm run build
ls dist/index.html
```

If that file does not exist, stop. The publish has nothing correct to serve.

## Know the two file conventions that matter

Two files change behaviour on Pages and neither is obvious.

`CNAME` in the published root tells Pages which custom domain to serve. It is written by the repository settings, and a stale one keeps a domain attached after a migration.

`.nojekyll` in the published root disables Jekyll processing. Without it, directories starting with an underscore are not published, which breaks generated asset folders.

Both are one-line files and both cause failures that look like something else.

## What the free tier includes

For a public repository, Pages is free with soft limits: 1 GB of published site size, 100 GB of bandwidth per month, and 10 builds per hour.

Those limits are generous for a content site and restrictive for anything with large media. A site with a hundred articles and one screenshot each is well under 1 GB; a site hosting video is not a candidate.

Private repositories require a paid plan for Pages. That detail matters for a documentation site inside a private organisation.

## What to check before committing

Three requirements decide whether a repository can use Pages at all.

The output must be static files. A framework that needs a Node server cannot be deployed to Pages without a build step that pre-renders everything.

The site must tolerate fixed headers. If it needs a CSP or a specific cache policy, Pages is the wrong host.

The URL structure must be stable. If articles will be removed or renamed, the lack of a redirect engine becomes a real cost.

## The first deployment, in order

1. Create the repository with the intended name, since the name determines the URL.
2. Build locally and confirm `dist` contains an `index.html` at the root.
3. Add the workflow, commit, and push to the default branch.
4. In Settings, set Pages to deploy from GitHub Actions.
5. Wait for the run, then open the reported URL.
6. Confirm the stylesheet loads, not just the HTML.

That last step is the one that catches a base path mistake. A page that returns 200 with no styling is a page whose assets 404.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-beginner-guide/evidence.png" alt="Build output and repository configuration for a first GitHub Pages deployment"><figcaption>Recorded setup for this site. The published directory must contain an index file at its root, because Pages serves files rather than routing requests; a build that nests the homepage one level down produces a 404 at the site root.</figcaption></figure>

## Verification

After the first deploy, confirm five things. The root URL returns 200. The stylesheet and images load. An article URL returns 200. A missing path returns 404 rather than the homepage. And the canonical tag uses the URL the site is actually served from.

Then check the repository's Pages settings to confirm the source is Actions and the custom domain field is either empty or correct. A domain set to a value that no longer resolves produces a certificate error that looks like an outage.

## Limitations and recommendation

GitHub Pages is the right host for a static site with a stable URL structure, no header requirements, and no need for redirects. It is the wrong host for a site that consolidates content regularly or needs security headers.

The recommendation is to decide the repository name and domain before the first deploy, because both determine URLs that later become expensive to change. A project site that becomes a custom domain is a migration, not a setting.

Continue with [deploying Astro to GitHub Pages](/blog/deploy-astro-github-pages/) and [project site versus user site](/blog/github-pages-project-site/).

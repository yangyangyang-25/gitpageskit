---
title: "Publish GitHub Pages from a Private Repository"
description: "How a private source repository can serve a public site: plan requirements, the artifact path that works, and the access mistakes that leak or block a deploy."
pubDate: 2026-12-05
modDate: 2026-12-05
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "tutorial"
tags: ["GitHub Pages"]
draft: false
seoTitle: "Publish GitHub Pages from a Private Repository"
seoDescription: "How a private source repository can serve a public site: plan requirements, the artifact path that works, and the access mistakes that leak or block a deploy."
---

```bash
git remote -v | head -2
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-private-repository/evidence.png" alt="Terminal output showing the repository remote configuration" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The remote decides which repository the workflow can publish to, which is the first thing to check when a private source fails to deploy.</figcaption></figure>

A private repository can publish a public site, and the mechanism is not obvious. The source is private, the built output is public, and the boundary between them is the deployment step rather than the repository setting.

Getting it wrong produces one of two outcomes: a site that 404s because Pages is not available on the plan, or a repository that quietly becomes public because someone flipped a visibility switch to make the deploy work.

## What the plan allows

GitHub Pages availability depends on the account type and the repository visibility.

On a free personal account, Pages can publish from a public repository. A private repository requires a paid plan for Pages to be enabled at all.

On an organisation account, the same rule applies with the organisation's plan. An enterprise plan generally allows Pages from private repositories.

The practical consequence: if the Pages settings page shows no source options for a private repository, the plan is the reason, and no workflow change fixes it. The options are to make the repository public or to upgrade.

## Keep the source private and publish the output

The pattern that preserves privacy is to build in the private repository and publish only the output.

Two mechanisms do it. The artifact path uploads the built directory as a Pages artifact and deploys it, without ever putting source files in a public branch. The `gh-pages` branch path pushes only `dist` to a branch, which is public but contains no source.

The artifact path is preferable because it does not create a second branch that has to be kept in sync and protected. It also avoids the situation where a force push to `gh-pages` leaves orphaned files from a previous build.

```yaml
- uses: actions/upload-pages-artifact@v3
  with:
    path: ./dist
```

The artifact contains exactly what the build produced. If a source file ends up in `dist`, it becomes public, which is why the output directory should be inspected once before the first deploy.

The branch alternative is worth understanding even if it is not used. Pushing `dist` to `gh-pages` publishes a second copy of the site in a branch that anyone with repository access can read, and that branch accumulates every historical build unless it is force-pushed each time.

## Check what the build copies

A static build copies everything in the public directory. That includes files that were never meant to ship: a draft article, an internal note, a `.env` file placed there by mistake.

Three checks before the first private-to-public deploy. List the output directory and read the names. Search the output for strings that should not be public, such as an internal hostname or a token. And confirm that drafts are excluded by the build rather than by a manual step.

A draft post that is excluded from the index but still emitted as a page is still public. The exclusion has to happen at build time, not at link time.

## Permissions the workflow needs

The default token has read access to the repository and little else. Publishing needs more, and the permissions block makes it explicit.

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

`pages: write` allows the deployment, and `id-token: write` allows the OIDC exchange that the deploy action uses. Without the second, the deploy fails with an authentication error that does not mention OIDC.

On an organisation repository, the workflow may also need approval from an environment protection rule. That is a setting on the `github-pages` environment rather than in the workflow file, and it shows up as a deployment waiting for review.

## What stays private

The repository, its history, its issues, and its actions logs stay private. The published site does not expose them.

Two leaks are worth knowing. A commit message that contains a secret is exposed only if the repository becomes public, not by publishing the site. And a build that inlines environment variables into the output publishes those values, regardless of repository visibility.

The second is the one that surprises people: a public site built from a private repository can still publish an API key if the build writes it into the HTML.

The repository visibility creates a false sense of safety here. A team that keeps the source private often assumes the output is protected too, and adds a token to the build to fetch content from a private API. The fetch succeeds, the page renders, and the token ships in a script tag.

## Verification

Check four things after the first deploy.

The site URL returns `200` from a logged-out browser, which confirms the site is public even though the source is not. The Pages settings show the artifact as the source rather than a branch. The workflow has `pages: write` and `id-token: write`. And the output directory contains no file that should have stayed private.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.github.io/repo/
```

A `404` from a logged-out browser while the deploy succeeded usually means the repository visibility changed the Pages availability, not that the upload failed.

## Limitations and recommendation

This guide covers publishing a public site from a private repository. It does not cover access control for the site itself, which Pages does not provide, or organisation-level policies that restrict Pages entirely.

The recommendation is to publish from an artifact rather than a branch, inspect the output directory once, and declare the two permissions explicitly. A private repository protects the source; it does not protect anything the build decides to publish.

Continue with the [deployment permissions guide](/blog/github-pages-permissions/) and the [official Pages deploy action](/blog/official-pages-deploy-action/).

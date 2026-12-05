---
title: "GitHub Pages Repository Settings Checklist"
description: "The six repository settings that determine what Pages serves, and how each one fails when it is wrong."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Pages Basics"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "GitHub Pages Repository Settings Checklist"
seoDescription: "The six repository settings that determine what Pages serves, and how each one fails when it is wrong."
---

Pages behaviour is decided by six settings spread across two screens. Four of them produce a site that looks broken while everything else is correct, and the error messages point elsewhere.

This checklist covers each setting, what it controls, and the symptom of getting it wrong.

## Prerequisites

- Admin access to the repository
- A site that builds locally
- Five minutes

## Setting 1: the Pages source

Settings, Pages, Build and deployment, Source. Two options: deploy from a branch, or GitHub Actions.

A generated site needs Actions. With a branch source, Pages publishes whatever is committed at that path, which is either source files or a build output that someone has to maintain by hand.

The symptom of a wrong source is specific: the workflow runs, the deploy step reports a URL, and the site shows old content or a README. Nothing in the run indicates a problem.

## Setting 2: the branch and folder (only if the source is a branch)

If the source is a branch, two more fields appear: which branch and which folder (`/` or `/docs`).

A branch source with the wrong folder publishes nothing or publishes the repository root, which for a source repository means the README becomes the homepage.

That is the second-most-common first-deploy experience after the base path problem, and it is fixed by one dropdown.

## Setting 3: the custom domain

Settings, Pages, Custom domain. The value here is written into a `CNAME` file in the published output.

An empty field means the site is served at the `github.io` hostname. A value means the site is served at that domain and the `github.io` hostname redirects to it.

The failure mode: a domain that no longer resolves keeps the association, so the site is unreachable at both hostnames. Clearing the field restores the `github.io` URL immediately, which makes it a useful first step in a diagnosis.

## Setting 4: HTTPS enforcement

Settings, Pages, Enforce HTTPS. A checkbox that only becomes available after a certificate exists.

Ticking it before the certificate is issued produces a browser warning for every visitor. Unticking it serves the site over HTTP, which is a downgrade but reachable.

The check before ticking:

```bash
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject
```

A subject naming the domain means the certificate exists. A subject naming `*.github.io` means it does not yet.

## Setting 5: Actions workflow permissions

Settings, Actions, General, Workflow permissions. Two options: read and write, or read repository contents only.

The default is often read and write, which means a workflow without a `permissions` block inherits broad access. Setting it to read-only and widening per workflow is the safer configuration.

```bash
gh api repos/{owner}/{repo}/actions/permissions/workflow
```

The response shows the current default. Changing it at the organisation level applies to new repositories, which is the version that scales.

## Setting 6: the default branch

Settings, General, Default branch. Pages builds from the default branch for a branch source, and the workflow triggers on it.

A repository whose default branch is `master` and whose workflow triggers on `main` deploys nothing, and the run list is simply empty. That is a confusing failure because there is no failed run to inspect.

```bash
gh repo view --json defaultBranchRef
```

Confirm the name matches what the workflow expects.

## Check the Pages visibility setting

A private repository's Pages site can be public or private depending on the plan. A private site requires authentication, which means a crawler and an anonymous visitor see a login page rather than content.

That setting is easy to leave at a default that contradicts the site's purpose. Confirm it matches whether the site is meant to be public.

## Check the environment protection rules

Settings, Environments, `github-pages`. A protection rule on that environment requires approval before a deployment proceeds, which means a push produces a run that waits rather than one that fails.

That is a legitimate configuration for a production site and a confusing one when nobody remembers setting it. A deployment that never completes and never errors is the symptom.

The rule also explains why a deploy job with an `environment` block behaves differently from one without: the environment is what carries the protection.

## The settings that do not exist

Three things people look for in repository settings and will not find, because Pages does not support them.

Response headers. There is no field for `Cache-Control`, `Content-Security-Policy`, or `Strict-Transport-Security`.

Redirects. There is no redirects file or rule editor. A `_redirects` file is ignored, unlike on Cloudflare Pages.

Build environment variables per deployment. Actions supplies environment variables; Pages itself has no build configuration beyond the source and the branch.

Knowing these are absent prevents an hour of searching for a setting that was never there.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-repository-settings/evidence.png" alt="Repository Pages settings showing source, domain, and HTTPS configuration"><figcaption>Recorded settings for this site. The source and the custom domain are the two fields that determine what Pages serves and at which hostname; the rest are refinements.</figcaption></figure>

## Verification

Confirm each setting against the site's behaviour. The source matches how the site is built. The branch and folder match the workflow. The custom domain field is empty or names a domain that resolves. HTTPS is enforced only if a certificate exists. The workflow permission default is read-only. And the default branch matches the workflow trigger.

Then confirm the site serves the latest commit. A green workflow with stale content means one of the six is wrong.

## Limitations and recommendation

Settings are per repository and per environment. An organisation with twenty sites has twenty configurations, and they drift.

The recommendation is to record the six values in the repository's README and to check them when a deployment behaves unexpectedly. Most Pages problems are a setting rather than a build, and the six above account for nearly all of them.

Continue with [project site versus user site](/blog/github-pages-project-site/) and [debugging a failed workflow](/blog/github-pages-failed-workflow/).

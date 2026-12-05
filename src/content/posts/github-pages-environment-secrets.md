---
title: "Environment Variables in a Pages Workflow"
description: "How secrets reach a static build, why a variable read at build time ends up in the public HTML, and the split between build-time configuration and runtime secrets."
pubDate: 2026-12-05
modDate: 2026-12-05
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions"]
draft: false
seoTitle: "Environment Variables in a Pages Workflow"
seoDescription: "How secrets reach a static build, why a variable read at build time ends up in the public HTML, and the split between build-time configuration and runtime secrets."
---

```bash
grep -n "env:\|secrets\." .github/workflows/deploy.yml || echo "no env block"
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-environment-secrets/evidence.png" alt="Terminal output checking the workflow for environment and secret references" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. Whatever the workflow injects is available to the build, and a static build writes what it reads into files that anyone can fetch.</figcaption></figure>

A static site build runs once and produces files that are served to everyone. That makes every value it reads a public value, whether or not it arrived as a secret.

The distinction that matters is not secret versus variable. It is whether the value is used at build time or at request time, because a static site has no request time.

## Build-time values are published

An environment variable read during the build is compiled into the output. A public API base URL becomes a string in the HTML; a feature flag becomes a branch that was taken at build time.

That is fine for configuration and catastrophic for credentials. A secret passed to the build as `env` is available to every script the build runs, including a dependency's postinstall script, and it can end up in the output if any code writes it there.

The rule: a value that must stay secret cannot be used by a static build at all. It has to live behind a server, which for a static site means a function or an external API.

## Where the values come from

Three sources, in increasing order of safety.

A committed `.env` file is readable by anyone with the repository. It is appropriate for public configuration such as a site URL, and for nothing else.

A repository variable, set in the settings UI, is available to workflows and is not exposed in the repository. It is appropriate for non-sensitive configuration that differs between environments.

A repository secret is masked in logs and available only to workflows that reference it. It is appropriate for a token used by the build to fetch content, and it must never be written into the output.

```yaml
- name: Build
  run: npm run build
  env:
    PUBLIC_SITE_URL: ${{ vars.SITE_URL }}
    CONTENT_API_TOKEN: ${{ secrets.CONTENT_API_TOKEN }}
```

The `PUBLIC_` prefix is a convention, not a guarantee. It signals that the value is expected to appear in the output, which makes a review easier.

A value without the prefix is not automatically safe. Astro strips it from client bundles, but the build itself still reads it, and a script that writes configuration into a file will publish it regardless of the prefix. The prefix describes intent; the output is the evidence.

## Masking does not prevent leakage

GitHub masks secret values in logs by replacing them with `***`. That protects the log, not the artifact.

A secret written into `dist` is published regardless of masking. A secret used in a URL that the build fetches is visible in the network tab of anyone who loads the page, if the URL ends up in the HTML.

The check that catches it is a search of the output for the value, run before the deploy. A grep for a known prefix or a known length is enough to catch the common case.

## Keep the boundary explicit

The cleanest arrangement names the boundary in the code: a module that reads build-time configuration and validates it, and nothing else that touches `process.env`.

That module fails the build when a required value is missing, which is better than a page that renders with an empty string where a URL should be. It also gives a single place to review when a new value is added.

For Astro, `import.meta.env` exposes values prefixed with `PUBLIC_` to client code and keeps the rest server-side. In a fully static build there is no server side, so the prefix is the only thing separating configuration from code that runs in the browser.

## Preview builds need their own values

A preview deployment built from a pull request runs the same workflow with the same secrets unless the workflow restricts it. That is a leak vector: a contributor can open a pull request that prints a secret.

Two mitigations. Do not pass secrets to workflows triggered by `pull_request` from a fork, which GitHub enforces by default. And use a separate environment with its own values for previews, so a leaked preview token has no production access.

## Verification

Check four things after changing how values are supplied.

The build fails when a required value is absent, rather than producing a page with an empty string. The output contains no value that was supplied as a secret, confirmed by a search. The workflow does not pass secrets to pull request builds from forks. And the deployed page uses the production values rather than a preview default.

If a secret does reach the output, rotating it is the first action and removing it from the build is the second. Deleting the deployment does not recall a value that has already been served, and a static host keeps previous deployments available unless they are explicitly removed.

```bash
grep -rl "CONTENT_API_TOKEN" dist || echo "token not present in output"
```

An empty result is the expected answer. A match means the value reached a file that will be served publicly.

## Limitations and recommendation

This guide covers environment values for a static build on GitHub Actions. It does not cover OIDC federation to a cloud provider, which avoids long-lived secrets entirely, or runtime secrets for a function, which is a different execution model.

The recommendation is to treat every build-time value as public, keep secrets out of the build, and add a search of the output to the workflow. A static site cannot keep a secret at runtime because it has no runtime.

Continue with the [Actions workflow guide](/blog/github-pages-actions-workflow/) and the [permissions guide](/blog/github-pages-permissions/).

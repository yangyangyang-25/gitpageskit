---
title: "Workflow Permissions for GitHub Pages Deployments"
description: "Which scopes the deploy action needs, why id-token matters, and how to keep a static build from holding write access."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions", "GitPagesKit"]
draft: false
seoTitle: "Workflow Permissions for GitHub Pages Deployments"
seoDescription: "Which scopes the deploy action needs, why id-token matters, and how to keep a static build from holding write access."
---

A Pages deployment needs three permission scopes, and omitting one produces an error message that does not mention Pages. That is the practical reason to understand the block rather than copy it.

This tutorial covers the three scopes, the OIDC mechanism behind the third, and the pattern that keeps a build job from holding write access it does not need.

## Prerequisites

- A repository with a Pages workflow
- Permission to edit workflow files
- Node 20 or newer

## The three scopes

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

`contents: read` allows the checkout action to read the repository. Without it, checkout fails with a permission error that is clear about the cause.

`pages: write` allows the deploy action to publish to Pages. Without it, the deploy step fails with a message about being unable to create a deployment, which does not say "you are missing pages: write."

`id-token: write` allows the workflow to request an OpenID Connect token. That token is how the deploy authenticates to GitHub's Pages service without a stored secret. Without it, the deploy fails at the same step with a different message about authentication.

## Why OIDC instead of a secret

Older deployment patterns stored a personal access token in repository secrets. That token had broad scope, long life, and had to be rotated manually.

OIDC replaces it with a token minted per workflow run, valid for minutes, and scoped to the workflow's identity. Nothing is stored, so there is nothing to leak or rotate.

That is why `id-token: write` exists and why it is a separate scope from `pages: write`. The first authorises minting the token; the second authorises the action the token performs.

## Set the minimum at the workflow level

A `permissions` block at the top of the workflow applies to every job unless a job overrides it.

```yaml
permissions:
  contents: read
```

Then widen only where needed:

```yaml
jobs:
  build:
    permissions:
      contents: read
  deploy:
    permissions:
      pages: write
      id-token: write
```

That structure means the build job — which runs `npm ci` and executes whatever the dependency tree contains — cannot write to the repository or deploy anything. Only the deploy job, which runs a first-party action, holds the publishing scope.

## Avoid `write-all`

`permissions: write-all` appears in many copied workflows because it always works. It also grants the workflow the ability to modify code, issues, releases, and packages in order to publish a static file.

The risk is not theoretical: a compromised transitive dependency runs inside the build job with whatever the job's token allows. Reducing that to read-only costs one line.

## Record the scopes in the workflow comment

A `permissions` block with no explanation invites someone to simplify it. One comment line naming what each scope authorises prevents that.

## Understand what the deploy action actually does

`actions/deploy-pages` does not copy files to a server. It asks GitHub's Pages service to publish the artifact uploaded earlier in the run, authenticating with the OIDC token.

That is why the artifact must be uploaded in the same run, and why a deploy job that runs without a preceding build has nothing to publish. It is also why the deploy job does not check out the repository: it does not need the source, only the artifact.

Knowing that explains a failure that otherwise looks strange: a deploy step that fails with "artifact not found" when the build clearly ran. The artifact is scoped to the run, and a re-run of only the deploy job has no artifact from the earlier attempt.

## Check what the default token already has

Repository settings can set a default permission level for `GITHUB_TOKEN`. If the default is read-write, a workflow without a `permissions` block inherits it.

```bash
gh api repos/{owner}/{repo}/actions/permissions/workflow
```

The response includes `default_workflow_permissions`. Setting it to `read` at the organisation level and widening per workflow is the pattern that scales, because a new workflow starts restricted rather than permissive.

## Debug the permission failure specifically

When the deploy step fails, the message distinguishes the three cases imperfectly. Two checks narrow it.

```bash
gh run view <run-id> --log-failed | grep -iE "permission|token|pages"
```

A message about creating a deployment points at `pages: write`. A message about authentication or OIDC points at `id-token: write`. A message about checkout points at `contents: read`.

If the log is ambiguous, temporarily grant `pages: write` and `id-token: write` together and confirm the deploy succeeds. Then remove one at a time to identify which was missing. That is faster than reading the action's source.

## Do not grant write access to pull request workflows

A workflow triggered by `pull_request` from a fork runs with a read-only token by default, and that is deliberate. Granting write access to such a workflow allows a fork to publish to your Pages site.

Preview deployments for pull requests need a different target — a separate project, a comment with a build artifact, or no deployment at all.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-permissions/evidence.png" alt="Workflow run output showing permission configuration for a Pages deployment"><figcaption>Recorded workflow for this site. The build job runs with read-only access and the deploy job holds the publishing scopes, so a compromised dependency cannot modify the repository.</figcaption></figure>

## Verification

Confirm the configuration by breaking it deliberately. Remove `pages: write` and confirm the deploy step fails. Remove `id-token: write` and confirm the failure message differs. Restore both and confirm the deploy succeeds.

Then confirm the build job cannot write: add a step that attempts a `git push` in the build job and observe it fail. That is the property the split exists to guarantee.

## Limitations and recommendation

Permissions control what a workflow can do with the repository and Pages. They do not control what a dependency does at runtime — a script executed during `npm ci` runs with the runner's network access regardless of token scope.

The recommendation is to set `contents: read` at the workflow level, widen only in the deploy job, and avoid `write-all`. Three scopes in two jobs is enough for a static deployment and it removes a class of risk that costs nothing to avoid.

Continue with [the Actions workflow explained](/blog/github-pages-actions-workflow/) and [debugging a failed workflow](/blog/github-pages-failed-workflow/).

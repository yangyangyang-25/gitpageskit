---
title: "Deploy on Release Instead of Every Push"
description: "Deploying on every commit spends build minutes on work nobody sees. How to move production to tags, keep previews on pull requests, and avoid the version drift that follows."
pubDate: 2026-12-10
modDate: 2026-12-10
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions", "GitHub Pages"]
draft: false
seoTitle: "Deploy on Release Instead of Every Push"
seoDescription: "Deploying on every commit spends build minutes on work nobody sees. How to move production to tags, keep previews on pull requests, and avoid the version drift that follows."
---

```bash
grep -n -A3 "^on:" .github/workflows/deploy.yml | head -6
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-release-deploys/evidence.png" alt="Terminal output showing the trigger block of the deploy workflow" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The trigger is the policy: a branch push means every commit is a release, whether or not anyone intended it.</figcaption></figure>

A workflow triggered on every push to the default branch treats every commit as a release. That is convenient for a solo project and wasteful for anything else: a typo fix in a README triggers a full build, and a half-finished refactor goes live because it was pushed.

Moving the trigger to a tag separates the two events. Commits accumulate on the branch; a tag is the decision to publish.

## What changes when the trigger moves

The site no longer updates on push. That is the point, and it is also the risk: a team used to seeing changes live within a minute will report the deploy as broken.

Two habits make the change safe. Announce it once, and make the tag step part of the release checklist rather than a separate task someone remembers.

The benefit is a build history that maps to releases. Every deployment has a version, a date, and a message, which makes a rollback a decision about a version rather than an archaeology exercise through a list of commits with the same title.

## The trigger syntax

A tag trigger matches a pattern, and the pattern should be narrow enough to exclude incidental tags.

```yaml
on:
  push:
    tags:
      - "v*"
```

That matches `v1`, `v1.2.0`, and `v2.0.0-rc1`. It does not match a tag named `backup` or `temp`, which is the point: a tag that does not follow the convention does not deploy.

`workflow_dispatch` is worth keeping alongside it, so a deploy can be triggered by hand when a tag is not appropriate.

## The checkout needs tags

A shallow clone with `fetch-depth: 1` does not fetch tags, so a workflow triggered by a tag still needs them for anything that reads the version.

`fetch-depth: 0` is the simple answer and restores the full clone. `fetch-depth: 1` with `fetch-tags: true` is the cheaper one, and it is enough when the version comes from the current tag rather than from history.

The failure mode is a version that renders as an empty string, which is easy to miss because the page still builds.

## Rollback becomes a tag operation

With branch deploys, a rollback is a revert commit, which produces a new deployment that undoes a previous one. The history stays linear and the site reflects the branch.

With tag deploys, a rollback is either a new tag on an earlier commit or a re-run of an earlier workflow. Both are legitimate, and they leave different traces.

A new tag such as `v1.2.1` on the previous release's commit is the cleaner option: the version sequence continues, and the tag list remains an accurate history of what was deployed.

Re-running an old workflow is faster and leaves no new tag, which makes the deployed version ambiguous a month later.

## Keep previews on pull requests

Moving production to tags does not mean losing previews. A second workflow on `pull_request` can build and publish to a preview environment without touching production.

That arrangement gives the best of both: every pull request gets a URL, and production only moves when a tag is created.

The cost is two workflows to maintain. The alternative — one workflow with conditional deploys — is harder to read and easier to break, because the production and preview paths share steps that only apply to one.

## Version the site from the tag

A site deployed from tags should display the version somewhere, usually in the footer or a build info page. That makes the deployed state observable, which is the whole benefit of releasing by tag.

Reading the tag in the workflow and passing it to the build as an environment variable is the simplest mechanism. The build writes it into a file or into a meta tag, and the deployed page can be checked against the tag.

Without that, a tag-triggered deploy is indistinguishable from a branch deploy, and the version discipline is a convention rather than a fact, which means nobody can tell from the site whether the tag actually shipped.

## Pick a tag convention and keep it

The trigger pattern and the tag convention are the same decision. A pattern of `v*` implies tags like `v1.4.0`, and a tag like `release-1.4` will not deploy.

Two conventions are common: semantic versions with a `v` prefix, and date-based tags such as `2026.12.10`. Both work; the only requirement is that the pattern matches what people actually create.

The failure is a tag that looks right and does not match, which produces no workflow run and no error. Checking the Actions tab after creating a tag is the habit that catches it.

## Verification

Check four things after moving the trigger.

A push to the branch does not deploy. A tag matching the pattern does. The deployed page shows the tag version. And a manually triggered run still works for an emergency deploy.

```bash
git tag --sort=-v:refname | head -3
```

The tag list is the release history. A tag that does not match the pattern is a tag that will never deploy, which is worth knowing before someone creates one.

## Limitations and recommendation

This guide covers tag-triggered deployments to GitHub Pages. It does not cover semantic versioning policy, or the release tooling that creates tags automatically.

The recommendation is to trigger on a version pattern, keep a manual dispatch for emergencies, and display the version on the deployed site. A release is a decision, and the trigger should be where that decision is recorded.

Continue with the [Actions workflow guide](/blog/github-pages-actions-workflow/) and [caching npm installs](/blog/github-pages-cache-npm-actions/).

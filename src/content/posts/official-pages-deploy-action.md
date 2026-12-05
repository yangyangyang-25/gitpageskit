---
title: "Use the Official GitHub Pages Deploy Action"
description: "What deploy-pages does, why the artifact must come from the same run, and how to read its failure messages."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions", "GitPagesKit"]
draft: false
seoTitle: "Use the Official GitHub Pages Deploy Action"
seoDescription: "What deploy-pages does, why the artifact must come from the same run, and how to read its failure messages."
---

`actions/deploy-pages` is small and its behaviour is often misunderstood. It does not upload files, it does not build anything, and it cannot run in isolation. It asks GitHub's Pages service to publish an artifact that a previous step in the same run uploaded.

Understanding that single fact explains most of its failures.

## What the action does

It reads the artifact named `github-pages` from the current workflow run, requests a deployment for it, and waits for the deployment to complete.

That is the whole operation. Three consequences follow.

The artifact must exist in the same run. A deploy job that runs without a preceding upload has nothing to publish.

The artifact must be produced by `actions/upload-pages-artifact`, not by a generic upload action. The format is specific.

The job needs `pages: write` and `id-token: write`. Without them the request is rejected before it reaches the artifact.

## The minimal correct pair

```yaml
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4
```

The upload action packages `dist` into the Pages artifact format. The deploy action publishes it.

Separating them into two jobs is common and correct, as long as the deploy job depends on the build job.

```yaml
  deploy:
    needs: build
```

Without `needs`, the deploy job starts in parallel and finds no artifact.

## Reading the failure messages

Four messages account for almost every failure, and each maps to one cause.

**"Artifact not found"** means the upload step did not run in this run, or the artifact name differs. Check that the upload step is in a job that the deploy job depends on.

**"Resource not accessible by integration"** means `pages: write` is missing.

**"Unable to get ACTIONS_ID_TOKEN_REQUEST_URL"** means `id-token: write` is missing.

**"Deployment failed, try again later"** is the Pages service itself. Re-run once; if it repeats, check GitHub's status page rather than the workflow.

```bash
gh run view <run-id> --log-failed | grep -iE "artifact|permission|token|deployment"
```

That command prints the relevant lines rather than the full log.

## The artifact is scoped to the run

A re-run of only the deploy job has no artifact, because artifacts belong to a run and a re-run creates a new attempt.

That is why re-running a failed deploy often fails again with "artifact not found." The correct action is to re-run the whole workflow, which rebuilds and re-uploads.

```bash
gh run rerun <run-id>
```

Without `--job`, the command re-runs the entire workflow, which is what a deploy needs.

## Do not add a checkout to the deploy job

The deploy job does not need the repository. It publishes an artifact that already exists.

A checkout there is harmless and misleading: it suggests the deploy reads source files, which leads to edits that have no effect. If a deploy job needs a file, that file belongs in the artifact.

## Do not run it twice in one workflow

Two deploy steps in one workflow produce two deployments of the same artifact. The second usually fails with a conflict, and the failure is confusing because the first succeeded.

## Check the output reference before relying on it

The action exposes `page_url` as an output, which is used in the environment block. A typo in the step id produces an empty string rather than an error.

```yaml
      - id: deployment
        uses: actions/deploy-pages@v4
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
```

The id on the step must match the reference exactly. An empty URL is cosmetic in the run summary and breaks anything that consumes it, including a notification step.

## Understand the artifact name

`actions/upload-pages-artifact` publishes an artifact named `github-pages`. The deploy action looks for exactly that name.

If the upload step is given a different `name`, the deploy step cannot find it. That is a rare mistake and a confusing one, because both steps succeed individually.

```yaml
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
```

No `name` field is needed, and adding one breaks the pairing unless the deploy action is also configured to match.

## Do not compress the artifact

The artifact is a tar archive that the Pages service extracts. Compressing it beforehand produces a file the service cannot read, and the failure appears at deploy as an extraction error.

The action handles packaging. Any step that runs `tar` or `zip` on `dist` before the upload is either redundant or harmful.

## Environment and concurrency

Two settings make deployments observable and safe.

```yaml
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
```

The environment associates the deployment with the `github-pages` environment, which is where deployment history lives, and the `url` output surfaces the deployed address in the run summary.

```yaml
concurrency:
  group: pages
  cancel-in-progress: true
```

Without concurrency, two pushes in quick succession produce two deployments that can finish out of order, leaving the older commit live. Cancelling in progress means the newest commit wins.

## Verify what was deployed

The action reports a page URL. That is not proof the site serves the artifact.

```bash
gh api repos/{owner}/{repo}/pages/builds/latest --jq '.commit'
curl -s https://example.com/ | grep -o "<title>[^<]*</title>"
```

The first returns the commit Pages believes is live. The second confirms the site serves it. A mismatch between them means the deployment completed and the CDN has not caught up, or a different deployment is live.

<figure class="evidence-figure"><img src="/images/evidence/official-pages-deploy-action/evidence.png" alt="Workflow run showing artifact upload and Pages deployment steps"><figcaption>Recorded workflow for this site. The upload and deploy steps must be in the same run, because the deploy action publishes an artifact scoped to that run rather than reading the repository.</figcaption></figure>

## Verification

Confirm the setup by breaking it deliberately. Remove `needs: build` and observe the "artifact not found" failure. Remove `id-token: write` and observe the token failure. Restore both and confirm the deployment succeeds and the reported commit matches the pushed commit.

Then re-run only the deploy job and confirm it fails with the artifact message. That is the behaviour the documentation describes and the one people hit most often.

## Limitations and recommendation

The action publishes one artifact to one Pages site. It does not support previews per pull request, and it does not configure the repository's Pages source — that is a setting.

The recommendation is to keep the upload and deploy steps in one workflow with a `needs` dependency, set `concurrency` to cancel in progress, and verify the deployed commit rather than the reported URL.

Continue with [the Actions workflow explained](/blog/github-pages-actions-workflow/) and [workflow permissions](/blog/github-pages-permissions/).

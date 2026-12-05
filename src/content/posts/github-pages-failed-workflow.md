---
title: "Debug a Failed GitHub Pages Workflow"
description: "Read the failure, distinguish a build error from a deploy error, and fix the three causes that account for most runs."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Troubleshooting"
articleType: "troubleshooting"
tags: ["GitHub Actions", "GitPagesKit"]
draft: false
seoTitle: "Debug a Failed GitHub Pages Workflow"
seoDescription: "Read the failure, distinguish a build error from a deploy error, and fix the three causes that account for most runs."
---

## The symptom

A push produced a red run. The site still shows the previous version. The log is long and the failing line is somewhere in the middle.

A Pages workflow has two jobs, and the failure belongs to one of them. Determining which halves the search.

## Identify the failing job first

```bash
gh run list --workflow=deploy --limit 3
gh run view <run-id>
```

The run view lists jobs with their status. A failed build job means no artifact was produced. A failed deploy job means the artifact exists and publishing failed.

That distinction matters because the causes are unrelated: a build failure is a code or configuration problem, a deploy failure is a permission or artifact problem.

```bash
gh run view <run-id> --log-failed
```

The `--log-failed` flag prints only the failing steps, which is usually a few dozen lines rather than thousands.

## Build failures: read the last meaningful line

A build log ends with the error, but the useful line is often earlier — the command that failed, not the stack trace that followed.

The three most common build failures on a static site:

A missing dependency, because `npm ci` requires the lockfile to match `package.json`. The message names the package and says the lockfile is out of date.

A Node version mismatch, because a dependency requires a newer runtime. The message is usually a syntax error inside a transitive package, which does not mention the version.

A missing environment variable, because the build reads a value that exists locally in a `.env` file that is not committed. The message depends on the build tool; some throw, most silently use `undefined`.

```bash
grep -iE "error|cannot find|not defined|lockfile" /tmp/build.log | head -20
```

## Deploy failures: three messages, three causes

**"Artifact not found"** means the upload step did not run in this run, or the deploy job does not depend on the build job. Check `needs: build`.

**"Resource not accessible by integration"** means `pages: write` is missing from the permissions block.

**"Unable to get ACTIONS_ID_TOKEN_REQUEST_URL"** means `id-token: write` is missing.

The three are distinguishable in the log and each has a one-line fix.

## Check whether the workflow ran at all

A repository whose default branch is `master` and whose workflow triggers on `main` produces no runs, which is not a failure but looks like one.

```bash
gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name'
grep -A3 "^on:" .github/workflows/deploy.yml
```

A mismatch means the workflow is waiting for a branch that never receives pushes.

The same applies to a workflow file that is not on the default branch: GitHub only reads workflows from the default branch for `push` triggers.

## Record the failure before fixing it

A workflow failure that is fixed without a note is fixed without a lesson. One line — the failing job, the message, the cause — turns a repeated investigation into a lookup, and it is the only durable artifact a debug session produces.

## Distinguish a cancelled run from a failed one

A cancelled run shows a grey icon rather than a red one. It is not a failure, and re-running it is not the fix.

Cancellations come from `concurrency` with `cancel-in-progress: true` when a newer commit arrives, from a manual cancel, or from a job exceeding its timeout. The third case is a real problem and looks like a cancellation.

```bash
gh run view <run-id> --json conclusion,event --jq '{conclusion, event}'
```

A conclusion of `cancelled` with a `push` event usually means concurrency. A `cancelled` with no newer run in the list means a timeout, and the fix is to reduce the build time or raise the limit.

## Check the workflow file location

GitHub reads workflows from `.github/workflows/` at the repository root. A file nested one level deeper, or named with a `.yaml` extension in a repository that expects `.yml`, is ignored without an error.

```bash
ls -la .github/workflows/
```

The listing should show the file with a `.yml` or `.yaml` extension directly in that directory. A workflow that never appears in the Actions tab is usually misplaced rather than broken.

## Check whether the artifact path exists

An upload step that succeeds and a deploy step that reports no artifact can mean the path was empty rather than missing.

```yaml
      - run: npm run build
      - run: ls -la dist
```

The `ls` step fails the job at the point where the problem is visible. Without it, the failure appears at deploy with a message about artifacts, which points at the wrong thing.

A build that writes to `build` instead of `dist` produces exactly this, and the `ls` makes it obvious in one line.

## Check the runner's disk and time limits

A large image pipeline can exhaust the runner's disk or exceed the job timeout. The log shows either a write failure or a cancellation with no error.

```yaml
      - run: du -sh dist node_modules
```

A `node_modules` above a gigabyte or a `dist` above several hundred megabytes is a candidate. Reducing image variants or caching transforms addresses both.

## Check the concurrency cancellation

A run cancelled by a newer push shows as cancelled rather than failed. That is the intended behaviour of `cancel-in-progress`, and it is not an error.

If cancellations are frequent, the cause is usually a workflow that triggers on every push to a branch receiving rapid commits. Restricting the trigger to the default branch reduces it.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-failed-workflow/evidence.png" alt="Failed workflow run showing the failing job and step"><figcaption>Recorded run for this site. The failing job identifies whether the problem is in the build or the deploy, which are unrelated causes with different fixes.</figcaption></figure>

## Verification

After the fix, confirm the run completes both jobs and the site serves the new commit.

```bash
gh run view <run-id> --json conclusion --jq '.conclusion'
curl -s https://example.com/ | grep -o "<title>[^<]*</title>"
```

A successful conclusion with unchanged content means the deploy succeeded and the site is serving a different deployment — check the Pages source setting.

## Limitations and recommendation

The log is the primary evidence and it is usually sufficient. When it is not, re-running with additional debug output is cheaper than reading action source.

The recommendation is to read `--log-failed` before re-running, add an `ls` step after the build, and record which job failed. Those three habits resolve most failures without a second run.

Continue with [workflow permissions](/blog/github-pages-permissions/) and [the deploy action explained](/blog/official-pages-deploy-action/).

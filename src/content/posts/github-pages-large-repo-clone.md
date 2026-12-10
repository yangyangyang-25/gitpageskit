---
title: "Shallow Clones for Faster Workflows"
description: "Actions checks out the full history by default. When fetch-depth 1 is safe, when it silently breaks a build, and how to tell the difference before it costs a deploy."
pubDate: 2026-12-10
modDate: 2026-12-10
author: "Jun Yang"
category: "GitHub Actions"
articleType: "tutorial"
tags: ["GitHub Actions"]
draft: false
seoTitle: "Shallow Clones for Faster Workflows"
seoDescription: "Actions checks out the full history by default. When fetch-depth 1 is safe, when it silently breaks a build, and how to tell the difference before it costs a deploy."
---

```bash
git rev-list --count HEAD
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-large-repo-clone/evidence.png" alt="Terminal output showing the commit count of the repository" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The commit count is the size of the clone: a repository with thousands of commits pays for all of them on every workflow run.</figcaption></figure>

`actions/checkout` fetches the full history by default. For a repository with a few thousand commits and large binary files, that is a download that happens on every run and is almost never used by the build.

`fetch-depth: 1` fetches a single commit. The clone becomes small and fast, and a handful of features stop working in ways that are not obvious.

## What a shallow clone loses

Four things, and each has a workaround rather than a fix.

**Git history** is absent, so anything that counts commits, reads a tag list, or computes a version from `git describe` fails or returns nothing.

**Tags** are not fetched unless requested, so a workflow that deploys on a tag has nothing to compare against.

**The diff against a base branch** is unavailable, which breaks path filters that use `git diff` and any step that inspects what changed.

**Submodules** are not initialised, which is a separate setting but often discovered at the same time.

For a static site build, none of those usually matter. The build reads files and writes output; it does not care how many commits produced them, which is why the depth can usually be reduced without any change to the output.

## Where it breaks a build

The common break is a version string. A site that displays a build number from `git rev-list --count HEAD` gets `1` on every deploy, because a shallow clone has one commit.

The second is a "last updated" date derived from `git log -1 --format=%cd`. That still works with depth 1, because the single commit is the latest one. A date derived from the first commit does not.

The third is a workflow that uses `dorny/paths-filter` or a similar action to decide whether to build. Those actions compare against a base, which needs history.

## Set the depth deliberately

Three values cover most cases.

`fetch-depth: 1` for a build that only needs the working tree. `fetch-depth: 0` for anything that needs tags, history, or a diff. And a number such as `50` for a workflow that needs a recent window, which keeps the clone small while allowing a diff against the previous release.

The mistake is setting `0` everywhere "to be safe". That restores the full clone cost on every run, including the runs that would have been fine with one commit, and it hides the real problem when a clone is slow because of a large file in history.

## Fetch tags without the history

A workflow that needs a tag can request tags specifically, which is cheaper than the full history.

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 1
    fetch-tags: true
```

That combination gives the current commit and the tag list, which covers a version computed from the nearest tag on the current commit. It does not cover `git describe` across history, which needs the commits between tags.

## Submodules and LFS need their own settings

A repository with submodules gets none of them by default, even with a full-depth clone. `submodules: true` fetches them, and `submodules: recursive` fetches nested ones.

Git LFS is the other setting. A repository that stores large files through LFS checks out pointer files unless `lfs: true` is set, and a build that reads an image gets a text file instead of an image.

Both are easy to miss because the clone succeeds. The failure appears later, as a missing directory or a corrupt asset, and the log points at the build rather than at the checkout.

## Binary files are the real cost

A shallow clone helps most with a repository that has large files in history. A repository of text commits clones in a second either way; a repository with a hundred megabytes of images across its history clones slowly regardless of the working tree size.

For the second, the durable fix is to keep binary files out of the repository, not to shallow-clone around them. A shallow clone reduces the download; it does not remove the reason the download is large.

## Measure the checkout step, not the job

The clone is one step in a job that also installs, builds, and uploads. A job that got faster may have got faster for a different reason.

The step duration is listed in the workflow log, and that is the number to compare. A clone that took 40 seconds and now takes 4 is the whole saving; a clone that took 40 and now takes 38 means the repository is small and the setting is not the lever.

For a repository under a few hundred commits, the honest conclusion is usually that the clone was never the bottleneck.

## Verification

Check four things after changing the depth.

The clone step reports a shorter duration. The build produces the same output as before the change. Any version or date displayed on the site still changes between deploys. And a workflow that compares against a base branch still runs rather than failing silently.

```bash
git log --oneline | wc -l
```

Run locally to see the history size the workflow is avoiding. A repository with fewer than a hundred commits gains little from a shallow clone.

## Limitations and recommendation

This guide covers clone depth for GitHub Actions workflows. It does not cover caching of dependencies, which is a separate optimisation, or partial clones with a filter, which is a different mechanism.

The recommendation is to set depth 1 for builds that only need the working tree, add `fetch-tags` when a tag is needed, and keep large binaries out of history rather than shallow-cloning around them. A clone setting is a correctness decision disguised as a speed one.

Continue with [caching npm installs](/blog/github-pages-cache-npm-actions/) and [failed workflow troubleshooting](/blog/github-pages-failed-workflow/).

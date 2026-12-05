import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { auditSite, countBodyWords } from "./content-audit.mjs";

async function write(root, relativePath, content) {
  const target = path.join(root, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content);
}

const FILLER_SENTENCE =
  "A measured observation records the exact command, the captured output, and the decision that followed from it.";

function filler(targetWords, label) {
  const paragraphs = [];
  let words = 0;
  let index = 0;
  while (words < targetWords) {
    index += 1;
    const paragraph = `Step ${index} for ${label}: ${FILLER_SENTENCE} The operator reruns the check and compares the new output with the saved result before accepting the change.`;
    paragraphs.push(paragraph);
    words += countBodyWords(paragraph);
  }
  return paragraphs.join("\n\n");
}

function typeForIndex(index) {
  if (index < 5) return "pillar";
  if (index < 17) return "tutorial";
  return "troubleshooting";
}

function article(slug, overrides = {}) {
  const title = overrides.title ?? `Complete Astro Guide ${slug}`;
  const description =
    overrides.description ?? `A practical and reproducible guide for the ${slug} workflow.`;
  const articleType = overrides.articleType ?? "tutorial";
  const targetWords = overrides.targetWords ?? (articleType === "pillar" ? 1250 : 950);
  const body =
    overrides.body ??
    `## Problem and outcome

This fixture demonstrates a concrete result for ${slug}.

${filler(targetWords, slug)}

## Implementation

\`\`\`bash
npm run build
\`\`\`

<figure><img src="/images/evidence/${slug}/evidence.png" alt="Build result for ${slug}"><figcaption>Actual fixture output.</figcaption></figure>

Read [guide one](/blog/guide-one/) and [guide two](/blog/guide-two/).

## Verification

Confirm the command exits successfully and compare the output with the saved result.

## Limitations and recommendation

Use this method for static Astro sites only.`;

  return `---
title: "${title}"
description: "${description}"
pubDate: 2026-06-11
author: "Jun Yang"
category: "Astro Guides"
articleType: "${articleType}"
tags: ["Astro", "Testing"]
draft: false
seoTitle: "${overrides.seoTitle ?? title}"
seoDescription: "${overrides.seoDescription ?? description}"
---

${body}
`;
}

async function fixtureSite(options = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "astroseo-audit-"));
  const count = options.count ?? 22;
  const slugs = Array.from({ length: count }, (_, index) => `guide-${index + 1}`);

  for (const [index, slug] of slugs.entries()) {
    const overrides = index === 0 ? options.firstArticle ?? {} : {};
    const articleType = overrides.articleType ?? typeForIndex(index);
    await write(root, `src/content/posts/${slug}.md`, article(slug, { ...overrides, articleType }));
    await write(root, `public/images/evidence/${slug}/source.txt`, "npm run build\n");
    await write(root, `public/images/evidence/${slug}/result.txt`, "build complete\n");
    await write(root, `public/images/evidence/${slug}/evidence.png`, "fixture image");
  }

  await write(
    root,
    "src/config/site.ts",
    'export const siteConfig = { siteUrl: "https://example.com" };\n'
  );

  for (const page of ["about", "contact", "privacy", "terms", "disclaimer"]) {
    const contactText =
      page === "contact"
        ? "https://github.com/example/site/issues Do not submit credentials or sensitive data."
        : page === "about"
          ? "Purpose Audience Editorial principles Jun Yang tested where practical corrections update policy"
          : "Editorial and legal information for this publication.";
    await write(root, `src/pages/${page}.astro`, contactText);
  }
  await write(
    root,
    "src/components/Footer.astro",
    "/about/ /contact/ /privacy/ /terms/ /disclaimer/ https://github.com/example/site"
  );

  const mapRows = slugs.map((slug) => `| ${slug} | retain | ${slug} | retained | none | no |`);
  mapRows.push("| old-guide | merge | guide-1 | overlapping intent | legacy section | yes |");
  await write(
    root,
    "docs/content-consolidation-map.md",
    `| Existing slug | Decision | Retained target | Reason | Absorbed sections | Redirect |\n| --- | --- | --- | --- | --- | --- |\n${mapRows.join("\n")}\n`
  );
  await write(root, "public/_redirects", options.redirects ?? "/blog/old-guide/ /blog/guide-1/ 301\n");
  return root;
}

test("accepts a complete 22-article site", async () => {
  const report = await auditSite(await fixtureSite());
  assert.deepEqual(report.errors, []);
  assert.equal(report.articles.length, 22);
  assert.equal(report.redirects.length, 1);
  assert.deepEqual(report.typeCounts, { pillar: 5, tutorial: 12, troubleshooting: 5 });
});

test("counts prose words without code blocks or HTML tags", () => {
  const words = countBodyWords("One two three.\n\n```bash\nnpm run build\n```\n\n<figure><img src=\"/x.png\" alt=\"x\"></figure>\n\n[link](/blog/a/)");
  assert.equal(words, 4);
});

test("rejects an article count other than 22", async () => {
  const report = await auditSite(await fixtureSite({ count: 21 }));
  assert.match(report.errors.join("\n"), /expected 22 published articles, found 21/);
});

test("rejects an article below the type word floor", async () => {
  const shortBody = `## Problem and outcome

Short body only.

<figure><img src="/images/evidence/guide-1/evidence.png" alt="Build result"><figcaption>Fixture.</figcaption></figure>

Read [guide one](/blog/guide-one/) and [guide two](/blog/guide-two/).

## Verification

Confirm the command exits successfully.

## Limitations and recommendation

Use this for static sites only.`;
  const report = await auditSite(
    await fixtureSite({ firstArticle: { body: shortBody, articleType: "tutorial" } })
  );
  assert.match(report.errors.join("\n"), /guide-1: \d+ body words is below the absolute floor of 850/);
});

test("rejects a pillar that only clears the absolute floor", async () => {
  const body = `## Problem and outcome

${filler(900, "guide-1")}

<figure><img src="/images/evidence/guide-1/evidence.png" alt="Build result"><figcaption>Fixture.</figcaption></figure>

Read [guide one](/blog/guide-one/) and [guide two](/blog/guide-two/).

## Verification

Confirm the command exits successfully.

## Limitations and recommendation

Use this for static sites only.`;
  const report = await auditSite(
    await fixtureSite({ firstArticle: { body, articleType: "pillar" } })
  );
  assert.match(report.errors.join("\n"), /guide-1: \d+ body words is below the pillar floor of 1200/);
});

test("rejects a missing articleType", async () => {
  const root = await fixtureSite();
  await write(
    root,
    "src/content/posts/guide-3.md",
    article("guide-3").replace('articleType: "tutorial"\n', "")
  );
  const report = await auditSite(root);
  assert.match(report.errors.join("\n"), /guide-3: missing articleType/);
});

test("rejects an article without verification", async () => {
  const body = article("guide-1").split("## Verification")[0];
  const report = await auditSite(await fixtureSite({ firstArticle: { body } }));
  assert.match(report.errors.join("\n"), /guide-1: missing section: Verification/);
});

test("rejects fewer than two contextual blog links", async () => {
  const body = article("guide-1")
    .replace(" and [guide two](/blog/guide-two/)", "")
    .replace("---\n\n", "");
  const report = await auditSite(await fixtureSite({ firstArticle: { body } }));
  assert.match(report.errors.join("\n"), /guide-1: expected at least 2 contextual blog links/);
});

test("rejects missing evidence", async () => {
  const body = article("guide-1")
    .replace("/images/evidence/guide-1/evidence.png", "/images/evidence/missing/evidence.png")
    .replace("---\n\n", "");
  const report = await auditSite(await fixtureSite({ firstArticle: { body } }));
  assert.match(report.errors.join("\n"), /guide-1: missing evidence image/);
});

test("rejects an evidence image without alt text", async () => {
  const body = article("guide-1").replace('alt="Build result for guide-1"', 'alt=""').replace("---\n\n", "");
  const report = await auditSite(await fixtureSite({ firstArticle: { body } }));
  assert.match(report.errors.join("\n"), /guide-1: evidence image requires alt text/);
});

test("rejects a missing redirect for a merged slug", async () => {
  const report = await auditSite(await fixtureSite({ redirects: "" }));
  assert.match(report.errors.join("\n"), /old-guide: missing redirect/);
});

test("rejects a redirect chain", async () => {
  const redirects = "/blog/old-guide/ /blog/middle-guide/ 301\n/blog/middle-guide/ /blog/guide-1/ 301\n";
  const report = await auditSite(await fixtureSite({ redirects }));
  assert.match(report.errors.join("\n"), /redirect chain/);
});

test("rejects duplicate titles", async () => {
  const root = await fixtureSite();
  await write(root, "src/content/posts/guide-2.md", article("guide-2", { title: "Complete Astro Guide guide-1" }));
  const report = await auditSite(root);
  assert.match(report.errors.join("\n"), /duplicate title/);
});

test("rejects banned launch-template phrases", async () => {
  const body = article("guide-1").replace("## Problem and outcome", "## Problem and outcome\n\nPublishing note").replace("---\n\n", "");
  const report = await auditSite(await fixtureSite({ firstArticle: { body } }));
  assert.match(report.errors.join("\n"), /guide-1: banned phrase: Publishing note/);
});

test("rejects an incomplete About page", async () => {
  const root = await fixtureSite();
  await write(root, "src/pages/about.astro", "This is a short About page.");
  const report = await auditSite(root);
  assert.match(report.errors.join("\n"), /about: missing editorial principles/);
});

test("rejects missing trust links in the footer", async () => {
  const root = await fixtureSite();
  await write(root, "src/components/Footer.astro", "/about/ /contact/");
  const report = await auditSite(root);
  assert.match(report.errors.join("\n"), /footer: missing link: \/privacy\//);
});

test("accepts a Contact page that reads the Issues URL from site config", async () => {
  const root = await fixtureSite();
  await write(root, "src/pages/contact.astro", "<a href={siteConfig.issuesUrl}>Issues</a> Do not submit sensitive data.");
  await write(root, "src/config/site.ts", 'export const siteConfig = { siteUrl: "https://example.com", issuesUrl: "https://github.com/example/site/issues" };\n');
  const report = await auditSite(root);
  assert.doesNotMatch(report.errors.join("\n"), /contact: missing GitHub Issues URL/);
});

test("rejects a taxonomy full of single-use tags", async () => {
  const root = await fixtureSite();
  const tags = Array.from({ length: 8 }, (_, index) => `"Single ${index}"`).join(", ");
  await write(
    root,
    "src/content/posts/guide-3.md",
    article("guide-3").replace('tags: ["Astro", "Testing"]', `tags: [${tags}]`)
  );
  const report = await auditSite(root);
  assert.match(report.errors.join("\n"), /tags appear on a single article/);
});

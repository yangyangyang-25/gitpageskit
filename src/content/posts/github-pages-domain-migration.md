---
title: "Move a GitHub Pages Site to a New Domain"
description: "Plan a domain migration: lower TTL first, keep both hostnames live, and decide what happens to the old URLs."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Custom Domains"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Move a GitHub Pages Site to a New Domain"
seoDescription: "Plan a domain migration: lower TTL first, keep both hostnames live, and decide what happens to the old URLs."
---

Moving a GitHub Pages site to a new domain is a two-part problem: making the new domain serve the site, and deciding what the old domain does afterward. Most migrations handle the first and skip the second, which leaves two hostnames serving identical content indefinitely.

This tutorial covers the sequence, the preparation that cannot be done at the last minute, and the redirect options that Pages does and does not provide.

## Prerequisites

- A working site on the current domain
- Access to both domains' DNS
- A record of which URLs are indexed

## Lower the TTL before anything else

DNS changes propagate at the speed of the old TTL. A record with a 24-hour TTL keeps serving the old answer for up to a day after the change, which means the migration is not reversible quickly and the window is long.

Set the TTL to 300 seconds at least a day before the migration. That wait is the only step that cannot be compressed.

```bash
dig +short example.com A
dig example.com A | grep -i ttl
```

Confirm the new TTL has propagated before proceeding, using two resolvers.

## Record the URL inventory

The old domain's indexed URLs are what a redirect has to preserve. Export them before the change, because the data is easier to collect while the old domain is live.

```bash
curl -s https://old-domain.com/sitemap-0.xml | grep -o "<loc>[^<]*" | sed 's|<loc>||' > old-urls.txt
wc -l old-urls.txt
```

Also note the pages that get external links — the homepage, the most-cited articles, any page a partner linked to. Those are the ones where a broken redirect costs the most.

## Add the new domain without removing the old

The sequence that avoids downtime: add the new domain in Pages settings, configure its DNS, wait for the certificate, then update the site's canonical origin and rebuild.

Keeping the old domain configured during this window means both hostnames serve the site. That is duplicate content, and it is better than an outage.

Once the new domain is verified, remove the old domain from Pages settings. The old hostname then falls back to `username.github.io`, which still serves the site — a detail that surprises people expecting the domain to stop working.

## Update the origin in one place

The build embeds the origin into canonicals, the sitemap, and the feed. If that value lives in more than one file, the migration will miss one.

```js
// astro.config.mjs
export default defineConfig({
  site: "https://new-domain.com",
  base: "/"
});
```

Rebuild and confirm every generated URL uses the new origin.

```bash
npm run build
grep -o "https://[^<\"]*" dist/sitemap-0.xml | sort -u | head -5
```

Both the old and new domains appearing means something is still hardcoded.

## Decide what the old domain does

GitHub Pages has no redirect engine, so the old domain cannot issue a 301 on its own. Four options exist.

**A proxy in front of the old domain.** A Cloudflare redirect rule or a Worker issues a 301 from the old hostname to the new one, preserving the path. This is the correct solution and requires the old domain's DNS to point at the proxy rather than at Pages.

**Meta-refresh pages at the old paths.** Publish an HTML page at each old URL containing a meta refresh and a canonical to the new URL. This works for a handful of URLs and becomes unmanageable beyond that. It is also a soft redirect that search engines treat differently from a 301.

**Keep both domains serving.** Accept duplicate content. Search engines will usually consolidate on the canonical, which now names the new domain. This is the least work and the slowest to resolve.

**Let the old domain lapse.** Only appropriate when the site has no search presence or external links.

For a site with any traffic, the first option is worth the setup.

## Verify the migration from both sides

```bash
curl -sI https://new-domain.com/ | head -3
curl -sI https://old-domain.com/ | head -5
curl -s https://new-domain.com/blog/example/ | grep -o 'rel="canonical" href="[^"]*"'
```

The new domain returns 200. The old domain either redirects with a 301 or still returns 200 and is a known duplicate. The canonical on an article names the new domain.

Then check the sitemap on the new domain contains only new-domain URLs, and submit it.

## Watch for the certificate gap

The new domain needs its own certificate, which takes time. During that window the new domain may serve HTTP only. Do not announce the migration until HTTPS works on the new domain, because a link shared during the gap produces a browser warning.

```bash
echo | openssl s_client -connect new-domain.com:443 -servername new-domain.com 2>/dev/null | openssl x509 -noout -subject -dates
```

A certificate naming the new domain with a recent date means the gap is closed.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-domain-migration/evidence.png" alt="Domain and canonical verification during a GitHub Pages migration"><figcaption>Recorded verification for this site. Confirming the canonical origin changed in the built output is what proves the migration reached the pages readers arrive at, not just the homepage.</figcaption></figure>

## Verification

Confirm six things after the migration. The new domain serves over HTTPS. An article URL on the new domain returns 200 with the new canonical. The sitemap lists only new-domain URLs. The old domain either redirects or is accepted as a duplicate. Search console shows the new property. And a link from an external site still reaches the content, whether directly or through a redirect.

Then keep the old domain registered. Letting it lapse after a migration returns a domain that others may acquire and use, which is a worse outcome than the duplicate content.

## Limitations and recommendation

Pages cannot redirect the old hostname by itself, and meta refresh is a weak substitute for a 301. If the site has search traffic, plan for a proxy or accept a slow consolidation.

The recommendation is to lower the TTL first, keep both domains live during the transition, update the origin in one place, and decide the old domain's fate before starting. The last decision is the one most often deferred, and it is the one that determines whether the migration ends.

Continue with [custom domain setup](/blog/github-pages-custom-domain-setup/) and [DNS records for GitHub Pages](/blog/github-pages-dns-records/).

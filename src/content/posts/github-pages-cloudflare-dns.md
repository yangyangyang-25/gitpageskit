---
title: "Use Cloudflare DNS with GitHub Pages"
description: "Point a Cloudflare-managed domain at GitHub Pages, get the certificate issued, and decide when to enable the proxy."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Custom Domains"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Use Cloudflare DNS with GitHub Pages"
seoDescription: "Point a Cloudflare-managed domain at GitHub Pages, get the certificate issued, and decide when to enable the proxy."
---

Cloudflare as a DNS provider and GitHub Pages as a host is a common combination that fails in one specific way: the certificate never issues because Cloudflare is proxying the domain during validation.

The fix is to start in DNS-only mode, let the certificate issue, then decide whether to enable the proxy.

## Prerequisites

- A domain whose nameservers point at Cloudflare
- A GitHub repository with Pages enabled
- Access to both dashboards

## Understand what the proxy does to validation

Cloudflare's proxy sits in front of the origin and terminates TLS at the edge. When GitHub tries to validate domain ownership by requesting a file over HTTP, the request reaches Cloudflare rather than GitHub, and the validation fails.

That failure is not obvious. The Pages settings show a certificate error that persists, the domain resolves, and the site is unreachable over HTTPS. The natural assumption is that something is wrong with GitHub, and the actual cause is a setting in Cloudflare.

DNS-only mode — the grey cloud — makes the record resolve directly to GitHub's addresses, which lets validation succeed.

## Set the record in DNS-only mode first

For an apex domain, four `A` records pointing at GitHub's Pages addresses. For `www`, a `CNAME` to `username.github.io`.

```text
example.com      A      185.199.108.153
example.com      A      185.199.109.153
example.com      A      185.199.110.153
example.com      A      185.199.111.153
www.example.com  CNAME  username.github.io
```

All four `A` records are required. A partial set works until GitHub rotates an address, at which point a fraction of requests fail — which reads as intermittent downtime rather than a configuration error.

Set the proxy status to DNS only on every record. Confirm in the dashboard that the cloud is grey, not orange.

## Add the domain in GitHub settings

With DNS resolving directly, add the domain in the repository's Pages settings. GitHub writes a `CNAME` file into the published output and starts the certificate process.

```bash
dig +short example.com A
curl -s https://username.github.io/repo/CNAME
```

The first command should return the four addresses. The second should return the bare domain name, which confirms the published output carries the association.

If the `CNAME` file contains a protocol or a trailing path, the association is invalid and the certificate request will not start.

## Wait for the certificate before enforcing HTTPS

The certificate usually issues within an hour and can take up to a day. During that window the site is reachable over HTTP and not over HTTPS.

```bash
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject -dates
```

A certificate naming `*.github.io` means the request is still being served by the default host, so DNS is not yet pointing at Pages. A certificate naming your domain with a recent date means issuance succeeded.

Enforce HTTPS only after that. Enforcing early produces a browser warning for every visitor during the window, which is worse than serving HTTP for a few hours on a site that is not yet announced.

## Decide whether to enable the proxy

Once the certificate exists, the proxy can be enabled. It brings Cloudflare's caching, WAF, and analytics, at the cost of a second TLS layer and a set of behaviours that can confuse debugging.

Three considerations decide it.

Caching: Cloudflare will cache HTML according to its own rules unless you configure cache rules. A stale page after a deploy is the most common surprise.

Headers: Cloudflare can add security headers that GitHub Pages cannot. That is a genuine reason to proxy.

Redirects: Cloudflare supports redirect rules, which fills the gap left by Pages having no redirect engine. For a site that consolidates URLs, that is often the deciding factor.

If none of those apply, DNS-only is simpler and removes a layer from every future investigation.

## Keep the origin and the edge separate in your notes

Once the proxy is on, every response passes through two systems. A header can be added by Cloudflare and a redirect can come from Pages, and the two are indistinguishable in a browser.

Record which layer owns what: Pages owns the content, the canonical, and the 404 page; Cloudflare owns TLS termination, caching, and any redirect rules added there. When something changes unexpectedly, that record tells you where to look first.

## Verify the full path after switching

Enabling the proxy changes the edge that serves the site, so re-verify rather than assuming.

```bash
curl -sI https://example.com/ | grep -iE "^(HTTP|server|cf-cache-status)"
curl -s https://example.com/blog/example/ | grep -o 'rel="canonical" href="[^"]*"'
```

The `server` header changes to `cloudflare` when the proxy is active. The canonical must still name the custom domain, because the origin is unchanged.

Check a cache status of `MISS` on the first request and `HIT` on the second. If HTML is cached, a content correction will not appear until the cache expires or is purged — which is the behaviour to configure deliberately rather than discover.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-cloudflare-dns/evidence.png" alt="DNS records and certificate verification for a GitHub Pages custom domain"><figcaption>Recorded verification for this site. Confirming resolution in DNS-only mode before enabling the proxy is what allows the certificate challenge to reach GitHub rather than stopping at Cloudflare's edge.</figcaption></figure>

## Verification

Confirm five things after the switch. The domain resolves over HTTPS with a valid certificate. The `www` hostname redirects to the canonical hostname. The canonical tag names the custom domain. A missing path returns 404 rather than the homepage. And a second request shows either a cache hit or a revalidated response, depending on the policy you chose.

Then check the old `github.io` hostname. It still serves the site, which is a duplicate rather than a redirect, and it should be either accepted or handled with a redirect rule.

## Limitations and recommendation

The proxy adds a layer that can hide the origin's behaviour. When debugging a header or a redirect, check whether the response came from Cloudflare or from Pages before changing anything.

The recommendation is to start DNS-only, get the certificate, then enable the proxy only for a specific reason — headers, redirects, or caching. Enabling it by default adds complexity to every future investigation for benefits a static site may not need.

Continue with [DNS records for GitHub Pages](/blog/github-pages-dns-records/) and [HTTPS certificate troubleshooting](/blog/github-pages-https-certificate/).

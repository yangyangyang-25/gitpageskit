---
title: "HTTPS Certificate Troubleshooting on GitHub Pages"
description: "Why the certificate does not issue, how to read its state, and the DNS settings that block validation."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Custom Domains"
articleType: "troubleshooting"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "HTTPS Certificate Troubleshooting on GitHub Pages"
seoDescription: "Why the certificate does not issue, how to read its state, and the DNS settings that block validation."
---

## The symptom

The custom domain resolves. The site is reachable over HTTP. HTTPS produces a browser warning, and the Enforce HTTPS checkbox in repository settings is greyed out or produces an error when ticked.

A certificate that never issues has one of four causes, and three are DNS.

## Check what certificate is being served

```bash
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject -issuer -dates
```

Three possible results, each meaning something different.

A subject naming `*.github.io` means the request is still reaching GitHub's default host, so DNS is not pointing at Pages yet.

A subject naming your domain with an expiry in the past is a stale certificate that failed to renew.

A connection failure means nothing is listening on 443 for that hostname, which points at the DNS record.

## Cause 1: the proxy is intercepting validation

If the domain is managed by Cloudflare and the record is proxied — the orange cloud — the validation request terminates at Cloudflare rather than reaching GitHub. The certificate never issues.

Set the records to DNS-only, wait for the certificate, then enable the proxy if it is needed.

```bash
dig +short example.com A
```

The output shows GitHub's addresses when the record is DNS-only. A Cloudflare address in the output means the proxy is active.

That single check identifies the most common cause, and it is invisible in GitHub's settings.

## Cause 2: the apex is missing records

Four `A` records are required for an apex domain. A partial set works until GitHub rotates an address.

```bash
dig +short example.com A | wc -l
```

Four is correct. One or two is a partial configuration that will fail intermittently, and the failure may appear as a certificate problem because the validation request lands on an address that no longer serves the site.

## Cause 3: the CNAME target has a protocol or a path

A `CNAME` pointing at `https://username.github.io` or `username.github.io/repo` is invalid. The target is a hostname and nothing else.

```bash
dig +short www.example.com CNAME
```

The output should be exactly `username.github.io.` — a bare hostname, optionally with a trailing dot.

The same rule applies to the `CNAME` file in the repository:

```bash
curl -s https://username.github.io/repo/CNAME
```

A value with `https://` in it is silently invalid and prevents issuance.

## Cause 4: the domain was added in the wrong order

The sequence matters. Adding the domain in settings first, then creating DNS records, allows the certificate process to start and retry. Creating DNS first and enabling HTTPS enforcement before issuance produces a warning that persists after the certificate arrives.

If the checkbox is greyed out, the certificate does not exist yet. If it is available and produces an error, the domain association is stale — remove and re-add the domain in settings, which restarts the process.

## Check whether the domain has a conflicting association

A domain can only be attached to one Pages site at a time. If it was previously used by another repository, the association may still exist there, and the new repository's request fails silently.

The symptom is a domain that resolves to the old site, or a certificate that issues for the wrong content. Check the old repository's Pages settings for the domain and remove it there first.

That is the one cause that is not DNS and not a settings order problem, and it is easy to miss because everything in the new repository looks correct.

## Force a re-check

Removing the custom domain in settings and adding it again restarts the certificate process. That is the standard remedy for a process that has stalled, and it is safe: the DNS records stay in place.

After re-adding, wait. Issuance usually completes within an hour and can take up to 24. Checking every five minutes does not accelerate it.

## Check for conflicting records at the same name

A `CNAME` and an `A` record at the same hostname is invalid DNS, and some providers accept it and return one or the other unpredictably.

```bash
dig +short www.example.com A
dig +short www.example.com CNAME
```

If both return values, remove the `A` records. The `CNAME` should be the only record at that name.

A wildcard `*` record can also interfere, because it catches the hostname when no explicit record exists.

## Check the redirect from HTTP

After enforcement, an HTTP request should return a 301 to the HTTPS URL rather than serving content.

```bash
curl -sI http://example.com/ | grep -iE "^(HTTP|location)"
```

A 200 over HTTP means enforcement is off, and readers who type the domain without a scheme stay on an insecure connection. That is worth checking separately from the certificate, because the two are configured by different controls.

## Verify from outside your network

A local resolver may serve a cached answer long after the change. Check from a network that has never queried the domain, or query an authoritative nameserver directly.

```bash
dig +short example.com A @1.1.1.1
dig +short example.com A @8.8.8.8
```

Different answers mean propagation is still in progress, and the certificate check is premature.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-https-certificate/evidence.png" alt="Certificate state and DNS resolution checked during HTTPS troubleshooting"><figcaption>Recorded inspection for this site. Reading the certificate subject identifies whether the request reaches GitHub at all, which separates a DNS problem from an issuance problem.</figcaption></figure>

## Verification

After the fix, confirm four things. The certificate subject names the domain rather than `*.github.io`. The expiry is in the future and recent. The `www` hostname also serves a valid certificate. And the Enforce HTTPS checkbox is available and can be ticked.

Then confirm HTTP redirects to HTTPS after enforcement, rather than serving the same content at both.

## Limitations and recommendation

GitHub issues one certificate per custom domain, including the `www` variant. There is no way to upload your own certificate, and no way to configure HSTS through Pages.

The recommendation is to check DNS before touching settings, and to keep the proxy off until the certificate exists. Those two habits prevent the failure, and the certificate subject is the fastest way to identify it when it happens.

Continue with [custom domain setup](/blog/github-pages-custom-domain-setup/) and [DNS records for GitHub Pages](/blog/github-pages-dns-records/).

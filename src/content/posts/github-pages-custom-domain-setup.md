---
title: "GitHub Pages Custom Domain Setup"
description: "Add a domain in the right order, set the DNS records Pages expects, and enable HTTPS without breaking the apex."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Custom Domains"
articleType: "pillar"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "GitHub Pages Custom Domain Setup"
seoDescription: "Add a domain in the right order, set the DNS records Pages expects, and enable HTTPS without breaking the apex."
---

A custom domain on GitHub Pages involves three systems that must agree: the repository settings, the DNS records, and the certificate. Getting them in the right order takes ten minutes; getting them in the wrong order produces a browser warning that persists until the certificate is reissued.

This guide covers the order, the records, the apex-versus-www decision, and the verification that proves all three agree.

## Decide apex or www before touching DNS

A site is served from one canonical hostname. The other should redirect to it, and on GitHub Pages that redirect is a DNS-level CNAME rather than an HTTP redirect.

Two configurations are common and both work.

**Apex as canonical.** `example.com` serves the site via four `A` records; `www.example.com` has a `CNAME` pointing at `username.github.io`, which makes GitHub serve a redirect to the apex.

**www as canonical.** `www.example.com` has a `CNAME` to `username.github.io`; the apex has `A` records, and GitHub redirects the apex to `www`.

Pick one and make it the value in repository settings. Setting both without deciding produces a site reachable at two hostnames, which splits canonical signals and confuses analytics.

The practical choice: apex for a publication, `www` for anything that may later move to a CDN that prefers a subdomain.

## Set the repository domain first

Add the custom domain in Settings, Pages, before creating DNS records. GitHub writes a `CNAME` file into the published output and begins the certificate process for that hostname.

If DNS is not yet resolving, the check shows a warning and the certificate request fails. That is recoverable: the process retries. The unrecoverable mistake is the opposite order — enabling HTTPS enforcement before a certificate exists, which produces a warning that persists after the certificate is issued.

```bash
# After adding the domain, confirm the file is in the published output
curl -s https://username.github.io/repo/CNAME
```

That file must contain the bare domain, no protocol and no trailing slash. A `CNAME` with `https://` in it is silently invalid.

## Create the DNS records

For an apex domain pointing at GitHub Pages, four `A` records:

```text
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

For a `www` subdomain, a `CNAME` to `username.github.io`.

```bash
dig +short example.com A
dig +short www.example.com CNAME
```

All four `A` records should be present. A partial set works until GitHub rotates an address, at which point a fraction of requests fail — a failure that looks like intermittent downtime.

If the domain is managed by Cloudflare, set the records to DNS-only (grey cloud) during certificate issuance. Proxying intercepts the validation request and the certificate never issues. Proxying can be enabled afterward.

## Enable HTTPS last

Once the DNS check passes, tick "Enforce HTTPS". GitHub issues a certificate through Let's Encrypt, which usually completes within an hour and can take up to 24.

```bash
curl -sI https://example.com/ | head -3
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -dates -subject
```

The certificate subject should name the domain, and the dates should show a recent issuance. A certificate naming `*.github.io` means the request is still being served by the default host, which means DNS is not yet pointing at Pages.

## Update the site's own configuration

The custom domain changes the origin, and every absolute URL in the build follows it. If the site config still names the `github.io` hostname, the sitemap and canonicals will advertise the wrong origin even though the site is served from the domain.

```js
export default defineConfig({
  site: "https://example.com",
  base: "/"
});
```

With a custom domain the base is `/`, even for a repository whose name suggested a subpath. Rebuilding after this change is required; the config is read at build time.

```bash
npm run build
grep -o "https://[^<\"]*" dist/sitemap-0.xml | sort -u | head -3
```

If both the custom domain and the `github.io` hostname appear, something is hardcoded.

## Understand what the CNAME file does and does not do

The `CNAME` file in the published root is a declaration, not a redirect. It tells Pages which hostname to answer for; it does not create DNS records and it does not move traffic.

Two consequences follow. Deleting the file removes the domain association, and Pages falls back to the `github.io` hostname. And editing it by hand to a domain that does not resolve produces a certificate warning rather than a working site.

```bash
curl -s https://username.github.io/repo/CNAME
```

The output should be the bare hostname. A value with a trailing newline is fine; one with `https://` or a path is not.

## Plan for the transition period

Certificates take time, and DNS propagates unevenly. During the transition some requests hit the new configuration and some hit cached records.

Two practices reduce the confusion. Do not enable HTTPS enforcement until the certificate is issued, because the enforcement makes the failure visible to every visitor rather than only to you. And keep the old hostname serving during the transition rather than removing records, so a visitor with a stale DNS cache still reaches the site.

Check propagation from more than one resolver before concluding anything:

```bash
dig +short example.com A @1.1.1.1
dig +short example.com A @8.8.8.8
```

Different answers from the two mean propagation is still in progress, and the certificate check is not yet meaningful.

## Record the domain decision in the repository

A `CNAME` file in the published output is the machine-readable record. A line in the README is the human-readable one, and it should name the canonical hostname and what the other hostname does.

That note is what prevents a future contributor from "fixing" the redirect by pointing `www` at the apex with an `A` record, which breaks the certificate.

## Check the certificate covers both hostnames

A certificate issued for `example.com` does not cover `www.example.com` unless both are configured on the same Pages site. GitHub issues a certificate covering both when the domain is set as the apex and the `www` record exists.

```bash
echo | openssl s_client -connect www.example.com:443 -servername www.example.com 2>/dev/null | openssl x509 -noout -subject
```

If the subject names only the apex, the `www` record is missing or points elsewhere, and visitors arriving at `www` see a warning.

## Decide whether the domain belongs to the repository or the account

A custom domain is configured per repository on Pages, which means two repositories cannot share one hostname. If the plan is to serve a blog and a documentation site, they need separate domains or separate subdomains.

A subdomain is the cheaper arrangement: `docs.example.com` and `www.example.com` can point at different repositories, each with its own `CNAME`. A single apex domain can only serve one.

That constraint is worth checking before naming anything, because moving a site from `example.com/docs` to `docs.example.com` later changes every URL, every canonical, and every internal link.

## Handle the old URLs

A site that was previously served at `username.github.io/repo/` now lives at `example.com/`. The old URLs still resolve, because GitHub keeps serving the project site, which means two hostnames serve the same content.

That is a duplicate-content situation, not a redirect. GitHub Pages cannot issue a 301 from the old hostname to the new one, so the practical options are a proxy in front of the old hostname or accepting the duplication until the old URLs age out.

Plan for this before the migration if the site has any search presence.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-custom-domain-setup/evidence.png" alt="DNS and HTTPS verification output after attaching a custom domain to GitHub Pages"><figcaption>Recorded verification for this site. Confirming DNS resolution before enabling HTTPS enforcement is what prevents the certificate warning that otherwise persists after the domain starts working.</figcaption></figure>

## Verification

Confirm five things after the domain is live. The apex returns 200 over HTTPS. The `www` hostname redirects to the chosen canonical. The certificate names the domain and is not expired. The canonical tag on an article uses the custom domain. And the sitemap contains only the custom domain.

Then check the old hostname: it should either redirect or be accepted as a known duplicate, not silently serve a second copy that nobody monitors.

## Limitations and recommendation

GitHub Pages supports one custom domain per site and does not support wildcard subdomains. It also does not let you set `Strict-Transport-Security`, so HSTS must be handled elsewhere if required.

The recommendation is to decide the canonical hostname before the first indexed page, set the repository domain before DNS, and enable HTTPS last. That order avoids the one failure that outlasts its cause.

Continue with [DNS records for GitHub Pages](/blog/github-pages-dns-records/) and [HTTPS certificate troubleshooting](/blog/github-pages-https-certificate/).

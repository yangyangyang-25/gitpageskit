---
title: "DNS Records for GitHub Pages Custom Domains"
description: "The exact A and CNAME records Pages expects, why all four A records matter, and how to verify them from more than one resolver."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Custom Domains"
articleType: "tutorial"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "DNS Records for GitHub Pages Custom Domains"
seoDescription: "The exact A and CNAME records Pages expects, why all four A records matter, and how to verify them from more than one resolver."
---

A custom domain on GitHub Pages needs either four `A` records or one `CNAME`, depending on whether the hostname is an apex or a subdomain. Getting the count wrong produces intermittent failures that are hard to attribute because they only affect some requests.

This tutorial covers the records, the reason for four addresses, and the verification that catches a partial configuration.

## Prerequisites

- A domain with access to its DNS provider
- A repository with Pages enabled
- A terminal with `dig`

## Apex versus subdomain

An apex domain — `example.com` — cannot have a `CNAME` record according to the DNS specification, because a `CNAME` excludes other record types and the apex must also carry `NS` and `SOA` records. Some providers allow it through CNAME flattening, which resolves the target and returns `A` records. That works, and it is provider-specific behaviour.

A subdomain — `www.example.com` or `docs.example.com` — can and should use a `CNAME`, because the target may change and a `CNAME` follows it.

The practical configuration for a single site:

```text
example.com      A      185.199.108.153
example.com      A      185.199.109.153
example.com      A      185.199.110.153
example.com      A      185.199.111.153
www.example.com  CNAME  username.github.io
```

## Why four A records

GitHub serves Pages from four addresses for redundancy and load distribution. Returning all four lets a resolver pick one and lets a client retry against another when one fails.

Publishing a single `A` record works most of the time. It fails when the chosen address is unavailable or when GitHub rotates it, and the failure appears as partial unavailability rather than a clean outage — which is much harder to diagnose.

```bash
dig +short example.com A | sort
```

Four lines is correct. Fewer means a partial configuration, even if the site currently loads.

## The CNAME value has no protocol

The `CNAME` target is a hostname, not a URL. A record pointing at `https://username.github.io` is invalid, and some providers will accept it and then fail to resolve.

```text
www.example.com  CNAME  username.github.io.
```

The trailing dot is optional in most dashboards and means "fully qualified." Without it, some providers append the zone name and produce `username.github.io.example.com`, which resolves to nothing.

The same rule applies to the `CNAME` file in the repository: bare hostname, no protocol, no path.

## Check TTL before a migration

A low TTL makes a future migration fast, because resolvers stop serving the old answer sooner. A high TTL is fine once the configuration is stable.

If a migration is planned, lower the TTL to 300 seconds a day before, so the change propagates within minutes rather than hours. That is the one preparation step that cannot be done at the last minute, because the old TTL governs how long the old answer persists.

## Verify from more than one resolver

A single `dig` queries one resolver, which may have a cached answer. Two resolvers give a better picture.

```bash
dig +short example.com A @1.1.1.1
dig +short example.com A @8.8.8.8
```

Different answers mean propagation is in progress. That is normal within the TTL window and is not evidence of a misconfiguration.

For the `CNAME`:

```bash
dig +short www.example.com CNAME @1.1.1.1
dig +short www.example.com A @1.1.1.1
```

The second command resolving through the `CNAME` to GitHub's addresses confirms the chain works end to end.

## Watch for the conflicting records

Two record types at the same name produce unpredictable behaviour. A `CNAME` alongside an `A` record at `www` is invalid and some providers will silently drop one.

```bash
dig +short www.example.com A
dig +short www.example.com CNAME
```

If both return values, the zone has a conflict. Remove the `A` records at that name and keep the `CNAME`.

The same applies to a wildcard: a `*` record that catches subdomains will also catch the `www` if no explicit record exists, and the result may point somewhere unexpected.

## Record the values in the repository

DNS lives outside the repository, so the configuration is not visible to anyone reading the code. A short note in the README listing the four `A` records and the `CNAME` target saves a lookup during the next migration or incident.

## Understand what a resolver caches

A DNS answer is cached for the TTL on the record, and the cache is per resolver. That means a change is visible to some users and not others for the duration of the old TTL, and a check from one network proves nothing about another.

That behaviour explains the most confusing part of any DNS migration: a site that works for you and fails for a colleague, with no configuration difference between you. The difference is which resolver answered.

For verification, query an authoritative nameserver directly rather than a recursive resolver:

```bash
dig +short example.com A @ns1.your-provider.com
```

An authoritative answer reflects the zone as configured, without any cache in between. If it differs from what a public resolver returns, the public cache has not expired yet and the change is deployed.

## Do not proxy during certificate issuance

If the DNS provider is Cloudflare, the proxy intercepts the validation request and the certificate never issues. Set the records to DNS-only until the certificate exists.

That is covered in detail in the Cloudflare-specific guide, and it is worth repeating here because it is the single most common reason a correct-looking DNS configuration does not produce a working HTTPS site.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-dns-records/evidence.png" alt="DNS record configuration and resolution output for a GitHub Pages domain"><figcaption>Recorded verification for this site. Querying two resolvers distinguishes a propagation delay from a wrong record, which is the difference between waiting and fixing.</figcaption></figure>

## Verification

Confirm four things. All four `A` records resolve for the apex. The `www` `CNAME` resolves through to GitHub's addresses. No name has both a `CNAME` and an `A` record. And the resolved addresses match the current published set rather than an old one.

Then check from a network you have not used before, such as a mobile connection. A resolver that has never queried the domain shows the current state rather than a cached one.

## Limitations and recommendation

DNS records point a name at a host. They do not configure the host, and they do not create a certificate. Both are separate steps that must follow.

The recommendation is to publish all four `A` records, use a `CNAME` for subdomains with a bare hostname target, and verify from two resolvers. A partial configuration is the failure that looks like intermittent hosting trouble.

Continue with [custom domain setup](/blog/github-pages-custom-domain-setup/) and [HTTPS certificate troubleshooting](/blog/github-pages-https-certificate/).

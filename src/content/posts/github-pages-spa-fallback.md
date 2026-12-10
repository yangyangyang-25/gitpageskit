---
title: "Single-Page App Fallbacks on GitHub Pages"
description: "A client-side router needs every path to return the app shell. The 404.html trick that works on Pages, what it costs in status codes, and when to avoid it."
pubDate: 2026-12-10
modDate: 2026-12-10
author: "Jun Yang"
category: "Troubleshooting"
articleType: "tutorial"
tags: ["GitHub Pages"]
draft: false
seoTitle: "Single-Page App Fallbacks on GitHub Pages"
seoDescription: "A client-side router needs every path to return the app shell. The 404.html trick that works on Pages, what it costs in status codes, and when to avoid it."
---

```bash
ls public/404.html 2>/dev/null || echo "no 404.html in public"
```

<figure class="evidence-figure"><img src="/images/evidence/github-pages-spa-fallback/evidence.png" alt="Terminal output checking for a custom 404 template" width="1400" height="988" /><figcaption>Recorded repository command and output for this site. The 404 page is the only rewrite mechanism a static host offers, which is why a client-side router depends on it.</figcaption></figure>

GitHub Pages has no rewrite rules. A request for a path that does not correspond to a file returns the 404 page, and nothing in the repository can change that.

A single-page application depends on the opposite: every path has to return the app shell, so the router can take over. The usual workaround is to make the 404 page the app shell.

## How the trick works

Two pieces are needed: a `404.html` that is a copy of the app shell, and a script in it that reconstructs the requested path and hands it to the router.

The script reads `location.pathname`, stores it, and redirects to the root with the path encoded. The app then restores it on load.

```html
<script>
  const path = location.pathname + location.search;
  location.replace("/?redirect=" + encodeURIComponent(path));
</script>
```

The application reads the query parameter, calls its router with that path, and replaces the URL so the address bar shows the original route.

## The status code is wrong, and that is the cost

The response for a deep link is `404`, because that is what the server returned before the client-side redirect. A crawler sees a 404 for a URL that a reader can use.

That is acceptable for an application behind a login. It is a real problem for a public content site, where a 404 status means the page is excluded from the index.

For a content site the correct answer is not a client-side router at all. Prerendering each route produces real files, real status codes, and no fallback needed. A static site generator with file-based routing does this by default.

## The base path problem

On a project site, the app is served from `/<repo>/`, and the fallback script has to respect that prefix. A hardcoded `location.replace("/")` sends the reader to the account root rather than the project.

The script should compute the base from the deployment configuration, or read it from a value injected at build time. A relative redirect to `./` is usually enough, because the 404 page is served from the same directory depth.

The failure is a redirect loop: the fallback sends the reader to a path that 404s, which serves the fallback again. A loop guard in the script prevents the obvious case.

## The flash before the redirect

The fallback is a redirect, so the reader sees the 404 page for a moment before the app loads. On a slow connection that moment is long enough to notice, and it reads as an error.

Two mitigations. The 404 page should render the app's loading state rather than a "not found" message, so the flash looks like a slow load rather than a failure. And the redirect should happen before any visible content paints, which means an inline script in the head rather than one at the end of the body.

Neither removes the flash. Both make it look intentional, which is the most a redirect-based fallback can do.

## What the fallback does not fix

It does not fix asset paths. The shell loads its JavaScript from a hashed path; if that path is absolute without the base, the app fails to boot and the reader sees a blank page rather than a route.

It does not fix a router that assumes the root. A router configured with a base of `/` will not match `/repo/some-route`, and the result is a page that loads the shell and then renders its own not-found state, which is more confusing than a plain 404.

And it does not fix the status code, which remains 404 for every deep link.

## When to skip the fallback entirely

Three cases where the fallback is the wrong solution.

A content site. Prerender the routes; there is no need for a client router.

A site with a handful of routes. A page per route is simpler than a router and a fallback.

A site that needs correct status codes for SEO. A 404 for a real page is a permanent disadvantage, and no client-side workaround changes what the server returned, so the fallback trades a working deep link for an indexable one.

## Do not let the fallback be cached

A 404 response is usually cacheable by default in some browsers and intermediaries, which means the fallback page can be served for a route that later becomes real.

Setting `Cache-Control: no-store` on the 404 response prevents that, at the cost of a fetch on every miss. For a fallback that exists to redirect, the cost is negligible and the correctness is worth it.

A static host may not let you set a header on the 404 response specifically, which is another reason the fallback belongs to an application rather than to a content site.

## Verification

Check four things after adding the fallback.

A deep link loads the app rather than the 404 message. The address bar shows the original path after load. A static asset under a nested path still resolves. And a genuinely missing path shows the app's own not-found state rather than a blank page.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.github.io/repo/some/deep/route
```

A `404` is expected here and is the cost of the approach. A `200` would mean the host is rewriting, which GitHub Pages does not do.

## Limitations and recommendation

This guide covers the 404 fallback for a single-page application on GitHub Pages. It does not cover hosting with rewrite rules, which removes the need for the trick, or server-side rendering, which changes the problem entirely.

The recommendation is to use the fallback only for an application that genuinely needs a client router, compute the base path rather than hardcoding it, and never use it for content that should be indexed. A 404 is the right status for a missing page and the wrong one for a real route.

Continue with [the 404 fix guide](/blog/github-pages-404-fix/) and [blank page troubleshooting](/blog/github-pages-blank-page/).

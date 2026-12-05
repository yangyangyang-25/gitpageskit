---
title: "Fix a Blank GitHub Pages Site"
description: "A blank page with a green deploy is almost always a script, path, or Jekyll problem. Three checks identify which."
pubDate: 2026-06-07
modDate: 2026-12-04
author: "Jun Yang"
category: "Troubleshooting"
articleType: "troubleshooting"
tags: ["GitHub Pages", "GitPagesKit"]
draft: false
seoTitle: "Fix a Blank GitHub Pages Site"
seoDescription: "A blank page with a green deploy is almost always a script, path, or Jekyll problem. Three checks identify which."
---

## The symptom

The URL returns 200. The browser shows a white page. The console has errors, or worse, has none.

A blank page with a successful deployment narrows to three causes, and they are distinguishable from the page source.

## Check 1: is there content in the HTML

View source, not the rendered page. A single-page application returns a shell with an empty root element and renders everything with JavaScript.

```bash
curl -s https://example.com/ | wc -c
curl -s https://example.com/ | grep -c "<div id=\"root\"></div>"
```

A response under a few hundred bytes with an empty root div means the page has no server-rendered content. That is expected for a single-page app and fatal for a content site that needs indexing.

If the HTML contains the content and the page is still blank, the cause is CSS: a rule hiding the body, a `display: none` on a wrapper, or a stylesheet that failed to load and left everything unstyled but present.

## Check 2: did the assets load

A blank page with content in the HTML usually means the stylesheet or the script 404'd.

```bash
curl -s https://example.com/ | grep -o 'src="[^"]*"' | head -5
curl -s https://example.com/ | grep -o 'href="[^"]*\.css"' | head -3
```

Take one path from the output and request it directly. A 404 means the base path is wrong, which is covered in detail elsewhere: the HTML was generated for a root deployment while the site is served from a subpath.

If the asset returns 200 but the page is still blank, check the response body. A host that returns an HTML 404 page with a 200 status, or a misconfigured content type, produces a script that fails to parse.

## Check 3: is Jekyll eating the asset directory

GitHub Pages runs published files through Jekyll unless a `.nojekyll` file exists. Jekyll ignores directories starting with an underscore, and most frameworks emit exactly that.

```bash
curl -sI https://example.com/.nojekyll | head -1
curl -sI https://example.com/_astro/ | head -1
```

A 404 on `.nojekyll` and a 404 on `_astro/` together identify the cause. The HTML is served, the assets are not, and the page renders blank because its script never loaded.

The fix is one empty file in the published root.

## Check whether the build produced the page at all

A blank page can be a 200 response for a route that rendered nothing, rather than a missing file. The distinction matters because the fix differs.

```bash
npm run build
ls dist/index.html
wc -c dist/index.html
```

A file of a few hundred bytes is a shell with no content. A file of a few kilobytes with no visible content is a layout that renders nothing — usually a slot that was never filled, or a conditional that excluded everything.

That second case is common in a template refactor: the layout expects a prop, the page does not pass it, and the result is valid HTML with an empty body.

## Check 4: is the script failing at runtime

If both the HTML and the assets are correct, the script ran and threw. The console shows the error, but only if you open it.

```js
// Paste in the console of the blank page
window.addEventListener("error", (e) => console.log("ERR", e.message, e.filename));
```

Common runtime causes on a static host: an `import` path that resolves at build time but not at runtime, a `process.env` reference that was not replaced, and an API call to a relative path that resolves against the wrong origin.

A `process.env` reference is worth checking specifically, because it throws `process is not defined` in the browser and is invisible in the build log.

## Check 5: is a router swallowing the route

A single-page app with a router configured for `history` mode will render nothing if the initial path does not match a route. A trailing slash mismatch is enough.

```bash
curl -sI https://example.com/blog/post | grep -i location
```

If the host redirects `/blog/post` to `/blog/post/`, and the router expects the first form, the initial render finds no match and produces an empty page.

The fix is to normalise the path before routing, or to configure the router with the trailing-slash form the host uses.

## Check the response status, not only the body

A blank page served with a 200 is different from a blank page served with a 404 that happens to have a layout. The first is a rendering problem, the second is a routing problem.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/blog/post/
```

A 404 on the deep path with a 200 on the root means the route was never generated, and the blank page is the 404 template rendering without content. That points back to the build rather than to the deployment.

## The decision table

| HTML has content | Assets load | Likely cause |
| --- | --- | --- |
| No | Yes | Client-rendered app, or script failed |
| No | No | Base path or `.nojekyll` |
| Yes | No | Stylesheet missing, page unstyled not blank |
| Yes | Yes | CSS hiding content, or router mismatch |

Reading the table before the console saves the most time, because the two causes that produce a truly blank page are distinguishable from the HTML alone.

<figure class="evidence-figure"><img src="/images/evidence/github-pages-blank-page/evidence.png" alt="Page source and asset requests inspected for a blank GitHub Pages deployment"><figcaption>Recorded inspection for this site. Viewing the source rather than the rendered page separates a rendering failure from a delivery failure, which have different fixes.</figcaption></figure>

## Verification

After the fix, confirm three things. The page renders content without JavaScript, if it is a content site. The console shows no 404s for assets. And the first meaningful paint happens before any script runs.

Then check a deep path, not just the homepage. A site whose homepage works and whose articles are blank has a per-template problem rather than a site-wide one.

## Limitations and recommendation

A blank page is a symptom, not a cause. The five checks above narrow it, and each has a specific fix rather than a general one.

The recommendation is to view the source before opening the console, and to add `.nojekyll` to every repository that publishes an underscore directory. Those two habits resolve the majority of blank-page reports in under a minute.

Continue with [base path problems](/blog/github-pages-base-path/) and [why Pages shows old content](/blog/github-pages-old-content/).

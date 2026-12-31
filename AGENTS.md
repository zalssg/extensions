# Zal Extensions — AI Development Guide

Read `README.md` for the overview, API reference, and starter template. Follow the hard constraints below whenever creating or editing a Zal extension.

## Target Contract (Zal 1.0.0)

* Start every file with `'use strict';`.
* Declare `const zalVersion = '1.0.0';` near the top and export it on `module.exports`.
* Export a plain object with `zalVersion` (required), `onBuild(site)` (optional), and `widgets` (optional, mapping HTML `id` strings to `(page, site) => string`).
* Keep everything self-contained in a single `.js` file with zero external dependencies.

## Sandbox Constraints

Extensions execute inside an isolated `node:vm` context (`Object.create(null)` global with `codeGeneration: { strings: false, wasm: false }`):

* **Available:** Standard ECMAScript built-ins (`Object`, `Array`, `String`, `Number`, `Boolean`, `Date`, `RegExp`, `Map`, `Set`, `Math`, `JSON`, `encodeURI`, `encodeURIComponent`), `module`, `exports`, and the `site` / `page` arguments.
* **Unavailable (never use):** `require`, `import`, `process`, `Buffer`, `console`, `URL`, `URLSearchParams`, `setTimeout`, `setInterval`, `fetch`, `fs`, `path`, `__dirname`, `__filename`.
* **Disabled (never use):** `eval()`, `new Function()`, WebAssembly.
* **Synchronous only:** Do **not** make `onBuild` or widget functions `async`, and do not return Promises. Zal invokes both hooks synchronously; returning a Promise from a widget renders `[object Promise]`.
* **No mutation:** `site`, `site.pages`, `site.config`, `site.runtime`, and `page` are deeply frozen. Copy arrays before sorting (e.g., `[...site.pages].sort(...)`).

## Data and Execution Gotchas

* **Frontmatter values are always flat strings.** Zal parses `key: value` lines verbatim without YAML type coercion.
  * Never test boolean flags with `if (page.frontmatter.draft)`. Compare normalized strings instead: `String(page.frontmatter.draft || '').trim().toLowerCase() === 'true'`.
  * Parse comma-separated lists manually (e.g., `String(page.frontmatter.tags || '').split(',')`).
  * Parse ISO dates in UTC (`text.includes('T') ? text : `${text}T00:00:00Z``) and guard with `Number.isNaN(date.getTime())`.
* **Page bodies are not exposed.** Each entry in `site.pages` (and each widget's `page`) only contains `{ srcDir, url, frontmatter }`. Do not reference `page.body`, `page.content`, or `page.html`.
* **Live mode URLs:** Check `site.runtime.isLiveMode`.
  * When `true`, emit root-relative paths (e.g., `/about/post.html`) so links work on the local preview server.
  * When `false`, join paths with `site.config.websiteURL.replace(/\/+$/, '')` (Zal guarantees `websiteURL` is an `http://` or `https://` URL ending in `/`).
* **File output (`site.writeFile`):**
  * Call `site.writeFile(relativePath, content)` inside `onBuild(site)`, not inside widgets.
  * Both arguments must be strings. Use clean relative paths (e.g., `'feed.xml'`, `'data/index.json'`) without leading slashes or `..` segments.
* **Widget matching and error safety:**
  * Widgets only replace **empty** (`<div id="my-widget"></div>`) or **self-closing** (`<div id="my-widget" />`) elements, and replace the entire tag.
  * Widgets run after frontmatter and Markdown rendering, so placeholders may appear in either templates or Markdown files.
  * Return `''` to remove the placeholder cleanly; return `undefined` or `null` to leave it untouched.
  * **Never throw inside a widget.** An uncaught error in a widget fails rendering for the entire page. Always guard against missing or malformed frontmatter and fall back to `''`.
* **Escaping:** Always pass untrusted or frontmatter-derived values through `site.escapeHtml()` before interpolating them into HTML or XML text and attributes.

## Code Style

* Match the reference extensions (`articlewidget.js`, `sitemap.js`): `'use strict'`, 2-space indentation, single quotes, semicolons, `/* ... */` block comments on top-level functions, and deterministic tie-breaking when sorting pages (e.g., `a.url.localeCompare(b.url)`).
* Do all site-wide filtering, sorting, and data preparation once in `onBuild(site)` rather than repeating it inside every widget call.

## Pre-Delivery Checklist

Before finishing an extension, verify:

1. `zalVersion` is declared at the top and exported on `module.exports`.
2. Zero Node.js globals, `console` calls, `URL` constructors, `async` hooks, or `eval`/`Function` calls appear anywhere in the file.
3. All frontmatter checks handle missing keys and string values safely.
4. Generated links respect `site.runtime.isLiveMode`.
5. All interpolated text and attribute values are escaped with `site.escapeHtml()`.
6. Widget functions handle missing data gracefully without throwing.

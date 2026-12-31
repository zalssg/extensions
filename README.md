# Zal Extensions

Extensions are standalone JavaScript files that add custom features to a Zal static website without modifying Zal itself. Every extension runs inside an isolated sandbox so it can safely read site metadata and generate output without accessing the rest of your computer.

## Adding Extensions

1. Place the extension's `.js` file inside the folder configured under `source.extensionsDir` in `zal-config.json` (by default, `source/extensions`).
2. Add the filename to the optional `extensions` array in `zal-config.json`:

```json
{
  "extensions": [
    "articlewidget.js",
    "sitemap.js"
  ]
}
```

Zal loads extensions in the order they appear in this list. Duplicate entries are ignored automatically.

## Extension File Format

Each extension must use `'use strict';` and assign a plain object to `module.exports` containing one required version field and up to two optional hooks:

| Property | Required | Description |
| :--- | :--- | :--- |
| `zalVersion` | Yes | A semantic version string (`MAJOR.MINOR.PATCH`, such as `'1.0.0'`) declaring the Zal version the extension targets. |
| `onBuild(site)` | No | A function that runs once per build after all Markdown pages are parsed and before HTML templates are rendered. Use it to sort pages, precompute data, or write extra files. |
| `widgets` | No | An object mapping HTML element `id` names to render functions with the signature `(page, site) => string`. |

### Version Compatibility

Declare `zalVersion` near the top of your script and include it in `module.exports`. Zal rejects any extension that omits `zalVersion`, uses an invalid format, targets a version newer than the active Zal release, or targets a version older than Zal's minimum compatible version.

## How the API Works

During each build, Zal collects all Markdown pages and passes a read-only `site` object to your extension.

### The `site` Object

Every property on `site` is deeply frozen and cannot be modified.

* **`site.pages`**: An array of objects describing every Markdown page in the build. Each item contains:
  * `srcDir` — the configured source folder name from `markdown[].srcDir`.
  * `url` — the page's clean site-relative path (for example, `/` or `/about/hello.html`).
  * `frontmatter` — an object of key-value strings parsed from the page's frontmatter.
* **`site.config`**: An object containing public site settings:
  * `websiteURL` — your configured base URL, guaranteed to end with a trailing slash (`/`).
* **`site.runtime`**: An object describing the active build environment:
  * `version` — the current Zal version string (such as `'1.0.0'`).
  * `isLiveMode` — `true` when running under `zal.js --live`, and `false` during a standard production build. Check this flag if your extension should output root-relative links during local previews and full URLs for production.
* **`site.escapeHtml(value)`**: Escapes `&`, `<`, `>`, `"`, and `'` so untrusted text or frontmatter values can be placed safely inside HTML or XML.
* **`site.writeFile(relativePath, content)`**: Queues a UTF-8 text file to be written inside your configured output directory (`global.outDir`). Both arguments must be strings, and paths that attempt to escape the output directory are rejected.

### The `page` Object

Each widget render function receives `(page, site)`, where `page` is a deeply frozen `{ srcDir, url, frontmatter }` object representing the specific page currently being rendered.

### How Widgets Match HTML

When Zal renders an HTML template, it looks for empty or self-closing elements whose `id` attribute matches a key in your extension's `widgets` object:

```html
<div id="page-count"></div>
```

If the matching widget function returns a string (or any value other than `undefined` or `null`), Zal replaces that entire tag with the returned markup. Returning `undefined` or `null` leaves the original tag untouched.

## Sandbox Rules

Extensions run inside an isolated JavaScript virtual machine with strict safety limits:

* **No Node.js APIs or imports**: `require()`, `fs`, `process`, `console`, timers, and network calls are unavailable. Use standard JavaScript features and the `site` object instead.
* **No dynamic code evaluation**: `eval()`, `new Function()`, and WebAssembly are disabled.
* **Five-second timeout**: Any extension that runs longer than five seconds is terminated.
* **Non-fatal errors**: If an extension throws an error or fails version validation, Zal prints a yellow warning, skips that extension, and finishes building the rest of your site.

## Extension Template

Copy this template to start a new extension. It demonstrates version declaration, live-mode awareness, writing an output file, and rendering a widget.

```js
'use strict';

const zalVersion = '1.0.0';

let pageSummary = [];

/*
 * Returns an empty prefix during live preview mode so links stay root-relative,
 * or the configured websiteURL without its trailing slash during full builds.
 */
function resolveBaseUrl(site) {
  if (site.runtime.isLiveMode) {
    return '';
  }

  return site.config.websiteURL.replace(/\/+$/, '');
}

module.exports = {
  zalVersion,

  /*
   * Runs once per build before HTML templates are rendered.
   */
  onBuild(site) {
    const baseUrl = resolveBaseUrl(site);

    pageSummary = site.pages.map((page) => ({
      title: String(page.frontmatter.title || page.url).trim(),
      href: `${baseUrl}${page.url}`
    }));

    // Optional: write a generated file into the output directory.
    site.writeFile('pages.json', JSON.stringify(pageSummary, null, 2));
  },

  /*
   * Maps HTML element IDs (for example, <div id="page-count"></div>)
   * to functions that return replacement HTML.
   */
  widgets: {
    'page-count': (page, site) => {
      const title = site.escapeHtml(page.frontmatter.title || 'Untitled');
      return `<p>${title} — ${pageSummary.length} page(s) in this site.</p>`;
    }
  }
};
```

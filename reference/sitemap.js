'use strict';

const zalVersion = '1.0.0';

const SITEMAP_FILENAME = 'sitemap.xml';

/*
 * Validates a frontmatter date string and formats it in W3C YYYY-MM-DD format
 * for sitemap last-modified tags, returning an empty string when absent or
 * unparseable.
 */
function formatLastMod(dateInput) {
  if (!dateInput) {
    return '';
  }

  const text = String(dateInput).trim();

  if (!text) {
    return '';
  }

  const isoString = text.includes('T') ? text : `${text}T00:00:00Z`;
  const parsed = new Date(isoString);

  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

/*
 * Normalizes the configured website URL by stripping its trailing slash so
 * root-relative page URLs join cleanly.
 */
function resolveBaseUrl(site) {
  const baseUrl = String(site.config.websiteURL || '').trim().replace(/\/+$/, '');

  if (!baseUrl) {
    throw new Error('Cannot generate sitemap: "websiteURL" is missing in zal-config.json.');
  }

  return baseUrl;
}

/*
 * Builds a single XML URL entry for a site page and includes a last-modified
 * element only when valid date metadata is present.
 */
function renderUrlEntry(page, baseUrl, escapeHtml) {
  const normalizedPath = page.url.startsWith('/') ? page.url : `/${page.url}`;
  const fullUrl = encodeURI(`${baseUrl}${normalizedPath}`);
  const lastMod = formatLastMod(page.frontmatter.dateModified || page.frontmatter.datePublished);

  const lines = [
    '  <url>',
    `    <loc>${escapeHtml(fullUrl)}</loc>`
  ];

  if (lastMod) {
    lines.push(`    <lastmod>${lastMod}</lastmod>`);
  }

  lines.push('  </url>');
  return lines.join('\n');
}

/*
 * Exports the sandboxed sitemap extension, which writes a standards-compliant
 * XML sitemap into the root of the configured output directory using the
 * configured website URL.
 */
module.exports = {
  zalVersion,

  onBuild(site) {
    const baseUrl = resolveBaseUrl(site);

    const entries = [...site.pages]
      .filter((page) => String(page.frontmatter.sitemap || '').trim().toLowerCase() !== 'false')
      .sort((a, b) => a.url.localeCompare(b.url))
      .map((page) => renderUrlEntry(page, baseUrl, site.escapeHtml));

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries,
      '</urlset>',
      ''
    ].join('\n');

    site.writeFile(SITEMAP_FILENAME, xml);
  }
};

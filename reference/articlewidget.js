'use strict';

const zalVersion = '1.0.0';

const RECENT_ARTICLE_LIMIT = 5;
const DATE_STYLE = 'color: var(--article-date-color); font-family: monospace; font-size: 0.9rem;';

let sortedArticles = [];

/*
 * Parses an ISO date string into a UTC Date instance without local timezone
 * drift, returning null when the input is absent or invalid.
 */
function parseIsoDate(dateInput) {
  if (!dateInput) {
    return null;
  }

  const text = String(dateInput).trim();

  if (!text) {
    return null;
  }

  const isoString = text.includes('T') ? text : `${text}T00:00:00Z`;
  const parsed = new Date(isoString);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/*
 * Checks whether two UTC Date instances fall on the same calendar day.
 */
function isSameUtcDay(firstDate, secondDate) {
  return firstDate.toISOString().slice(0, 10) === secondDate.toISOString().slice(0, 10);
}

/*
 * Formats a UTC Date instance as an American English display date with an
 * ordinal day suffix, such as "December 25th, 2026".
 */
function formatDisplayDate(date) {
  const day = date.getUTCDate();
  const suffix =
    day % 10 === 1 && day !== 11 ? 'st' :
    day % 10 === 2 && day !== 12 ? 'nd' :
    day % 10 === 3 && day !== 13 ? 'rd' : 'th';

  const month = date.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const year = date.getUTCFullYear();

  return `${month} ${day}${suffix}, ${year}`;
}

/*
 * Resolves the base URL prefix for article links, returning an empty string
 * during live preview mode so links remain root-relative on the local server.
 */
function resolveBaseUrl(site) {
  if (site.runtime && site.runtime.isLiveMode) {
    return '';
  }

  return String(site.config.websiteURL || '').trim().replace(/\/+$/, '');
}

/*
 * Joins a site-relative article path with the active base URL prefix.
 */
function buildArticleHref(articleUrl, baseUrl) {
  const normalizedPath = articleUrl.startsWith('/') ? articleUrl : `/${articleUrl}`;
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

/*
 * Renders an unordered HTML list containing either all indexed articles or a
 * truncated subset of the most recent articles.
 */
function renderArticleList(site, limit) {
  const items = limit ? sortedArticles.slice(0, limit) : sortedArticles;

  if (items.length === 0) {
    return '';
  }

  const listItems = items.map((article) => {
    const dateHtml = `<div style="${DATE_STYLE} margin-top: 0.2rem;">${article.displayDate}</div>`;
    const descHtml = article.description
      ? `<div style="margin-top: 0.2rem;">${site.escapeHtml(article.description)}</div>`
      : '';

    return [
      '<li style="margin-bottom: 1.2rem;">',
      `<a href="${site.escapeHtml(article.href)}" style="font-weight: bold; font-size: 1.1rem;">${site.escapeHtml(article.title)}</a>`,
      dateHtml,
      descHtml,
      '</li>'
    ].join('');
  });

  return `<ul style="list-style: none; padding: 0; margin: 0;">${listItems.join('')}</ul>`;
}

/*
 * Renders the publication date and, when it falls on a different calendar day,
 * the last-modified date for the current article page.
 */
function renderArticleDate(page) {
  const pubDate = parseIsoDate(page.frontmatter.datePublished);

  if (!pubDate) {
    return '';
  }

  const modDate = parseIsoDate(page.frontmatter.dateModified);
  const lines = [
    `<div style="${DATE_STYLE}">Published: ${formatDisplayDate(pubDate)}</div>`
  ];

  if (modDate && !isSameUtcDay(pubDate, modDate)) {
    lines.push(
      `<div style="${DATE_STYLE} margin-top: 0.2rem;">Last modified: ${formatDisplayDate(modDate)}</div>`
    );
  }

  return `<div style="padding: 0; margin: 0; list-style: none;">${lines.join('')}</div>`;
}

/*
 * Exports the sandboxed extension hook and widget renderers for displaying
 * article indices and publication timestamps without writing auxiliary files.
 * Pages marked with "article: false" in frontmatter are excluded from lists.
 */
module.exports = {
  zalVersion,

  onBuild(site) {
    const baseUrl = resolveBaseUrl(site);
    const articles = [];

    for (const page of site.pages) {
      if (String(page.frontmatter.article ?? '').trim().toLowerCase() === 'false') {
        continue;
      }

      const publishedDate = parseIsoDate(page.frontmatter.datePublished);

      if (!publishedDate) {
        continue;
      }

      articles.push({
        url: page.url,
        href: buildArticleHref(page.url, baseUrl),
        title: String(page.frontmatter.title || '').trim(),
        description: String(page.frontmatter.description || '').trim(),
        publishedTime: publishedDate.getTime(),
        displayDate: formatDisplayDate(publishedDate)
      });
    }

    sortedArticles = articles.sort((a, b) => b.publishedTime - a.publishedTime || a.url.localeCompare(b.url));
  },

  widgets: {
    'article-list': (_page, site) => renderArticleList(site, null),
    'article-list-recent': (_page, site) => renderArticleList(site, RECENT_ARTICLE_LIMIT),
    'article-date': (page) => renderArticleDate(page)
  }
};

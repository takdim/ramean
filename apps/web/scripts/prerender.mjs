import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const webRoot = path.resolve(import.meta.dirname, '..');
const distDir = path.join(webRoot, 'dist');
const ssrDir = path.join(webRoot, 'dist-ssr');
const templatePath = path.join(distDir, 'index.html');

function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeHtmlText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function replaceMeta(html, attr, key, value) {
  const safe = escapeHtmlAttr(value);
  const pattern = new RegExp(
    `<meta\\s+[^>]*${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`,
    'i',
  );
  const tag = `<meta ${attr}="${key}" content="${safe}" />`;
  if (pattern.test(html)) {
    return html.replace(pattern, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function replaceCanonical(html, href) {
  const safe = escapeHtmlAttr(href);
  const tag = `<link rel="canonical" href="${safe}" />`;
  if (/<link\s+[^>]*rel="canonical"[^>]*>/i.test(html)) {
    return html.replace(/<link\s+[^>]*rel="canonical"[^>]*>/i, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function buildHtml(template, { routePath, appHtml, meta, canonical, ogImage, jsonLd, prerendered }) {
  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(meta.title)}</title>`);
  html = replaceMeta(html, 'name', 'description', meta.description);
  html = replaceMeta(html, 'name', 'robots', meta.robots);
  html = replaceCanonical(html, canonical);

  html = replaceMeta(html, 'property', 'og:site_name', 'Ramean');
  html = replaceMeta(html, 'property', 'og:locale', 'id_ID');
  html = replaceMeta(html, 'property', 'og:type', meta.ogType);
  html = replaceMeta(html, 'property', 'og:url', canonical);
  html = replaceMeta(html, 'property', 'og:title', meta.title);
  html = replaceMeta(html, 'property', 'og:description', meta.description);
  html = replaceMeta(html, 'property', 'og:image', ogImage);

  html = replaceMeta(html, 'name', 'twitter:title', meta.title);
  html = replaceMeta(html, 'name', 'twitter:description', meta.description);
  html = replaceMeta(html, 'name', 'twitter:image', ogImage);

  const jsonLdTag = jsonLd
    ? `<script id="ramean-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
    : '';
  html = html.replace('<!--app-jsonld-->', jsonLdTag);

  const rootMarkup = prerendered
    ? `<div id="root" data-prerendered="true" data-route="${escapeHtmlAttr(routePath)}">${appHtml}</div>`
    : '<div id="root"></div>';
  html = html.replace(/<div id="root">\s*<!--app-html-->\s*<\/div>/, rootMarkup);

  return html;
}

async function main() {
  const ssrEntry = fs.existsSync(path.join(ssrDir, 'entry-prerender.mjs'))
    ? path.join(ssrDir, 'entry-prerender.mjs')
    : path.join(ssrDir, 'entry-prerender.js');

  if (!fs.existsSync(ssrEntry)) {
    throw new Error(`SSR entry not found in ${ssrDir}`);
  }

  const template = fs.readFileSync(templatePath, 'utf8');
  const mod = await import(pathToFileURL(ssrEntry).href);
  const baseUrl = mod.getPublicBaseUrl(process.env.VITE_PUBLIC_URL);

  // 1. Write clean SPA shell fallback for dynamic room routes (/host/:code, /join/:code, /mabar/:code, 404)
  const fallbackHtml = buildHtml(template, {
    routePath: '/',
    appHtml: '',
    meta: {
      title: 'Ramean — Main Bareng, HP Jadi Controller!',
      description:
        'Platform party game browser gratis untuk 2–8 pemain. Scan QR pakai HP jadi controller atau main mode Mabar HP.',
      robots: 'noindex, nofollow',
      ogType: 'website',
    },
    canonical: `${baseUrl}/`,
    ogImage: `${baseUrl}/og-image.png`,
    jsonLd: null,
    prerendered: false,
  });
  fs.writeFileSync(path.join(distDir, 'spa-fallback.html'), fallbackHtml, 'utf8');

  // 2. Prerender every public SEO route into real static HTML
  const routes = mod.PRERENDER_ROUTES;
  for (const route of routes) {
    const rendered = mod.renderRoute(route, baseUrl);
    const outHtml = buildHtml(template, {
      routePath: route,
      appHtml: rendered.appHtml,
      meta: rendered.meta,
      canonical: rendered.canonical,
      ogImage: rendered.ogImage,
      jsonLd: rendered.jsonLd,
      prerendered: true,
    });

    if (route === '/') {
      fs.writeFileSync(path.join(distDir, 'index.html'), outHtml, 'utf8');
    } else {
      const routeDir = path.join(distDir, route.replace(/^\/+/, ''));
      fs.mkdirSync(routeDir, { recursive: true });
      fs.writeFileSync(path.join(routeDir, 'index.html'), outHtml, 'utf8');
    }
    console.log(`[prerender] ${route} -> OK (${rendered.meta.title})`);
  }

  // 3. Generate robots.txt and sitemap.xml matching baseUrl
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /host/',
    'Disallow: /join',
    'Disallow: /mabar/',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf8');

  const today = new Date().toISOString().slice(0, 10);
  const sitemapUrls = routes
    .map((route) => {
      const meta = mod.ROUTE_SEO[route];
      const loc = route === '/' ? `${baseUrl}/` : `${baseUrl}${route}`;
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <lastmod>${today}</lastmod>`,
        `    <changefreq>${meta?.changefreq ?? 'weekly'}</changefreq>`,
        `    <priority>${meta?.priority ?? '0.7'}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    sitemapUrls,
    '</urlset>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

  // 4. Clean temporary SSR artifacts
  fs.rmSync(ssrDir, { recursive: true, force: true });
  console.log(`[prerender] Generated robots.txt & sitemap.xml for ${baseUrl}`);
}

main().catch((err) => {
  console.error('[prerender] Failed:', err);
  process.exit(1);
});

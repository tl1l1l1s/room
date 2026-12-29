import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/* Search and link-preview tags from site.json.
   Tags that need the site's address are written only when SITE_URL or "url" in site.json is set.
   Project names and links are added only when the build is given WORKS_JSON.
   Static hosts have no rewrite rules, so each project address gets its own start page with a <base> back to the site root;
   404.html covers every other address. */

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const one = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const https = s => /^https:\/\/[^\s"<>]+$/.test(s);

function readWorks() {
  const p = process.env.WORKS_JSON;
  if (!p || !existsSync(p)) return [];
  try {
    const list = JSON.parse(readFileSync(p, 'utf8'));
    if (!Array.isArray(list)) return [];
    return list.map(w => ({
      slug: /^[a-z0-9][a-z0-9-]{0,40}$/.test(String(w?.slug ?? '')) ? String(w.slug) : '',
      name: one(w?.en?.title || w?.title), nameKo: one(w?.title),
      tagline: one(w?.en?.tagline || w?.tagline), taglineKo: one(w?.tagline),
      role: one(w?.en?.facts?.role || w?.facts?.role), period: one(w?.en?.facts?.period || w?.facts?.period),
      repos: (Array.isArray(w?.links) ? w.links : []).filter(l => l && https(String(l.url ?? ''))).map(l => ({ label: one(l.label_en || l.label), url: String(l.url) }))
    })).filter(w => w.name);
  } catch { return []; }
}

export function siteMeta(file = 'site.json') {
  let root = '', out = '', cfg = {};
  const base = () => { const u = one(process.env.SITE_URL ?? cfg.url); return https(u) ? u.replace(/\/*$/, '/') : ''; };
  function startPages() {
    const src = resolve(out, 'index.html'); if (!existsSync(src)) return;
    const html = readFileSync(src, 'utf8'), url = base(), works = readWorks().filter(w => w.slug);
    const title0 = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
    const page = ({ baseTag, title, desc, at }) => {
      let h = html.replace(/<meta charset="utf-8">/i, m => m + '\n' + baseTag);
      h = h.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-title="${title0}">`);
      if (title) h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)} · ${title0}</title>`);
      if (desc) h = h.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`).replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
      if (title) h = h.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)} · ${title0}">`);
      if (url && at) h = h.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${esc(url + at)}">`).replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url + at)}">`);
      return h;
    };
    const write = (rel, text) => { const f = resolve(out, rel); mkdirSync(resolve(f, '..'), { recursive: true }); writeFileSync(f, text); };
    write('projects/index.html', page({ baseTag: '<base href="../">', title: 'Projects', at: 'projects/' }));
    for (const w of works) write('projects/' + w.slug + '/index.html', page({ baseTag: '<base href="../../">', title: w.nameKo && w.nameKo !== w.name ? w.nameKo + ' (' + w.name + ')' : w.name, desc: w.taglineKo && w.tagline && w.taglineKo !== w.tagline ? w.taglineKo + ' / ' + w.tagline : w.tagline || w.taglineKo, at: 'projects/' + w.slug + '/' }));
    /* the page can be served at any depth, so a script sets the <base> */
    const sitePath = url ? new URL(url).pathname : '';
    const find = `<script>(function(){var p=location.pathname,i=p.search(/\\/projects(\\/|$)/),b=document.createElement('base');b.href=${JSON.stringify(sitePath)}||(i>=0?p.slice(0,i+1):'/');document.head.appendChild(b)})()</script>`;
    write('404.html', page({ baseTag: find }));
    console.log('[site] start pages: projects/, ' + works.length + ' projects, 404.html');
  }
  return {
    name: 'room-site-meta',
    configResolved(c) {
      root = c.root; out = resolve(c.root, c.build.outDir);
      const p = resolve(root, file);
      cfg = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const url = base(), desc = one(cfg.description), title = one(cfg.title), name = one(cfg.name) || title, author = cfg.author ?? {}, tags = [];
        if (desc) tags.push(`<meta name="description" content="${esc(desc)}">`);
        for (const [k, n] of [['google', 'google-site-verification'], ['naver', 'naver-site-verification']]) { const v = one(cfg.verify?.[k]); if (v) tags.push(`<meta name="${n}" content="${esc(v)}">`); }
        if (url) {
          const img = one(cfg.ogImage) ? url + one(cfg.ogImage).replace(/^\.?\//, '') : '';
          tags.push(`<link rel="canonical" href="${esc(url)}">`,
            `<meta property="og:type" content="website">`, `<meta property="og:url" content="${esc(url)}">`);
          if (name) tags.push(`<meta property="og:site_name" content="${esc(name)}">`);
          if (title) tags.push(`<meta property="og:title" content="${esc(title)}">`);
          if (desc) tags.push(`<meta property="og:description" content="${esc(desc)}">`);
          if (img) tags.push(`<meta property="og:image" content="${esc(img)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
            `<meta name="twitter:card" content="summary_large_image">`);
          const person = one(author.name) ? { '@type': 'Person', name: one(author.name), url, ...(Array.isArray(author.sameAs) && author.sameAs.length ? { sameAs: author.sameAs.filter(https) } : {}), ...(one(author.jobTitle) ? { jobTitle: one(author.jobTitle) } : {}) } : null;
          const works = readWorks();
          const graph = [{ '@type': 'WebSite', '@id': url + '#site', url, ...(name ? { name } : {}), ...(desc ? { description: desc } : {}), ...(one(cfg.lang) ? { inLanguage: one(cfg.lang) } : {}) }];
          if (person) graph.push({ '@type': 'ProfilePage', '@id': url + '#profile', url, isPartOf: { '@id': url + '#site' }, dateModified: new Date().toISOString().slice(0, 10), mainEntity: { ...person, '@id': url + '#me' } });
          if (works.length) graph.push({ '@type': 'ItemList', '@id': url + '#projects', name: 'Projects', itemListElement: works.map((w, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'SoftwareSourceCode', name: w.name, ...(w.nameKo && w.nameKo !== w.name ? { alternateName: w.nameKo } : {}), ...(w.tagline ? { description: w.tagline } : {}), ...(w.repos[0] ? { codeRepository: w.repos[0].url } : {}), ...(person ? { author: { '@id': url + '#me' } } : {}) } })) });
          tags.push(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`);
        }
        let h = html;
        if (title) h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
        if (one(cfg.lang)) h = h.replace(/<html lang="[^"]*">/, `<html lang="${esc(one(cfg.lang))}">`);
        return tags.length ? h.replace('</title>', '</title>\n' + tags.join('\n')) : h;
      }
    },
    writeBundle() {
      startPages();
      const url = base(); if (!url) return;
      const day = new Date().toISOString().slice(0, 10), desc = one(cfg.description), name = one(cfg.name) || one(cfg.title) || url, author = cfg.author ?? {}, works = readWorks();
      /* robots.txt is only honoured at the root of a host (RFC 9309), not under a sub-path */
      writeFileSync(resolve(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`);
      const pages = [url, ...works.filter(w => w.slug).map(w => url + 'projects/' + w.slug + '/')];
      writeFileSync(resolve(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(u => `  <url><loc>${esc(u)}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
      const md = [`# ${name}`, ''];
      if (desc) md.push(`> ${desc}`, '');
      if (one(cfg.about)) md.push(one(cfg.about), '');
      if (works.length) { md.push('## Projects', ''); for (const w of works) md.push(`- ${w.repos[0] ? `[${w.name}](${w.repos[0].url})` : w.name}${w.tagline ? `: ${w.tagline}` : ''}${[w.role, w.period].filter(Boolean).length ? ` (${[w.role, w.period].filter(Boolean).join(', ')})` : ''}`); md.push(''); }
      const links = [[name, url], ...(Array.isArray(author.sameAs) ? author.sameAs.filter(https).map(u => [u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''), u]) : [])];
      md.push('## Links', '', ...links.map(([t, u]) => `- [${t}](${u})`), '');
      writeFileSync(resolve(out, 'llms.txt'), md.join('\n'));
    }
  };
}

// Builds every page of the site from the files in words/ and drawings/.
//   node _source/build.mjs              writes the real pages
//   node _source/build.mjs some/folder  writes a copy you can open by double-clicking index.html
import { readFileSync as read, writeFileSync, mkdirSync, existsSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const copy = process.argv[2];
const out = copy || join(here, '..');
const words = (name) => JSON.parse(read(join(here, 'words', name + '.json'), 'utf8'));
const site = words('site'), roles = words('roles'), projects = words('projects'), quotes = words('quotes'), about = words('about');
const L = site.labels;
const byId = Object.fromEntries(projects.map((p) => [p.id, p]));

// ---------- small helpers ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
const plain = (s) => s.replace(/\[\[|\]\]|<<|>>/g, '');
// [[green]] is Rich's own work and results. <<bold>> is a title, a kind of company, or how big something was.
const rich = (s) => esc(s).replace(/\[\[(.+?)\]\]/g, '<b class="me">$1</b>').replace(/&lt;&lt;(.+?)&gt;&gt;/g, '<b>$1</b>');

const pages = [];
let depth = 0;
const to = (target) => { // an address such as /about/ as seen from the page being written
  if (/^(#|https?:|mailto:)/.test(target)) return target;
  const [path, hash] = target.split('#');
  const file = copy && path.endsWith('/') ? path + 'index.html' : path;
  return ((depth < 0 ? '/' : '../'.repeat(depth)) + file.slice(1) || './') + (hash ? '#' + hash : '');
};
const link = (target, inside, extra = '') => `<a href="${to(target)}"${extra}>${inside}</a>`;

function write({ path, title, description, main, foot, home = false }) {
  depth = path === '/404.html' ? (copy ? 0 : -1) : path.split('/').length - 2; // GitHub shows 404.html at any address, so its links start from the top
  const jump = (m) => (home && m.to.startsWith('/#') ? m.to.slice(1) : m.to);
  const address = site.address + path;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${attr(description)}">
${path === '/404.html' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${address}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${attr(site.name)}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:url" content="${address}">
<meta property="og:image" content="${site.address}/assets/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${attr(site.shareAlt)}">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${to('/assets/icon.svg')}" type="image/svg+xml">
<link rel="icon" href="${to('/assets/icon-32.png')}" sizes="32x32">
<link rel="apple-touch-icon" href="${to('/assets/icon-180.png')}">
<link rel="preload" href="${to('/assets/instrument-sans.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${to('/assets/site.css')}">
</head>
<body>
<a class="skip" href="#main">${L.skip}</a>
<header class="wrap head">
<div class="id">${link('/', esc(site.name))}<span>${esc(site.tagline)}</span></div>
<nav aria-label="Main">
${site.menu.map((m) => link(jump(m), esc(m.label), path === m.to ? ' aria-current="page"' : '')).join('\n')}
</nav>
${link(site.resume.to, esc(site.resume.label), ` class="button"${path === site.resume.to ? ' aria-current="page"' : ''}`)}
</header>
<main id="main">
${main()}
</main>
<footer class="foot" id="contact">
<div class="wrap">
${foot ? foot() : `<p class="ask">${esc(site.footerQuestion)}</p>`}
<div class="contact">
<span>${link('mailto:' + site.email, esc(site.email))}${link(site.linkedin.to, esc(site.linkedin.label))}${link(site.resume.to, esc(site.resume.label))}</span>
<span>${esc(site.city)}</span>
</div>
</div>
</footer>
${home && path !== '/' ? '<script>document.querySelector(".pick [aria-current]").scrollIntoView({ block: "nearest", inline: "center" })</script>\n' : ''}</body>
</html>
`;
  const file = join(out, path.endsWith('/') ? path + 'index.html' : path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  pages.push({ path, html, file });
}

const quote = (id, short = false, more = '') => {
  const q = quotes[id];
  return `<figure class="quote"><blockquote>“${rich(short ? q.short : q.text)}”</blockquote><figcaption>${rich(q.who)}${more}</figcaption></figure>`;
};
const labels = (items) => `<ul class="labels">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
const drawing = (id) => read(join(here, 'drawings', id + '.html'), 'utf8').trim().replace('<div style="container-type: inline-size">', '<div class="drawing">');
const small = (id) => read(join(here, 'drawings/small', id + '.html'), 'utf8').trim();

// ---------- Home, once for each role ----------
const lower = (s) => (/^[CPS]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s); // "AI" stays as it is
for (const r of roles) {
  const all = r.to === '/';
  const rest = projects.filter((p) => !r.firstThree.includes(p.id));
  const fits = rest.filter((p) => all || p.roles.includes(r.button)), others = rest.filter((p) => !fits.includes(p));
  const list = (title, items) => (items.length ? `<div>
<h2 class="small">${esc(title)}</h2>
${items.map((p) => link(p.to, `<span>${rich(p.title)}</span><span>${rich(p.company)}</span>`, ' class="row"')).join('\n')}
</div>` : '');
  write({
    path: r.to, home: true,
    title: all ? site.tabs.home : `${r.button}, ${site.name}`,
    description: site.description,
    main: () => `<section class="wrap top">
<nav class="pick" aria-label="Choose what to show">
<span>${L.roleButtons}</span>
${roles.map((x) => link(x.to, esc(x.button), x === r ? ' aria-current="page"' : '')).join('\n')}
</nav>
<div class="hero">
<div>
<h1 style="max-width: ${r.headlineMaxWidth}">${esc(r.headline)}</h1>
<p>${rich(r.intro)}</p>
</div>
${quote(r.quote, r.useShortQuote)}
</div>
</section>
<section class="band" id="work">
<div class="wrap leads">
<h2 class="small">${esc(all ? L.work : r.button)}</h2>
<div class="cards">
${r.firstThree.map((id) => byId[id]).map((p) => link(p.to, `
<h3>${rich(p.title)}</h3>
<p>${rich(p.fact)}</p>
<p>${rich(p.company)}</p>
${small(p.id)}
`, ' class="card"')).join('\n')}
</div>
</div>
</section>
<section class="wrap people" id="people">
<h2 class="small">${L.quotes}</h2>
<div>
${r.quotes.map((q) => quote(q, false, '<br>' + link(byId[quotes[q].project].to, esc(quotes[q].projectLink)))).join('\n')}
</div>
</section>
<section class="band" aria-label="More projects">
<div class="wrap more">
${[list(all ? L.moreWork : L.alsoInRole.replace('{role}', lower(r.button)), fits), list(L.everythingElse, others)].filter(Boolean).join('\n')}
</div>
</section>`,
  });
}

// ---------- project pages ----------
const arrow = '<svg aria-hidden="true" width="15" height="12" viewBox="0 0 15 12"><path d="M1 6 H13.5 M9 1.5 L13.5 6 L9 10.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
projects.forEach((p, i) => {
  const next = projects[(i + 1) % projects.length], aside = (x) => `${esc(x.text)} ${link(x.to, esc(x.link))}`;
  write({
    path: p.to,
    title: `${plain(p.title)}, ${site.name}`,
    description: `${plain(p.fact)}. ${plain(p.company)[0].toUpperCase()}${plain(p.company).slice(1)}.`,
    main: () => `<section class="wrap intro">
<p class="facts"><span>${rich(p.company)}</span><span>${rich(p.role)}</span><span>${esc(p.year)}</span></p>
<div class="title${p.quote ? ' said' : ''}">
<h1 class="headline">${rich(p.title)}</h1>
${p.quote ? quote(p.quote) + '\n' : ''}</div>
</section>
<section class="band" aria-label="${L.owned}, as a picture">
<div class="wrap picture">
${p.grayInDrawing ? `<p class="key"><span>${L.myWork}</span><span>${esc(p.grayInDrawing)}</span></p>\n` : ''}${drawing(p.id)}
${p.underDrawing ? `<p class="under">${aside(p.underDrawing)}</p>\n` : ''}</div>
</section>
<section class="wrap story">
<div><h2>${L.needed}</h2><p>${rich(p.needed)}</p></div>
<div class="owned"><h2>${L.owned}</h2><ul>
${p.owned.map((t) => `<li><span>${rich(t)}</span></li>`).join('\n')}
</ul></div>
<div><h2>${L.result}</h2><p>${rich(p.result)}</p>${p.afterResult ? `<p>${aside(p.afterResult)}</p>` : ''}</div>
</section>
${p.moreQuotes.length ? `<section class="band" aria-label="${L.quotes}">
<div class="wrap said-more">
<h2 class="small">${L.quotes}</h2>
<div${p.moreQuotes.length === 3 ? ' class="three"' : p.moreQuotes.length === 1 ? ' class="one"' : ''}>
${p.moreQuotes.map((q) => quote(q)).join('\n')}
</div>
</div>
</section>
` : ''}<section class="wrap tags">
<div><h2 class="small">${L.roles}</h2><ul class="roles">${p.roles.map((r) => `<li>${link(roles.find((x) => x.button === r).to, esc(r) + arrow, ` class="button" aria-label="${attr(r)}: see all of my projects"`)}</li>`).join('')}</ul></div>
<div class="skills"><h2 class="small">${L.skills}</h2>${labels(p.skills)}</div>
${p.software.length ? `<div><h2 class="small">${L.software}</h2>${labels(p.software)}</div>\n` : ''}</section>`,
    foot: () => link(next.to, `<span>${L.next}</span><b>${esc(plain(next.title))}</b>`, ' class="next"'),
  });
});

// ---------- About, Resume, page not found ----------
write({
  path: '/about/', title: `About, ${site.name}`, description: about.headline,
  main: () => `<section class="wrap about">
<div>
<h1 class="headline">${rich(about.headline)}</h1>
<p>${rich(about.text[0])}</p>
<div class="great"><h2 class="mid">${esc(about.greatHeading)}</h2>${about.great.map((g) => `<div><h3>${esc(g.name)}</h3><p>${rich(g.text)}</p></div>`).join('')}</div>
${about.text.slice(1).map((t) => `<p>${rich(t)}</p>`).join('\n')}
</div>
<div>
<img src="${to('/assets/rich-gartenberg-1200.jpg')}" srcset="${[480, 800, 1200].map((w) => `${to(`/assets/rich-gartenberg-${w}.jpg`)} ${w}w`).join(', ')}" sizes="(max-width: 639px) calc(100vw - 80px), (max-width: 979px) 42vw, 524px" width="1200" height="1200" alt="${attr(about.photo.alt)}">
${quote(about.quoteUnderPhoto)}
${about.secondPhoto ? `<figure class="out"><img src="${to(`/assets/${about.secondPhoto.file}-1200.jpg`)}" srcset="${[480, 800, 1200].map((w) => `${to(`/assets/${about.secondPhoto.file}-${w}.jpg`)} ${w}w`).join(', ')}" sizes="(max-width: 639px) calc(100vw - 80px), (max-width: 979px) 42vw, 524px" width="1200" height="960" loading="lazy" alt="${attr(about.secondPhoto.alt)}"><figcaption>${esc(about.secondPhoto.caption)}</figcaption></figure>` : ''}
</div>
</section>
<section class="wrap jobs">
<h2 class="mid">${esc(about.jobsHeading)}</h2>
<ul>
${about.jobs.map((j) => `<li><div><div><h3>${esc(j.company)}</h3>${j.about ? `<span>${esc(j.about)}</span>` : ''}</div><div><span>${rich(j.role)}</span><span>${esc(j.years)}</span></div></div><p>${rich(j.text)}</p></li>`).join('\n')}
</ul>
</section>
<section class="band">
<div class="wrap paper">
<div class="pair">
<div class="stack"><h2 class="mid">${esc(about.paperHeading)}</h2><ul>${about.paper.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
${quote(about.quoteBesidePaper)}
</div>
<div class="stack"><h2 class="mid">${esc(about.toolsHeading)}</h2>
<div class="tools">${about.tools.map((t) => `<div><h3 class="small">${esc(t.group)}</h3>${labels(t.items)}</div>`).join('')}</div>
</div>
</div>
</section>`,
});
write({
  path: '/resume/', title: `Resume, ${site.name}`, description: site.description,
  main: () => `<div class="band">
<div class="wrap resume">
<div><h1 class="mid">${esc(site.resume.label)}</h1><a class="button" href="${to(site.resume.file)}" download>${esc(site.resume.download)}</a></div>
<img src="${to('/assets/resume-1700.png')}" srcset="${to('/assets/resume-860.png')} 860w, ${to('/assets/resume-1700.png')} 1700w" sizes="(max-width: 940px) calc(100vw - 80px), 860px" width="1700" height="2200" alt="${attr(site.resume.alt)}">
</div>
</div>`,
});
write({
  path: '/404.html', title: `Page not found, ${site.name}`, description: site.missing.text,
  main: () => `<section class="wrap lost">
<h1 class="headline">${esc(site.missing.text)}</h1>
${link('/', esc(site.missing.link), ' class="button"')}
</section>`,
});

// ---------- files for search engines, then a check that every link goes somewhere ----------
if (!copy) {
  const listed = pages.filter((p) => p.path !== '/404.html');
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `<url><loc>${site.address}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site.address}/sitemap.xml\n`);
} else {
  cpSync(join(here, '../assets'), join(out, 'assets'), { recursive: true });
  cpSync(join(here, '..', site.resume.file), join(out, site.resume.file));
}
let bad = 0;
for (const p of pages) {
  for (const [, , url] of p.html.matchAll(/(href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(url)) continue;
    const [file, hash] = url.split('#');
    let f = file ? (file.startsWith('/') ? join(out, file) : join(dirname(p.file), file)) : p.file;
    if (f.endsWith('/') || file === './') f = join(f, 'index.html');
    if (!existsSync(f)) { bad++; console.log(`${p.path}: nothing at ${url}`); } else if (hash && !read(f, 'utf8').includes(`id="${hash}"`)) { bad++; console.log(`${p.path}: no #${hash} in ${url}`); }
  }
}
console.log(`${pages.length} pages written, ${bad} broken links`);
process.exitCode = bad ? 1 : 0;

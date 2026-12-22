// SEO-теги статичних сторінок. Запускати після зміни домену, контактів або title:
//   node scripts/seo-static.mjs
import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url), BASE = (process.env.SITE_URL || 'https://motomix.vercel.app').replace(/\/$/, '');
const VERIFY = 'ibHd6e0BQi59DzHfjpu7FDpqlRjlSfhnpPY0tbxSRrg'; // google-site-verification
const pages = { index: '/', about: '/about', contacts: '/contacts', delivery: '/delivery', catalog: '/catalog' };
const store = { '@context': 'https://schema.org', '@type': 'MotorcycleDealer', '@id': BASE + '/#store', name: 'MOTOMIX', url: BASE + '/', logo: BASE + '/assets/icon-512.png', image: BASE + '/assets/hero/hero-main-1200.jpg', telephone: '+380938701107',
  address: { '@type': 'PostalAddress', streetAddress: 'вул. Сухоярська', addressLocality: 'Біла Церква', addressRegion: 'Київська область', postalCode: '09100', addressCountry: 'UA' },
  openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '09:00', closes: '20:00' },
  areaServed: { '@type': 'Country', name: 'Україна' }, sameAs: ['https://www.instagram.com/moto_mix_bc/', 'https://www.tiktok.com/@moto_mix_bc'] };
const put = async (name, block) => {
  const url = new URL(name + '.html', root); let h = await readFile(url, 'utf8'); const eol = h.includes('\r\n') ? '\r\n' : '\n';
  h = h.replace(/[ \t]*<!-- seo:static -->[\s\S]*?<!-- \/seo:static -->\r?\n/, '');
  h = h.replace(/[ \t]*<\/head>/, () => ('    <!-- seo:static -->\n' + block(h) + '\n    <!-- /seo:static -->\n</head>').replace(/\n/g, eol));
  await writeFile(url, h);
};
for (const [name, p] of Object.entries(pages)) await put(name, (h) => {
  const t = h.match(/<title>([\s\S]*?)<\/title>/)[1], d = h.match(/<meta name="description" content="([^"]*)"/)[1];
  return [name === 'index' && VERIFY && `<meta name="google-site-verification" content="${VERIFY}">`, `<link rel="canonical" href="${BASE + p}">`,
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="MOTOMIX">`, `<meta property="og:locale" content="uk_UA">`,
    `<meta property="og:title" content="${t}">`, `<meta property="og:description" content="${d}">`, `<meta property="og:url" content="${BASE + p}">`,
    `<meta property="og:image" content="${BASE}/assets/hero/hero-main-1200.jpg">`, `<meta name="twitter:card" content="summary_large_image">`,
    `<script type="application/ld+json">${JSON.stringify(store)}</script>`].filter(Boolean).map((x) => '    ' + x).join('\n');
});
// Порожній шаблон товару без адреси індексувати не треба; /product/:id віддає api/page.js
await put('product', () => '    <meta name="robots" content="noindex">');
await writeFile(new URL('robots.txt', root), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${BASE}/sitemap.xml\n`);

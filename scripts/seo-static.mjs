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
// Посилання на розділи й підбірки внизу головної та каталогу (список — з api/_content.js і бази)
const { createRequire } = await import('node:module');
const { setLinks } = createRequire(import.meta.url)('../api/page.js');
const nav = `<div class="wrap"><nav class="cattext__nav" aria-label="Розділи та підбірки"><h2>Розділи та підбірки</h2><div>
        ${setLinks('')}
      </div></nav></div>`;
const home = `<div class="wrap cattext__in">
        <div class="prose"><h2>Мотоцикли у Білій Церкві</h2>
          <p>MOTOMIX продає нову мототехніку на вул. Сухоярська. Можна приїхати, посидіти в сідлі й порівняти моделі наживо, щодня з 9:00 до 20:00.</p>
          <ul><li><b>Для бездоріжжя:</b> <a href="/catalog/enduro">ендуро</a> та <a href="/catalog/pitbike">пітбайки</a>.</li><li><b>Для міста й траси:</b> <a href="/catalog/road">дорожні мотоцикли</a> та <a href="/catalog/motard">мотарди</a>.</li><li><b>Без бензину:</b> <a href="/catalog/escooter">електроскутери</a> й <a href="/catalog/tricycle">трицикли</a>.</li></ul></div>
        <div class="cattext__faq"><h2>Часті питання</h2>
          <details><summary>Де купити мотоцикл у Білій Церкві?</summary><p>У MOTOMIX на вул. Сухоярська. Перед візитом зателефонуйте: +38 093 870 11 07, підготуємо потрібну модель до огляду.</p></details>
          <details><summary>Чи є документи на техніку?</summary><p>Так, до техніки даємо документи для реєстрації в сервісному центрі МВС, гарантійний талон і товарний чек.</p></details>
          <details><summary>Чи доставляєте по Україні?</summary><p>Так. Вартість залежить від міста й габаритів, її рахуємо після заявки. Подробиці: <a href="/delivery">доставка та оплата</a>.</p></details></div>
      </div>`;
for (const name of ['index', 'catalog']) {
  const url = new URL(name + '.html', root); let h = await readFile(url, 'utf8'); const eol = h.includes('\r\n') ? '\r\n' : '\n';
  const html = `<!-- cat:text --><section class="section ${name === 'index' ? '' : 'section--tint '}cattext">${name === 'index' ? home : ''}${nav}</section><!-- /cat:text -->`;
  await writeFile(url, h.replace(/<!-- cat:text -->[\s\S]*?<!-- \/cat:text -->/, () => html.replace(/\n/g, eol)));
}

// llms.txt — короткий опис сайту для ШІ-пошуку; список розділів той самий, що й на сторінках
const site = 'https://motomix.vercel.app';
const links = [...setLinks('').matchAll(/href="([^"]+)"[^>]*>([^<]+)</g)].map(([, href, name]) => `- [${name}](${site}${href})`);
await writeFile(new URL('llms.txt', root), `# MOTOMIX

> Магазин нової мототехніки у Білій Церкві: мотоцикли, пітбайки, квадроцикли, електроскутери й трицикли. Огляд наживо, документи для реєстрації, доставка по Україні.

Адреса: Біла Церква, вул. Сухоярська. Телефон: +38 093 870 11 07. Щодня 9:00–20:00.

## Каталог

- [Увесь каталог](${site}/catalog)
${links.join('\n')}

## Інформація

- [Доставка та оплата](${site}/delivery)
- [Про магазин](${site}/about)
- [Контакти](${site}/contacts)
`);

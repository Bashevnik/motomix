// MOTOMIX — готовий HTML для пошуковиків та ШІ-асистентів.
// /product/:id та /catalog/:slug раніше віддавали порожній шаблон, який домальовував JS.
// Тут у той самий шаблон підставляються title, description, canonical, schema.org і вміст;
// далі app.js перемальовує блоки як завжди. Дані — data.js + catalog-overrides.js (адмінка).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const BASE = (process.env.SITE_URL || 'https://motomix.vercel.app').replace(/\/$/, '');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const absUrl = (p) => (/^https?:/.test(p) ? p : BASE + '/' + String(p).replace(/^\//, ''));

let cache;
function load() {
  if (cache) return cache;
  const window = {};
  const ctx = vm.createContext({ window });
  vm.runInContext(read('data.js'), ctx);
  vm.runInContext(read('catalog-overrides.js'), ctx);
  window.MM_APPLY_ADMIN_CATALOG(window.MM_ADMIN_CATALOG);
  // Нормалізацію назв беремо з app.js, щоб сервер і браузер показували одне й те саме.
  let nameOf = (p) => ({ title: p.displayName || p.name, meta: '' });
  try {
    const src = read('app.js'), a = src.indexOf('const NM_TAIL'), b = src.indexOf('const factsOf');
    if (a > 0 && b > a) nameOf = vm.runInContext('(function(){' + src.slice(a, b) + ';return nameOf;})()', ctx);
  } catch (e) { console.error('nameOf', e); }
  const seen = new Set();
  const products = window.MM_PRODUCTS.filter((p) => p && p.id && !seen.has(p.id) && seen.add(p.id));
  return (cache = { products, categories: window.MM_CATEGORIES, nameOf });
}

// Валюта — з тексту ціни, який бачить покупець: priceUah в адмінці інколи містить долари.
function money(p) {
  const raw = String(p.priceRaw || '');
  const n = Number((raw.split('/')[0].match(/\d[\d\s]*/) || [''])[0].replace(/\s/g, ''));
  if (!n) return null;
  return { price: n, currency: /\$|usd/i.test(raw) ? 'USD' : 'UAH' };
}
const ld = (o) => '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c') + '</script>';
const crumbs = (list) => ld({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + url })) });

function fill(tpl, { title, desc, url, image, extra }) {
  const tags = `<link rel="canonical" href="${esc(url)}">
    <meta property="og:type" content="website"><meta property="og:site_name" content="MOTOMIX"><meta property="og:locale" content="uk_UA">
    <meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
    <meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(image)}">
    <meta name="twitter:card" content="summary_large_image">
    ${extra}
</head>`;
  return tpl
    .replace(/<!-- seo:static -->[\s\S]*?<!-- \/seo:static -->/, '')
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${esc(desc)}">`)
    .replace('</head>', () => tags);
}

function productPage(id) {
  const { products, categories, nameOf } = load();
  const p = products.find((x) => x.id === id);
  if (!p) return null;
  const n = nameOf(p); n.title = n.title.replace(/[!‼]+/g, '').trim(); const type = p.type || p.cat, cat = categories.find((c) => c.name === type), url = BASE + '/product/' + p.id;
  const title = `${n.title} — купити у Білій Церкві | MOTOMIX`;
  const price = p.priceRaw || 'Ціна за запитом', offer = money(p);
  const desc = cut(`${n.title}: ${price}. ${n.meta ? n.meta + '. ' : ''}${type}. Доставка по Україні, самовивіз у Білій Церкві. ${String(p.desc || '')}`, 165);
  const gal = (p.gallery && p.gallery.length ? p.gallery : [p.img]).filter(Boolean);
  const trail = [['Головна', '/'], ['Каталог', '/catalog']];
  if (cat) trail.push([cat.name, '/catalog/' + cat.slug]);
  trail.push([n.title, '/product/' + p.id]);
  let extra = crumbs(trail);
  if (offer) {
    const o = { '@type': 'Offer', url, price: offer.price, priceCurrency: offer.currency, seller: { '@id': BASE + '/#store' } };
    if (!/уточн/i.test(p.stock || '')) o.availability = 'https://schema.org/InStock';
    extra += ld({ '@type': 'Product', '@id': url + '#product', name: n.title, sku: p.id, category: type, image: gal.slice(0, 6).map(absUrl),
      description: cut(p.desc || n.title, 1500), ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}), offers: o });
  }
  const related = products.filter((x) => (x.type || x.cat) === type && x.id !== p.id).slice(0, 5);
  const body = `<div class="pdp__info">
      <div class="crumbs crumbs--pdp">${trail.slice(0, -1).map(([t, u]) => `<a href="${u}">${esc(t)}</a><em>›</em>`).join('')}<span>${esc(n.title)}</span></div>
      <h1 class="pdp__title">${esc(n.title)}</h1>
      ${n.meta ? `<p class="pdp__sub">${esc(n.meta)}</p>` : ''}
      <div class="pdp__price"><b>${esc(price)}</b></div>
      <img src="/${esc(String(gal[0] || '').replace(/^\//, ''))}" alt="${esc(n.title)}" width="450" height="600">
      <ul><li>Бренд: ${esc(p.brand)}</li>${p.cc ? `<li>Обʼєм двигуна: ${esc(p.cc)} см³</li>` : ''}<li>Тип: ${esc(type)}</li></ul>
      <h2>Опис</h2><p>${esc(p.desc).replace(/\n+/g, '<br>')}</p>
      <h2>Доставка та оплата</h2><ul><li>Доставка по всій Україні, без передоплати</li><li>Самовивіз: вул. Сухоярська, Біла Церква</li><li>Готівка, картка, безготівковий розрахунок</li></ul>
    </div>`;
  return fill(read('product.html'), { title, desc, url, image: absUrl(gal[0] || 'assets/logo.png'), extra })
    .replace(/<div class="pdp" id="pdp"><\/div>/, () => `<div class="pdp" id="pdp">${body}</div>`)
    .replace(/<\/body>/, () => related.length ? `<noscript><nav aria-label="Схожі товари">${related.map((x) => `<a href="/product/${x.id}">${esc(nameOf(x).title)}</a>`).join(' ')}</nav></noscript>\n</body>` : '</body>');
}

function catalogPage(slug) {
  const { products, categories, nameOf } = load();
  const c = categories.find((x) => x.slug === slug);
  if (!c) return null;
  const list = products.filter((p) => p.type === c.name || (c.slug === 'accessories' && p.accessoryCategory));
  const url = BASE + '/catalog/' + c.slug, title = `${c.name} — купити у Білій Церкві | MOTOMIX`;
  const desc = cut(`${c.name} у MOTOMIX, Біла Церква${list.length ? `: ${list.length} у каталозі` : ''}. ${c.d || ''} Доставка по Україні.`, 165);
  let extra = crumbs([['Головна', '/'], ['Каталог', '/catalog'], [c.name, '/catalog/' + c.slug]]);
  if (list.length) extra += ld({ '@type': 'ItemList', name: c.name, numberOfItems: list.length, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: BASE + '/product/' + p.id, name: nameOf(p).title })) });
  else extra += '<meta name="robots" content="noindex,follow">';
  const cards = list.map((p) => { const n = nameOf(p); return `<article class="pcard"><div class="pcard__media"><img src="/_vercel/image?url=${encodeURIComponent('/' + String(p.img || '').replace(/^\//, ''))}&amp;w=640&amp;q=85" alt="${esc(n.title)}" loading="lazy" decoding="async" width="450" height="600"></div><div class="pcard__body"><h3 class="pcard__name"><a href="/product/${p.id}">${esc(n.title)}</a></h3><p class="pcard__sub">${esc(n.meta || p.type)}</p><div class="pcard__price">${esc(p.priceRaw || 'Ціна за запитом')}</div></div></article>`; }).join('\n');
  return fill(read('catalog.html'), { title, desc, url, image: absUrl(c.img || 'assets/logo.png'), extra })
    .replace(/(<h1 id="cat-h1">)[\s\S]*?(<\/h1>)/, (m, a, b) => a + esc(c.name) + b)
    .replace(/<p id="cat-desc"><\/p>/, () => `<p id="cat-desc">${esc(c.d)}</p>`)
    .replace(/(<div class="pgrid" id="catalog-grid">)(<\/div>)/, (m, a, b) => a + cards + b);
}

function sitemap() {
  const { products, categories } = load();
  const used = new Set(products.map((p) => p.type));
  const urls = ['/', '/catalog', '/about', '/delivery', '/contacts',
    ...categories.filter((c) => used.has(c.name)).map((c) => '/catalog/' + c.slug), ...products.map((p) => '/product/' + p.id)];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map((u) => `  <url><loc>${esc(BASE + u)}</loc></url>`).join('\n') + '\n</urlset>\n';
}

module.exports = (req, res) => {
  const q = req.query || {}, one = (v) => String(Array.isArray(v) ? v[0] : v || '');
  try {
    if (one(q.kind) === 'sitemap') {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
      return res.status(200).send(sitemap());
    }
    const isProduct = one(q.kind) === 'product';
    const html = isProduct ? productPage(one(q.id)) : catalogPage(one(q.slug));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!html) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
      return res.status(404).send('<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Сторінку не знайдено — MOTOMIX</title></head><body style="font-family:sans-serif;padding:40px;text-align:center"><h1>Сторінку не знайдено</h1><p>Можливо, товар уже продано.</p><p><a href="/catalog">Перейти до каталогу</a></p></body></html>');
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
    return res.status(200).send(html);
  } catch (e) {
    console.error(e); // краще старий шаблон, ніж помилка
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(read(one(q.kind) === 'product' ? 'product.html' : 'catalog.html').replace(/<meta name="robots"[^>]*>/, ''));
  }
};

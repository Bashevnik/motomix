// MOTOMIX — готовий HTML для пошуковиків та ШІ-асистентів.
// /product/:id та /catalog/:slug раніше віддавали порожній шаблон, який домальовував JS.
// Тут у той самий шаблон підставляються title, description, canonical, schema.org і вміст;
// далі app.js перемальовує блоки як завжди. Дані — data.js + catalog-overrides.js (адмінка).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { view, flat, isMulti, specs: specsOf } = require('./_product.js');
const { categories: TEXTS, collections: SETS, guides: GUIDES, LAW } = require('./_content.js');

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
  // та сама модель двічі в базі (ціна в межах 3% або той самий опис): пошуковику показуємо одну (canonical), у каталозі лишаються обидві
  const main = new Map(), sameAs = new Map();
  for (const p of products) {
    if (!p.priceUah || isMulti(p)) continue;
    // NB300 — марка двигуна, 48F — вилка: це не окремі моделі
    const k = nameOf(p).title.toUpperCase().replace(/\s+(NB300|48F)\b/g, '');
    const d = flat(p.desc), sum = p.priceUah;
    const twin = (main.get(k) || []).find((m) => Math.abs(m.sum - sum) <= sum * 0.03 || (d.length > 700 && m.d.slice(0, 700) === d.slice(0, 700)));
    if (!twin) { main.set(k, (main.get(k) || []).concat({ id: p.id, d, sum })); continue; }
    // головною лишається перша картка; якщо в неї порожній опис — та, де він є
    if (twin.d.length < 100 && d.length > 700) { for (const [a, b] of sameAs) if (b === twin.id) sameAs.set(a, p.id); sameAs.set(twin.id, p.id); twin.id = p.id; twin.d = d; }
    else sameAs.set(p.id, twin.id);
  }
  return (cache = { products, categories: window.MM_CATEGORIES, nameOf, sameAs });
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
  const { products, categories, nameOf, sameAs } = load();
  const p = products.find((x) => x.id === id);
  if (!p) return null;
  const n = nameOf(p); const type = p.type || p.cat, cat = categories.find((c) => c.name === type), url = BASE + '/product/' + (sameAs.get(p.id) || p.id);
  const price = p.priceRaw || 'Ціна за запитом', offer = money(p), v = view(p, n, fmt(p));
  const title = v.title;
  const desc = cut(v.multi ? `${v.lead} Доставка по Україні, самовивіз у Білій Церкві.` : `${n.title}: ${offer ? 'ціна ' + fmt(p) : 'ціна за запитом'}. ${v.brief.length ? v.brief.join(', ') + '. ' : ''}${type}. Доставка по Україні, самовивіз у Білій Церкві. ${v.brief.length > 2 ? '' : flat(p.desc)}`, 160);
  const gal = (p.gallery && p.gallery.length ? p.gallery : [p.img]).filter(Boolean);
  const trail = [['Головна', '/'], ['Каталог', '/catalog']];
  if (cat) trail.push([cat.name, '/catalog/' + cat.slug]);
  trail.push([n.title, '/product/' + p.id]);
  let extra = crumbs(trail);
  if (offer && !v.multi) {
    const o = { '@type': 'Offer', url, price: offer.price, priceCurrency: offer.currency, itemCondition: 'https://schema.org/NewCondition', seller: { '@id': BASE + '/#store' } };
    if (!/уточн/i.test(p.stock || '')) o.availability = 'https://schema.org/InStock';
    extra += ld({ '@type': 'Product', '@id': url + '#product', name: n.title, ...(v.also ? { alternateName: v.also } : {}), sku: p.id, category: type, image: gal.slice(0, 6).map(absUrl),
      description: cut([v.lead, flat(p.desc)].filter(Boolean).join(' ') || n.title, 1500), ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
      ...(v.table.length ? { additionalProperty: v.table.map(([name, value]) => ({ '@type': 'PropertyValue', name, value })) } : {}), offers: o });
  }
  const related = products.filter((x) => (x.type || x.cat) === type && x.id !== p.id).slice(0, 5);
  // Відповідь зверху й таблиця: app.js переносить ці блоки у свою верстку без змін (renderProduct).
  const row = (k, val) => `<tr><th scope="row">${k}</th><td>${val}</td></tr>`;
  const bySet = Object.entries(SETS).filter(([, x]) => inSet(p, x, categories)).map(([slug, x]) => [slug, x.h1]);
  const more = [...(cat && TEXTS[cat.slug] ? [[cat.slug, (TEXTS[cat.slug] || {}).name || cat.name]] : []), ...bySet];
  const specs = `<section class="specs"><h2 class="specs__t">Характеристики</h2><div class="gtable"><table><tbody>${[
    row('Бренд', esc(p.brand)), row('Тип', esc(type)), row('Стан', 'Новий'),
    ...v.table.map(([k, val]) => row(esc(k), k === 'Категорія прав' ? `<a href="/porady/kategoriya-prav-na-mototsykl">${esc(val)}</a>` : /^Шини/.test(k) && val.includes(' / ') ? esc(val).split(' / ').map((x) => `<span class="nw">${x}</span>`).join(' / ') : esc(val))),
    ...(v.also ? [row('Назву пишуть і так', esc(v.also))] : [])].join('')}</tbody></table></div>
      ${more.length ? `<p class="specs__more">Порівняйте: ${more.map(([slug, t]) => `<a href="/catalog/${slug}">${esc(t)}</a>`).join(', ')}.</p>` : ''}</section>`;
  const body = `<div class="pdp__info">
      <div class="crumbs crumbs--pdp">${trail.slice(0, -1).map(([t, u]) => `<a href="${u}">${esc(t)}</a><em>›</em>`).join('')}<span>${esc(n.title)}</span></div>
      <h1 class="pdp__title">${esc(n.title)}</h1>
      ${n.meta ? `<p class="pdp__sub">${esc(n.meta)}</p>` : ''}
      ${v.lead ? `<p class="pdp__lead">${esc(v.lead)}</p>` : ''}
      <div class="pdp__price"><b>${esc(price)}</b></div>
      <img src="/${esc(String(gal[0] || '').replace(/^\//, ''))}" alt="${esc(n.title)}" width="450" height="600">
      ${specs}
      <h2>Опис</h2><p>${esc(p.desc).replace(/\n+/g, '<br>')}</p>
      <h2>Доставка та оплата</h2><ul><li>Доставка по всій Україні, без передоплати</li><li>Самовивіз: вул. Сухоярська, Біла Церква</li><li>Готівка, картка, безготівковий розрахунок</li></ul>
    </div>`;
  return fill(read('product.html'), { title, desc, url, image: absUrl(gal[0] || 'assets/logo.png'), extra })
    .replace(/<div class="pdp" id="pdp"><\/div>/, () => `<div class="pdp" id="pdp">${body}</div>`)
    .replace(/<\/body>/, () => related.length ? `<noscript><nav aria-label="Схожі товари">${related.map((x) => `<a href="/product/${x.id}">${esc(nameOf(x).title)}</a>`).join(' ')}</nav></noscript>\n</body>` : '</body>');
}

const fmt = (p) => { const m = money(p); return m ? String(m.price).replace(/\B(?=(\d{3})+$)/g, ' ') + (m.currency === 'USD' ? ' $' : ' ₴') : ''; };
const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const inSet = (p, s, cats) => (!s.brand || p.brand === s.brand) && (!s.cc || p.cc === s.cc) && (!s.moto || (cats.find((c) => c.name === p.type) || {}).group === 'Мотоцикли');

// Посилання на розділи й підбірки: щоб до кожної сторінки можна було дійти з будь-якого розділу.
function setLinks(current) {
  const { products, categories } = load();
  const cats = categories.filter((c) => TEXTS[c.slug] && products.some((p) => p.type === c.name)).map((c) => [c.slug, TEXTS[c.slug].nav || c.name]);
  return [...cats, ...Object.entries(SETS).map(([slug, s]) => [slug, s.h1])].filter(([slug]) => slug !== current)
    .map(([slug, t]) => `<a href="/catalog/${slug}">${esc(t)}</a>`)
    .concat(Object.entries(GUIDES).filter(([slug]) => slug !== current).map(([slug, g]) => `<a href="/porady/${slug}">${esc(g.nav)}</a>`)).join('\n        ');
}
// Таблиця порівняння з каталогу: повтори й оголошення на кілька моделей не потрапляють.
const COLS = {
  moto: ['Двигун', (s, p) => [(s.vol || p.cc) && (s.vol || p.cc) + ' см³', s.hp && s.hp + ' к.с.'].filter(Boolean).join(', ')],
  seat: ['Сідло', (s) => s.seat && s.seat + ' мм'], watt: ['Двигун', (s) => s.power && s.power + ' Вт'],
  range: ['Запас ходу', (s) => s.range && [s.rangeUp, s.range, 'км'].filter(Boolean).join(' ')], load: ['Вантаж', (s) => s.load && 'до ' + s.load + ' кг'], top: ['Швидкість', (s) => s.top && s.top + ' км/год'],
};
// у базі частина мотардів записана як «Ендуро»
const motards = () => { const { products, nameOf } = load(); return products.filter((p) => view(p, nameOf(p), '').kind === 'мотард'); };
function compare(kind, cols, list) {
  const { nameOf, sameAs } = load(), from = kind === 'motard' ? motards() : list;
  const uah = (p) => p.priceUah || (money(p) || {}).price || 0;
  const items = from.filter((p) => !sameAs.has(p.id) && !isMulti(p)).sort((a, b) => (uah(a) || 1e9) - (uah(b) || 1e9));
  return `<div class="gtable"><table><thead><tr>${['Модель', 'Ціна', ...cols.map((c) => COLS[c][0])].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${items.map((p) => { const s = specsOf(p);
    return `<tr><td><a href="/product/${p.id}">${esc(nameOf(p).title)}</a></td><td><b>${fmt(p) || 'за запитом'}</b></td>${cols.map((c) => `<td>${esc(COLS[c][1](s, p) || '—')}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
}
function textBlock(slug, list) {
  const t = TEXTS[slug] || SETS[slug];
  const nav = `<nav class="cattext__nav" aria-label="Розділи та підбірки"><h2>Розділи та підбірки</h2><div>
        ${setLinks(slug)}
      </div></nav>`;
  if (!t) return { html: `<section class="section section--tint cattext"><div class="wrap">${nav}</div></section>`, faq: [] };
  const priced = (slug === 'motard' ? motards() : list).filter((p) => p.priceUah && money(p) && !isMulti(p)).sort((a, b) => a.priceUah - b.priceUah);
  const l = { n: list.length, min: priced.length ? fmt(priced[0]) : '', max: priced.length ? fmt(priced[priced.length - 1]) : '', a: (s, text) => `<a href="/catalog/${s}">${text}</a>`, g: (s, text) => `<a href="/porady/${s}">${text}</a>`, has: (cc) => list.some((p) => p.cc === cc), compare: (kind, cols) => compare(kind, cols, list) };
  const faq = t.faq(l);
  return { faq, l, html: `<section class="section section--tint cattext" id="cat-text">
      <div class="wrap cattext__in">
        <div class="prose"><h2>${t.h2}</h2>${t.html(l)}</div>
        <div class="cattext__faq"><h2>Часті питання</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('')}
        <p class="cattext__src">Категорії прав: ${LAW}, п. 3. Ціни взято з каталогу.</p></div>
      </div>
      <div class="wrap">${nav}</div>
    </section>` };
}

function catalogPage(slug) {
  const { products, categories, nameOf } = load();
  const set = Object.prototype.hasOwnProperty.call(SETS, slug) ? SETS[slug] : null;
  const c = set ? { name: set.h1, slug, d: set.d } : { ...(categories.find((x) => x.slug === slug) || {}) };
  if (!c.slug) return null;
  const list = set ? products.filter((p) => inSet(p, set, categories)) : products.filter((p) => p.type === c.name || (c.slug === 'accessories' && p.accessoryCategory));
  if (set && !list.length) return null;
  if (set) c.img = (list.find((p) => p.img) || {}).img;
  const text = textBlock(slug, list), from = text.l && text.l.min ? text.l.min : '';
  const url = BASE + '/catalog/' + c.slug;
  const own = TEXTS[slug] || {}, name = own.name || c.name, h1 = own.h1 || c.name;
  if (own.d) c.d = own.d;
  const tn = own.t || name; // own.t: назва для <title> під локальний запит (напр. «… в Білій Церкві»)
  const title = from ? `${tn} — купити, ціни від ${from} | MOTOMIX` : `${tn}: вибір і ціни за запитом | MOTOMIX`;
  const desc = cut(`${name} у MOTOMIX, Біла Церква${list.length ? `: ${list.length} у каталозі${from ? `, від ${from}` : ''}` : ''}. ${c.d || ''} Доставка по Україні.`, 165);
  let extra = crumbs([['Головна', '/'], ['Каталог', '/catalog'], [c.name, '/catalog/' + c.slug]]);
  if (list.length) extra += ld({ '@type': 'ItemList', name: c.name, numberOfItems: list.length, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: BASE + '/product/' + p.id, name: nameOf(p).title })) });
  else extra += '<meta name="robots" content="noindex,follow">';
  if (text.faq.length) extra += ld({ '@type': 'FAQPage', mainEntity: text.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) });
  const page = { h1, d: c.d, title, img: c.img, ...(set ? { brand: set.brand, cc: set.cc, moto: set.moto } : {}) };
  extra += '<script>window.MM_PAGE=' + JSON.stringify(page).replace(/</g, '\\u003c') + '</script>';
  const cards = list.map((p) => { const n = nameOf(p); return `<article class="pcard"><div class="pcard__media"><img src="/_vercel/image?url=${encodeURIComponent('/' + String(p.img || '').replace(/^\//, ''))}&amp;w=640&amp;q=85" alt="${esc(n.title)}" loading="lazy" decoding="async" width="450" height="600"></div><div class="pcard__body"><h3 class="pcard__name"><a href="/product/${p.id}">${esc(n.title)}</a></h3><p class="pcard__sub">${esc(n.meta || p.type)}</p><div class="pcard__price">${esc(p.priceRaw || 'Ціна за запитом')}</div></div></article>`; }).join('\n');
  return fill(read('catalog.html'), { title, desc, url, image: absUrl(c.img || 'assets/logo.png'), extra })
    .replace(/(<h1 id="cat-h1">)[\s\S]*?(<\/h1>)/, (m, a, b) => a + esc(h1) + b)
    .replace(/<p id="cat-desc"><\/p>/, () => `<p id="cat-desc">${esc(c.d)}</p>`)
    .replace(/(<div class="pgrid" id="catalog-grid">)(<\/div>)/, (m, a, b) => a + cards + b)
    .replace(/<!-- cat:text -->[\s\S]*?<!-- \/cat:text -->/, () => text.html);
}

// Поради: шаблон — delivery.html, вміст між шапкою сторінки й блоком заявки замінюється.
function guidePage(slug) {
  const g = Object.prototype.hasOwnProperty.call(GUIDES, slug) ? GUIDES[slug] : null;
  if (!g) return null;
  const { products, nameOf, sameAs } = load();
  const num = (p, re) => ((String(p.desc || '').replace(/\s+/g, ' ').match(re) || [])[1] || '').replace(',', '.');
  const l = {
    a: (s, t) => `<a href="/catalog/${s}">${t}</a>`, g: (s, t) => `<a href="/porady/${s}">${t}</a>`,
    models: (f, any) => products.filter((p) => f(p) && money(p) && !sameAs.has(p.id)).sort((a, b) => a.priceUah - b.priceUah)
      .map((p) => ({ id: p.id, title: esc(nameOf(p).title), price: fmt(p), seat: num(p, /Висота по си?і?д(?:лу|інню)[^\d]{0,8}(\d{3})(?!\d)/i), dry: num(p, /(?:суха (?:вага|маса)|вага суха|\(суха\)|без палива|власна маса)[^\d]{0,14}(\d{3}(?:[.,]\d)?|[6-9]\d(?:[.,]\d)?)\s*кг/i) }))
      .filter((x, i, all) => (any || x.seat || x.dry) && all.findIndex((y) => y.title.toUpperCase() === x.title.toUpperCase()) === i),
  };
  const url = BASE + '/porady/' + slug, faq = g.faq(l);
  const extra = crumbs([['Головна', '/'], [g.nav, '/porady/' + slug]])
    + ld({ '@type': 'Article', headline: g.h1, description: g.desc, inLanguage: 'uk', datePublished: g.date, dateModified: g.date, mainEntityOfPage: url, image: absUrl('assets/hero/enduro-action.jpg'), author: { '@id': BASE + '/#store' }, publisher: { '@type': 'Organization', '@id': BASE + '/#store', name: 'MOTOMIX', url: BASE + '/', logo: absUrl('assets/logo.png') } })
    + ld({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) });
  const main = `<section class="phero">
        <div class="phero__media"><img src="/assets/hero/enduro-action.jpg" srcset="/assets/hero/enduro-action-1100.jpg 1100w, /assets/hero/enduro-action.jpg 1880w" sizes="100vw" alt="" fetchpriority="high"></div>
        <div class="wrap phero__in phero__in--guide">
            <div class="crumbs"><a href="/">Головна</a><em>›</em><span>${esc(g.nav)}</span></div>
            <h1>${esc(g.h1)}</h1>
            <p>${esc(g.lead)}</p>
        </div>
    </section>
    <section class="section cattext">
      <div class="wrap cattext__in">
        <article class="prose">${g.html(l)}</article>
        <div class="cattext__faq"><h2>Часті питання</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('')}
        <p class="cattext__src">${g.src}</p></div>
      </div>
      <div class="wrap"><nav class="cattext__nav" aria-label="Розділи та підбірки"><h2>Розділи та підбірки</h2><div>
        ${setLinks(slug)}
      </div></nav></div>
    </section>

    `;
  const html = fill(read('delivery.html'), { title: g.title, desc: g.desc, url, image: absUrl('assets/hero/enduro-action.jpg'), extra });
  const a = html.indexOf('<section class="phero">'), b = html.indexOf('<section class="cta">');
  return (html.slice(0, a) + main + html.slice(b))
    .replace(/<h2 class="cta__title">[\s\S]*?<\/h2>\s*<p>[\s\S]*?<\/p>/, '<h2 class="cta__title">Допоможемо<br>вибрати модель</h2>\n                <p>Залиш заявку: підберемо техніку під зріст, досвід і бюджет.</p>')
    .replace('data-order="Питання по доставці"', 'data-order="Підбір техніки"');
}

function sitemap() {
  const { products, categories, sameAs } = load();
  const used = new Set(products.map((p) => p.type));
  const urls = ['/', '/catalog', '/about', '/delivery', '/contacts',
    ...categories.filter((c) => used.has(c.name)).map((c) => '/catalog/' + c.slug), ...Object.keys(SETS).map((s) => '/catalog/' + s), ...Object.keys(GUIDES).map((s) => '/porady/' + s), ...products.filter((p) => !sameAs.has(p.id)).map((p) => '/product/' + p.id)];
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
    const isGuide = one(q.kind) === 'guide';
    const html = isProduct ? productPage(one(q.id)) : isGuide ? guidePage(one(q.slug)) : catalogPage(one(q.slug));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!html) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
      let page404;
      try { page404 = read('404.html'); } catch (e) { page404 = null; }
      return res.status(404).send(page404 || '<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Сторінку не знайдено — MOTOMIX</title></head><body style="font-family:sans-serif;padding:40px;text-align:center"><h1>Сторінку не знайдено</h1><p>Можливо, товар уже продано.</p><p><a href="/catalog">Перейти до каталогу</a></p></body></html>');
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
    return res.status(200).send(html);
  } catch (e) {
    console.error(e); // краще старий шаблон, ніж помилка
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(read(one(q.kind) === 'product' ? 'product.html' : 'catalog.html').replace(/<meta name="robots"[^>]*>/, ''));
  }
};
module.exports.setLinks = setLinks;
module.exports.load = load;

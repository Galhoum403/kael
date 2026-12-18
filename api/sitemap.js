// ============================================================
// DYNAMIC SITEMAP.XML GENERATOR (Vercel Serverless Function)
// Pulls live visible products from Firebase RTDB automatically
// ============================================================
const SITE_URL = 'https://kael-egy.com';
const RTDB_PRODUCTS_URL = 'https://kael-85f70-default-rtdb.firebaseio.com/products.json';

const STATIC_ROUTES = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/shop', changefreq: 'daily', priority: '0.95' },
    { path: '/offers', changefreq: 'daily', priority: '0.9' },
    { path: '/partners', changefreq: 'weekly', priority: '0.8' },
    { path: '/links', changefreq: 'weekly', priority: '0.75' },
    { path: '/contact', changefreq: 'monthly', priority: '0.7' },
    { path: '/return-policy', changefreq: 'monthly', priority: '0.5' },
    { path: '/terms', changefreq: 'monthly', priority: '0.5' }
];

const CATEGORY_SLUGS = [
    ['wallets', '0.85', 'daily'],
    ['bags', '0.85', 'daily'],
    ['watches', '0.85', 'daily'],
    ['perfumes', '0.85', 'daily'],
    ['giftboxes', '0.85', 'daily'],
    ['accessories', '0.85', 'daily'],
    ['sunglasses', '0.8', 'daily'],
    ['custom', '0.8', 'weekly'],
    ['giftcards', '0.85', 'weekly'],
    ['birthday', '0.8', 'weekly'],
    ['wedding', '0.8', 'weekly'],
    ['bridal', '0.75', 'weekly'],
    ['baby', '0.75', 'weekly'],
    ['graduation', '0.75', 'weekly'],
    ['anniversary', '0.75', 'weekly'],
    ['men', '0.8', 'weekly'],
    ['women', '0.8', 'weekly'],
    ['kids', '0.75', 'weekly']
];

const BUILTIN_GIFT_CARD_IDS = [
    'kael-gift-card-200',
    'kael-gift-card-500',
    'kael-gift-card-1000'
];

function escapeXml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function formatIsoDate(ts, fallbackDate) {
    if (ts) {
        const d = new Date(ts);
        if (!isNaN(d.getTime())) {
            const yr = d.getUTCFullYear();
            if (yr >= 2024 && yr <= 2035) return d.toISOString().slice(0, 10);
        }
    }
    return fallbackDate;
}

function normalizeProductsMap(raw) {
    if (!raw || typeof raw !== 'object') return [];
    const entries = Array.isArray(raw) ? raw.map((v, i) => [String(i), v]) : Object.entries(raw);
    const out = [];
    for (const [key, item] of entries) {
        if (!item || typeof item !== 'object') continue;
        if (item.isHidden === true || item.hidden === true) continue;
        const pid = String(item.id != null && item.id !== '' ? item.id : key).trim();
        if (!pid) continue;
        out.push({
            id: pid,
            updatedAt: item.updatedAt || item.createdAt || null
        });
    }
    return out;
}

function buildSitemapXml(liveProducts, todayDate) {
    const today = todayDate || new Date().toISOString().slice(0, 10);
    const seen = new Set();
    const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    ];

    const pushUrl = (loc, lastmod, changefreq, priority) => {
        if (!loc || seen.has(loc)) return;
        seen.add(loc);
        lines.push('  <url>');
        lines.push(`    <loc>${escapeXml(loc)}</loc>`);
        if (lastmod) lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
        if (changefreq) lines.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`);
        if (priority) lines.push(`    <priority>${escapeXml(priority)}</priority>`);
        lines.push('  </url>');
    };

    for (const r of STATIC_ROUTES) {
        pushUrl(`${SITE_URL}${r.path}`, today, r.changefreq, r.priority);
    }
    for (const [slug, prio, freq] of CATEGORY_SLUGS) {
        pushUrl(`${SITE_URL}/shop?category=${encodeURIComponent(slug)}`, today, freq, prio);
    }
    for (const gcId of BUILTIN_GIFT_CARD_IDS) {
        pushUrl(`${SITE_URL}/product?id=${encodeURIComponent(gcId)}`, today, 'monthly', '0.8');
    }
    for (const prod of (Array.isArray(liveProducts) ? liveProducts : [])) {
        pushUrl(
            `${SITE_URL}/product?id=${encodeURIComponent(prod.id)}`,
            formatIsoDate(prod.updatedAt, today),
            'weekly',
            '0.8'
        );
    }

    lines.push('</urlset>');
    return lines.join('\n') + '\n';
}

async function fetchLiveProducts() {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
    try {
        const resp = await fetch(RTDB_PRODUCTS_URL, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            ...(ctrl ? { signal: ctrl.signal } : {})
        });
        if (!resp.ok) return [];
        const data = await resp.json();
        return normalizeProductsMap(data);
    } catch (e) {
        return [];
    } finally {
        if (timer) clearTimeout(timer);
    }
}

module.exports = async function handler(req, res) {
    if (req && req.method && req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, HEAD');
        res.end('Method Not Allowed');
        return;
    }

    const liveProducts = await fetchLiveProducts();
    const xml = buildSitemapXml(liveProducts);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    if (req && req.method === 'HEAD') {
        res.end();
        return;
    }
    res.end(xml);
};

module.exports.buildSitemapXml = buildSitemapXml;
module.exports.normalizeProductsMap = normalizeProductsMap;

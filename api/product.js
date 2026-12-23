// ============================================================
// DYNAMIC PRODUCT PAGE OG/SEO RENDERER (Vercel Serverless Function)
// Injects per-product title, canonical, og:image, teasing description
// (keeps price out of social preview copy to encourage clicks, while
// exposing structured price/availability metadata for Google SEO).
// ============================================================
const fs = require('fs');
const path = require('path');
const { extractFirstProductImage, isValidProductId } = require('./product-image');

const SITE_URL = 'https://kael-egy.com';
const RTDB_BASE = 'https://kael-85f70-default-rtdb.firebaseio.com';
const DEFAULT_IMG = `${SITE_URL}/assets/img/og-share.jpg`;

const BUILTIN_GIFT_CARDS = {
    'kael-gift-card-200': {
        id: 'kael-gift-card-200',
        name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 200 جنيه',
        price: 200,
        image: `${SITE_URL}/assets/img/giftcard-200.jpg`,
        inStock: true,
        isGiftCard: true
    },
    'kael-gift-card-500': {
        id: 'kael-gift-card-500',
        name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 500 جنيه',
        price: 500,
        image: `${SITE_URL}/assets/img/giftcard-500.jpg`,
        inStock: true,
        isGiftCard: true
    },
    'kael-gift-card-1000': {
        id: 'kael-gift-card-1000',
        name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 1000 جنيه',
        price: 1000,
        image: `${SITE_URL}/assets/img/giftcard-1000.jpg`,
        inStock: true,
        isGiftCard: true
    }
};

let cachedTemplate = null;
function loadTemplate() {
    if (cachedTemplate) return cachedTemplate;
    const candidates = [
        path.join(process.cwd(), 'templates', 'product.html'),
        path.join(__dirname, '..', 'templates', 'product.html')
    ];
    for (const p of candidates) {
        if (fs.existsSync(p)) {
            cachedTemplate = fs.readFileSync(p, 'utf8');
            return cachedTemplate;
        }
    }
    throw new Error('templates/product.html not found');
}

function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
    return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function resolveOgImageUrl(id, product) {
    const rawImg = extractFirstProductImage(product);
    if (!rawImg) return { url: DEFAULT_IMG, isDefault: true };
    if (/^data:/i.test(rawImg)) {
        return { url: `${SITE_URL}/api/product-image?id=${encodeURIComponent(id)}`, isDefault: false };
    }
    if (/^https?:\/\//i.test(rawImg)) {
        return { url: rawImg, isDefault: false };
    }
    if (rawImg.startsWith('//')) {
        return { url: 'https:' + rawImg, isDefault: false };
    }
    return { url: `${SITE_URL}/${rawImg.replace(/^\/+/, '')}`, isDefault: false };
}

function injectProductMeta(templateHtml, id, product) {
    const name = String(product.name || '').trim();
    if (!name) return templateHtml;

    const title = `${name} | Kael Store`;
    const isGiftCard = Boolean(
        product.isGiftCard ||
        String(id).toLowerCase().startsWith('kael-gift-card-') ||
        String(product.sku || '').toUpperCase().startsWith('KAEL-GC-')
    );
    // Intentionally omit price from social preview description to drive clicks to the product page
    const description = isGiftCard
        ? 'بطاقة هدايا رقمية تُرسل عبر الإيميل بدون مصاريف شحن — أهدِها لمن تحب ليختار هديته بنفسه من متجر Kael Store.'
        : 'اكتشف جميع الصور والألوان المتاحة وخيارات التغليف الفاخر مع شحن سريع لجميع محافظات مصر — متجر Kael Store.';

    const canonicalUrl = `${SITE_URL}/product?id=${encodeURIComponent(id)}`;
    const { url: ogImageUrl, isDefault } = resolveOgImageUrl(id, product);
    const price = Number(product.price || 0);
    const inStock = product.inStock !== false;

    const eTitle = escapeHtml(title);
    const eDesc = escapeHtml(description);
    const eUrl = escapeHtml(canonicalUrl);
    const eImg = escapeHtml(ogImageUrl);

    let html = templateHtml;
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${eTitle}</title>`);
    html = html.replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${eDesc}">`);
    html = html.replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${eTitle}">`);
    html = html.replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${eDesc}">`);
    html = html.replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${eUrl}">`);
    html = html.replace(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${eImg}">`);
    html = html.replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${eTitle}">`);
    html = html.replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${eDesc}">`);
    html = html.replace(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${eImg}">`);
    html = html.replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${eUrl}">`);

    // Remove hardcoded 1200x630 dimensions when serving an actual product image so crawlers preserve aspect ratio
    if (!isDefault) {
        html = html.replace(/[ \t]*<meta property="og:image:width" content="[^"]*">\r?\n?/i, '');
        html = html.replace(/[ \t]*<meta property="og:image:height" content="[^"]*">\r?\n?/i, '');
    }

    const extraHeadTags = [];
    extraHeadTags.push(`<meta property="og:image:alt" content="${escapeHtml(name)}">`);

    const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name,
        description,
        image: [ogImageUrl],
        url: canonicalUrl,
        brand: { '@type': 'Brand', name: 'Kael Store' }
    };
    if (product.sku) schema.sku = String(product.sku);
    if (price > 0) {
        schema.offers = {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'EGP',
            price: String(price),
            availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
        };
    }
    extraHeadTags.push(`<script type="application/ld+json">${safeJsonLd(schema)}</script>`);

    html = html.replace('</head>', `    ${extraHeadTags.join('\n    ')}\n</head>`);
    return html;
}

async function fetchProductById(id) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    try {
        const resp = await fetch(`${RTDB_BASE}/products/${encodeURIComponent(id)}.json`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            ...(ctrl ? { signal: ctrl.signal } : {})
        });
        if (!resp.ok) return null;
        const data = await resp.json();
        return (data && typeof data === 'object') ? data : null;
    } catch (e) {
        return null;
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

    const baseHtml = loadTemplate();
    const reqUrl = new URL((req && req.url) || '/product', SITE_URL);
    const id = String((req && req.query && req.query.id) || reqUrl.searchParams.get('id') || '').trim();

    let html = baseHtml;
    if (isValidProductId(id)) {
        const product = BUILTIN_GIFT_CARDS[id] || await fetchProductById(id);
        if (product && product.isHidden !== true && product.hidden !== true) {
            html = injectProductMeta(baseHtml, id, product);
        }
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    if (req && req.method === 'HEAD') {
        res.end();
        return;
    }
    res.end(html);
};

module.exports.injectProductMeta = injectProductMeta;
module.exports.resolveOgImageUrl = resolveOgImageUrl;

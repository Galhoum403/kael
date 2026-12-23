// ============================================================
// DYNAMIC PRODUCT IMAGE PROXY (Vercel Serverless Function)
// Serves Firebase Base64 product images as real HTTP images
// so WhatsApp / Facebook / X / Google can display og:image
// ============================================================
const SITE_URL = 'https://kael-egy.com';
const RTDB_BASE = 'https://kael-85f70-default-rtdb.firebaseio.com';
const DEFAULT_IMG = `${SITE_URL}/assets/img/og-share.jpg`;
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;

const BUILTIN_GIFT_CARD_IMAGES = {
    'kael-gift-card-200': `${SITE_URL}/assets/img/giftcard-200.jpg`,
    'kael-gift-card-500': `${SITE_URL}/assets/img/giftcard-500.jpg`,
    'kael-gift-card-1000': `${SITE_URL}/assets/img/giftcard-1000.jpg`
};

const ALLOWED_MIMES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'image/avif'
]);

function isValidProductId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 120 && /^[A-Za-z0-9_.-]+$/.test(id);
}

function isPlaceholderImage(raw) {
    const s = String(raw || '').trim();
    if (!s) return true;
    return /(?:^|\/)(?:assets\/img\/)?(?:product0\d|logo)\.png(?:[?#].*)?$/i.test(s);
}

function extractFirstProductImage(product) {
    if (!product || typeof product !== 'object') return '';
    const candidates = [];
    if (product.image) candidates.push(product.image);

    const colors = Array.isArray(product.colors)
        ? product.colors
        : (product.colors && typeof product.colors === 'object' ? Object.values(product.colors) : []);
    for (const c of colors) {
        if (!c || typeof c !== 'object') continue;
        if (Array.isArray(c.images)) candidates.push(...c.images);
        if (c.image) candidates.push(c.image);
    }

    const gallery = Array.isArray(product.gallery)
        ? product.gallery
        : (typeof product.gallery === 'string' ? product.gallery.split(/[\n,]+/) : []);
    candidates.push(...gallery);

    for (const raw of candidates) {
        const s = String(raw || '').trim();
        if (s && !isPlaceholderImage(s)) return s;
    }
    return '';
}

function parseDataImageUrl(dataUrl) {
    const s = String(dataUrl || '').trim();
    const m = /^data:(image\/[a-z0-9+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(s);
    if (!m) return null;
    const rawMime = m[1].toLowerCase();
    const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIMES.has(rawMime)) return null;
    const b64 = m[2].replace(/\s+/g, '');
    const buffer = Buffer.from(b64, 'base64');
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) return null;
    return { mime, buffer };
}

function redirect(res, location) {
    res.statusCode = 302;
    res.setHeader('Location', location);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.end();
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
    const reqUrl = new URL((req && req.url) || '/', SITE_URL);
    const id = String((req && req.query && req.query.id) || reqUrl.searchParams.get('id') || '').trim();

    if (!isValidProductId(id)) {
        redirect(res, DEFAULT_IMG);
        return;
    }

    if (BUILTIN_GIFT_CARD_IMAGES[id]) {
        redirect(res, BUILTIN_GIFT_CARD_IMAGES[id]);
        return;
    }

    const product = await fetchProductById(id);
    if (!product || product.isHidden === true || product.hidden === true) {
        redirect(res, DEFAULT_IMG);
        return;
    }

    const img = extractFirstProductImage(product);
    if (!img) {
        redirect(res, DEFAULT_IMG);
        return;
    }

    if (/^data:/i.test(img)) {
        const parsed = parseDataImageUrl(img);
        if (!parsed) {
            redirect(res, DEFAULT_IMG);
            return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', parsed.mime);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
        res.setHeader('Content-Length', String(parsed.buffer.length));
        if (req && req.method === 'HEAD') {
            res.end();
            return;
        }
        res.end(parsed.buffer);
        return;
    }

    if (/^https?:\/\//i.test(img)) {
        redirect(res, img);
        return;
    }
    if (img.startsWith('//')) {
        redirect(res, 'https:' + img);
        return;
    }
    redirect(res, `${SITE_URL}/${img.replace(/^\/+/, '')}`);
};

module.exports.extractFirstProductImage = extractFirstProductImage;
module.exports.parseDataImageUrl = parseDataImageUrl;
module.exports.isValidProductId = isValidProductId;

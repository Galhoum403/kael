// ==========================================
// KAEL STOREFRONT ENGINE
// Powered by Firebase Realtime DB + Reflow JSON Fallback
// ==========================================

(function() {
    'use strict';

    const CART_KEY = 'kael_cart';
    const PKG_KEY = 'kael_packaging_selection';
    const PROMO_KEY = 'kael_applied_promo';
    const LEGACY_CACHE_KEY = 'kael_products_cache_v1';
    const CACHE_KEY = 'kael_catalog_cache_v3';
    const IDB_NAME = 'kael_store_idb';
    const IDB_STORE = 'kv';
    const RTDB_BASE = 'https://kael-85f70-default-rtdb.firebaseio.com';
    const HOME_SECTIONS_KEY = 'kael_home_sections_v1';
    const SHIPPING_CACHE_KEY = 'kael_shipping_cfg_v1';
    const SELECTED_CITY_KEY = 'kael_selected_city';
    const DEFAULT_HOME_SECTION_ORDER = ['new', 'wheel', 'bestsellers', 'giftcards', 'sale', 'all'];
    const DEFAULT_SHIPPING_GOVERNORATES = [
        { name: 'القاهرة', fee: 60, enabled: true },
        { name: 'الجيزة', fee: 60, enabled: true },
        { name: 'القليوبية', fee: 70, enabled: true },
        { name: 'الإسكندرية', fee: 75, enabled: true },
        { name: 'الدقهلية', fee: 80, enabled: true },
        { name: 'الشرقية', fee: 80, enabled: true },
        { name: 'الغربية', fee: 80, enabled: true },
        { name: 'المنوفية', fee: 80, enabled: true },
        { name: 'البحيرة', fee: 80, enabled: true },
        { name: 'كفر الشيخ', fee: 85, enabled: true },
        { name: 'دمياط', fee: 85, enabled: true },
        { name: 'بورسعيد', fee: 80, enabled: true },
        { name: 'الإسماعيلية', fee: 80, enabled: true },
        { name: 'السويس', fee: 80, enabled: true },
        { name: 'الفيوم', fee: 85, enabled: true },
        { name: 'بني سويف', fee: 85, enabled: true },
        { name: 'المنيا', fee: 95, enabled: true },
        { name: 'أسيوط', fee: 100, enabled: true },
        { name: 'سوهاج', fee: 105, enabled: true },
        { name: 'قنا', fee: 110, enabled: true },
        { name: 'الأقصر', fee: 115, enabled: true },
        { name: 'أسوان', fee: 120, enabled: true },
        { name: 'البحر الأحمر', fee: 120, enabled: true },
        { name: 'مطروح', fee: 120, enabled: true },
        { name: 'جنوب سيناء', fee: 130, enabled: true },
        { name: 'شمال سيناء', fee: 130, enabled: true },
        { name: 'الوادي الجديد', fee: 130, enabled: true }
    ];

    function normalizeShippingConfig(raw) {
        const cfg = (raw && typeof raw === 'object') ? raw : {};
        const govsRaw = Array.isArray(cfg.governorates)
            ? cfg.governorates
            : (cfg.governorates && typeof cfg.governorates === 'object' ? Object.values(cfg.governorates) : null);
        const govs = (govsRaw && govsRaw.length)
            ? govsRaw.map(g => g && g.name ? ({
                name: String(g.name).trim(),
                fee: Math.max(0, Number(g.fee) || 0),
                enabled: g.enabled !== false
            }) : null).filter(Boolean)
            : DEFAULT_SHIPPING_GOVERNORATES.map(g => ({ ...g }));
        return {
            shippingEnabled: cfg.shippingEnabled !== false,
            freeShippingThreshold: Math.max(0, Number(cfg.freeShippingThreshold) || 0),
            governorates: govs
        };
    }

    const FIREBASE_CFG = {
        apiKey: 'AIzaSyDuynSBIWoQYcuyRYEjXEZ8qhnbMMU0pfE',
        authDomain: 'kael-85f70.firebaseapp.com',
        databaseURL: 'https://kael-85f70-default-rtdb.firebaseio.com',
        projectId: 'kael-85f70'
    };

    const state = {
        products: [],
        promoCodes: [],
        promoCodesLoaded: false,
        giftCards: {},
        giftCardsLoaded: false,
        giftCardRedemptions: {},
        giftCardRedemptionsLoaded: false,
        wheelPrizes: [],
        wheelPrizesLoaded: false,
        storeSettings: {
            instapayPhone: (typeof LylixConfig !== 'undefined' && LylixConfig.instapayNumber) ? LylixConfig.instapayNumber : '01146232215',
            walletPhone: (typeof LylixConfig !== 'undefined' && LylixConfig.walletNumber) ? LylixConfig.walletNumber : '01063318540',
            transferPhone: (typeof LylixConfig !== 'undefined' && LylixConfig.transferNumber) ? LylixConfig.transferNumber : '01146232215',
            homeSectionOrder: DEFAULT_HOME_SECTION_ORDER.slice(),
            homeSectionHidden: {},
            shippingConfig: normalizeShippingConfig(null)
        },
        selectedCity: (() => { try { return localStorage.getItem(SELECTED_CITY_KEY) || ''; } catch (e) { return ''; } })(),
        loaded: false,
        usingCatalogIndex: false,
        source: 'init',
        checkoutCompleted: false,
        fbMod: null,
        detailUi: null,
        fetchedDetailIds: new Set(),
        fetchingDetailKeys: new Set()
    };

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str == null ? '' : String(str);
        return div.innerHTML;
    }

    function safeUrl(rawUrl, fallback = '#', allowDataImage = false) {
        const s = rawUrl == null ? '' : String(rawUrl).trim();
        if (!s) return fallback;
        if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(s)) return s;
        if (/^https?:\/\//i.test(s)) return s;
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) && !s.startsWith('//')) return s;
        return fallback;
    }

    function safeImageUrl(rawUrl, fallback = 'assets/img/logo.png') {
        return safeUrl(rawUrl, fallback, true);
    }

    function isPlaceholderProductImage(rawUrl) {
        const s = rawUrl == null ? '' : String(rawUrl).trim();
        if (!s) return true;
        return /(?:^|\/)(?:assets\/img\/)?(?:product0\d|logo)\.png(?:[?#].*)?$/i.test(s);
    }

    function safeCssColor(raw, fallback = '#103C2B') {
        const s = raw == null ? '' : String(raw).trim();
        return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
    }

    function generateSecureSuffix(len = 6) {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        try {
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
                const bytes = new Uint8Array(len);
                crypto.getRandomValues(bytes);
                let out = '';
                for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
                return out;
            }
        } catch (e) {}
        return Math.random().toString(36).slice(2, 2 + len).toUpperCase();
    }

    const tr = (ar, en) => (typeof window !== 'undefined' && window.KaelI18n) ? window.KaelI18n.t(ar, en) : ar;
    const isEnLang = () => Boolean(typeof window !== 'undefined' && window.KaelI18n && window.KaelI18n.isEn());
    const trVariant = (v) => (typeof window !== 'undefined' && window.KaelI18n) ? window.KaelI18n.translateVariant(v) : v;
    const trCity = (c) => (typeof window !== 'undefined' && window.KaelI18n) ? window.KaelI18n.translateCity(c) : c;

    function formatPrice(val) {
        const num = Number(val) || 0;
        return num.toLocaleString('en-US', { maximumFractionDigits: 2 }) + (isEnLang() ? ' EGP' : ' ج.م');
    }

    function calcDiscount(price, oldPrice) {
        const p = Number(price) || 0;
        const o = Number(oldPrice) || 0;
        if (o > p && p > 0) return Math.round(((o - p) / o) * 100);
        return 0;
    }

    function resolveCategoryId(raw) {
        if (!raw) return '';
        const s = String(raw).trim();
        const aliases = (typeof LylixConfig !== 'undefined' && LylixConfig.categoryAliases) || {};
        return aliases[s.toLowerCase()] || s;
    }

    function getCategoryLabel(id) {
        const names = (typeof LylixConfig !== 'undefined' && LylixConfig.categoryNames) || {};
        const ar = names[String(id)] || '';
        return (typeof window !== 'undefined' && window.KaelI18n) ? window.KaelI18n.translateCategory(id, ar) : ar;
    }

    function getProductDisplayCopy(product) {
        if (!product) return { name: '', excerpt: '', description: '' };
        if (isEnLang() && (product._isBuiltin || String(product.id || '').startsWith('kael-gift-card-'))) {
            const amt = Number(product.price) || 0;
            return {
                name: `Kael Digital Gift Card — ${amt} EGP`,
                excerpt: 'Digital gift card delivered via email with zero shipping fees — gift someone special to pick their own luxury favorite from Kael Store.',
                description:
                    `Kael Digital Gift Card worth ${amt} EGP — 100% digital product whose discount code is delivered via email (no physical card or shipping fees).\n` +
                    `• Gift it to someone special to pick whatever they love across all Kael Store products.\n` +
                    `• Send it directly to the recipient’s email with a personal dedication note, or receive the code on your own email to share later.\n` +
                    `• Single-use code entered in the promo/gift code box at checkout (applies to product subtotal only, excludes shipping, and is fully consumed on use).\n` +
                    `• After placing your order, confirm payment via WhatsApp so we issue and email the code right away.`
            };
        }
        const enEntry = (typeof window !== 'undefined' && window.KaelCatalogEn && product.id)
            ? window.KaelCatalogEn[String(product.id)]
            : null;
        const cleanArCopy = (s) => String(s || '')
            .replace(/كلاسيكية\s+من\s+بملمس/g, 'كلاسيكية بملمس')
            .replace(/بسهوله/g, 'بسهولة')
            .replace(/ {2,}/g, ' ');
        return {
            name: (isEnLang() && (product.nameEn || (enEntry && enEntry.nameEn)))
                ? (product.nameEn || enEntry.nameEn)
                : (product.name || ''),
            excerpt: (isEnLang() && (product.excerptEn || (enEntry && enEntry.excerptEn)))
                ? (product.excerptEn || enEntry.excerptEn)
                : cleanArCopy(product.excerpt),
            description: (isEnLang() && (product.descriptionEn || (enEntry && enEntry.descriptionEn)))
                ? (product.descriptionEn || enEntry.descriptionEn)
                : cleanArCopy(product.description)
        };
    }

    function parseStockQty(raw) {
        if (raw === undefined || raw === null || raw === '') return 0;
        const n = parseInt(raw, 10);
        return isNaN(n) ? 0 : Math.max(0, n);
    }

    function normalizeColorList(rawColors) {
        const list = Array.isArray(rawColors) ? rawColors : (rawColors && typeof rawColors === 'object' ? Object.values(rawColors) : []);
        return list.map(c => {
            if (!c) return null;
            if (typeof c === 'string') return { name: c.trim(), hex: '#103C2B', image: '', images: [], price: 0, stockQty: 0, inStock: false };
            const name = String(c.name || '').trim();
            if (!name) return null;
            const stockQty = parseStockQty(c.stockQty);
            const cPrice = parseNumericPrice(c.price);
            const imgs = [];
            const pushImg = (u) => {
                const s = String(u || '').trim();
                if (s && !imgs.includes(s)) imgs.push(s);
            };
            if (Array.isArray(c.images)) c.images.forEach(pushImg);
            else if (c.images && typeof c.images === 'object') Object.values(c.images).forEach(pushImg);
            if (c.image) {
                const mainC = String(c.image).trim();
                if (mainC) {
                    const exIdx = imgs.indexOf(mainC);
                    if (exIdx > 0) imgs.splice(exIdx, 1);
                    if (exIdx !== 0) imgs.unshift(mainC);
                }
            }
            return {
                name,
                hex: String(c.hex || '#103C2B').trim(),
                image: imgs[0] || '',
                images: imgs,
                price: cPrice > 0 ? cPrice : 0,
                stockQty,
                inStock: c.inStock !== false
            };
        }).filter(Boolean);
    }

    function normalizeSizeList(rawSizes) {
        let list = [];
        if (Array.isArray(rawSizes)) list = rawSizes;
        else if (rawSizes && typeof rawSizes === 'object') list = Object.values(rawSizes);
        else if (typeof rawSizes === 'string' && rawSizes.trim()) list = rawSizes.split(/[\n,،]+/).map(s => s.trim()).filter(Boolean);
        return list.map(s => {
            if (!s) return null;
            if (typeof s === 'string') return { name: s.trim(), price: 0, stockQty: 0, inStock: false };
            const name = String(s.name || s.label || '').trim();
            if (!name) return null;
            const stockQty = parseStockQty(s.stockQty);
            const sPrice = parseNumericPrice(s.price);
            return {
                name,
                price: sPrice > 0 ? sPrice : 0,
                stockQty,
                inStock: s.inStock !== false
            };
        }).filter(Boolean);
    }

    function resolveVariantState(product, colorIdx, sizeIdx) {
        const colors = Array.isArray(product.colors) ? product.colors : [];
        const sizes = Array.isArray(product.sizes) ? product.sizes : [];
        const activeColor = colors.length ? (colors[colorIdx] || colors[0]) : null;
        const activeSize = sizes.length ? (sizes[sizeIdx] || sizes[0]) : null;

        let effectivePrice = product.price;
        if (activeColor && activeColor.price > 0) effectivePrice = activeColor.price;
        if (activeSize && activeSize.price > 0) effectivePrice = activeSize.price;

        const activeColorHero = activeColor ? ((Array.isArray(activeColor.images) && activeColor.images[0]) || activeColor.image) : '';
        const effectiveImage = activeColorHero || product.image;
        const prodQty = (product.stockQty !== undefined && product.stockQty !== null && product.stockQty !== '')
            ? Math.max(0, Number(product.stockQty) || 0)
            : null;
        const colorQty = activeColor ? parseStockQty(activeColor.stockQty) : null;
        const sizeQty = activeSize ? parseStockQty(activeSize.stockQty) : null;

        const variantLimits = [colorQty, sizeQty].filter(v => v !== null);
        let maxQty = variantLimits.length ? Math.min(...variantLimits) : prodQty;
        if (prodQty !== null && prodQty <= 0) maxQty = 0;

        const variantInStock = Boolean(product.inStock) &&
            (!activeColor || activeColor.inStock !== false) &&
            (!activeSize || activeSize.inStock !== false);

        return {
            activeColor,
            activeSize,
            price: effectivePrice,
            image: effectiveImage,
            inStock: variantInStock,
            maxQty: maxQty,
            colorQty: colorQty,
            sizeQty: sizeQty,
            discountPct: calcDiscount(effectivePrice, product.compareAtPrice)
        };
    }

    function buildVariantKey(productId, colorName, sizeName) {
        return [String(productId), String(colorName || '').trim(), String(sizeName || '').trim()].join('::');
    }

    function formatVariantTagsHtml(item) {
        const parts = [];
        if (item.color) {
            parts.push(`<span class="kael-variant-pill"><span class="kael-variant-dot" style="background:${escapeHtml(safeCssColor(item.colorHex, '#103C2B'))};"></span>${escapeHtml(trVariant(item.color))}</span>`);
        }
        if (item.size) {
            parts.push(`<span class="kael-variant-pill">${escapeHtml(trVariant(item.size))}</span>`);
        }
        return parts.length ? `<div class="d-flex flex-wrap gap-1 mt-1">${parts.join('')}</div>` : '';
    }

    function formatVariantPlainText(item) {
        const parts = [];
        if (item.color) parts.push('اللون: ' + item.color);
        if (item.size) parts.push('المقاس: ' + item.size);
        return parts.length ? ' [' + parts.join(' | ') + ']' : '';
    }

    function parseNumericPrice(raw) {
        if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
        if (raw == null) return 0;
        const cleaned = String(raw).replace(/,/g, '').replace(/[^\d.]/g, '');
        const n = parseFloat(cleaned);
        return Number.isFinite(n) ? n : 0;
    }

    // Normalize both Firebase product objects and Reflow API product objects
    function normalizeProduct(raw, idFallback) {
        if (!raw || raw.isHidden === true || raw.is_hidden === true) return null;

        // Reflow product format detection (cents integer + object === 'product')
        const isReflow = raw.object === 'product';
        const price = isReflow ? (parseNumericPrice(raw.price) / 100) : parseNumericPrice(raw.price);

        let compareAt = 0;
        if (isReflow) {
            if (raw.on_sale && raw.on_sale.enabled && raw.on_sale.original_price) {
                compareAt = parseNumericPrice(raw.on_sale.original_price) / 100;
            }
        } else {
            compareAt = parseNumericPrice(raw.compareAtPrice || raw.originalPrice || 0);
        }

        let rawMainImg = '';
        let gallery = [];
        if (isReflow) {
            rawMainImg = safeImageUrl((raw.image && (raw.image.md || raw.image.lg || raw.image.sm)) || '', '');
            if (Array.isArray(raw.media)) {
                gallery = raw.media
                    .map(m => m && m.src && (m.src.lg || m.src.md || m.src.sm))
                    .map(u => safeImageUrl(u, ''))
                    .filter(Boolean);
            }
        } else {
            rawMainImg = safeImageUrl(raw.image || '', '');
            if (Array.isArray(raw.gallery)) gallery = raw.gallery.map(u => safeImageUrl(u, '')).filter(Boolean);
            else if (typeof raw.gallery === 'string' && raw.gallery.trim()) {
                gallery = raw.gallery.split(/[\n,]+/).map(x => safeImageUrl(x.trim(), '')).filter(Boolean);
            }
        }

        const colors = normalizeColorList(raw.colors).map(c => {
            const safeImgs = (Array.isArray(c.images) ? c.images : (c.image ? [c.image] : []))
                .map(u => safeImageUrl(u, ''))
                .filter(Boolean);
            return {
                ...c,
                hex: safeCssColor(c.hex, '#103C2B'),
                image: safeImgs[0] || '',
                images: safeImgs
            };
        });
        const sizes = normalizeSizeList(raw.sizes);

        const firstRealColorImg = colors.map(c => c.image).find(u => u && !isPlaceholderProductImage(u)) || '';
        const firstRealGalleryImg = gallery.find(u => u && !isPlaceholderProductImage(u)) || '';
        const explicitHasMockProductImg = gallery.some(u => /(?:^|\/)(?:assets\/img\/)?product0\d\.png/i.test(u)) ||
            colors.some(c => (c.images || []).some(u => /(?:^|\/)(?:assets\/img\/)?product0\d\.png/i.test(u)));
        const fallbackBlankImg = explicitHasMockProductImg ? (rawMainImg || 'assets/img/logo.png') : 'assets/img/logo.png';
        const mainImg = (rawMainImg && !isPlaceholderProductImage(rawMainImg))
            ? rawMainImg
            : (firstRealColorImg || firstRealGalleryImg || fallbackBlankImg);

        if (mainImg && !gallery.includes(mainImg)) gallery.unshift(mainImg);
        colors.forEach(c => {
            (c.images || []).forEach(u => {
                if (u && !gallery.includes(u)) gallery.push(u);
            });
        });

        let cats = [];
        if (Array.isArray(raw.categories)) {
            cats = raw.categories.map(c => (c && typeof c === 'object' ? String(c.id) : String(c))).filter(Boolean);
        } else if (raw.categories && typeof raw.categories === 'object') {
            cats = Object.values(raw.categories).map(String);
        }
        if (raw.categoryId && !cats.includes(String(raw.categoryId))) {
            cats.unshift(String(raw.categoryId));
        }

        const inStock = isReflow
            ? raw.in_stock !== false
            : raw.inStock !== false;

        const discountPct = calcDiscount(price, compareAt);
        const createdAt = Number(raw.createdAt) || 0;
        const salesCount = Math.max(0, Number(raw.salesCount) || 0);
        const isRecentlyAdded = createdAt > 0 && (Date.now() - createdAt) <= 14 * 86400000;
        const onSale = Boolean(raw.onSale) || discountPct > 0 || cats.includes('52135929');
        const isNew = Boolean(raw.isNew) || cats.includes('74607950') || isRecentlyAdded;
        const isFeatured = Boolean(raw.isFeatured) || cats.includes('52135929');

        return {
            id: String(raw.id || idFallback || Date.now()),
            dbKey: String(raw.dbKey || raw._dbKey || idFallback || raw.id || ''),
            _isCatalogStub: Boolean(raw._isCatalogStub),
            name: String(raw.name || 'منتج بدون اسم').trim(),
            excerpt: String(raw.excerpt || '').trim(),
            description: String(raw.description || raw.excerpt || '').trim(),
            price: price,
            compareAtPrice: compareAt > price ? compareAt : 0,
            discountPct: discountPct,
            image: mainImg,
            gallery: gallery.length ? gallery : [mainImg],
            colors: colors,
            sizes: sizes,
            categories: cats,
            inStock: inStock,
            showStockCount: raw.showStockCount === true,
            stockQty: raw.stockQty !== undefined && raw.stockQty !== '' ? Number(raw.stockQty) : null,
            salesCount: salesCount,
            isNew: isNew,
            isFeatured: isFeatured,
            onSale: onSale,
            badge: String(raw.badge || '').trim(),
            sku: String(raw.sku || '').trim(),
            isGiftCard: cats.includes('1601001006') || String(raw.id || idFallback || '').toLowerCase().startsWith('kael-gift-card-') || String(raw.sku || '').toUpperCase().startsWith('KAEL-GC-'),
            createdAt: createdAt
        };
    }

    function isGiftCardProduct(item) {
        if (!item || typeof item !== 'object') return false;
        if (item.isGiftCard === true || item._isGiftCard === true) return true;
        const idStr = String(item.id || '').trim().toLowerCase();
        const skuStr = String(item.sku || '').trim().toUpperCase();
        const cats = Array.isArray(item.categories) ? item.categories.map(String) : [];
        return cats.includes('1601001006') || idStr.startsWith('kael-gift-card-') || skuStr.startsWith('KAEL-GC-');
    }

    function normalizeGiftDeliveryConfig(rawCfg, fallbackMode) {
        const cfg = (rawCfg && typeof rawCfg === 'object') ? rawCfg : {};
        const mode = cfg.mode === 'gift' ? 'gift' : (fallbackMode === 'gift' ? 'gift' : 'self');
        return {
            mode,
            buyerEmail: String(cfg.buyerEmail || '').trim(),
            recipientName: String(cfg.recipientName || '').trim(),
            recipientEmail: String(cfg.recipientEmail || '').trim(),
            senderName: String(cfg.senderName || '').trim(),
            giftMessage: String(cfg.giftMessage || '').trim()
        };
    }

    function isValidEmailStr(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(String(email || '').trim());
    }

    // ========== BUILT-IN GIFT CARDS ==========
    const DIGITAL_GC_EXCERPT = 'بطاقة هدايا رقمية تُرسل عبر الإيميل بدون مصاريف شحن — أهدِها لمن تحب ليختار هديته بنفسه من متجر Kael.';
    const makeDigitalGcDesc = (amount) =>
        `بطاقة هدايا كايل الرقمية بقيمة ${amount} جنيه مصري — منتج رقمي 100% يُرسل كود الخصم الخاص به عبر البريد الإلكتروني (بدون كارت فعلي أو مصاريف شحن).\n` +
        `• أهدِها لمن تحب ليختار ما يفضله بنفسه من جميع منتجات متجر Kael.\n` +
        `• يمكنك إرسالها مباشرة إلى بريد المُهدى إليه مع رسالة إهداء خاصة، أو استلام الكود على بريدك لتتصرف فيه أو ترسله له بنفسك لاحقاً.\n` +
        `• تُستخدم البطاقة لمرة واحدة فقط في خانة كود الخصم عند الطلب (تُخصم من قيمة المنتجات فقط ولا تشمل مصاريف الشحن، وتُستهلك بالكامل عند الاستخدام).\n` +
        `• بعد تسجيل الطلب يتم تأكيد الدفع عبر واتساب لإرسال الكود مباشرة إلى البريد الإلكتروني المحدد.`;

    const BUILTIN_GIFT_CARDS = [
        {
            id: 'kael-gift-card-200',
            dbKey: 'kael-gift-card-200',
            _isCatalogStub: false,
            _isBuiltin: true,
            name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 200 جنيه',
            sku: 'KAEL-GC-200',
            excerpt: DIGITAL_GC_EXCERPT,
            description: makeDigitalGcDesc(200),
            price: 200,
            compareAtPrice: 0,
            discountPct: 0,
            image: 'assets/img/giftcard-200.jpg',
            gallery: ['assets/img/giftcard-200.jpg'],
            colors: [],
            sizes: [],
            categories: ['1601001006'],
            inStock: true,
            showStockCount: false,
            stockQty: null,
            salesCount: 0,
            isNew: false,
            isFeatured: false,
            onSale: false,
            badge: 'Gift Card',
            createdAt: 1700000000000
        },
        {
            id: 'kael-gift-card-500',
            dbKey: 'kael-gift-card-500',
            _isCatalogStub: false,
            _isBuiltin: true,
            name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 500 جنيه',
            sku: 'KAEL-GC-500',
            excerpt: DIGITAL_GC_EXCERPT,
            description: makeDigitalGcDesc(500),
            price: 500,
            compareAtPrice: 0,
            discountPct: 0,
            image: 'assets/img/giftcard-500.jpg',
            gallery: ['assets/img/giftcard-500.jpg'],
            colors: [],
            sizes: [],
            categories: ['1601001006'],
            inStock: true,
            showStockCount: false,
            stockQty: null,
            salesCount: 0,
            isNew: false,
            isFeatured: false,
            onSale: false,
            badge: 'Gift Card',
            createdAt: 1700000000001
        },
        {
            id: 'kael-gift-card-1000',
            dbKey: 'kael-gift-card-1000',
            _isCatalogStub: false,
            _isBuiltin: true,
            name: 'بطاقة هدايا كايل Kael Gift Card بقيمة 1000 جنيه',
            sku: 'KAEL-GC-1000',
            excerpt: DIGITAL_GC_EXCERPT,
            description: makeDigitalGcDesc(1000),
            price: 1000,
            compareAtPrice: 0,
            discountPct: 0,
            image: 'assets/img/giftcard-1000.jpg',
            gallery: ['assets/img/giftcard-1000.jpg'],
            colors: [],
            sizes: [],
            categories: ['1601001006'],
            inStock: true,
            showStockCount: false,
            stockQty: null,
            salesCount: 0,
            isNew: false,
            isFeatured: false,
            onSale: false,
            badge: 'Gift Card',
            createdAt: 1700000000002
        }
    ];

    function mergeBuiltinCatalogItems(list) {
        const base = Array.isArray(list) ? list.filter(Boolean) : [];
        const existingIds = new Set(base.map(p => String(p.id || '')));
        const existingSkus = new Set(base.map(p => String(p.sku || '').toUpperCase()).filter(Boolean));
        const merged = [...base];
        BUILTIN_GIFT_CARDS.forEach(gc => {
            if (existingIds.has(String(gc.id))) return;
            if (gc.sku && existingSkus.has(String(gc.sku).toUpperCase())) return;
            merged.push({ ...gc, gallery: [...gc.gallery], colors: [], sizes: [], categories: [...gc.categories] });
        });
        return merged;
    }

    // ========== CART STATE ==========
    function getCart() {
        try {
            const arr = JSON.parse(localStorage.getItem(CART_KEY)) || [];
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function saveCart(items) {
        localStorage.setItem(CART_KEY, JSON.stringify(items));
        syncCartUI();
    }

    function addToCart(product, qty, variantOpts) {
        if (!product || !product.inStock) return;
        let addQty = Math.max(1, parseInt(qty, 10) || 1);

        let chosenColor = variantOpts && variantOpts.color ? String(variantOpts.color).trim() : '';
        let chosenColorHex = variantOpts && variantOpts.colorHex ? String(variantOpts.colorHex).trim() : '';
        let chosenSize = variantOpts && variantOpts.size ? String(variantOpts.size).trim() : '';

        if (!chosenColor && Array.isArray(product.colors) && product.colors.length) {
            const defColor = product.colors.find(c => c.inStock !== false) || product.colors[0];
            chosenColor = defColor.name;
            chosenColorHex = defColor.hex || '#103C2B';
        }
        if (!chosenSize && Array.isArray(product.sizes) && product.sizes.length) {
            const defSize = product.sizes.find(s => s.inStock !== false) || product.sizes[0];
            chosenSize = defSize.name;
        }

        const colorObj = Array.isArray(product.colors) ? product.colors.find(c => c.name === chosenColor) : null;
        const sizeObj = Array.isArray(product.sizes) ? product.sizes.find(s => s.name === chosenSize) : null;
        const colorQty = colorObj ? (colorObj.inStock !== false ? parseStockQty(colorObj.stockQty) : 0) : null;
        const sizeQty = sizeObj ? (sizeObj.inStock !== false ? parseStockQty(sizeObj.stockQty) : 0) : null;
        const prodQty = (product.stockQty !== undefined && product.stockQty !== null && product.stockQty !== '')
            ? Math.max(0, Number(product.stockQty) || 0)
            : null;
        const limits = [colorQty, sizeQty].filter(v => v !== null);
        let maxAllowed = limits.length ? Math.min(...limits) : prodQty;
        if (prodQty !== null && prodQty <= 0) maxAllowed = 0;

        if (product.inStock === false ||
            (colorObj && colorObj.inStock === false) ||
            (sizeObj && sizeObj.inStock === false)) {
            showToast('هذا الخيار غير متوفر حالياً (نفد من المخزون)', 'warning');
            return;
        }

        const effectivePrice = (variantOpts && Number(variantOpts.price) > 0)
            ? Number(variantOpts.price)
            : ((sizeObj && sizeObj.price > 0) ? sizeObj.price : ((colorObj && colorObj.price > 0) ? colorObj.price : product.price));
        const effectiveImage = (variantOpts && variantOpts.image) || (colorObj && colorObj.image) || product.image;
        const isWheelDeal = Boolean(variantOpts && variantOpts.wheelDeal);
        const wheelOrigPrice = isWheelDeal ? (Number(variantOpts.wheelOrigPrice) || 0) : 0;
        const isGc = isGiftCardProduct(product);
        const giftConfig = isGc ? normalizeGiftDeliveryConfig(variantOpts && variantOpts.giftConfig) : null;
        const gcKeySuffix = isGc && giftConfig
            ? `::gc:${giftConfig.mode}:${(giftConfig.mode === 'gift' ? giftConfig.recipientEmail : giftConfig.buyerEmail).toLowerCase()}`
            : '';
        const variantKey = buildVariantKey(product.id, chosenColor, chosenSize) + (isWheelDeal ? '::wheel' : '') + gcKeySuffix;

        const cart = getCart();
        const idx = cart.findIndex(x => (x.variantKey || buildVariantKey(x.id, x.color, x.size)) === variantKey);
        const curInCart = idx >= 0 ? (cart[idx].qty || 1) : 0;
        if (isWheelDeal && curInCart >= 1) {
            showToast('جائزة عجلة الحظ متاحة لقطعة واحدة فقط في السلة 🎯', 'info');
            return;
        }
        if (idx >= 0) {
            cart[idx].qty = isWheelDeal ? 1 : (curInCart + addQty);
            cart[idx].price = effectivePrice;
            cart[idx].image = effectiveImage;
            cart[idx].name = product.name;
            cart[idx].color = chosenColor;
            cart[idx].colorHex = chosenColorHex || (colorObj && colorObj.hex) || '';
            cart[idx].size = chosenSize;
            cart[idx].variantKey = variantKey;
            if (isGc) {
                cart[idx].isGiftCard = true;
                if (giftConfig) cart[idx].giftConfig = giftConfig;
            }
            if (maxAllowed !== null) cart[idx].maxStock = maxAllowed;
            if (isWheelDeal) {
                cart[idx].wheelDeal = true;
                if (wheelOrigPrice > 0) cart[idx].wheelOrigPrice = wheelOrigPrice;
            }
        } else {
            cart.push({
                id: String(product.id),
                variantKey: variantKey,
                name: product.name,
                price: effectivePrice,
                image: effectiveImage,
                color: chosenColor,
                colorHex: chosenColorHex || (colorObj && colorObj.hex) || '',
                size: chosenSize,
                qty: isWheelDeal ? 1 : addQty,
                ...(isGc ? { isGiftCard: true, giftConfig } : {}),
                ...(maxAllowed !== null ? { maxStock: maxAllowed } : {}),
                ...(isWheelDeal ? { wheelDeal: true, wheelOrigPrice: wheelOrigPrice } : {})
            });
        }
        saveCart(cart);
        if (typeof window !== 'undefined' && window.KaelSEO && typeof window.KaelSEO.trackAddToCart === 'function') {
            window.KaelSEO.trackAddToCart({
                id: String(product.id),
                name: product.name,
                price: effectivePrice,
                categories: product.categories,
                color: chosenColor,
                size: chosenSize,
                isGiftCard: isGc
            }, isWheelDeal ? 1 : addQty);
        }
        const variantNote = [chosenColor, chosenSize].filter(Boolean).map(trVariant).join(' - ');
        const dispName = getProductDisplayCopy(product).name;
        showToast(tr('تمت إضافة "' + dispName + (variantNote ? ' (' + variantNote + ')' : '') + '" إلى عربة التسوق',
            'Added "' + dispName + (variantNote ? ' (' + variantNote + ')' : '') + '" to cart'));
    }

    function updateCartQty(keyOrId, delta) {
        let cart = getCart();
        const idx = cart.findIndex(x => (x.variantKey && String(x.variantKey) === String(keyOrId)) || String(x.id) === String(keyOrId));
        if (idx < 0) return;
        const item = cart[idx];
        if (item.wheelDeal && delta > 0 && (item.qty || 1) >= 1) {
            showToast(tr('عرض عجلة الحظ متاحة لقطعة واحدة فقط (يمكنك إضافة المزيد بالسعر العادي من صفحة المنتج)',
                'Lucky Wheel deal is limited to 1 piece (add more at regular price from the product page)'), 'info');
            return;
        }
        const nextQty = (item.qty || 1) + delta;
        item.qty = nextQty;
        if (item.qty <= 0) cart.splice(idx, 1);
        saveCart(cart);
        if (document.getElementById('kael-cart-app')) renderCartPage();
    }

    function removeFromCart(keyOrId) {
        const target = String(keyOrId);
        const existing = getCart();
        const removedItem = existing.find(x => (x.variantKey || String(x.id)) === target);
        const cart = existing.filter(x => (x.variantKey || String(x.id)) !== target);
        saveCart(cart);
        if (removedItem && typeof window !== 'undefined' && window.KaelSEO && typeof window.KaelSEO.trackRemoveFromCart === 'function') {
            window.KaelSEO.trackRemoveFromCart(removedItem);
        }
        if (document.getElementById('kael-cart-app')) renderCartPage();
    }

    function showToast(msg, iconType) {
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                toast: true,
                position: 'bottom-start',
                icon: iconType || 'success',
                title: msg,
                showConfirmButton: false,
                timer: 2200,
                timerProgressBar: true
            });
        }
    }

    // ========== HEADER MINI-CART WIDGET ==========
    function initHeaderCartWidgets() {
        const slots = document.querySelectorAll('[data-reflow-type="view-cart"], .kael-cart-slot');
        slots.forEach(slot => {
            if (slot.dataset.kaelCartInit) return;
            slot.dataset.kaelCartInit = 'true';
            const parent = slot.parentElement;
            if (parent) parent.classList.add('kael-cart-wrapper');

            slot.outerHTML = `
                <button type="button" class="kael-cart-toggler" aria-label="${tr('عربة التسوق', 'Shopping Cart')}">
                    <span class="kael-cart-icon"></span>
                    <span class="kael-cart-label">${tr('عربتي', 'Cart')}</span>
                    <span class="qty kael-cart-count">0</span>
                </button>
                <div class="kael-cart-dropdown" dir="${isEnLang() ? 'ltr' : 'rtl'}">
                    <div class="kael-cart-dd-header">
                        <span><i class="fas fa-shopping-bag ms-1" style="color:var(--kael-gold,#C5A059);"></i> ${tr('سلة المشتريات', 'Shopping Cart')}</span>
                        <span class="badge bg-dark kael-dd-count-text">0</span>
                    </div>
                    <div class="kael-cart-dd-items"></div>
                    <div class="kael-cart-dd-footer"></div>
                </div>`;
        });

        function positionCartDropdown(dd) {
            if (!dd || !dd.parentElement) return;
            const vw = document.documentElement.clientWidth || window.innerWidth || 360;
            const pad = 12;
            dd.style.right = 'auto';
            dd.style.left = '0px';
            const ddWidth = Math.min(dd.offsetWidth || 320, Math.max(220, vw - pad * 2));
            const wrapRect = dd.parentElement.getBoundingClientRect();
            const isEn = typeof isEnLang === 'function' ? isEnLang() : Boolean(typeof window !== 'undefined' && window.KaelI18n && window.KaelI18n.isEn());
            let targetLeft = vw < 768
                ? (vw - ddWidth) / 2
                : (isEn ? wrapRect.left : (wrapRect.right - ddWidth));
            const maxLeft = Math.max(pad, vw - ddWidth - pad);
            targetLeft = Math.max(pad, Math.min(maxLeft, targetLeft));
            dd.style.left = Math.round(targetLeft - wrapRect.left) + 'px';
        }

        document.querySelectorAll('.kael-cart-wrapper .kael-cart-toggler').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const dd = btn.parentElement.querySelector('.kael-cart-dropdown');
                if (!dd) return;
                const willOpen = !dd.classList.contains('open');
                document.querySelectorAll('.kael-cart-dropdown.open').forEach(x => x.classList.remove('open'));
                if (willOpen) {
                    dd.classList.add('open');
                    positionCartDropdown(dd);
                }
            });
        });

        window.addEventListener('resize', () => {
            document.querySelectorAll('.kael-cart-dropdown.open').forEach(positionCartDropdown);
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.kael-cart-wrapper')) {
                document.querySelectorAll('.kael-cart-dropdown.open').forEach(x => x.classList.remove('open'));
            }
        });

        syncCartUI();
    }

    function syncCartUI() {
        const cart = getCart();
        const totalQty = cart.reduce((sum, x) => sum + (x.qty || 1), 0);
        const subtotal = cart.reduce((sum, x) => sum + (Number(x.price) || 0) * (x.qty || 1), 0);

        document.querySelectorAll('.kael-cart-count').forEach(el => {
            el.textContent = String(totalQty);
        });
        document.querySelectorAll('.kael-cart-toggler .kael-cart-label').forEach(el => {
            el.textContent = tr('عربتي', 'Cart');
        });
        document.querySelectorAll('.kael-dd-count-text').forEach(el => {
            el.textContent = totalQty + tr(' قطعة', totalQty === 1 ? ' item' : ' items');
        });

        document.querySelectorAll('.kael-cart-dropdown').forEach(dd => {
            dd.setAttribute('dir', isEnLang() ? 'ltr' : 'rtl');
            const ddHdrTitle = dd.querySelector('.kael-cart-dd-header > span:first-child');
            if (ddHdrTitle) {
                ddHdrTitle.innerHTML = `<i class="fas fa-shopping-bag ms-1" style="color:var(--kael-gold,#C5A059);"></i> ${tr('سلة المشتريات', 'Shopping Cart')}`;
            }
            const listEl = dd.querySelector('.kael-cart-dd-items');
            const footEl = dd.querySelector('.kael-cart-dd-footer');
            if (!listEl || !footEl) return;

            if (!cart.length) {
                listEl.innerHTML = `<div class="text-center text-muted py-4"><i class="fas fa-gift fa-2x mb-2" style="color:var(--kael-gold,#C5A059);opacity:0.5;"></i><p class="mb-0 fw-bold">${tr('سلتك فارغة حالياً', 'Your cart is empty')}</p></div>`;
                footEl.innerHTML = `<a href="shop.html" class="btn btn-sm btn-gold-kael w-100">${tr('تصفح المنتجات الآن', 'Browse Products')}</a>`;
                return;
            }

            listEl.innerHTML = '';
            cart.forEach(item => {
                const lineKey = item.variantKey || item.id;
                const liveItemProd = state.products.find(p => String(p.id) === String(item.id));
                const dispItemName = liveItemProd ? getProductDisplayCopy(liveItemProd).name : (item.isGiftCard ? getProductDisplayCopy({ id: item.id, price: item.price, _isBuiltin: true }).name : item.name);
                const row = document.createElement('div');
                row.className = 'kael-cart-dd-item';
                row.innerHTML = `
                    <img src="${escapeHtml(safeImageUrl(item.image, 'assets/img/logo.png'))}" alt="${escapeHtml(dispItemName)}">
                    <div class="flex-grow-1" style="min-width:0;">
                        <a href="product.html?id=${encodeURIComponent(item.id)}" dir="auto" class="d-block fw-bold text-dark text-decoration-none text-truncate" style="font-size:13px;">${escapeHtml(dispItemName)}</a>
                        ${formatVariantTagsHtml(item)}
                        <small class="text-muted">${item.qty} × ${formatPrice(item.price)}</small>
                    </div>
                    <button type="button" class="btn btn-sm text-danger p-1 dd-rem-btn" title="${tr('حذف', 'Remove')}"><i class="fas fa-times"></i></button>`;
                row.querySelector('.dd-rem-btn').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    removeFromCart(lineKey);
                });
                listEl.appendChild(row);
            });

            footEl.innerHTML = `
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="fw-bold text-dark">${tr('المجموع:', 'Subtotal:')}</span>
                    <span class="fw-bold" style="color:var(--kael-gold,#C5A059); font-size:15px;">${formatPrice(subtotal)}</span>
                </div>
                <a href="cart.html" class="btn btn-sm w-100 fw-bold text-white" style="background:linear-gradient(135deg,#103C2B,#1b5e43); border-radius:20px; padding:8px;">${tr('عرض السلة وإتمام الطلب 🛍️', 'View Cart & Checkout 🛍️')}</a>`;
        });
    }

    // ========== PRODUCT CARD RENDERER ==========
    function buildProductCard(product) {
        const card = document.createElement('article');
        card.className = 'kael-product-card';

        let selColorIdx = product.colors.length ? Math.max(0, product.colors.findIndex(c => c.inStock !== false)) : -1;
        let selSizeIdx = product.sizes.length ? Math.max(0, product.sizes.findIndex(s => s.inStock !== false)) : -1;
        let currentState = resolveVariantState(product, selColorIdx, selSizeIdx);

        const baseUrl = 'product.html?id=' + encodeURIComponent(product.id);
        const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
        const storeTitle = (typeof LylixConfig !== 'undefined' && LylixConfig.storeName) || 'Kael';
        const makeWaHref = (v) => 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(
            'مرحباً ' + storeTitle + '، أود الاستفسار عن:\n📦 ' + product.name +
            formatVariantPlainText({ color: v.activeColor && v.activeColor.name, size: v.activeSize && v.activeSize.name }) +
            '\n💰 السعر: ' + formatPrice(v.price)
        );
        const isFav = window.KaelWishlist && window.KaelWishlist.has(product.id);
        const firstCatLabel = product.categories.map(getCategoryLabel).find(Boolean) || tr('متجر الهدايا', 'Luxury Gifts');
        const dispCopy = getProductDisplayCopy(product);

        const isCardAvailable = Boolean(product.inStock) &&
            (!product.colors.length || product.colors.some(c => c.inStock !== false)) &&
            (!product.sizes.length || product.sizes.some(s => s.inStock !== false));

        let badgesHtml = '';
        if (!isCardAvailable) {
            badgesHtml += `<span class="kael-badge kael-badge-soldout">${tr('نفد المخزون', 'Out of Stock')}</span>`;
        } else {
            if (currentState.discountPct > 0) badgesHtml += `<span class="kael-badge kael-badge-sale">${tr(`خصم ${currentState.discountPct}%`, `${currentState.discountPct}% OFF`)}</span>`;
            else if (product.onSale) badgesHtml += `<span class="kael-badge kael-badge-sale">${tr('عرض خاص 🔥', 'Hot Deal 🔥')}</span>`;
            if (product.badge) badgesHtml += `<span class="kael-badge kael-badge-featured">${escapeHtml(tr(product.badge, product.badge === 'الأكثر مبيعاً' ? 'Best Seller' : product.badge))}</span>`;
            else if (product.salesCount > 0) badgesHtml += `<span class="kael-badge kael-badge-featured">${tr('الأكثر طلباً 🔥', 'Popular 🔥')}</span>`;
            else if (product.isNew) badgesHtml += `<span class="kael-badge kael-badge-new">${tr('جديد ✨', 'New ✨')}</span>`;
        }

        const swatchesHtml = product.colors.length ? `
            <div class="kael-card-swatches" aria-label="${tr('الألوان المتاحة', 'Available Colors')}">
                ${product.colors.map((c, idx) => `
                    <button type="button" class="kael-swatch-dot ${idx === selColorIdx ? 'active' : ''} ${c.inStock === false ? 'sold-out' : ''}"
                        data-color-idx="${idx}"
                        title="${escapeHtml(trVariant(c.name))}${c.inStock === false ? tr(' — غير متوفر', ' — Unavailable') : (product.showStockCount === true ? tr(` (متبقي: ${c.stockQty})`, ` (${c.stockQty} left)`) : '')}"
                        style="background:${escapeHtml(c.hex || '#103C2B')};"></button>
                `).join('')}
            </div>` : '';

        const sizesHtml = product.sizes.length ? `
            <div class="kael-card-sizes" aria-label="${tr('المقاسات المتاحة', 'Available Sizes')}">
                ${product.sizes.map((s, idx) => `
                    <button type="button" class="kael-card-size-chip ${idx === selSizeIdx ? 'active' : ''} ${s.inStock === false ? 'sold-out' : ''}"
                        data-size-idx="${idx}"
                        ${s.inStock === false ? `disabled title="${tr('غير متوفر', 'Unavailable')}"` : (product.showStockCount === true ? `title="${tr(`متبقي: ${s.stockQty}`, `${s.stockQty} left`)}"` : `title="${tr('متوفر', 'In Stock')}"`)}>${escapeHtml(trVariant(s.name))}</button>
                `).join('')}
            </div>` : '';

        const variantsBlock = (swatchesHtml || sizesHtml) ? `<div class="kael-card-variants">${swatchesHtml}${sizesHtml}</div>` : '';
        const initialUrl = selColorIdx >= 0 ? (baseUrl + '&color=' + selColorIdx) : baseUrl;

        card.innerHTML = `
            <div class="kael-product-media">
                <div class="kael-product-badges">${badgesHtml}</div>
                <button type="button" class="kael-wishlist-btn" data-id="${escapeHtml(String(product.id))}" title="${tr('أضف للمفضلة', 'Add to Wishlist')}" style="z-index:20;">
                    <i class="${isFav ? 'fas fa-heart active-heart' : 'far fa-heart'}"></i>
                </button>
                <a href="${escapeHtml(makeWaHref(currentState))}" target="_blank" rel="noopener noreferrer" class="lylix-wa-circle-btn" title="${tr('استفسار عبر واتساب', 'Ask on WhatsApp')}" style="background:#25D366; z-index:20;">
                    <i class="fab fa-whatsapp"></i>
                </a>
                <a href="${initialUrl}" class="kael-card-link d-flex align-items-center justify-content-center w-100 h-100">
                    <img class="kael-card-img" src="${escapeHtml(safeImageUrl(currentState.image, 'assets/img/logo.png'))}" alt="${escapeHtml(dispCopy.name)}" loading="lazy">
                </a>
            </div>
            <div class="kael-product-body">
                <div class="kael-product-cat">${escapeHtml(firstCatLabel)}</div>
                <a href="${initialUrl}" dir="auto" class="kael-product-title kael-card-link">${escapeHtml(dispCopy.name)}</a>
                ${dispCopy.excerpt ? `<p dir="auto" class="kael-product-excerpt">${escapeHtml(dispCopy.excerpt)}</p>` : ''}
                ${variantsBlock}
                <div class="kael-product-pricing">
                    <span class="kael-price-now">${formatPrice(currentState.price)}</span>
                    ${product.compareAtPrice > currentState.price ? `<span class="kael-price-old">${formatPrice(product.compareAtPrice)}</span>` : ''}
                </div>
                <button type="button" class="kael-add-cart-btn" ${!currentState.inStock ? 'disabled' : ''}>
                    <i class="fas fa-cart-plus ms-1"></i> ${currentState.inStock ? tr('أضف للسلة', 'Add to Cart') : tr('غير متوفر حالياً', 'Unavailable')}
                </button>
            </div>`;

        const cardImgEl = card.querySelector('.kael-card-img');
        if (cardImgEl) {
            cardImgEl.addEventListener('error', () => { cardImgEl.src = 'assets/img/logo.png'; }, { once: true });
        }

        const syncCardSelection = () => {
            currentState = resolveVariantState(product, selColorIdx, selSizeIdx);
            const imgEl = card.querySelector('.kael-card-img');
            if (imgEl && currentState.image) imgEl.src = currentState.image;
            const pricingWrap = card.querySelector('.kael-product-pricing');
            const priceEl = card.querySelector('.kael-price-now');
            if (priceEl) priceEl.textContent = formatPrice(currentState.price);
            if (pricingWrap) {
                let oldEl = pricingWrap.querySelector('.kael-price-old');
                if (product.compareAtPrice > currentState.price) {
                    if (!oldEl) {
                        oldEl = document.createElement('span');
                        oldEl.className = 'kael-price-old';
                        pricingWrap.appendChild(oldEl);
                    }
                    oldEl.textContent = formatPrice(product.compareAtPrice);
                } else if (oldEl) {
                    oldEl.remove();
                }
            }
            const badgesWrap = card.querySelector('.kael-product-badges');
            if (badgesWrap) {
                let saleBadge = badgesWrap.querySelector('.kael-badge-sale');
                if (!isCardAvailable) {
                    if (saleBadge) saleBadge.remove();
                } else if (currentState.discountPct > 0) {
                    if (!saleBadge) {
                        saleBadge = document.createElement('span');
                        saleBadge.className = 'kael-badge kael-badge-sale';
                        badgesWrap.prepend(saleBadge);
                    }
                    saleBadge.textContent = tr(`خصم ${currentState.discountPct}%`, `${currentState.discountPct}% OFF`);
                } else if (product.onSale) {
                    if (!saleBadge) {
                        saleBadge = document.createElement('span');
                        saleBadge.className = 'kael-badge kael-badge-sale';
                        badgesWrap.prepend(saleBadge);
                    }
                    saleBadge.textContent = tr('عرض خاص 🔥', 'Hot Deal 🔥');
                } else if (saleBadge) {
                    saleBadge.remove();
                }
            }
            const waEl = card.querySelector('.lylix-wa-circle-btn');
            if (waEl) waEl.href = makeWaHref(currentState);
            const nextUrl = selColorIdx >= 0 ? (baseUrl + '&color=' + selColorIdx) : baseUrl;
            card.querySelectorAll('.kael-card-link').forEach(lnk => { lnk.href = nextUrl; });
            const btn = card.querySelector('.kael-add-cart-btn');
            if (btn) {
                btn.disabled = !currentState.inStock;
                btn.innerHTML = `<i class="fas fa-cart-plus ms-1"></i> ${currentState.inStock ? tr('أضف للسلة', 'Add to Cart') : tr('غير متوفر حالياً', 'Unavailable')}`;
            }
        };

        card.querySelectorAll('.kael-swatch-dot').forEach(dot => {
            const pickColor = (ev) => {
                if (ev) { ev.preventDefault(); ev.stopPropagation(); }
                selColorIdx = Number(dot.dataset.colorIdx);
                card.querySelectorAll('.kael-swatch-dot').forEach(d => d.classList.toggle('active', Number(d.dataset.colorIdx) === selColorIdx));
                syncCardSelection();
            };
            dot.addEventListener('click', pickColor);
            dot.addEventListener('mouseenter', () => {
                const c = product.colors[Number(dot.dataset.colorIdx)];
                const cHero = c && ((Array.isArray(c.images) && c.images[0]) || c.image);
                const imgEl = card.querySelector('.kael-card-img');
                if (cHero && imgEl) imgEl.src = cHero;
            });
            dot.addEventListener('mouseleave', () => {
                const imgEl = card.querySelector('.kael-card-img');
                if (imgEl) imgEl.src = currentState.image;
            });
        });

        card.querySelectorAll('.kael-card-size-chip').forEach(chip => {
            chip.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (chip.disabled) return;
                selSizeIdx = Number(chip.dataset.sizeIdx);
                card.querySelectorAll('.kael-card-size-chip').forEach(s => s.classList.toggle('active', Number(s.dataset.sizeIdx) === selSizeIdx));
                syncCardSelection();
            });
        });

        card.querySelector('.kael-wishlist-btn').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (window.KaelWishlist) {
                window.KaelWishlist.toggle({
                    id: product.id,
                    name: product.name,
                    price: formatPrice(currentState.price),
                    image: currentState.image
                });
            }
        });

        const addBtn = card.querySelector('.kael-add-cart-btn');
        if (addBtn) {
            addBtn.addEventListener('click', () => {
                if (!currentState.inStock) return;
                addToCart(product, 1, {
                    color: currentState.activeColor ? currentState.activeColor.name : '',
                    colorHex: currentState.activeColor ? currentState.activeColor.hex : '',
                    size: currentState.activeSize ? currentState.activeSize.name : '',
                    image: currentState.image,
                    price: currentState.price
                });
            });
        }

        return card;
    }

    function renderGrid(container, products, emptyMsg) {
        if (!container) return;
        container.innerHTML = '';
        if (!products.length) {
            container.innerHTML = `<div class="text-center py-5 w-100" style="grid-column: 1 / -1;"><i class="fas fa-box-open fa-3x mb-3" style="color:var(--kael-gold,#C5A059);opacity:0.6;"></i><h5 class="fw-bold text-muted">${escapeHtml(emptyMsg || tr('لا توجد منتجات مطابقة حالياً', 'No matching products found'))}</h5><a href="shop.html" class="btn btn-sm btn-gold-kael mt-2">${tr('عرض جميع المنتجات', 'View All Products')}</a></div>`;
            return;
        }
        products.forEach(p => container.appendChild(buildProductCard(p)));
    }

    // ========== DYNAMIC SECTION LISTS & SHARED FILTERING ==========
    const HOME_PREVIEW_LIMIT = 4;

    function compareDisplayPriority(a, b) {
        const availDiff = (isProductAvailable(b) ? 1 : 0) - (isProductAvailable(a) ? 1 : 0);
        if (availDiff !== 0) return availDiff;
        const photoA = a && !isPlaceholderProductImage(a.image);
        const photoB = b && !isPlaceholderProductImage(b.image);
        return (photoB ? 1 : 0) - (photoA ? 1 : 0);
    }

    function getNewArrivalsList(products) {
        const recent = products.filter(p => p.isNew || p.categories.includes('74607950') || (p.createdAt > 0 && (Date.now() - p.createdAt) <= 30 * 86400000));
        const base = recent.length ? recent : products;
        return [...base].sort((a, b) => compareDisplayPriority(a, b) || (b.createdAt - a.createdAt) || (Number(b.isNew) - Number(a.isNew)));
    }

    function getBestSellersList(products) {
        const withSales = products.filter(p => p.salesCount > 0);
        const featured = products.filter(p => p.isFeatured);
        const base = withSales.length ? products.filter(p => p.salesCount > 0 || p.isFeatured) : (featured.length ? featured : products);
        return [...base].sort((a, b) => compareDisplayPriority(a, b) || (b.salesCount - a.salesCount) || (Number(b.isFeatured) - Number(a.isFeatured)) || (b.createdAt - a.createdAt));
    }

    function getSaleDealsList(products) {
        const deals = products.filter(p => p.compareAtPrice > p.price || p.onSale || p.categories.includes('52135929'));
        return [...deals].sort((a, b) => compareDisplayPriority(a, b) || (b.discountPct - a.discountPct) || (b.createdAt - a.createdAt));
    }

    function renderPreviewBlock(gridEl, moreBtnEl, list, limit, emptyMsg) {
        if (!gridEl) return;
        renderGrid(gridEl, list.slice(0, limit), emptyMsg);
        if (moreBtnEl) {
            const hasMore = list.length > limit;
            moreBtnEl.classList.toggle('d-none', !hasMore);
            if (hasMore) {
                moreBtnEl.innerHTML = `${tr('عرض المزيد', 'View More')} <i class="fas fa-arrow-left ms-1"></i>`;
            }
        }
    }

    function normalizeHomeSectionOrder(rawOrder) {
        const list = Array.isArray(rawOrder)
            ? rawOrder
            : (rawOrder && typeof rawOrder === 'object' ? Object.values(rawOrder) : []);
        const clean = [];
        list.forEach(k => {
            const key = String(k || '').trim();
            if (DEFAULT_HOME_SECTION_ORDER.includes(key) && !clean.includes(key)) clean.push(key);
        });
        DEFAULT_HOME_SECTION_ORDER.forEach(k => {
            if (!clean.includes(k)) clean.push(k);
        });
        return clean;
    }

    function applyHomeSectionOrder() {
        const host = document.getElementById('kael-home-sections-host');
        if (!host) return;
        const order = normalizeHomeSectionOrder(state.storeSettings.homeSectionOrder);
        const hiddenMap = state.storeSettings.homeSectionHidden && typeof state.storeSettings.homeSectionHidden === 'object'
            ? state.storeSettings.homeSectionHidden
            : {};
        let changed = false;
        const currentOrder = Array.from(host.children)
            .map(el => el.getAttribute('data-home-section'))
            .filter(Boolean);
        const orderMismatch = currentOrder.length !== order.length || order.some((k, idx) => currentOrder[idx] !== k);
        order.forEach(key => {
            const el = host.querySelector(`[data-home-section="${key}"]`);
            if (!el) return;
            const shouldHide = Boolean(hiddenMap[key]);
            if (el.classList.contains('d-none') !== shouldHide) {
                el.classList.toggle('d-none', shouldHide);
                changed = true;
            }
            if (orderMismatch) {
                host.appendChild(el);
                changed = true;
            }
        });
        if (changed && window.AOS && typeof window.AOS.refresh === 'function') {
            window.AOS.refresh();
        }
    }

    // ========== PAGE RENDERERS ==========
    function renderHomeSections() {
        applyHomeSectionOrder();
        const newEl = document.getElementById('kael-new-arrivals');
        const bestEl = document.getElementById('kael-best-sellers');
        const giftEl = document.getElementById('kael-home-giftcards');
        const saleEl = document.getElementById('kael-sale-products');
        const allEl = document.getElementById('kael-all-products');
        if (!newEl && !bestEl && !giftEl && !saleEl && !allEl) return;

        const all = state.products;
        renderPreviewBlock(newEl, document.getElementById('kael-new-more-btn'), getNewArrivalsList(all), HOME_PREVIEW_LIMIT, tr('سيتم إضافة أحدث المنتجات قريباً', 'New arrivals coming soon'));
        renderPreviewBlock(bestEl, document.getElementById('kael-best-more-btn'), getBestSellersList(all), HOME_PREVIEW_LIMIT, tr('سيتم عرض المنتجات الأكثر مبيعاً قريباً', 'Best sellers coming soon'));
        if (giftEl) {
            const giftList = all.filter(p => isGiftCardProduct(p)).sort((a, b) => getDisplayPrice(a) - getDisplayPrice(b));
            renderGrid(giftEl, giftList, tr('سيتم إضافة بطاقات الهدايا قريباً', 'Gift cards coming soon'));
        }
        renderPreviewBlock(saleEl, document.getElementById('kael-sale-more-btn'), getSaleDealsList(all), HOME_PREVIEW_LIMIT, tr('لا توجد عروض حالياً', 'No deals available right now'));
        renderPreviewBlock(allEl, document.getElementById('kael-all-more-btn'), [...all].sort((a, b) => compareDisplayPriority(a, b) || (b.createdAt - a.createdAt)), HOME_PREVIEW_LIMIT, tr('لا توجد منتجات مضافة حالياً', 'No products added yet'));
    }

    function getDisplayState(product) {
        const colors = Array.isArray(product.colors) ? product.colors : [];
        const sizes = Array.isArray(product.sizes) ? product.sizes : [];
        const ci = colors.length ? Math.max(0, colors.findIndex(c => c.inStock !== false)) : -1;
        const si = sizes.length ? Math.max(0, sizes.findIndex(s => s.inStock !== false)) : -1;
        return resolveVariantState(product, ci, si);
    }

    function getDisplayPrice(product) {
        return Number(getDisplayState(product).price) || 0;
    }

    function getDisplayDiscountPct(product) {
        return Number(getDisplayState(product).discountPct) || Number(product.discountPct) || 0;
    }

    function isProductAvailable(product) {
        if (!product || !product.inStock) return false;
        const colors = Array.isArray(product.colors) ? product.colors : [];
        const sizes = Array.isArray(product.sizes) ? product.sizes : [];
        if (colors.length && !colors.some(c => c.inStock !== false)) return false;
        if (sizes.length && !sizes.some(s => s.inStock !== false)) return false;
        return true;
    }

    function applyFilterBar(grid, baseList, config) {
        const urlParams = new URLSearchParams(window.location.search);
        const searchInput = document.getElementById('kael-shop-search');
        const catSelect = document.getElementById('lylix-category-select');
        const sortSelect = document.getElementById('kael-sort-select');
        const saleOnlyChk = document.getElementById('kael-only-sale');
        const inStockChk = document.getElementById('kael-only-instock');
        const countBadge = document.getElementById('kael-shop-count');

        const initialCat = resolveCategoryId(urlParams.get('category'));
        const initialSearch = (urlParams.get('search') || '').trim();
        const initialSale = urlParams.get('sale') === '1';

        if (!grid.dataset.eventsBound) {
            grid.dataset.eventsBound = 'true';
            if (catSelect && initialCat) {
                const hasOpt = Array.from(catSelect.options || []).some(o => String(o.value) === String(initialCat));
                if (!hasOpt && typeof document.createElement === 'function') {
                    const opt = document.createElement('option');
                    opt.value = initialCat;
                    opt.textContent = getCategoryLabel(initialCat) || initialCat;
                    if (catSelect.appendChild) catSelect.appendChild(opt);
                }
                catSelect.value = initialCat;
            }
            if (searchInput && initialSearch) searchInput.value = initialSearch;
            if (saleOnlyChk && initialSale) saleOnlyChk.checked = true;
            if (sortSelect && config.defaultSort && !sortSelect.dataset.userChanged) sortSelect.value = config.defaultSort;

            const rerun = config.onFilterChange;
            if (searchInput) searchInput.addEventListener('input', rerun);
            if (sortSelect) {
                sortSelect.addEventListener('change', () => {
                    sortSelect.dataset.userChanged = 'true';
                    rerun();
                });
            }
            if (saleOnlyChk) saleOnlyChk.addEventListener('change', rerun);
            if (inStockChk) inStockChk.addEventListener('change', rerun);
            if (catSelect) {
                catSelect.addEventListener('change', () => {
                    const val = catSelect.value;
                    const params = new URLSearchParams(window.location.search);
                    if (val) params.set('category', val); else params.delete('category');
                    const qs = params.toString();
                    const baseFile = window.location.pathname.includes('offers') ? 'offers.html' : 'shop.html';
                    if (window.history && window.history.replaceState) {
                        window.history.replaceState({}, '', qs ? (baseFile + '?' + qs) : baseFile);
                    }
                    rerun();
                });
            }
        }

        const activeCat = catSelect ? catSelect.value : initialCat;
        const query = (searchInput ? searchInput.value : initialSearch).trim().toLowerCase();
        const onlySale = saleOnlyChk ? saleOnlyChk.checked : initialSale;
        const onlyInStock = inStockChk ? inStockChk.checked : false;
        const sortBy = sortSelect ? sortSelect.value : (config.defaultSort || 'newest');

        let list = baseList.filter(p => {
            if (activeCat) {
                const parentMap = {
                    '979852273': ['601704586', '766123984', '780330277', '607399455', '1052647750', '865502379'],
                    '888236600': ['1333493095', '1237856653', '1243649810'],
                    '1079230708': ['1601001001', '1601001002', '1601001003', '1601001004', '1601001005', '1501892014', '1152034393', '1524486963', '1601001006']
                };
                const children = parentMap[activeCat] || [];
                const match = p.categories.includes(activeCat) || p.categories.some(c => children.includes(c));
                if (!match) return false;
            }
            if (onlySale && !(p.onSale || p.compareAtPrice > getDisplayPrice(p) || p.categories.includes('52135929'))) return false;
            if (onlyInStock && !isProductAvailable(p)) return false;
            if (query) {
                const enEntry = (typeof window !== 'undefined' && window.KaelCatalogEn && p.id)
                    ? window.KaelCatalogEn[String(p.id)]
                    : null;
                const hay = (
                    p.name + ' ' + p.excerpt + ' ' + p.description + ' ' + p.sku + ' ' +
                    (p.nameEn || (enEntry && enEntry.nameEn) || '') + ' ' +
                    (p.excerptEn || (enEntry && enEntry.excerptEn) || '') + ' ' +
                    (p.descriptionEn || (enEntry && enEntry.descriptionEn) || '')
                ).toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });

        if (sortBy === 'price-asc') {
            list.sort((a, b) => (getDisplayPrice(a) - getDisplayPrice(b)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        } else if (sortBy === 'price-desc') {
            list.sort((a, b) => (getDisplayPrice(b) - getDisplayPrice(a)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        } else if (sortBy === 'discount') {
            list.sort((a, b) => (getDisplayDiscountPct(b) - getDisplayDiscountPct(a)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        } else if (sortBy === 'bestsellers') {
            list.sort((a, b) => ((b.salesCount || 0) - (a.salesCount || 0)) || (Number(b.isFeatured) - Number(a.isFeatured)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        } else {
            list.sort((a, b) => compareDisplayPriority(a, b) || ((b.createdAt || 0) - (a.createdAt || 0)));
        }

        if (countBadge) countBadge.textContent = `${list.length} ${tr('منتج', list.length === 1 ? 'item' : 'items')}`;
        renderGrid(grid, list, config.emptyMsg || tr('لم نجد منتجات مطابقة للبحث أو الفلتر المحدد', 'No matching products found for this filter'));

        return { activeCat, query, onlySale, list };
    }

    function renderShopCatalog() {
        const grid = document.getElementById('kael-shop-grid');
        if (!grid) return;

        const urlParams = new URLSearchParams(window.location.search);
        const sectionParam = (urlParams.get('section') || '').trim().toLowerCase();
        const sectionKey = ['new', 'bestsellers', 'sale'].includes(sectionParam) ? sectionParam : 'all';

        const tabs = document.querySelectorAll('#kael-section-tabs .kael-section-pill');

        let baseList = state.products;
        let defaultSort = 'newest';
        let sectionTitle = tr('جميع المنتجات', 'All Products');
        if (sectionKey === 'new') {
            baseList = getNewArrivalsList(state.products);
            defaultSort = 'newest';
            sectionTitle = tr('وصل حديثاً ✨', 'New Arrivals ✨');
        } else if (sectionKey === 'bestsellers') {
            baseList = getBestSellersList(state.products);
            defaultSort = 'bestsellers';
            sectionTitle = tr('الأكثر مبيعاً 🔥', 'Best Sellers 🔥');
        } else if (sectionKey === 'sale') {
            baseList = getSaleDealsList(state.products);
            defaultSort = 'discount';
            sectionTitle = tr('العروض والخصومات 🏷️', 'Deals & Discounts 🏷️');
        }

        const res = applyFilterBar(grid, baseList, {
            defaultSort,
            onFilterChange: renderShopCatalog,
            emptyMsg: tr('لم نجد منتجات مطابقة للبحث أو القسم المحدد', 'No matching products found')
        });

        const activeTabKey = (res.activeCat === '1601001006' && sectionKey === 'all') ? 'giftcards' : sectionKey;
        tabs.forEach(t => t.classList.toggle('active', t.dataset.sec === activeTabKey));

        const shopTitle = document.getElementById('lylix-shop-title');
        const breadcrumb = document.getElementById('lylix-breadcrumb-current');
        if (shopTitle && breadcrumb) {
            if (res.query) {
                const rawQ = document.getElementById('kael-shop-search') ? document.getElementById('kael-shop-search').value : res.query;
                shopTitle.textContent = tr('نتائج البحث عن: ', 'Search results for: ') + rawQ;
                breadcrumb.textContent = tr('نتائج البحث', 'Search Results');
            } else if (res.onlySale && !res.activeCat && sectionKey === 'all') {
                shopTitle.textContent = tr('منتجات الخصومات والعروض', 'Deals & Discounted Items');
                breadcrumb.textContent = tr('الخصومات', 'Deals');
            } else if (res.activeCat) {
                const lbl = getCategoryLabel(res.activeCat) || tr('القسم المحدد', 'Selected Category');
                shopTitle.textContent = lbl;
                breadcrumb.textContent = lbl;
            } else {
                shopTitle.textContent = sectionTitle;
                breadcrumb.textContent = sectionTitle;
            }
        }

        const recGrid = document.getElementById('kael-rec-grid');
        if (recGrid) {
            const others = state.products.filter(p => !res.list.includes(p)).slice(0, 4);
            renderGrid(recGrid, others.length ? others : state.products.slice(0, 4));
        }

        if (typeof window !== 'undefined' && window.KaelSEO) {
            const activeHeading = (shopTitle && shopTitle.textContent) ? shopTitle.textContent.trim() : sectionTitle;
            const catParamRaw = (urlParams.get('category') || '').trim();
            window.KaelSEO.updateShopSeo({
                heading: activeHeading,
                categoryParam: res.activeCat ? (catParamRaw || res.activeCat) : '',
                sectionParam: sectionKey !== 'all' ? sectionKey : '',
                searchTerm: res.query,
                products: res.list
            });
            window.KaelSEO.trackViewItemList('shop_' + (res.activeCat || sectionKey || 'all'), activeHeading, res.list);
            if (res.query) window.KaelSEO.trackSearch(res.query);
        }
    }

    function renderOffersCatalog() {
        const grid = document.getElementById('kael-offers-grid');
        if (!grid) return;

        const baseDeals = getSaleDealsList(state.products);
        const res = applyFilterBar(grid, baseDeals, {
            defaultSort: 'discount',
            onFilterChange: renderOffersCatalog,
            emptyMsg: tr('لا توجد منتجات مخفضة مطابقة حالياً، تصفح جميع الهدايا!', 'No discounted items match right now — browse all gifts!')
        });

        const recGrid = document.getElementById('kael-rec-grid');
        if (recGrid) {
            const others = state.products.filter(p => !res.list.includes(p)).slice(0, 4);
            renderGrid(recGrid, others.length ? others : state.products.slice(0, 4));
        }

        if (typeof window !== 'undefined' && window.KaelSEO) {
            window.KaelSEO.trackViewItemList('offers', tr('العروض الخاصة', 'Special Offers'), res.list);
        }
    }

    function renderProductPage() {
        const wrap = document.getElementById('kael-product-detail');
        if (!wrap) return;

        const urlParams = new URLSearchParams(window.location.search);
        const id = urlParams.get('id');
        const product = id
            ? state.products.find(p => String(p.id) === String(id))
            : state.products[0];

        if (!product) {
            if (!state.loaded) return;
            wrap.innerHTML = `<div class="text-center py-5"><h3>${tr('المنتج غير موجود أو تم حذفه', 'Product not found or removed')}</h3><a href="shop.html" class="btn btn-gold-kael mt-3">${tr('العودة للمتجر', 'Back to Shop')}</a></div>`;
            return;
        }

        if (product._isCatalogStub && !state.fetchedDetailIds.has(String(product.id))) {
            loadSingleProductDetail(product.id, product.dbKey);
        }

        const pdCopy = getProductDisplayCopy(product);
        const trDirAttr = isEnLang() ? ' dir="ltr"' : '';
        document.title = pdCopy.name + ' | Kael';
        const crumb = document.getElementById('product-breadcrumb-name');
        if (crumb) {
            crumb.textContent = pdCopy.name;
            crumb.setAttribute('dir', 'auto');
        }

        const colorParam = urlParams.get('color');
        const hasExplicitColorParam = colorParam !== null && colorParam !== '' && !isNaN(Number(colorParam)) && Boolean(product.colors[Number(colorParam)]);
        const prevUi = (state.detailUi && state.detailUi.id === String(product.id)) ? state.detailUi : null;
        let selColorIdx = -1;
        if (product.colors.length) {
            if (prevUi && prevUi.selColorIdx >= 0 && product.colors[prevUi.selColorIdx]) {
                selColorIdx = prevUi.selColorIdx;
            } else if (hasExplicitColorParam) {
                selColorIdx = Number(colorParam);
            } else {
                selColorIdx = Math.max(0, product.colors.findIndex(c => c.inStock !== false));
            }
        }
        let galleryFilterByColor = prevUi ? Boolean(prevUi.galleryFilterByColor) : hasExplicitColorParam;
        let selSizeIdx = product.sizes.length
            ? ((prevUi && prevUi.selSizeIdx >= 0 && product.sizes[prevUi.selSizeIdx]) ? prevUi.selSizeIdx : Math.max(0, product.sizes.findIndex(s => s.inStock !== false)))
            : -1;
        state.detailUi = { id: String(product.id), selColorIdx, selSizeIdx, galleryFilterByColor };
        let currentState = resolveVariantState(product, selColorIdx, selSizeIdx);

        const getColorGalleryImages = (c) => {
            if (!c) return [];
            const arr = (Array.isArray(c.images) && c.images.length) ? c.images : (c.image ? [c.image] : []);
            return arr.filter(Boolean);
        };

        const buildThumbsInnerHtml = (activeMainSrc) => {
            const activeColor = selColorIdx >= 0 ? product.colors[selColorIdx] : null;
            const colorImgs = getColorGalleryImages(activeColor);
            const showFiltered = galleryFilterByColor && colorImgs.length > 0;
            const listToShow = showFiltered ? colorImgs : product.gallery;
            const filterHeader = (showFiltered && product.gallery.length > listToShow.length)
                ? `<div class="w-100 d-flex justify-content-between align-items-center mb-1 px-1">
                        <small class="fw-bold" style="color:#103C2B;">${tr(`صور لون ${activeColor.name} (${listToShow.length})`, `${trVariant(activeColor.name)} Photos (${listToShow.length})`)}</small>
                        <button type="button" id="pd-show-all-imgs" class="btn btn-sm btn-outline-secondary py-0 px-2" style="font-size:11.5px;border-radius:999px;">${tr(`عرض كل الصور (${product.gallery.length})`, `Show All (${product.gallery.length})`)}</button>
                   </div>`
                : '';
            return filterHeader + listToShow.map((g, i) => {
                const matchedColorIdx = showFiltered ? selColorIdx : product.colors.findIndex(c => getColorGalleryImages(c).includes(g));
                const matchedColorName = matchedColorIdx >= 0 ? trVariant(product.colors[matchedColorIdx].name) : '';
                return `
                <div class="text-center">
                    <img src="${escapeHtml(g)}" data-thumb-src="${escapeHtml(g)}" data-thumb-idx="${i}" data-color-match="${matchedColorIdx}" class="kael-pd-thumb border rounded-3 p-1 bg-white ${g === activeMainSrc ? 'border-warning' : ''}" style="width:72px;height:72px;object-fit:contain;cursor:pointer;" alt="${escapeHtml(matchedColorName || (tr('صورة ', 'Photo ') + (i + 1)))}">
                    ${matchedColorName ? `<div style="font-size:11px;font-weight:700;color:#103C2B;margin-top:3px;">${escapeHtml(matchedColorName)}</div>` : ''}
                </div>`;
            }).join('');
        };

        const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
        const makeWaHref = (v) => 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(
            'مرحباً، أريد طلب المنتج: ' + product.name +
            formatVariantPlainText({ color: v.activeColor && v.activeColor.name, size: v.activeSize && v.activeSize.name }) +
            ' (' + formatPrice(v.price) + ')'
        );
        const savings = product.compareAtPrice > currentState.price ? (product.compareAtPrice - currentState.price) : 0;
        const catLabel = product.categories.map(getCategoryLabel).find(Boolean) || tr('هدايا Kael', 'Kael Gifts');
        const isFav = window.KaelWishlist && window.KaelWishlist.has(product.id);

        if (typeof window !== 'undefined' && window.KaelSEO) {
            window.KaelSEO.updateProductSeo(product, pdCopy, currentState, catLabel);
            window.KaelSEO.trackViewItem(product, currentState);
        }

        const showStockCount = product.showStockCount === true;
        const colorsSelectorHtml = product.colors.length ? `
            <div class="kael-variant-block">
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <span class="fw-bold small text-dark">${tr('اللون المختار:', 'Selected Color:')} <strong id="pd-selected-color-name" style="color:#103C2B;">${escapeHtml(currentState.activeColor ? trVariant(currentState.activeColor.name) : '')}</strong> <small id="pd-selected-color-qty" class="${currentState.activeColor && currentState.activeColor.inStock !== false ? 'text-success' : 'text-danger'} fw-bold">${currentState.activeColor ? (currentState.activeColor.inStock !== false ? (showStockCount ? tr(`(متبقي: ${currentState.activeColor.stockQty})`, `(${currentState.activeColor.stockQty} left)`) : tr('(متوفر)', '(In Stock)')) : tr('(غير متوفر)', '(Out of Stock)')) : ''}</small></span>
                    <small class="text-muted">${tr(`${product.colors.filter(c => c.inStock !== false).length} من ${product.colors.length} ألوان متوفرة`, `${product.colors.filter(c => c.inStock !== false).length} of ${product.colors.length} colors available`)}</small>
                </div>
                <div class="kael-pd-swatches">
                    ${product.colors.map((c, idx) => `
                        <button type="button"
                            class="kael-pd-swatch-btn ${idx === selColorIdx ? 'active' : ''} ${c.inStock === false ? 'sold-out' : ''}"
                            data-color-idx="${idx}"
                            title="${escapeHtml(trVariant(c.name))}${c.inStock === false ? tr(' — غير متوفر', ' — Out of Stock') : (showStockCount ? tr(` (متبقي: ${c.stockQty})`, ` (${c.stockQty} left)`) : '')}"
                            style="background:${escapeHtml(c.hex || '#103C2B')};"></button>
                    `).join('')}
                </div>
            </div>` : '';

        const sizesSelectorHtml = product.sizes.length ? `
            <div class="kael-variant-block">
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <span class="fw-bold small text-dark">${tr('المقاس المختار:', 'Selected Size:')} <strong id="pd-selected-size-name" style="color:#103C2B;">${escapeHtml(currentState.activeSize ? trVariant(currentState.activeSize.name) : '')}</strong> <small id="pd-selected-size-qty" class="${currentState.activeSize && currentState.activeSize.inStock !== false ? 'text-success' : 'text-danger'} fw-bold">${currentState.activeSize ? (currentState.activeSize.inStock !== false ? (showStockCount ? tr(`(متبقي: ${currentState.activeSize.stockQty})`, `(${currentState.activeSize.stockQty} left)`) : tr('(متوفر)', '(In Stock)')) : tr('(غير متوفر)', '(Out of Stock)')) : ''}</small></span>
                    <small class="text-muted">${tr(`${product.sizes.filter(s => s.inStock !== false).length} من ${product.sizes.length} مقاسات متوفرة`, `${product.sizes.filter(s => s.inStock !== false).length} of ${product.sizes.length} sizes available`)}</small>
                </div>
                <div class="kael-pd-sizes">
                    ${product.sizes.map((s, idx) => `
                        <button type="button"
                            class="kael-pd-size-btn ${idx === selSizeIdx ? 'active' : ''} ${s.inStock === false ? 'sold-out' : ''}"
                            data-size-idx="${idx}"
                            ${s.inStock === false ? `disabled title="${tr('غير متوفر', 'Out of Stock')}"` : (showStockCount ? `title="${tr(`متبقي: ${s.stockQty}`, `${s.stockQty} left`)}"` : `title="${tr('متوفر', 'In Stock')}"`)}>
                            ${escapeHtml(trVariant(s.name))}${s.price > 0 ? ` <small class="opacity-75">(${formatPrice(s.price)})</small>` : ''}
                        </button>
                    `).join('')}
                </div>
            </div>` : '';

        const isGcProd = isGiftCardProduct(product);
        const giftCardDetailBoxHtml = isGcProd ? `
            <div id="pd-giftcard-box" class="mb-4 p-3 rounded-4 border" style="background:#FAF8F4; border-color:rgba(197,160,89,0.5) !important;">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                    <span class="fw-bold" style="color:#103C2B;"><i class="fas fa-envelope-open-text text-warning ms-1"></i> ${tr('طريقة استلام وإرسال بطاقة الهدايا:', 'Gift Card Delivery Method:')}</span>
                    <span class="badge bg-success-subtle text-success border border-success-subtle">${tr('تسليم بالإيميل — شحن مجاني 0 ج.م', 'Email Delivery — Free Shipping 0 EGP')}</span>
                </div>
                <div class="row g-2 mb-3">
                    <div class="col-6">
                        <label class="d-flex align-items-center gap-2 p-2 rounded-3 border bg-white h-100" style="cursor:pointer;">
                            <input type="radio" name="pd-gc-mode" value="self" checked>
                            <span class="small fw-bold" style="color:#103C2B;">${tr('استلام الكود على بريدي', 'Send code to my email')}</span>
                        </label>
                    </div>
                    <div class="col-6">
                        <label class="d-flex align-items-center gap-2 p-2 rounded-3 border bg-white h-100" style="cursor:pointer;">
                            <input type="radio" name="pd-gc-mode" value="gift">
                            <span class="small fw-bold" style="color:#103C2B;">${tr('إهداء مباشر لشخص آخر 🎁', 'Send directly as a gift 🎁')}</span>
                        </label>
                    </div>
                </div>
                <div id="pd-gc-self-fields">
                    <label class="form-label small fw-bold mb-1">${tr('البريد الإلكتروني لاستلام كود الكارت', 'Email to receive card code')}</label>
                    <input type="email" id="pd-gc-buyer-email" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'}" dir="ltr" placeholder="example@mail.com">
                    <small class="text-muted d-block mt-1" style="font-size:11.5px;">${tr('يصل الكود إلى بريدك لتستخدمه أو ترسله لمن تحب بنفسك لاحقاً.', 'The code arrives in your inbox to use yourself or share with someone special later.')}</small>
                </div>
                <div id="pd-gc-gift-fields" class="d-none">
                    <div class="row g-2 mb-2">
                        <div class="col-sm-6">
                            <label class="form-label small fw-bold mb-1">${tr('اسم المُهدى إليه *', 'Recipient Name *')}</label>
                            <input type="text" id="pd-gc-rec-name" class="form-control form-control-sm" placeholder="${tr('مثال: أحمد محمد', 'e.g. Ahmed Mohamed')}">
                        </div>
                        <div class="col-sm-6">
                            <label class="form-label small fw-bold mb-1">${tr('بريد المُهدى إليه *', 'Recipient Email *')}</label>
                            <input type="email" id="pd-gc-rec-email" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'}" dir="ltr" placeholder="friend@mail.com">
                        </div>
                    </div>
                    <div class="row g-2 mb-2">
                        <div class="col-sm-6">
                            <label class="form-label small fw-bold mb-1">${tr('اسم المرسل (اختياري)', 'Sender Name (Optional)')}</label>
                            <input type="text" id="pd-gc-sender-name" class="form-control form-control-sm" placeholder="${tr('اسمك الظاهر في الهدية', 'Your name shown on the gift')}">
                        </div>
                        <div class="col-sm-6">
                            <label class="form-label small fw-bold mb-1">${tr('بريدك للتأكيد (اختياري)', 'Your Email for Confirmation (Optional)')}</label>
                            <input type="email" id="pd-gc-gift-buyer-email" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'}" dir="ltr" placeholder="your@mail.com">
                        </div>
                    </div>
                    <div>
                        <label class="form-label small fw-bold mb-1">${tr('رسالة إهداء خاصة (اختياري)', 'Personal Gift Message (Optional)')}</label>
                        <textarea id="pd-gc-message" class="form-control form-control-sm" rows="2" placeholder="${tr('كل سنة وأنت بخير...', 'Wishing you the very best...')}"></textarea>
                    </div>
                </div>
                <small class="text-muted d-block mt-2" style="font-size:12px;"><i class="fab fa-whatsapp text-success ms-1"></i> ${tr('بعد إتمام الطلب يتم تأكيد الدفع عبر واتساب لإرسال الكود مباشرة على البريد المحدد.', 'After checkout, confirm payment on WhatsApp to send the digital gift card immediately to the chosen email.')}</small>
            </div>` : '';

        wrap.innerHTML = `
            <div class="row g-4 align-items-start"${trDirAttr}>
                <div class="col-lg-6">
                    <div class="bg-white border rounded-4 p-4 text-center shadow-sm position-relative" style="border-color:#eae5d9 !important;">
                        <span id="kael-pd-discount-badge" class="kael-badge kael-badge-sale position-absolute ${currentState.discountPct > 0 ? '' : 'd-none'}" style="top:16px;left:16px;font-size:13px;padding:6px 14px;">${tr(`خصم ${currentState.discountPct}%`, `${currentState.discountPct}% OFF`)}</span>
                        <img id="kael-pd-main-img" src="${escapeHtml(currentState.image)}" alt="${escapeHtml(pdCopy.name)}" class="img-fluid" style="max-height:420px; object-fit:contain;">
                    </div>
                    ${product.gallery.length > 1 ? `
                    <div class="d-flex gap-2 mt-3 flex-wrap justify-content-center" id="kael-pd-thumbs-wrap">
                        ${buildThumbsInnerHtml(currentState.image)}
                    </div>` : ''}
                </div>
                <div class="col-lg-6">
                    <div class="mb-2"><span class="badge" style="background:var(--kael-cream,#F9F6F0);color:var(--kael-green-dark,#103C2B);border:1px solid var(--kael-gold,#C5A059);">${escapeHtml(catLabel)}</span></div>
                    <h1 class="fw-bold mb-3" style="color:#103C2B; font-size:1.9rem;" dir="auto">${escapeHtml(pdCopy.name)}</h1>

                    <div class="d-flex align-items-center gap-3 flex-wrap mb-3">
                        <span id="kael-pd-price" style="font-size:1.85rem;font-weight:900;color:#C5A059;">${formatPrice(currentState.price)}</span>
                        ${product.compareAtPrice > currentState.price ? `<span id="kael-pd-old-price" style="font-size:1.15rem;color:#999;text-decoration:line-through;">${formatPrice(product.compareAtPrice)}</span>` : '<span id="kael-pd-old-price" class="d-none"></span>'}
                        <span id="kael-pd-savings" class="badge bg-danger ${savings > 0 ? '' : 'd-none'}">${tr('وفر ', 'Save ') + formatPrice(savings)}</span>
                    </div>

                    <div class="mb-3">
                        <span id="kael-pd-stock-status">
                            ${currentState.inStock
                                ? `<span class="text-success fw-bold"><i class="fas fa-check-circle ms-1"></i> ${tr('متوفر في المخزون', 'In Stock')}${(showStockCount && currentState.maxQty !== null) ? tr(` (متبقي ${currentState.maxQty} قطعة)`, ` (${currentState.maxQty} left)`) : ''}</span>`
                                : `<span class="text-danger fw-bold"><i class="fas fa-times-circle ms-1"></i> ${tr('غير متوفر حالياً لهذا الخيار', 'Currently out of stock for this option')}</span>`}
                        </span>
                        ${product.sku ? `<span class="text-muted ${isEnLang() ? 'ms-3' : 'me-3'}" style="font-size:13px;">${tr('كود المنتج:', 'SKU:')} ${escapeHtml(product.sku)}</span>` : ''}
                    </div>

                    ${colorsSelectorHtml}
                    ${sizesSelectorHtml}

                    <p class="text-muted mb-4" style="line-height:1.9; font-size:15.5px; white-space:pre-line;" dir="auto">${escapeHtml(pdCopy.description || pdCopy.excerpt || tr('هدية فاخرة مختارة بعناية من متجر Kael.', 'Carefully curated luxury gift from Kael Store.'))}</p>

                    ${giftCardDetailBoxHtml}

                    <div class="d-flex align-items-center gap-3 flex-wrap mb-4">
                        <div class="kael-qty-box">
                            <button type="button" id="pd-qty-minus">-</button>
                            <span id="pd-qty-val">1</span>
                            <button type="button" id="pd-qty-plus">+</button>
                        </div>
                        <button type="button" id="pd-add-cart" class="btn px-4 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#103C2B,#1b5e43);border-radius:30px;" ${!currentState.inStock ? 'disabled' : ''}>
                            <i class="fas fa-cart-plus ms-1"></i> ${currentState.inStock ? tr('أضف للسلة', 'Add to Cart') : tr('غير متوفر حالياً', 'Out of Stock')}
                        </button>
                        <button type="button" id="pd-buy-now" class="btn px-4 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;" ${!currentState.inStock ? 'disabled' : ''}>
                            <i class="fas fa-bolt ms-1"></i> ${tr('اشترِ الآن', 'Buy Now')}
                        </button>
                        <button type="button" id="pd-wishlist" class="btn btn-outline-secondary rounded-circle" style="width:42px;height:42px;" title="${tr('أضف للمفضلة', 'Add to Wishlist')}">
                            <i class="${isFav ? 'fas fa-heart text-warning' : 'far fa-heart'}"></i>
                        </button>
                    </div>

                    <a id="pd-wa-link" href="${makeWaHref(currentState)}" target="_blank" rel="noopener noreferrer" class="btn btn-success w-100 py-2 fw-bold mb-4" style="border-radius:30px;">
                        <i class="fab fa-whatsapp ms-1"></i> ${tr('اطلب مباشرة عبر واتساب', 'Order via WhatsApp')}
                    </a>

                    <div class="row g-2 text-center">
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas fa-shield-alt text-warning d-block mb-1"></i>${tr('دفع آمن 100%', '100% Secure Payment')}</div></div>
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas ${isGcProd ? 'fa-envelope-open-text' : 'fa-shipping-fast'} text-warning d-block mb-1"></i>${isGcProd ? tr('تسليم بالإيميل — شحن مجاني', 'Email Delivery — Free Shipping') : tr('شحن سريع لكل مصر', 'Fast Egypt-wide Shipping')}</div></div>
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas fa-gift text-warning d-block mb-1"></i>${isGcProd ? tr('صالح لجميع المنتجات', 'Valid on All Products') : tr('تغليف هدايا فاخر', 'Luxury Gift Wrapping')}</div></div>
                    </div>
                </div>
            </div>`;

        function syncProductDetailUI(opts) {
            state.detailUi = { id: String(product.id), selColorIdx, selSizeIdx, galleryFilterByColor };
            currentState = resolveVariantState(product, selColorIdx, selSizeIdx);
            const mainImgEl = document.getElementById('kael-pd-main-img');
            const desiredMainSrc = (opts && opts.customMainImg) ? opts.customMainImg : currentState.image;
            if (mainImgEl && desiredMainSrc) mainImgEl.src = desiredMainSrc;

            const thumbsWrap = document.getElementById('kael-pd-thumbs-wrap');
            if (thumbsWrap) {
                thumbsWrap.innerHTML = buildThumbsInnerHtml(desiredMainSrc);
            } else {
                wrap.querySelectorAll('.kael-pd-thumb').forEach(t => {
                    t.classList.toggle('border-warning', t.src === desiredMainSrc || t.getAttribute('data-thumb-src') === desiredMainSrc || t.getAttribute('src') === desiredMainSrc);
                });
            }

            const colorLabel = document.getElementById('pd-selected-color-name');
            if (colorLabel && currentState.activeColor) colorLabel.textContent = trVariant(currentState.activeColor.name);
            const colorQtyEl = document.getElementById('pd-selected-color-qty');
            if (colorQtyEl && currentState.activeColor) {
                colorQtyEl.textContent = currentState.activeColor.inStock !== false
                    ? (showStockCount ? tr(`(متبقي: ${currentState.activeColor.stockQty})`, `(${currentState.activeColor.stockQty} left)`) : tr('(متوفر)', '(In Stock)'))
                    : tr('(غير متوفر)', '(Out of Stock)');
                colorQtyEl.className = `${currentState.activeColor.inStock !== false ? 'text-success' : 'text-danger'} fw-bold`;
            }

            const sizeLabel = document.getElementById('pd-selected-size-name');
            if (sizeLabel && currentState.activeSize) sizeLabel.textContent = trVariant(currentState.activeSize.name);
            const sizeQtyEl = document.getElementById('pd-selected-size-qty');
            if (sizeQtyEl && currentState.activeSize) {
                sizeQtyEl.textContent = currentState.activeSize.inStock !== false
                    ? (showStockCount ? tr(`(متبقي: ${currentState.activeSize.stockQty})`, `(${currentState.activeSize.stockQty} left)`) : tr('(متوفر)', '(In Stock)'))
                    : tr('(غير متوفر)', '(Out of Stock)');
                sizeQtyEl.className = `${currentState.activeSize.inStock !== false ? 'text-success' : 'text-danger'} fw-bold`;
            }

            wrap.querySelectorAll('.kael-pd-swatch-btn').forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.colorIdx) === selColorIdx);
            });
            wrap.querySelectorAll('.kael-pd-size-btn').forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.sizeIdx) === selSizeIdx);
            });

            const priceEl = document.getElementById('kael-pd-price');
            if (priceEl) priceEl.textContent = formatPrice(currentState.price);

            const oldPriceEl = document.getElementById('kael-pd-old-price');
            const saveEl = document.getElementById('kael-pd-savings');
            const badgeEl = document.getElementById('kael-pd-discount-badge');
            const nextSav = product.compareAtPrice > currentState.price ? (product.compareAtPrice - currentState.price) : 0;
            if (oldPriceEl) {
                oldPriceEl.textContent = nextSav > 0 ? formatPrice(product.compareAtPrice) : '';
                oldPriceEl.classList.toggle('d-none', nextSav <= 0);
            }
            if (saveEl) {
                saveEl.textContent = tr('وفر ', 'Save ') + formatPrice(nextSav);
                saveEl.classList.toggle('d-none', nextSav <= 0);
            }
            if (badgeEl) {
                badgeEl.textContent = tr(`خصم ${currentState.discountPct}%`, `${currentState.discountPct}% OFF`);
                badgeEl.classList.toggle('d-none', currentState.discountPct <= 0);
            }

            const stockEl = document.getElementById('kael-pd-stock-status');
            if (stockEl) {
                stockEl.innerHTML = currentState.inStock
                    ? `<span class="text-success fw-bold"><i class="fas fa-check-circle ms-1"></i> ${tr('متوفر في المخزون', 'In Stock')}${(showStockCount && currentState.maxQty !== null) ? tr(` (متبقي ${currentState.maxQty} قطعة)`, ` (${currentState.maxQty} left)`) : ''}</span>`
                    : `<span class="text-danger fw-bold"><i class="fas fa-times-circle ms-1"></i> ${tr('غير متوفر حالياً لهذا الخيار', 'Currently out of stock for this option')}</span>`;
            }

            const addEl = document.getElementById('pd-add-cart');
            const buyEl = document.getElementById('pd-buy-now');
            if (addEl) {
                addEl.disabled = !currentState.inStock;
                addEl.innerHTML = `<i class="fas fa-cart-plus ms-1"></i> ${currentState.inStock ? tr('أضف للسلة', 'Add to Cart') : tr('غير متوفر حالياً', 'Out of Stock')}`;
            }
            if (buyEl) buyEl.disabled = !currentState.inStock;

            const waLink = document.getElementById('pd-wa-link');
            if (waLink) waLink.href = makeWaHref(currentState);
        }

        wrap.querySelectorAll('.kael-pd-swatch-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                selColorIdx = Number(btn.dataset.colorIdx);
                galleryFilterByColor = true;
                syncProductDetailUI();
            });
        });

        wrap.querySelectorAll('.kael-pd-size-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                selSizeIdx = Number(btn.dataset.sizeIdx);
                syncProductDetailUI({ customMainImg: (document.getElementById('kael-pd-main-img') && document.getElementById('kael-pd-main-img').getAttribute('src')) || currentState.image });
            });
        });

        const thumbsWrapEl = document.getElementById('kael-pd-thumbs-wrap');
        if (thumbsWrapEl) {
            thumbsWrapEl.addEventListener('click', (e) => {
                const showAllBtn = e.target.closest('#pd-show-all-imgs');
                if (showAllBtn) {
                    galleryFilterByColor = false;
                    const curMain = (document.getElementById('kael-pd-main-img') && document.getElementById('kael-pd-main-img').getAttribute('src')) || currentState.image;
                    thumbsWrapEl.innerHTML = buildThumbsInnerHtml(curMain);
                    return;
                }
                const thumb = e.target.closest('.kael-pd-thumb');
                if (!thumb) return;
                const thumbSrc = thumb.getAttribute('data-thumb-src') || thumb.getAttribute('src') || thumb.src;
                const matchIdx = Number(thumb.dataset.colorMatch);
                if (!isNaN(matchIdx) && matchIdx >= 0 && product.colors[matchIdx]) {
                    if (selColorIdx !== matchIdx) {
                        selColorIdx = matchIdx;
                    }
                    syncProductDetailUI({ customMainImg: thumbSrc });
                } else {
                    const mEl = document.getElementById('kael-pd-main-img');
                    if (mEl) mEl.src = thumbSrc;
                    thumbsWrapEl.querySelectorAll('.kael-pd-thumb').forEach(t => t.classList.remove('border-warning'));
                    thumb.classList.add('border-warning');
                }
            });
        }

        let gcMode = 'self';
        const readGiftConfigFromProduct = (strictCheck) => {
            if (!isGcProd) return null;
            const selRad = wrap.querySelector('input[name="pd-gc-mode"]:checked');
            const mode = selRad ? selRad.value : 'self';
            if (mode === 'gift') {
                const recName = ((document.getElementById('pd-gc-rec-name') || {}).value || '').trim();
                const recEmail = ((document.getElementById('pd-gc-rec-email') || {}).value || '').trim();
                const buyerEmail = ((document.getElementById('pd-gc-gift-buyer-email') || {}).value || '').trim();
                const senderName = ((document.getElementById('pd-gc-sender-name') || {}).value || '').trim();
                const giftMessage = ((document.getElementById('pd-gc-message') || {}).value || '').trim();
                if (strictCheck && recEmail && !isValidEmailStr(recEmail)) {
                    showToast(tr('يرجى إدخال بريد إلكتروني صحيح للمُهدى إليه', 'Please enter a valid recipient email address'), 'warning');
                    return false;
                }
                if (strictCheck && buyerEmail && !isValidEmailStr(buyerEmail)) {
                    showToast(tr('يرجى إدخال بريدك الإلكتروني بشكل صحيح', 'Please enter a valid email address'), 'warning');
                    return false;
                }
                return { mode: 'gift', buyerEmail, recipientName: recName, recipientEmail: recEmail, senderName, giftMessage };
            }
            const buyerEmail = ((document.getElementById('pd-gc-buyer-email') || {}).value || '').trim();
            if (strictCheck && buyerEmail && !isValidEmailStr(buyerEmail)) {
                showToast(tr('يرجى إدخال بريد إلكتروني صحيح لاستلام الكود', 'Please enter a valid email to receive the code'), 'warning');
                return false;
            }
            return { mode: 'self', buyerEmail, recipientName: '', recipientEmail: '', senderName: '', giftMessage: '' };
        };

        if (isGcProd) {
            wrap.querySelectorAll('input[name="pd-gc-mode"]').forEach(r => {
                r.addEventListener('change', () => {
                    gcMode = r.value === 'gift' ? 'gift' : 'self';
                    const selfEl = document.getElementById('pd-gc-self-fields');
                    const giftEl = document.getElementById('pd-gc-gift-fields');
                    if (selfEl) selfEl.classList.toggle('d-none', gcMode !== 'self');
                    if (giftEl) giftEl.classList.toggle('d-none', gcMode !== 'gift');
                });
            });
        }

        let qty = 1;
        const qtySpan = document.getElementById('pd-qty-val');
        document.getElementById('pd-qty-minus').addEventListener('click', () => {
            if (qty > 1) { qty--; qtySpan.textContent = String(qty); }
        });
        document.getElementById('pd-qty-plus').addEventListener('click', () => {
            qty++; qtySpan.textContent = String(qty);
        });

        const addBtn = document.getElementById('pd-add-cart');
        if (addBtn) {
            addBtn.addEventListener('click', () => {
                if (!currentState.inStock) return;
                const gcCfg = readGiftConfigFromProduct(true);
                if (gcCfg === false) return;
                addToCart(product, qty, {
                    color: currentState.activeColor ? currentState.activeColor.name : '',
                    colorHex: currentState.activeColor ? currentState.activeColor.hex : '',
                    size: currentState.activeSize ? currentState.activeSize.name : '',
                    image: currentState.image,
                    price: currentState.price,
                    ...(gcCfg ? { giftConfig: gcCfg } : {})
                });
            });
        }

        const buyBtn = document.getElementById('pd-buy-now');
        if (buyBtn) {
            buyBtn.addEventListener('click', () => {
                if (!currentState.inStock) return;
                const gcCfg = readGiftConfigFromProduct(true);
                if (gcCfg === false) return;
                addToCart(product, qty, {
                    color: currentState.activeColor ? currentState.activeColor.name : '',
                    colorHex: currentState.activeColor ? currentState.activeColor.hex : '',
                    size: currentState.activeSize ? currentState.activeSize.name : '',
                    image: currentState.image,
                    price: currentState.price,
                    ...(gcCfg ? { giftConfig: gcCfg } : {})
                });
                window.location.href = 'cart.html';
            });
        }

        const wishBtn = document.getElementById('pd-wishlist');
        if (wishBtn) {
            wishBtn.addEventListener('click', () => {
                if (window.KaelWishlist) {
                    const added = window.KaelWishlist.toggle({
                        id: product.id,
                        name: product.name,
                        price: formatPrice(currentState.price),
                        image: currentState.image
                    });
                    wishBtn.querySelector('i').className = added ? 'fas fa-heart text-warning' : 'far fa-heart';
                }
            });
        }

        const relGrid = document.getElementById('kael-related-grid');
        if (relGrid) {
            const related = state.products.filter(p => String(p.id) !== String(product.id)).slice(0, 4);
            renderGrid(relGrid, related);
        }
    }

    // ========== CART & CHECKOUT PAGE ==========
    function getPackagingSelection() {
        try { return JSON.parse(localStorage.getItem(PKG_KEY)) || null; } catch (e) { return null; }
    }

    function getAppliedPromo() {
        try { return JSON.parse(localStorage.getItem(PROMO_KEY)) || null; } catch (e) { return null; }
    }

    function validatePromoCode(codeInput, storedHint) {
        const code = String(codeInput || '').trim().toUpperCase();
        if (!code) return null;

        const gcMap = state.giftCards && typeof state.giftCards === 'object' ? state.giftCards : {};
        const redMap = state.giftCardRedemptions && typeof state.giftCardRedemptions === 'object' ? state.giftCardRedemptions : {};
        const gc = gcMap[code] || Object.values(gcMap).find(g => g && String(g.code || '').trim().toUpperCase() === code);
        if (gc) {
            if (gc.active === false || gc.used === true || Boolean(redMap[code])) return null;
            return { kind: 'giftcard', code: String(gc.code || code).trim().toUpperCase(), type: 'giftcard', value: Math.max(0, Number(gc.value) || 0) };
        }
        if (storedHint && storedHint.kind === 'giftcard' && !state.giftCardsLoaded) {
            if (redMap[code]) return null;
            return { kind: 'giftcard', code, type: 'giftcard', value: Math.max(0, Number(storedHint.value) || 0) };
        }

        const explicitMatch = state.promoCodes.find(c => String(c.code || '').trim().toUpperCase() === code);
        if (!explicitMatch || explicitMatch.active === false) return null;
        const rawVal = Number(explicitMatch.value) || 0;
        const type = explicitMatch.type === 'fixed' ? 'fixed' : 'percent';
        const value = type === 'percent' ? Math.max(0, Math.min(100, rawVal)) : Math.max(0, rawVal);
        return { kind: 'promo', code: explicitMatch.code, type, value };
    }

    async function resolveCodeLive(codeInput) {
        const code = String(codeInput || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (!code) return { ok: false, reason: 'invalid' };
        try {
            const [gcRes, redRes] = await Promise.all([
                fetch(`${RTDB_BASE}/gift_cards/${encodeURIComponent(code)}.json`).catch(() => null),
                fetch(`${RTDB_BASE}/gift_card_redemptions/${encodeURIComponent(code)}.json`).catch(() => null)
            ]);
            const liveGc = (gcRes && gcRes.ok) ? await gcRes.json() : null;
            const liveRed = (redRes && redRes.ok) ? await redRes.json() : null;
            if (liveGc && typeof liveGc === 'object') {
                state.giftCards[code] = Object.assign({ code }, liveGc);
                state.giftCardsLoaded = true;
                if (liveRed) state.giftCardRedemptions[code] = liveRed;
                if (liveGc.used === true || Boolean(liveRed) || Boolean(state.giftCardRedemptions[code])) {
                    return { ok: false, reason: 'used' };
                }
                if (liveGc.active === false) {
                    return { ok: false, reason: 'inactive' };
                }
                return { ok: true, applied: { kind: 'giftcard', code, type: 'giftcard', value: Math.max(0, Number(liveGc.value) || 0) } };
            }
        } catch (e) {}
        const syncMatch = validatePromoCode(code);
        if (syncMatch) return { ok: true, applied: syncMatch };
        const gcCached = state.giftCards && state.giftCards[code];
        if (gcCached && (gcCached.used === true || state.giftCardRedemptions[code])) {
            return { ok: false, reason: 'used' };
        }
        return { ok: false, reason: 'invalid' };
    }

    function reconcilePackagingPrice(pkg) {
        if (!pkg || typeof pkg !== 'object') return 0;
        const boxPrices = {
            'بوكس كلاسيك': 50,
            'بوكس قطيفة': 150,
            'بوكس قطيفة فاخر': 150,
            'بوكس خشبي محفور': 300,
            'Classic Box': 50,
            'Velvet Box': 150,
            'Engraved Wooden Box': 300
        };
        const boxName = String(pkg.boxName || '').trim();
        if (Object.prototype.hasOwnProperty.call(boxPrices, boxName)) {
            let total = boxPrices[boxName];
            const addonsStr = String(pkg.addons || '').trim();
            if (addonsStr && addonsStr !== 'بدون' && addonsStr !== 'None') {
                let hasBubbles = false;
                let hasCard = false;
                let hasName = false;
                const arNameIdx = addonsStr.indexOf('حفر اسم:');
                const enNameIdx = addonsStr.indexOf('Engraved Name:');
                const nameIdx = arNameIdx >= 0 ? arNameIdx : enNameIdx;
                const prefixStr = nameIdx >= 0 ? addonsStr.slice(0, nameIdx) : addonsStr;
                if (nameIdx >= 0) hasName = true;
                prefixStr.split(/\s*\+\s*/).forEach(part => {
                    const p = part.trim();
                    if (p === 'بابلز حماية' || p === 'Protective Bubbles') hasBubbles = true;
                    else if (p === 'كارت إهداء' || p === 'Gift Card') hasCard = true;
                });
                if (hasBubbles) total += 20;
                if (hasCard) total += 30;
                if (hasName) total += 75;
            }
            return total;
        }
        return 0;
    }

    function reconcileCartLines(rawCart) {
        if (!Array.isArray(rawCart)) return [];
        const hasLiveCatalog = (state.source === 'firebase' || state.source === 'firebase-catalog' || state.source === 'firebase-rest') && state.products.length > 0;
        return rawCart.map(item => {
            if (!item || typeof item !== 'object') return null;
            const cleanItem = Object.assign({}, item);
            cleanItem.image = safeImageUrl(cleanItem.image, 'assets/img/logo.png');
            cleanItem.colorHex = cleanItem.colorHex ? safeCssColor(cleanItem.colorHex, '#103C2B') : '';
            cleanItem.qty = Math.max(1, parseInt(cleanItem.qty, 10) || 1);
            cleanItem.outOfStock = false;

            const liveProd = state.products.find(p => String(p.id) === String(cleanItem.id));
            cleanItem.isGiftCard = isGiftCardProduct(liveProd || cleanItem);
            if (cleanItem.isGiftCard) {
                cleanItem.giftConfig = normalizeGiftDeliveryConfig(cleanItem.giftConfig);
            }

            if (cleanItem.wheelDeal) {
                cleanItem.qty = 1;
                const wColorObj = cleanItem.color && liveProd && Array.isArray(liveProd.colors) ? liveProd.colors.find(c => c.name === cleanItem.color) : null;
                const wSizeObj = cleanItem.size && liveProd && Array.isArray(liveProd.sizes) ? liveProd.sizes.find(s => s.name === cleanItem.size) : null;
                if (liveProd && (liveProd.inStock === false || (wColorObj && wColorObj.inStock === false) || (wSizeObj && wSizeObj.inStock === false))) {
                    cleanItem.outOfStock = true;
                    cleanItem.maxStock = 0;
                }
                if (state.wheelPrizesLoaded) {
                    const prize = state.wheelPrizes.find(w => w && (
                        (w.linkedProductId && String(w.linkedProductId) === String(cleanItem.id)) ||
                        String(w.name || '').trim() === String(cleanItem.name || '').trim()
                    ));
                    if (prize && Number(prize.wheelPrice) > 0) {
                        cleanItem.price = Number(prize.wheelPrice);
                        cleanItem.wheelOrigPrice = Number(prize.originalPrice) || (liveProd ? liveProd.price : Number(cleanItem.wheelOrigPrice) || 0);
                    } else if (liveProd) {
                        cleanItem.wheelDeal = false;
                        delete cleanItem.wheelOrigPrice;
                        cleanItem.price = resolveVariantPrice(liveProd, cleanItem);
                    }
                }
                if (cleanItem.wheelDeal) {
                    cleanItem.price = Math.max(0, Number(cleanItem.price) || 0);
                    return cleanItem;
                }
            }

            if (hasLiveCatalog && liveProd) {
                cleanItem.price = resolveVariantPrice(liveProd, cleanItem);
                const cObj = cleanItem.color && Array.isArray(liveProd.colors) ? liveProd.colors.find(c => c.name === cleanItem.color) : null;
                const sObj = cleanItem.size && Array.isArray(liveProd.sizes) ? liveProd.sizes.find(s => s.name === cleanItem.size) : null;
                if (liveProd.inStock === false || (cObj && cObj.inStock === false) || (sObj && sObj.inStock === false)) {
                    cleanItem.outOfStock = true;
                    cleanItem.maxStock = 0;
                }
            } else {
                cleanItem.price = Math.max(0, Number(cleanItem.price) || 0);
            }
            return cleanItem;
        }).filter(Boolean);
    }

    function resolveVariantPrice(prod, lineItem) {
        const cObj = lineItem.color && Array.isArray(prod.colors) ? prod.colors.find(c => c.name === lineItem.color) : null;
        const sObj = lineItem.size && Array.isArray(prod.sizes) ? prod.sizes.find(s => s.name === lineItem.size) : null;
        if (sObj && Number(sObj.price) > 0) return Number(sObj.price);
        if (cObj && Number(cObj.price) > 0) return Number(cObj.price);
        return Math.max(0, Number(prod.price) || 0);
    }

    function resolveVariantMaxStock(prod, lineItem) {
        const cObj = lineItem.color && Array.isArray(prod.colors) ? prod.colors.find(c => c.name === lineItem.color) : null;
        const sObj = lineItem.size && Array.isArray(prod.sizes) ? prod.sizes.find(s => s.name === lineItem.size) : null;
        const cQ = cObj ? (cObj.inStock !== false ? parseStockQty(cObj.stockQty) : 0) : null;
        const sQ = sObj ? (sObj.inStock !== false ? parseStockQty(sObj.stockQty) : 0) : null;
        const lims = [cQ, sQ].filter(v => v !== null);
        if (lims.length) return Math.min(...lims);
        return (prod.stockQty !== null && prod.stockQty !== undefined) ? Math.max(0, Number(prod.stockQty) || 0) : null;
    }

    function computeShippingForCity(selectedCity, subtotal) {
        const cfg = state.storeSettings.shippingConfig || normalizeShippingConfig(null);
        const city = String(selectedCity || '').trim();
        const enabledGovs = (cfg.governorates || []).filter(g => g && g.enabled !== false);
        if (!cfg.shippingEnabled) {
            return { shippingEnabled: false, shippingFee: 0, isFreeShipping: false, matchedGov: enabledGovs.find(g => g.name === city) || null };
        }
        const matched = city ? enabledGovs.find(g => g.name === city) : null;
        if (!matched) {
            return { shippingEnabled: true, shippingFee: 0, isFreeShipping: false, matchedGov: null };
        }
        const isFree = cfg.freeShippingThreshold > 0 && subtotal >= cfg.freeShippingThreshold;
        return {
            shippingEnabled: true,
            shippingFee: isFree ? 0 : Math.max(0, Number(matched.fee) || 0),
            isFreeShipping: isFree,
            matchedGov: matched
        };
    }

    function computeVerifiedPricing(rawCart, rawPkg, rawPromo, selectedCity) {
        const cart = reconcileCartLines(rawCart);
        const hasGiftCards = cart.some(x => x.isGiftCard);
        const hasPhysicalItems = cart.some(x => !x.isGiftCard);
        const isGiftCardOnly = cart.length > 0 && !hasPhysicalItems;
        const giftSubtotal = cart.filter(x => x.isGiftCard).reduce((sum, x) => sum + (Number(x.price) || 0) * (x.qty || 1), 0);
        const physicalSubtotal = cart.filter(x => !x.isGiftCard).reduce((sum, x) => sum + (Number(x.price) || 0) * (x.qty || 1), 0);
        const subtotal = giftSubtotal + physicalSubtotal;
        const pkgPrice = isGiftCardOnly ? 0 : reconcilePackagingPrice(rawPkg);
        const promo = (rawPromo && rawPromo.code) ? validatePromoCode(rawPromo.code, rawPromo) : null;
        let discountAmount = 0;
        let giftCardBlockedNoPhysical = false;
        if (promo) {
            if (promo.kind === 'giftcard') {
                const eligiblePool = Math.max(0, physicalSubtotal + pkgPrice);
                if (eligiblePool <= 0) {
                    giftCardBlockedNoPhysical = true;
                } else {
                    discountAmount = Math.min(eligiblePool, Math.max(0, Number(promo.value) || 0));
                }
            } else {
                discountAmount = promo.type === 'fixed'
                    ? Math.min(subtotal, Math.max(0, Number(promo.value) || 0))
                    : Math.min(subtotal, Math.round((subtotal * Math.max(0, Math.min(100, Number(promo.value) || 0))) / 100));
            }
        }
        const ship = isGiftCardOnly
            ? { shippingEnabled: false, shippingFee: 0, isFreeShipping: true, matchedGov: null, giftCardFree: true }
            : computeShippingForCity(selectedCity !== undefined ? selectedCity : state.selectedCity, physicalSubtotal);
        const total = Math.max(0, subtotal + pkgPrice + ship.shippingFee - discountAmount);
        return {
            cart,
            hasGiftCards,
            hasPhysicalItems,
            isGiftCardOnly,
            giftSubtotal,
            physicalSubtotal,
            subtotal,
            pkgPrice,
            promo,
            discountAmount,
            giftCardBlockedNoPhysical,
            shippingEnabled: ship.shippingEnabled,
            shippingFee: ship.shippingFee,
            isFreeShipping: ship.isFreeShipping,
            matchedGov: ship.matchedGov,
            total
        };
    }

    function buildCheckoutSummaryHtml(pricing, hasPkg) {
        const cfg = state.storeSettings.shippingConfig || normalizeShippingConfig(null);
        let shippingRow = '';
        if (pricing.isGiftCardOnly) {
            shippingRow = `<div class="d-flex justify-content-between mb-2"><span>${tr('الشحن (تسليم إلكتروني - Gift Card):', 'Shipping (Email Delivery - Gift Card):')}</span><span class="fw-bold text-success">${tr('بدون مصاريف شحن (0 ج.م) 🎁', 'Free Shipping (0 EGP) 🎁')}</span></div>`;
        } else if (pricing.shippingEnabled) {
            let shipValHtml = '';
            if (!pricing.matchedGov) {
                shipValHtml = `<span class="text-muted small">${tr('اختر المحافظة بالأسفل', 'Select governorate below')}</span>`;
            } else if (pricing.isFreeShipping) {
                shipValHtml = `<span class="fw-bold text-success">${tr('شحن مجاني 🎉', 'Free Shipping 🎉')}</span>`;
            } else {
                shipValHtml = `<span class="fw-bold">${formatPrice(pricing.shippingFee)}</span>`;
            }
            shippingRow = `<div class="d-flex justify-content-between mb-2"><span>${tr('الشحن', 'Shipping')}${pricing.matchedGov ? ` (${escapeHtml(trCity(pricing.matchedGov.name))})` : ''}:</span>${shipValHtml}</div>`;
            if (cfg.freeShippingThreshold > 0 && !pricing.isFreeShipping && pricing.physicalSubtotal < cfg.freeShippingThreshold) {
                const remain = cfg.freeShippingThreshold - pricing.physicalSubtotal;
                shippingRow += `<div class="text-success small mb-2" style="font-size:12px;"><i class="fas fa-truck ms-1"></i> ${tr(`أضف منتجات بقيمة ${formatPrice(remain)} للحصول على شحن مجاني!`, `Add ${formatPrice(remain)} more for free shipping!`)}</div>`;
            }
        }
        const discountLabel = (pricing.promo && pricing.promo.kind === 'giftcard')
            ? tr(`خصم كارت الهدايا (${pricing.promo.code})`, `Gift Card Discount (${pricing.promo.code})`)
            : tr('الخصم', 'Discount');
        return `
            <div class="d-flex justify-content-between mb-2"><span>${tr('المجموع الفرعي:', 'Subtotal:')}</span><span class="fw-bold">${formatPrice(pricing.subtotal)}</span></div>
            ${hasPkg && !pricing.isGiftCardOnly ? `<div class="d-flex justify-content-between mb-2"><span>${tr('التغليف المخصص:', 'Custom Packaging:')}</span><span class="fw-bold">${formatPrice(pricing.pkgPrice)}</span></div>` : ''}
            ${shippingRow}
            ${pricing.discountAmount > 0 ? `<div class="d-flex justify-content-between mb-2 text-success"><span>${escapeHtml(discountLabel)}:</span><span class="fw-bold">- ${formatPrice(pricing.discountAmount)}</span></div>` : ''}
            ${(pricing.promo && pricing.promo.kind === 'giftcard' && pricing.discountAmount > 0) ? `<div class="text-muted mb-2" style="font-size:11.5px;">${tr('* يُستخدم الكارت لمرة واحدة بالكامل على المنتجات فقط (لا يشمل مصاريف الشحن ولا يتبقى منه رصيد).', '* Gift card applies once in full toward products only (excludes shipping; no remaining balance).')}</div>` : ''}
            <hr class="my-2">
            <div class="d-flex justify-content-between fs-5 fw-bold" style="color:#103C2B;"><span>${tr('الإجمالي المستحق:', 'Total Due:')}</span><span style="color:#C5A059;">${formatPrice(pricing.total)}</span></div>`;
    }

    function renderCartPage() {
        const appEl = document.getElementById('kael-cart-app');
        if (!appEl || state.checkoutCompleted) return;

        // Preserve customer-entered checkout form state across background Firebase updates
        let savedForm = null;
        if (document.getElementById('kael-checkout-form')) {
            const activeEl = document.activeElement;
            const activeId = (activeEl && activeEl.id && appEl.contains(activeEl)) ? activeEl.id : '';
            const selStart = (activeEl && typeof activeEl.selectionStart === 'number') ? activeEl.selectionStart : null;
            const selEnd = (activeEl && typeof activeEl.selectionEnd === 'number') ? activeEl.selectionEnd : null;
            const checkedPay = appEl.querySelector('input[name="co-payment"]:checked');
            savedForm = {
                name: (document.getElementById('co-name') || {}).value || '',
                phone: (document.getElementById('co-phone') || {}).value || '',
                city: (document.getElementById('co-city') || {}).value || '',
                landmark: (document.getElementById('co-landmark') || {}).value || '',
                address: (document.getElementById('co-address') || {}).value || '',
                notes: (document.getElementById('co-notes') || {}).value || '',
                promoVal: (document.getElementById('kael-promo-input') || {}).value || '',
                payMethod: checkedPay ? checkedPay.value : 'cash',
                activeId,
                selStart,
                selEnd
            };
        }

        const rawCart = getCart();
        const pkg = getPackagingSelection();
        const rawPromo = getAppliedPromo();

        function getTransferChannels() {
            const cfg = typeof LylixConfig !== 'undefined' ? LylixConfig : {};
            return {
                instapayPhone: String(state.storeSettings.instapayPhone || cfg.instapayNumber || '01146232215').trim(),
                walletPhone: String(state.storeSettings.walletPhone || cfg.walletNumber || '01063318540').trim()
            };
        }

        function buildTransferChannelsHtml() {
            const { instapayPhone, walletPhone } = getTransferChannels();
            return `
                <div class="d-flex flex-column gap-1 mt-2 ${isEnLang() ? 'text-start' : 'text-end'}">
                    <div class="d-flex justify-content-between align-items-center p-2 rounded border bg-light">
                        <span class="small fw-bold" style="color:#103C2B;"><i class="fas fa-bolt text-warning ms-1"></i> ${tr('إنستاباي (InstaPay):', 'InstaPay:')}</span>
                        <strong class="fs-6" style="color:#103C2B; user-select:all;" dir="ltr">${escapeHtml(instapayPhone)}</strong>
                    </div>
                    <div class="d-flex justify-content-between align-items-center p-2 rounded border bg-light">
                        <span class="small fw-bold" style="color:#103C2B;"><i class="fas fa-wallet text-warning ms-1"></i> ${tr('المحافظ الإلكترونية:', 'E-Wallets:')}</span>
                        <strong class="fs-6" style="color:#103C2B; user-select:all;" dir="ltr">${escapeHtml(walletPhone)}</strong>
                    </div>
                </div>`;
        }

        if (!rawCart.length) {
            appEl.innerHTML = `
                <div class="kael-checkout-card text-center py-5">
                    <i class="fas fa-shopping-bag fa-4x mb-3" style="color:var(--kael-gold,#C5A059);opacity:0.55;"></i>
                    <h3 class="fw-bold mb-2" style="color:#103C2B;">${tr('سلة مشترياتك فارغة حالياً', 'Your cart is currently empty')}</h3>
                    <p class="text-muted mb-4">${tr('استكشف تشكيلتنا الفاخرة من الهدايا والساعات وأضف ما يعجبك', 'Explore our luxury collection of gifts and watches and add your favorites')}</p>
                    <a href="shop.html" class="btn px-5 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;">${tr('تسوق الآن 🛍️', 'Shop Now 🛍️')}</a>
                </div>`;
            return;
        }

        const initialCity = savedForm ? savedForm.city : state.selectedCity;
        const pricing = computeVerifiedPricing(rawCart, pkg, rawPromo, initialCity);
        const { cart, subtotal, pkgPrice, promo, discountAmount, total, hasGiftCards, isGiftCardOnly, giftCardBlockedNoPhysical } = pricing;
        if (typeof window !== 'undefined' && window.KaelSEO && typeof window.KaelSEO.trackBeginCheckout === 'function') {
            window.KaelSEO.trackBeginCheckout(pricing);
        }
        const shipCfg = state.storeSettings.shippingConfig || normalizeShippingConfig(null);
        const enabledGovs = (shipCfg.governorates || []).filter(g => g && g.enabled !== false);
        const govOptionsHtml = [`<option value="">${tr('اختر المحافظة...', 'Select governorate...')}</option>`]
            .concat(enabledGovs.map(g => {
                const sel = (initialCity && initialCity === g.name) ? ' selected' : '';
                return `<option value="${escapeHtml(g.name)}"${sel}>${escapeHtml(trCity(g.name))}</option>`;
            }))
            .join('');

        const giftDeliveryFormsHtml = hasGiftCards ? `
            <div id="co-giftcard-delivery-box" class="mb-3 p-3 rounded-3 border" style="background:#FAF8F4; border-color:rgba(197,160,89,0.55) !important;">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="fw-bold small" style="color:#103C2B;"><i class="fas fa-envelope-open-text text-warning ms-1"></i> ${tr('بيانات استلام بطاقات الهدايا بالإيميل *', 'Gift Card Email Delivery Details *')}</span>
                    <span class="badge bg-success-subtle text-success border border-success-subtle" style="font-size:11px;">${tr('شحن مجاني', 'Free Shipping')}</span>
                </div>
                ${cart.map((item, idx) => {
                    if (!item.isGiftCard) return '';
                    const gc = normalizeGiftDeliveryConfig(item.giftConfig);
                    const gcDisp = getProductDisplayCopy(item);
                    return `
                    <div class="p-2 mb-2 rounded bg-white border" data-gc-card-idx="${idx}">
                        <div class="fw-bold small mb-2" style="color:#103C2B;">🎁 ${escapeHtml(gcDisp.name)}${Number(item.qty || 1) > 1 ? ` (×${Number(item.qty)})` : ''}</div>
                        <div class="d-flex gap-2 mb-2">
                            <label class="flex-fill d-flex align-items-center gap-1 p-2 rounded border bg-light small fw-bold" style="cursor:pointer;">
                                <input type="radio" name="co-gc-mode-${idx}" class="co-gc-mode-radio" data-gc-idx="${idx}" value="self" ${gc.mode !== 'gift' ? 'checked' : ''}>
                                <span>${tr('استلام الكود على بريدي', 'Send code to my email')}</span>
                            </label>
                            <label class="flex-fill d-flex align-items-center gap-1 p-2 rounded border bg-light small fw-bold" style="cursor:pointer;">
                                <input type="radio" name="co-gc-mode-${idx}" class="co-gc-mode-radio" data-gc-idx="${idx}" value="gift" ${gc.mode === 'gift' ? 'checked' : ''}>
                                <span>${tr('إهداء مباشر لشخص آخر 🎁', 'Send directly as a gift 🎁')}</span>
                            </label>
                        </div>
                        <div id="co-gc-self-wrap-${idx}" class="${gc.mode === 'gift' ? 'd-none' : ''}">
                            <label class="form-label small fw-bold mb-1">${tr('البريد الإلكتروني لاستلام الكود *', 'Email to receive code *')}</label>
                            <input type="email" id="co-gc-buyer-email-${idx}" data-gc-idx="${idx}" data-gc-field="buyerEmail" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'} co-gc-input" dir="ltr" placeholder="example@mail.com" value="${escapeHtml(gc.buyerEmail)}" ${gc.mode !== 'gift' ? 'required' : ''}>
                            <small class="text-muted d-block mt-1" style="font-size:11px;">${tr('تستلم الكود على بريدك لتتصرف فيه أو ترسله لمن تحب بنفسك لاحقاً.', 'The code arrives in your inbox so you can use or share it later.')}</small>
                        </div>
                        <div id="co-gc-gift-wrap-${idx}" class="${gc.mode === 'gift' ? '' : 'd-none'}">
                            <div class="row g-2 mb-2">
                                <div class="col-6">
                                    <label class="form-label small fw-bold mb-1">${tr('اسم المُهدى إليه *', 'Recipient Name *')}</label>
                                    <input type="text" id="co-gc-rec-name-${idx}" data-gc-idx="${idx}" data-gc-field="recipientName" class="form-control form-control-sm co-gc-input" placeholder="${tr('الاسم', 'Name')}" value="${escapeHtml(gc.recipientName)}" ${gc.mode === 'gift' ? 'required' : ''}>
                                </div>
                                <div class="col-6">
                                    <label class="form-label small fw-bold mb-1">${tr('بريد المُهدى إليه *', 'Recipient Email *')}</label>
                                    <input type="email" id="co-gc-rec-email-${idx}" data-gc-idx="${idx}" data-gc-field="recipientEmail" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'} co-gc-input" dir="ltr" placeholder="friend@mail.com" value="${escapeHtml(gc.recipientEmail)}" ${gc.mode === 'gift' ? 'required' : ''}>
                                </div>
                            </div>
                            <div class="row g-2 mb-2">
                                <div class="col-6">
                                    <label class="form-label small fw-bold mb-1">${tr('اسمك (المرسل)', 'Your Name (Sender)')}</label>
                                    <input type="text" id="co-gc-sender-name-${idx}" data-gc-idx="${idx}" data-gc-field="senderName" class="form-control form-control-sm co-gc-input" placeholder="${tr('اختياري', 'Optional')}" value="${escapeHtml(gc.senderName)}">
                                </div>
                                <div class="col-6">
                                    <label class="form-label small fw-bold mb-1">${tr('بريدك للمتابعة', 'Your Email (Tracking)')}</label>
                                    <input type="email" id="co-gc-gift-buyer-${idx}" data-gc-idx="${idx}" data-gc-field="buyerEmail" class="form-control form-control-sm ${isEnLang() ? '' : 'text-end'} co-gc-input" dir="ltr" placeholder="${tr('اختياري', 'Optional')}" value="${escapeHtml(gc.buyerEmail)}">
                                </div>
                            </div>
                            <label class="form-label small fw-bold mb-1">${tr('رسالة إهداء (اختياري)', 'Gift Message (Optional)')}</label>
                            <textarea id="co-gc-msg-${idx}" data-gc-idx="${idx}" data-gc-field="giftMessage" class="form-control form-control-sm co-gc-input" rows="2" placeholder="${tr('اكتب كلمة لطيفة لصاحب الهدية...', 'Write a thoughtful note for your recipient...')}">${escapeHtml(gc.giftMessage)}</textarea>
                        </div>
                    </div>`;
                }).join('')}
            </div>` : '';

        appEl.innerHTML = `
            <div class="row g-4" dir="${isEnLang() ? 'ltr' : 'rtl'}">
                <!-- Cart Items & Promo -->
                <div class="col-lg-7">
                    <div class="kael-checkout-card mb-4">
                        <h4 class="fw-bold mb-3" style="color:#103C2B;"><i class="fas fa-shopping-basket ms-2" style="color:#C5A059;"></i> ${tr(`المنتجات في السلة (${cart.length})`, `Items in Cart (${cart.length})`)}</h4>
                        <div id="kael-cart-rows"></div>

                        ${pkg && !isGiftCardOnly ? `
                        <div class="mt-3 p-3 rounded d-flex justify-content-between align-items-center" style="background:#F9F6F0;border:1px dashed #C5A059;">
                            <div>
                                <div class="fw-bold" style="color:#103C2B;"><i class="fas fa-gift ms-1" style="color:#C5A059;"></i> ${tr(`تغليف مخصص (${pkg.code}): ${pkg.boxName}`, `Custom Packaging (${pkg.code}): ${pkg.boxName}`)}</div>
                                <small class="text-muted">${tr('الإضافات:', 'Add-ons:')} ${escapeHtml(pkg.addons || tr('بدون', 'None'))}</small>
                            </div>
                            <div class="d-flex align-items-center gap-2">
                                <span class="fw-bold" style="color:#C5A059;">${formatPrice(pkgPrice)}</span>
                                <button type="button" id="kael-remove-pkg" class="btn btn-sm text-danger"><i class="fas fa-times"></i></button>
                            </div>
                        </div>` : ''}

                        <div class="mt-4 pt-3 border-top">
                            <label class="form-label fw-bold">${tr('هل لديك كود خصم أو Gift Card؟ 🎁', 'Have a promo code or Gift Card? 🎁')}</label>
                            <div class="input-group" style="max-width:400px;">
                                <input type="text" id="kael-promo-input" class="form-control ${isEnLang() ? '' : 'text-end'}" placeholder="${tr('أدخل كود الخصم أو كارت الهدايا...', 'Enter promo or gift card code...')}" value="${promo ? escapeHtml(promo.code) : ''}" dir="ltr">
                                <button type="button" id="kael-apply-promo" class="btn btn-gold-kael">${tr('تطبيق', 'Apply')}</button>
                                ${promo ? `<button type="button" id="kael-clear-promo" class="btn btn-outline-secondary" title="${tr('إلغاء الكود', 'Clear Code')}"><i class="fas fa-times"></i></button>` : ''}
                            </div>
                            ${promo && promo.kind === 'giftcard'
                                ? (giftCardBlockedNoPhysical
                                    ? `<small class="text-warning fw-bold d-block mt-1">${tr(`بطاقة الهدايا ${promo.code} تُستخدم لشراء المنتجات فقط ولا تُستخدم لشراء بطاقة هدايا أخرى أو الشحن.`, `Gift card ${promo.code} applies to physical products only, not other gift cards or shipping.`)}</small>`
                                    : `<small class="text-success fw-bold d-block mt-1">${tr(`تم تطبيق بطاقة هدايا ${promo.code} بقيمة ${formatPrice(promo.value)} (مخصوم ${formatPrice(discountAmount)} من المنتجات — يُستهلك الكارت بالكامل ولا يشمل الشحن)`, `Gift card ${promo.code} (${formatPrice(promo.value)}) applied — ${formatPrice(discountAmount)} deducted from products (single-use, excludes shipping).`)}</small>`)
                                : (promo ? `<small class="text-success fw-bold d-block mt-1">${tr(`تم تطبيق كود ${promo.code} (خصم ${formatPrice(discountAmount)})`, `Code ${promo.code} applied (-${formatPrice(discountAmount)})`)}</small>` : '')}
                        </div>
                    </div>
                </div>

                <!-- Checkout Form & Summary -->
                <div class="col-lg-5">
                    <div class="kael-checkout-card">
                        <h4 class="fw-bold mb-3" style="color:#103C2B;"><i class="fas fa-clipboard-check ms-2" style="color:#C5A059;"></i> ${tr('إتمام الطلب', 'Checkout')}</h4>

                        <div id="co-summary-box" class="p-3 rounded mb-4" style="background:#FAF8F4; border:1px solid #EAE5D9;">
                            ${buildCheckoutSummaryHtml(pricing, Boolean(pkg))}
                        </div>

                        <form id="kael-checkout-form">
                            <div class="mb-2">
                                <label class="form-label fw-bold small">${tr('الاسم بالكامل *', 'Full Name *')}</label>
                                <input type="text" id="co-name" class="form-control" placeholder="${tr('اكتب اسمك ثلاثي...', 'Enter your full name...')}" required>
                            </div>
                            <div class="mb-2">
                                <label class="form-label fw-bold small">${tr('رقم الموبايل / واتساب *', 'Mobile / WhatsApp Number *')}</label>
                                <input type="tel" id="co-phone" class="form-control ${isEnLang() ? '' : 'text-end'}" placeholder="01xxxxxxxxx" dir="ltr" required>
                            </div>

                            ${giftDeliveryFormsHtml}

                            <div id="co-physical-address-fields" class="${isGiftCardOnly ? 'd-none' : ''}">
                                <div class="row g-2 mb-2">
                                    <div class="col-6">
                                        <label class="form-label fw-bold small">${tr('المحافظة *', 'Governorate *')}</label>
                                        <select id="co-city" class="form-select" ${isGiftCardOnly ? '' : 'required'}>${govOptionsHtml}</select>
                                    </div>
                                    <div class="col-6">
                                        <label class="form-label fw-bold small">${tr('علامة مميزة', 'Landmark')}</label>
                                        <input type="text" id="co-landmark" class="form-control" placeholder="${tr('بجوار...', 'Near...')}">
                                    </div>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label fw-bold small">${tr('العنوان بالتفصيل *', 'Detailed Address *')}</label>
                                    <input type="text" id="co-address" class="form-control" placeholder="${tr('الشارع، رقم العمارة، الدور...', 'Street, building no., floor...')}" ${isGiftCardOnly ? '' : 'required'}>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label class="form-label fw-bold small">${tr('طريقة الدفع *', 'Payment Method *')}</label>
                                ${isGiftCardOnly ? `
                                <div class="border rounded p-2 bg-light border-warning">
                                    <label class="d-flex align-items-center gap-2 m-0" style="cursor:pointer;">
                                        <input type="radio" name="co-payment" value="instapay" checked>
                                        <span class="fw-bold">${tr('انستاباي / محفظة إلكترونية (وتأكيد الدفع واتساب)', 'InstaPay / E-Wallet (Confirm via WhatsApp)')}</span>
                                    </label>
                                    <div id="co-transfer-box" class="mt-2 p-2 rounded bg-white border border-warning" style="display:block; font-size:13px;">
                                        ${tr(`حول مبلغ <strong>${formatPrice(total)}</strong> عبر أحد الرقمين التاليين:`, `Please transfer <strong>${formatPrice(total)}</strong> to one of the following:`)}
                                        ${buildTransferChannelsHtml()}
                                        <small class="text-muted d-block mt-2"><i class="fab fa-whatsapp text-success ms-1"></i> ${tr('بعد تأكيد الطلب أرسل صورة التحويل على واتساب لتفعيل وإرسال كارت الهدايا بالبريد الإلكتروني.', 'After submitting your order, send the transfer screenshot on WhatsApp to activate and email your gift card.')}</small>
                                    </div>
                                </div>` : `
                                <div class="border rounded p-2 mb-2 bg-light">
                                    <label class="d-flex align-items-center gap-2 m-0" style="cursor:pointer;">
                                        <input type="radio" name="co-payment" value="cash" checked>
                                        <span class="fw-bold">${tr('الدفع عند الاستلام', 'Cash on Delivery')}</span>
                                    </label>
                                </div>
                                <div class="border rounded p-2 bg-light">
                                    <label class="d-flex align-items-center gap-2 m-0" style="cursor:pointer;">
                                        <input type="radio" name="co-payment" value="instapay">
                                        <span class="fw-bold">${tr('انستاباي / محفظة إلكترونية', 'InstaPay / E-Wallet')}</span>
                                    </label>
                                    <div id="co-transfer-box" class="mt-2 p-2 rounded bg-white border border-warning" style="display:none; font-size:13px;">
                                        ${tr('حول المبلغ عبر أحد الرقمين التاليين:', 'Transfer the amount to one of the following numbers:')}
                                        ${buildTransferChannelsHtml()}
                                        <small class="text-muted d-block mt-2">${tr('أرسل صورة التحويل على واتساب بعد تأكيد الطلب.', 'Send the transfer screenshot on WhatsApp after placing your order.')}</small>
                                    </div>
                                </div>`}
                            </div>

                            <div class="mb-3">
                                <label class="form-label fw-bold small">${tr('ملاحظات إضافية', 'Additional Notes')}</label>
                                <textarea id="co-notes" class="form-control" rows="2" placeholder="${isGiftCardOnly ? tr('أي ملاحظات إضافية حول بطاقة الهدايا...', 'Any notes regarding your gift card...') : tr('أي تعليمات إضافية للمندوب...', 'Any delivery instructions...')}"></textarea>
                            </div>

                            <button type="submit" id="co-submit-btn" class="btn w-100 py-3 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;font-size:16px;">
                                ${isGiftCardOnly ? tr('تأكيد الطلب والمتابعة لتأكيد الدفع واتساب 💬', 'Place Order & Confirm via WhatsApp 💬') : tr('تأكيد الطلب الآن 🛍️', 'Place Order Now 🛍️')}
                            </button>
                        </form>
                    </div>
                </div>
            </div>`;

        const rowsEl = document.getElementById('kael-cart-rows');
        cart.forEach(item => {
            const lineKey = item.variantKey || item.id;
            const itemDisp = getProductDisplayCopy(item);
            const r = document.createElement('div');
            r.className = 'kael-cart-table-row';
            const wheelBadge = item.wheelDeal
                ? `<span class="badge ms-1 px-2 py-1" style="background:linear-gradient(135deg,#C5A059,#d4af61);color:#fff;font-size:0.72rem;border-radius:20px;">${tr('🎰 سعر عجلة الحظ', '🎰 Lucky Wheel Price')}</span>`
                : '';
            const gcBadge = item.isGiftCard
                ? `<span class="badge ms-1 px-2 py-1" style="background:#eef7f2;color:#103C2B;border:1px solid #C5A059;font-size:0.72rem;border-radius:20px;">${tr('🎁 تسليم إلكتروني بالإيميل — شحن مجاني', '🎁 Email Delivery — Free Shipping')}</span>`
                : '';
            const gcSummaryNote = item.isGiftCard && item.giftConfig
                ? `<div class="small text-muted mt-1">${item.giftConfig.mode === 'gift'
                    ? tr(`إهداء إلى: ${item.giftConfig.recipientName || '—'} (${item.giftConfig.recipientEmail || 'أكمل البريد باليسار'})`, `Gift to: ${item.giftConfig.recipientName || '—'} (${item.giftConfig.recipientEmail || 'complete email in form'})`)
                    : tr(`استلام الكود على بريدي (${item.giftConfig.buyerEmail || 'أدخل بريدك باليسار'})`, `Send code to my email (${item.giftConfig.buyerEmail || 'enter email in form'})`)}</div>`
                : '';
            const outBadge = item.outOfStock
                ? `<span class="badge bg-danger ms-1 px-2 py-1" style="font-size:0.72rem;border-radius:20px;">${tr('نفد المخزون — احذفه للمتابعة', 'Out of stock — remove to continue')}</span>`
                : '';
            const wheelOldPriceHtml = (item.wheelDeal && Number(item.wheelOrigPrice) > Number(item.price))
                ? `<span class="text-muted text-decoration-line-through small ms-2">${formatPrice(item.wheelOrigPrice)}</span>`
                : '';
            r.innerHTML = `
                <img src="${escapeHtml(safeImageUrl(item.image, 'assets/img/logo.png'))}" alt="${escapeHtml(itemDisp.name)}">
                <div class="flex-grow-1" style="min-width:0;">
                    <a href="product.html?id=${encodeURIComponent(item.id)}" class="fw-bold text-dark text-decoration-none d-block" dir="auto">${escapeHtml(itemDisp.name)}</a>
                    ${gcBadge}${wheelBadge}${outBadge}
                    ${gcSummaryNote}
                    ${formatVariantTagsHtml(item)}
                    <div class="mt-1">${wheelOldPriceHtml}<span class="fw-bold" style="color:#C5A059;">${formatPrice(item.price)}</span></div>
                </div>
                <div class="kael-qty-box">
                    <button type="button" class="q-minus">-</button>
                    <span>${item.qty || 1}</span>
                    <button type="button" class="q-plus">+</button>
                </div>
                <button type="button" class="btn btn-sm btn-outline-danger q-del" title="${tr('حذف', 'Remove')}"><i class="fas fa-trash-alt"></i></button>`;
            r.querySelector('.q-minus').addEventListener('click', () => updateCartQty(lineKey, -1));
            r.querySelector('.q-plus').addEventListener('click', () => updateCartQty(lineKey, 1));
            r.querySelector('.q-del').addEventListener('click', () => removeFromCart(lineKey));
            rowsEl.appendChild(r);
        });

        // Live sync Gift Card delivery fields back to localStorage without losing focus
        const syncCartGiftField = (idx, field, val) => {
            const cur = getCart();
            if (!cur[idx]) return;
            cur[idx].isGiftCard = true;
            cur[idx].giftConfig = normalizeGiftDeliveryConfig(cur[idx].giftConfig);
            cur[idx].giftConfig[field] = val;
            try { localStorage.setItem(CART_KEY, JSON.stringify(cur)); } catch (e) {}
        };
        appEl.querySelectorAll('.co-gc-mode-radio').forEach(rad => {
            rad.addEventListener('change', () => {
                const idx = Number(rad.dataset.gcIdx);
                const mode = rad.value === 'gift' ? 'gift' : 'self';
                syncCartGiftField(idx, 'mode', mode);
                const selfWrap = document.getElementById(`co-gc-self-wrap-${idx}`);
                const giftWrap = document.getElementById(`co-gc-gift-wrap-${idx}`);
                const buyerEl = document.getElementById(`co-gc-buyer-email-${idx}`);
                const recNameEl = document.getElementById(`co-gc-rec-name-${idx}`);
                const recEmailEl = document.getElementById(`co-gc-rec-email-${idx}`);
                if (selfWrap) selfWrap.classList.toggle('d-none', mode === 'gift');
                if (giftWrap) giftWrap.classList.toggle('d-none', mode !== 'gift');
                if (buyerEl) buyerEl.required = (mode !== 'gift');
                if (recNameEl) recNameEl.required = (mode === 'gift');
                if (recEmailEl) recEmailEl.required = (mode === 'gift');
            });
        });
        appEl.querySelectorAll('.co-gc-input').forEach(inp => {
            inp.addEventListener('input', () => {
                syncCartGiftField(Number(inp.dataset.gcIdx), inp.dataset.gcField, inp.value.trim());
            });
        });

        const remPkgBtn = document.getElementById('kael-remove-pkg');
        if (remPkgBtn) {
            remPkgBtn.addEventListener('click', () => {
                localStorage.removeItem(PKG_KEY);
                const pkgSuccessEl = document.getElementById('pkg-success-msg');
                if (pkgSuccessEl) pkgSuccessEl.style.display = 'none';
                renderCartPage();
            });
        }

        const clearPromoBtn = document.getElementById('kael-clear-promo');
        if (clearPromoBtn) {
            clearPromoBtn.addEventListener('click', () => {
                localStorage.removeItem(PROMO_KEY);
                renderCartPage();
            });
        }

        document.getElementById('kael-apply-promo').addEventListener('click', async () => {
            const btn = document.getElementById('kael-apply-promo');
            const val = document.getElementById('kael-promo-input').value;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            const res = await resolveCodeLive(val);
            btn.disabled = false;
            btn.textContent = tr('تطبيق', 'Apply');
            if (!res.ok) {
                localStorage.removeItem(PROMO_KEY);
                const msg = res.reason === 'used'
                    ? tr('تم استخدام بطاقة الهدايا هذه مسبقاً ولا يوجد بها رصيد متبقٍ.', 'This gift card has already been redeemed and has no remaining balance.')
                    : (res.reason === 'inactive'
                        ? tr('هذا الكود متوقف حالياً.', 'This code is currently inactive.')
                        : tr('تأكد من صحة كود الخصم أو بطاقة الهدايا.', 'Please check your promo or gift card code.'));
                if (typeof Swal !== 'undefined') Swal.fire({ icon: 'error', title: tr('كود غير صالح', 'Invalid Code'), text: msg });
                else alert(msg);
            } else if (res.applied.kind === 'giftcard' && pricing.physicalSubtotal + pricing.pkgPrice <= 0) {
                if (typeof Swal !== 'undefined') Swal.fire({ icon: 'warning', title: tr('كارت الهدايا للمنتجات فقط', 'Gift Cards for Products Only'), text: tr('لا يمكن استخدام بطاقة هدايا لشراء بطاقة هدايا أخرى أو لدفع مصاريف الشحن.', 'Gift cards cannot be used to buy other gift cards or cover shipping.') });
                else alert(tr('بطاقة الهدايا تُستخدم لشراء المنتجات فقط.', 'Gift cards are valid for physical products only.'));
            } else {
                localStorage.setItem(PROMO_KEY, JSON.stringify(res.applied));
                showToast(res.applied.kind === 'giftcard'
                    ? tr(`تم تطبيق بطاقة الهدايا بقيمة ${formatPrice(res.applied.value)}`, `Gift card applied (${formatPrice(res.applied.value)})`)
                    : tr(`تم تطبيق كود الخصم ${res.applied.code}`, `Promo code ${res.applied.code} applied`));
            }
            renderCartPage();
        });

        appEl.querySelectorAll('input[name="co-payment"]').forEach(rad => {
            rad.addEventListener('change', () => {
                const tBox = document.getElementById('co-transfer-box');
                if (tBox) {
                    tBox.style.display = document.querySelector('input[name="co-payment"]:checked').value === 'instapay' ? 'block' : 'none';
                }
            });
        });

        const citySelectEl = document.getElementById('co-city');
        if (citySelectEl) {
            citySelectEl.addEventListener('change', () => {
                state.selectedCity = citySelectEl.value.trim();
                try { localStorage.setItem(SELECTED_CITY_KEY, state.selectedCity); } catch (err) {}
                const sumBox = document.getElementById('co-summary-box');
                if (sumBox) {
                    const livePkg = getPackagingSelection();
                    const nextPricing = computeVerifiedPricing(getCart(), livePkg, getAppliedPromo(), state.selectedCity);
                    sumBox.innerHTML = buildCheckoutSummaryHtml(nextPricing, Boolean(livePkg));
                }
            });
        }

        if (savedForm) {
            const setVal = (elId, val) => { const el = document.getElementById(elId); if (el && val) el.value = val; };
            setVal('co-name', savedForm.name);
            setVal('co-phone', savedForm.phone);
            setVal('co-city', savedForm.city);
            setVal('co-landmark', savedForm.landmark);
            setVal('co-address', savedForm.address);
            setVal('co-notes', savedForm.notes);
            if (savedForm.promoVal && !promo) setVal('kael-promo-input', savedForm.promoVal);
            if (!isGiftCardOnly && savedForm.payMethod) {
                const rad = appEl.querySelector(`input[name="co-payment"][value="${savedForm.payMethod}"]`);
                if (rad) {
                    rad.checked = true;
                    const tBox = document.getElementById('co-transfer-box');
                    if (tBox) tBox.style.display = savedForm.payMethod === 'instapay' ? 'block' : 'none';
                }
            }
            if (savedForm.activeId) {
                const focusTarget = document.getElementById(savedForm.activeId);
                if (focusTarget) {
                    try {
                        focusTarget.focus({ preventScroll: true });
                        if (savedForm.selStart !== null && typeof focusTarget.setSelectionRange === 'function') {
                            focusTarget.setSelectionRange(savedForm.selStart, savedForm.selEnd);
                        }
                    } catch (err) {}
                }
            }
        }

        document.getElementById('kael-checkout-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('co-submit-btn');

            const selectedCity = pricing.isGiftCardOnly
                ? 'تسليم إلكتروني (Gift Card)'
                : ((document.getElementById('co-city') || {}).value ? document.getElementById('co-city').value.trim() : '');
            const latestPkg = getPackagingSelection();
            let verifiedNow = computeVerifiedPricing(getCart(), latestPkg, getAppliedPromo(), selectedCity);
            const finalCart = verifiedNow.cart;
            const outOfStockItems = finalCart.filter(x => x.outOfStock);
            if (outOfStockItems.length) {
                const namesTxt = outOfStockItems.map(x => getProductDisplayCopy(x).name).join(', ');
                if (typeof Swal !== 'undefined') {
                    Swal.fire({ icon: 'warning', title: tr('عذراً، بعض المنتجات نفدت من المخزون', 'Some items are out of stock'), text: tr(`يرجى حذف (${namesTxt}) من السلة لإتمام الطلب.`, `Please remove (${namesTxt}) from your cart to proceed.`) });
                } else {
                    alert(tr(`عذراً، المنتجات التالية نفدت من المخزون: ${namesTxt}`, `Sorry, these items are out of stock: ${namesTxt}`));
                }
                renderCartPage();
                return;
            }

            // Collect & validate Gift Card delivery emails/options
            const customerFullName = document.getElementById('co-name').value.trim();
            const giftCardDeliveries = [];
            for (let i = 0; i < finalCart.length; i++) {
                const it = finalCart[i];
                if (!it.isGiftCard) continue;
                const itDisplayName = getProductDisplayCopy(it).name;
                const checkedMode = appEl.querySelector(`input[name="co-gc-mode-${i}"]:checked`);
                const mode = checkedMode && checkedMode.value === 'gift' ? 'gift' : 'self';
                const buyerEmail = mode === 'gift'
                    ? ((document.getElementById(`co-gc-gift-buyer-${i}`) || {}).value || '').trim()
                    : ((document.getElementById(`co-gc-buyer-email-${i}`) || {}).value || '').trim();
                const recipientName = ((document.getElementById(`co-gc-rec-name-${i}`) || {}).value || '').trim();
                const recipientEmail = ((document.getElementById(`co-gc-rec-email-${i}`) || {}).value || '').trim();
                const senderName = ((document.getElementById(`co-gc-sender-name-${i}`) || {}).value || '').trim() || customerFullName;
                const giftMessage = ((document.getElementById(`co-gc-msg-${i}`) || {}).value || '').trim();

                if (mode === 'self' && !isValidEmailStr(buyerEmail)) {
                    showToast(tr(`يرجى إدخال بريد إلكتروني صحيح لاستلام (${it.name})`, `Please enter a valid email to receive (${itDisplayName})`), 'warning');
                    const el = document.getElementById(`co-gc-buyer-email-${i}`);
                    if (el) el.focus();
                    return;
                }
                if (mode === 'gift') {
                    if (!recipientName) {
                        showToast(tr(`يرجى إدخال اسم المُهدى إليه لـ (${it.name})`, `Please enter recipient name for (${itDisplayName})`), 'warning');
                        const el = document.getElementById(`co-gc-rec-name-${i}`);
                        if (el) el.focus();
                        return;
                    }
                    if (!isValidEmailStr(recipientEmail)) {
                        showToast(tr(`يرجى إدخال بريد إلكتروني صحيح للمُهدى إليه لـ (${it.name})`, `Please enter a valid recipient email for (${itDisplayName})`), 'warning');
                        const el = document.getElementById(`co-gc-rec-email-${i}`);
                        if (el) el.focus();
                        return;
                    }
                    if (buyerEmail && !isValidEmailStr(buyerEmail)) {
                        showToast(tr('يرجى إدخال بريدك الإلكتروني للمتابعة بشكل صحيح أو تركه فارغاً', 'Please enter a valid email or leave it blank'), 'warning');
                        const el = document.getElementById(`co-gc-gift-buyer-${i}`);
                        if (el) el.focus();
                        return;
                    }
                }
                const gcCfg = { mode, buyerEmail, recipientName, recipientEmail, senderName, giftMessage };
                it.giftConfig = gcCfg;
                giftCardDeliveries.push({
                    itemId: it.id,
                    itemName: it.name,
                    qty: Number(it.qty || 1),
                    unitValue: Number(it.price || 0),
                    ...gcCfg
                });
            }

            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin ms-1"></i> ${tr('جاري تسجيل الطلب...', 'Submitting order...')}`;

            // Re-verify Gift Card live right before saving order
            if (verifiedNow.promo && verifiedNow.promo.kind === 'giftcard') {
                const liveGcRes = await resolveCodeLive(verifiedNow.promo.code);
                if (!liveGcRes.ok) {
                    localStorage.removeItem(PROMO_KEY);
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = verifiedNow.isGiftCardOnly ? tr('تأكيد الطلب والمتابعة لتأكيد الدفع واتساب 💬', 'Place Order & Confirm via WhatsApp 💬') : tr('تأكيد الطلب الآن 🛍️', 'Place Order Now 🛍️');
                    const errMsg = liveGcRes.reason === 'used'
                        ? tr('تم استخدام بطاقة الهدايا هذه بالفعل.', 'This gift card has already been redeemed.')
                        : tr('تعذر التحقق من صلاحية بطاقة الهدايا، يرجى المحاولة مرة أخرى.', 'Could not verify gift card validity. Please try again.');
                    if (typeof Swal !== 'undefined') Swal.fire({ icon: 'error', title: tr('بطاقة الهدايا غير صالحة', 'Invalid Gift Card'), text: errMsg });
                    else alert(errMsg);
                    renderCartPage();
                    return;
                }
                if (liveGcRes.applied && liveGcRes.applied.kind === 'giftcard') {
                    localStorage.setItem(PROMO_KEY, JSON.stringify(liveGcRes.applied));
                    verifiedNow = computeVerifiedPricing(getCart(), latestPkg, liveGcRes.applied, selectedCity);
                }
            }

            const finalSubtotal = verifiedNow.subtotal;
            const finalPkgPrice = verifiedNow.pkgPrice;
            const finalShippingFee = verifiedNow.shippingFee;
            const finalIsFreeShipping = verifiedNow.isFreeShipping;
            const finalPromo = verifiedNow.promo;
            const finalDiscount = verifiedNow.discountAmount;
            const finalTotal = verifiedNow.total;

            const orderId = 'ORD-' + Date.now().toString().slice(-6) + generateSecureSuffix(4);
            const checkedPayEl = document.querySelector('input[name="co-payment"]:checked');
            const payMethod = verifiedNow.isGiftCardOnly ? 'instapay' : (checkedPayEl ? checkedPayEl.value : 'cash');

            const safePkg = (latestPkg && !verifiedNow.isGiftCardOnly) ? Object.assign({}, latestPkg, { totalPrice: finalPkgPrice }) : null;
            const finalAddress = verifiedNow.isGiftCardOnly ? 'إرسال الكود عبر البريد الإلكتروني' : document.getElementById('co-address').value.trim();
            const finalLandmark = verifiedNow.isGiftCardOnly ? '' : document.getElementById('co-landmark').value.trim();
            const primaryEmail = (giftCardDeliveries[0] && (giftCardDeliveries[0].buyerEmail || giftCardDeliveries[0].recipientEmail)) || '';

            const orderObj = {
                id: orderId,
                customerName: customerFullName,
                phone: document.getElementById('co-phone').value.trim(),
                customerEmail: primaryEmail,
                city: selectedCity,
                landmark: finalLandmark,
                address: finalAddress,
                paymentMethod: payMethod === 'instapay' ? 'انستاباي / محفظة إلكترونية' : 'الدفع عند الاستلام',
                notes: document.getElementById('co-notes').value.trim(),
                items: finalCart,
                hasGiftCards: verifiedNow.hasGiftCards,
                isGiftCardOnly: verifiedNow.isGiftCardOnly,
                giftCardDeliveries: giftCardDeliveries,
                packaging: safePkg,
                promoCode: finalPromo ? finalPromo.code : '',
                promoKind: finalPromo ? (finalPromo.kind || 'promo') : '',
                giftCardUsedCode: (finalPromo && finalPromo.kind === 'giftcard') ? finalPromo.code : '',
                giftCardUsedValue: (finalPromo && finalPromo.kind === 'giftcard') ? Number(finalPromo.value || 0) : 0,
                giftCardAppliedAmount: (finalPromo && finalPromo.kind === 'giftcard') ? finalDiscount : 0,
                discountAmount: finalDiscount,
                shippingFee: finalShippingFee,
                isFreeShipping: finalIsFreeShipping,
                subtotal: finalSubtotal,
                total: finalTotal,
                status: 'جديد',
                stockPendingDeduct: !verifiedNow.isGiftCardOnly,
                date: new Date().toISOString()
            };

            const cleanOrderObj = JSON.parse(JSON.stringify({
                ...orderObj,
                customerName: String(orderObj.customerName || '').slice(0, 120) || 'عميل',
                phone: String(orderObj.phone || '').slice(0, 30) || '-',
                city: String(orderObj.city || '').trim() || 'غير محدد',
                address: String(orderObj.address || '').trim() || 'غير محدد',
                total: Math.max(0, Number(orderObj.total) || 0)
            }));

            // 1. Save to Firebase orders (SDK first, REST PUT fallback if SDK not ready)
            let fbSaved = false;
            let fbErrorDetail = '';
            if (state.fbMod) {
                try {
                    await state.fbMod.set(state.fbMod.ref(state.fbMod.db, 'orders/' + orderId), cleanOrderObj);
                    fbSaved = true;
                } catch (err) {
                    fbErrorDetail = (err && (err.code || err.message)) ? String(err.code || err.message) : 'sdk-error';
                    console.warn('Firebase SDK order save failed:', err);
                }
            }
            if (!fbSaved) {
                try {
                    const putResp = await fetch(`${RTDB_BASE}/orders/${encodeURIComponent(orderId)}.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(cleanOrderObj)
                    });
                    if (putResp.ok) {
                        fbSaved = true;
                    } else {
                        const errBody = await putResp.text().catch(() => '');
                        fbErrorDetail = `HTTP ${putResp.status}${errBody ? ': ' + errBody.slice(0, 140) : ''}`;
                        console.warn('Firebase REST order save rejected:', fbErrorDetail);
                    }
                } catch (err) {
                    fbErrorDetail = (err && err.message) ? err.message : 'network-error';
                    console.warn('Firebase REST order save error:', err);
                }
            }

            // 1b. Consume single-use Gift Card atomically in gift_card_redemptions
            if (fbSaved && finalPromo && finalPromo.kind === 'giftcard') {
                const redemptionPayload = {
                    code: finalPromo.code,
                    orderId: orderId,
                    cardValue: Math.max(0, Number(finalPromo.value) || 0),
                    appliedAmount: Math.max(0, Number(finalDiscount) || 0),
                    usedAt: cleanOrderObj.date
                };
                try {
                    if (state.fbMod) {
                        await state.fbMod.set(state.fbMod.ref(state.fbMod.db, 'gift_card_redemptions/' + finalPromo.code), redemptionPayload);
                    } else {
                        await fetch(`${RTDB_BASE}/gift_card_redemptions/${encodeURIComponent(finalPromo.code)}.json`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(redemptionPayload)
                        });
                    }
                    state.giftCardRedemptions[finalPromo.code] = redemptionPayload;
                } catch (err) {
                    console.warn('Gift card redemption record failed:', err);
                }
            }

            const gcSummaryLines = giftCardDeliveries.map(d =>
                d.mode === 'gift'
                    ? `• ${d.itemName} (×${d.qty}) — إهداء إلى: ${d.recipientName} | إيميل: ${d.recipientEmail}${d.senderName ? ` | من: ${d.senderName}` : ''}${d.giftMessage ? ` | رسالة: ${d.giftMessage}` : ''}`
                    : `• ${d.itemName} (×${d.qty}) — استلام الكود على بريد المشتري: ${d.buyerEmail}`
            ).join('\n');

            // 2. Notify via Web3Forms email backup
            let emailSaved = false;
            try {
                const itemsText = finalCart.map(i => `${i.name}${formatVariantPlainText(i)} × ${i.qty} = ${i.price * i.qty} ج.م`).join('\n');
                const fd = new FormData();
                fd.append('access_key', (typeof LylixConfig !== 'undefined' && LylixConfig.web3formsAccessKey) || '');
                fd.append('subject', `${verifiedNow.hasGiftCards ? '🎁 ' : ''}طلب جديد #${orderId} من ${orderObj.customerName}`);
                fd.append('message',
                    `رقم الطلب: ${orderId}\nالعميل: ${orderObj.customerName}\nالهاتف: ${orderObj.phone}\nالعنوان: ${orderObj.city} - ${orderObj.address} (${orderObj.landmark})\nالدفع: ${orderObj.paymentMethod}\nالمنتجات:\n${itemsText}\n` +
                    (gcSummaryLines ? `\nتفاصيل تسليم بطاقات الهدايا بالإيميل:\n${gcSummaryLines}\n` : '') +
                    (safePkg ? `التغليف: ${safePkg.code} - ${safePkg.boxName} (${safePkg.addons})\n` : '') +
                    (verifiedNow.isGiftCardOnly ? `الشحن: بدون مصاريف شحن (Gift Card)\n` : (verifiedNow.shippingEnabled ? `الشحن (${orderObj.city}): ${finalIsFreeShipping ? 'مجاني' : finalShippingFee + ' ج.م'}\n` : '')) +
                    (finalPromo ? `${finalPromo.kind === 'giftcard' ? 'بطاقة هدايا' : 'كود الخصم'}: ${finalPromo.code} (-${finalDiscount} ج.م)\n` : '') +
                    `الإجمالي: ${finalTotal} ج.م\nملاحظات: ${orderObj.notes}`
                );
                const wResp = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd });
                if (wResp.ok) emailSaved = true;
            } catch (err) {}

            const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
            const waText = encodeURIComponent(
                `${verifiedNow.hasGiftCards ? '🎁 طلب بطاقة هدايا من متجر Kael — برجاء تأكيد الدفع لإرسال الكود' : '🛍️ طلب جديد من متجر Kael'}\nرقم الطلب: #${orderId}\nالاسم: ${orderObj.customerName}\nالموبايل: ${orderObj.phone}\n${verifiedNow.isGiftCardOnly ? 'الاستلام: تسليم إلكتروني بالإيميل (بدون شحن)' : `العنوان: ${orderObj.city} - ${orderObj.address}`}\nالدفع: ${orderObj.paymentMethod}\n\nالمنتجات:\n` +
                finalCart.map(i => `- ${i.name}${formatVariantPlainText(i)} (×${i.qty}) = ${i.price * i.qty} ج.م`).join('\n') +
                (gcSummaryLines ? `\n\n✉️ تفاصيل الإرسال بالإيميل:\n${gcSummaryLines}` : '') +
                (safePkg ? `\n🎁 التغليف: ${safePkg.boxName} (${safePkg.code})` : '') +
                (verifiedNow.shippingEnabled && !verifiedNow.isGiftCardOnly ? `\n🚚 الشحن (${orderObj.city}): ${finalIsFreeShipping ? 'شحن مجاني' : formatPrice(finalShippingFee)}` : '') +
                (finalPromo ? `\n🏷️ ${finalPromo.kind === 'giftcard' ? 'كارت هدايا' : 'كود خصم'} (${finalPromo.code}): -${formatPrice(finalDiscount)}` : '') +
                `\n💰 الإجمالي: ${formatPrice(finalTotal)}`
            );

            if (!fbSaved) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = verifiedNow.isGiftCardOnly ? tr('تأكيد الطلب والمتابعة لتأكيد الدفع واتساب 💬', 'Place Order & Confirm via WhatsApp 💬') : tr('تأكيد الطلب الآن 🛍️', 'Place Order Now 🛍️');
                const errHint = fbErrorDetail ? `<br><small class="text-muted" dir="ltr">(${escapeHtml(fbErrorDetail)})</small>` : '';
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'error',
                        title: tr('تعذر تسجيل الطلب في لوحة المتجر', 'Could not save order to store'),
                        html: tr(
                            `لم يتم حفظ الطلب في قاعدة البيانات، تحقق من الاتصال أو قواعد Firebase وحاول مرة أخرى، أو أرسل طلبك عبر واتساب (سلتك ما زالت محفوظة).${errHint}`,
                            `Your order could not be saved to the database. Please check your connection and try again, or send your order on WhatsApp (your cart is preserved).${errHint}`
                        ),
                        showCancelButton: true,
                        confirmButtonText: tr('إرسال عبر واتساب', 'Send via WhatsApp'),
                        cancelButtonText: tr('حاول مرة أخرى', 'Try Again'),
                        confirmButtonColor: '#25D366'
                    }).then(r => {
                        if (r.isConfirmed) window.open(`https://wa.me/${waNum}?text=${waText}`, '_blank', 'noopener,noreferrer');
                    });
                } else {
                    alert(tr('تعذر تسجيل الطلب في قاعدة البيانات. يرجى المحاولة مرة أخرى أو الإرسال عبر واتساب.', 'Could not save order. Please try again or send via WhatsApp.'));
                }
                return;
            }

            // Mark checkout completed so background RTDB snapshots cannot overwrite confirmation
            state.checkoutCompleted = true;
            if (typeof window !== 'undefined' && window.KaelSEO && typeof window.KaelSEO.trackPurchase === 'function') {
                window.KaelSEO.trackPurchase(cleanOrderObj);
            }

            // Clear cart
            localStorage.removeItem(CART_KEY);
            localStorage.removeItem(PKG_KEY);
            localStorage.removeItem(PROMO_KEY);
            const pkgSuccessEl = document.getElementById('pkg-success-msg');
            if (pkgSuccessEl) pkgSuccessEl.style.display = 'none';
            syncCartUI();

            appEl.innerHTML = `
                <div class="kael-checkout-card text-center py-5">
                    <div class="mb-3" style="font-size:3.5rem; color:#25D366;"><i class="fas ${verifiedNow.isGiftCardOnly ? 'fa-gift' : 'fa-check-circle'}"></i></div>
                    <h2 class="fw-bold mb-2" style="color:#103C2B;">${verifiedNow.isGiftCardOnly ? tr('تم تسجيل طلب بطاقة الهدايا بنجاح! 🎁', 'Gift Card Order Placed Successfully! 🎁') : tr('تم استلام طلبك بنجاح! 🎉', 'Order Received Successfully! 🎉')}</h2>
                    <p class="text-muted mb-3">${tr('رقم الطلب الخاص بك:', 'Your Order Number:')} <strong style="color:#C5A059;" dir="ltr">#${escapeHtml(orderId)}</strong></p>
                    ${verifiedNow.hasGiftCards ? `
                    <div class="alert mx-auto mb-3 ${isEnLang() ? 'text-start' : 'text-end'}" style="max-width:520px; background:#F1F8F5; border:1px solid #C8E6C9; color:#103C2B; border-radius:14px;">
                        <div class="fw-bold mb-1"><i class="fas fa-envelope-open-text ms-1 text-success"></i> ${tr('تسليم كارت الهدايا عبر البريد الإلكتروني', 'Gift Card Email Delivery')}</div>
                        <div class="small mb-2">${tr('برجاء تأكيد الدفع معنا عبر واتساب بالأسفل، وسيتم إرسال الكارت بكود الخصم الخاص به فور التأكيد إلى:', 'Please confirm payment with us via WhatsApp below, and your gift card code will be emailed immediately once confirmed to:')}</div>
                        <ul class="small mb-0 ps-3">
                            ${giftCardDeliveries.map(d => {
                                const dDisp = getProductDisplayCopy({ id: d.itemId, name: d.itemName });
                                return d.mode === 'gift'
                                    ? `<li><strong>${escapeHtml(dDisp.name)} (×${d.qty})</strong> — ${tr('إهداء إلى', 'Gift to')} <strong>${escapeHtml(d.recipientName)}</strong> (<span dir="ltr">${escapeHtml(d.recipientEmail)}</span>)</li>`
                                    : `<li><strong>${escapeHtml(dDisp.name)} (×${d.qty})</strong> — ${tr('إرسال الكود لبريدك', 'Send code to your email')} (<span dir="ltr">${escapeHtml(d.buyerEmail)}</span>)</li>`;
                            }).join('')}
                        </ul>
                    </div>` : ''}
                    ${payMethod === 'instapay' ? `
                    <div class="alert alert-warning mx-auto mb-4" style="max-width:520px; border-radius:14px;">
                        <strong>${tr(`تعليمات الدفع (${verifiedNow.isGiftCardOnly ? 'إنستاباي / محفظة إلكترونية وتأكيد واتساب' : 'انستاباي / محفظة'}):`, `Payment Instructions (${verifiedNow.isGiftCardOnly ? 'InstaPay / E-Wallet & WhatsApp Confirmation' : 'InstaPay / E-Wallet'}):`)}</strong><br>
                        ${tr(`يرجى تحويل مبلغ <strong>${formatPrice(finalTotal)}</strong> عبر أحد الرقمين التاليين:`, `Please transfer <strong>${formatPrice(finalTotal)}</strong> to one of these numbers:`)}
                        ${buildTransferChannelsHtml()}
                        <small class="d-block mt-2">${tr(`ثم إرسال صورة التحويل وتأكيد الدفع عبر واتساب${verifiedNow.hasGiftCards ? ' لإصدار كود الكارت فوراً' : ''}.`, `Then send the transfer screenshot via WhatsApp${verifiedNow.hasGiftCards ? ' to issue your gift card code immediately' : ''}.`)}</small>
                    </div>` : ''}
                    <div class="d-flex justify-content-center gap-3 flex-wrap">
                        <a href="https://wa.me/${waNum}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-success px-4 py-2 fw-bold" style="border-radius:30px;">
                            <i class="fab fa-whatsapp ms-1"></i> ${verifiedNow.isGiftCardOnly ? tr('تأكيد الدفع عبر واتساب لإرسال الكارت', 'Confirm Payment on WhatsApp') : tr('إرسال الطلب على واتساب الآن', 'Send Order on WhatsApp Now')}
                        </a>
                        <a href="shop.html" class="btn btn-outline-dark px-4 py-2 fw-bold" style="border-radius:30px;">${tr('متابعة التسوق', 'Continue Shopping')}</a>
                    </div>
                </div>`;
        });
    }

    // ========== DATA BOOTSTRAP (Firebase Live + Reflow Fallback) ==========
    function renderAllPageViews() {
        renderHomeSections();
        renderShopCatalog();
        renderOffersCatalog();
        renderProductPage();
        renderCartPage();
    }

    function expandCatalogEntry(key, raw) {
        if (!raw || typeof raw !== 'object') return null;
        const mainImg = String(raw.image || '');
        const rawCols = Array.isArray(raw.colors) ? raw.colors : (raw.colors && typeof raw.colors === 'object' ? Object.values(raw.colors) : []);
        const resolvedCols = rawCols.map(c => {
            if (!c || typeof c !== 'object') return c;
            let img = String(c.image || '');
            if (img === '@main') img = mainImg;
            return { ...c, image: img, images: img ? [img] : [] };
        });
        resolvedCols.forEach(c => {
            if (c && typeof c.image === 'string' && c.image.startsWith('@c:')) {
                const refIdx = parseInt(c.image.slice(3), 10);
                const refImg = (resolvedCols[refIdx] && resolvedCols[refIdx].image) || '';
                c.image = refImg;
                c.images = refImg ? [refImg] : [];
            }
        });
        return normalizeProduct({
            ...raw,
            dbKey: raw.dbKey || key,
            _isCatalogStub: true,
            colors: resolvedCols,
            gallery: mainImg ? [mainImg] : []
        }, key);
    }

    function toCompactCatalogCache(list) {
        return (Array.isArray(list) ? list : []).filter(p => p && !p._isBuiltin).map(p => {
            const mainImg = p.image || '';
            const cols = (Array.isArray(p.colors) ? p.colors : []).map((c, ci) => {
                const cImg = (c && c.image) || '';
                let refImg = cImg;
                if (cImg && cImg === mainImg) refImg = '@main';
                else if (cImg) {
                    const prevIdx = (p.colors || []).findIndex((pc, pi) => pi < ci && pc && pc.image === cImg);
                    if (prevIdx >= 0) refImg = '@c:' + prevIdx;
                }
                return { name: c.name, hex: c.hex, price: c.price || null, stockQty: c.stockQty || 0, inStock: c.inStock !== false, image: refImg };
            });
            return {
                id: p.id,
                dbKey: p.dbKey || p.id,
                name: p.name,
                sku: p.sku || '',
                excerpt: p.excerpt || '',
                price: p.price,
                compareAtPrice: p.compareAtPrice || null,
                image: mainImg,
                colors: cols,
                sizes: p.sizes || [],
                categories: p.categories || [],
                inStock: p.inStock !== false,
                showStockCount: p.showStockCount === true,
                stockQty: p.stockQty,
                salesCount: p.salesCount || 0,
                isNew: Boolean(p.isNew),
                isFeatured: Boolean(p.isFeatured),
                onSale: Boolean(p.onSale),
                badge: p.badge || '',
                createdAt: p.createdAt || 0
            };
        }).filter(Boolean);
    }

    function openStoreIdb() {
        return new Promise((resolve, reject) => {
            if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function readCatalogFromIdb() {
        try {
            const db = await openStoreIdb();
            return await new Promise((resolve) => {
                const tx = db.transaction(IDB_STORE, 'readonly');
                const req = tx.objectStore(IDB_STORE).get('catalog_v3');
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        } catch (e) { return null; }
    }

    async function saveCatalogCache(list) {
        const compact = toCompactCatalogCache(list);
        try {
            const json = JSON.stringify(compact);
            if (json.length < 2400000) {
                localStorage.setItem(CACHE_KEY, json);
            } else {
                localStorage.removeItem(CACHE_KEY);
            }
        } catch (e) {
            try { localStorage.removeItem(CACHE_KEY); } catch (err) {}
        }
        try {
            const db = await openStoreIdb();
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(compact, 'catalog_v3');
        } catch (e) {}
    }

    function renderSkeletonPlaceholders() {
        const makeSkeleton = (count) => Array.from({ length: count }).map(() => `
            <div class="kael-skeleton-card">
                <div class="kael-skeleton-box" style="height:210px;width:100%;"></div>
                <div class="kael-skeleton-box" style="height:12px;width:45%;"></div>
                <div class="kael-skeleton-box" style="height:18px;width:85%;"></div>
                <div class="kael-skeleton-box" style="height:16px;width:40%;"></div>
                <div class="kael-skeleton-box" style="height:36px;width:100%;border-radius:25px;"></div>
            </div>`).join('');

        ['kael-new-arrivals', 'kael-best-sellers', 'kael-home-giftcards', 'kael-sale-products', 'kael-all-products', 'kael-shop-grid', 'kael-offers-grid'].forEach(gid => {
            const el = document.getElementById(gid);
            if (el && !el.children.length) el.innerHTML = makeSkeleton(gid.includes('shop') || gid.includes('offers') ? 8 : (gid === 'kael-home-giftcards' ? 3 : 4));
        });
    }

    function applyCatalogIndexMap(catalogMap) {
        if (!catalogMap || typeof catalogMap !== 'object') return false;
        const fullById = new Map();
        state.products.forEach(p => {
            if (p && !p._isCatalogStub) fullById.set(String(p.id), p);
        });
        const nextList = Object.entries(catalogMap)
            .map(([k, raw]) => {
                const stub = expandCatalogEntry(k, raw);
                if (!stub) return null;
                return fullById.get(String(stub.id)) || stub;
            })
            .filter(Boolean);
        if (!nextList.length) return false;
        state.products = mergeBuiltinCatalogItems(nextList);
        state.usingCatalogIndex = true;
        state.loaded = true;
        state.source = 'firebase-catalog';
        renderAllPageViews();
        saveCatalogCache(state.products);
        return true;
    }

    async function loadSingleProductDetail(id, dbKey) {
        const targetId = String(id || '').trim();
        if (!targetId) return;
        const builtinGc = BUILTIN_GIFT_CARDS.find(gc => String(gc.id) === targetId);
        if (builtinGc && String(dbKey || targetId).trim() === targetId) {
            if (!state.products.some(p => String(p.id) === targetId)) {
                state.products = mergeBuiltinCatalogItems(state.products);
                state.loaded = true;
            }
            renderProductPage();
            return;
        }
        const keyToFetch = String(dbKey || targetId).trim();
        if (state.fetchingDetailKeys.has(keyToFetch)) return;
        state.fetchingDetailKeys.add(keyToFetch);
        try {
            const resp = await fetch(`${RTDB_BASE}/products/${encodeURIComponent(keyToFetch)}.json`);
            if (!resp.ok) return;
            const raw = await resp.json();
            if (!raw || typeof raw !== 'object') return;
            const full = normalizeProduct(raw, keyToFetch);
            if (!full) return;
            full._isCatalogStub = false;
            state.fetchedDetailIds.add(targetId);
            state.fetchedDetailIds.add(String(full.id));
            const idx = state.products.findIndex(p => String(p.id) === String(full.id));
            if (idx >= 0) state.products[idx] = full;
            else state.products.push(full);
            state.loaded = true;
            renderProductPage();
        } catch (e) {}
        finally {
            state.fetchingDetailKeys.delete(keyToFetch);
        }
    }

    async function fetchReflowFallback() {
        const pid = (typeof LylixConfig !== 'undefined' && LylixConfig.reflowProjectID) || '1911270116';
        try {
            const resp = await fetch(`https://api.reflowhq.com/v2/projects/${pid}/products?perpage=50`);
            const json = await resp.json();
            const rawList = Array.isArray(json.data) ? json.data : [];
            const normalized = rawList.map(r => normalizeProduct(r)).filter(Boolean);
            if (normalized.length) {
                state.products = mergeBuiltinCatalogItems(normalized);
                state.loaded = true;
                state.source = 'reflow-fallback';
                saveCatalogCache(state.products);
            } else if (!state.loaded) {
                state.products = mergeBuiltinCatalogItems([]);
                state.loaded = true;
            }
        } catch (e) {}
        renderAllPageViews();
    }

    async function initDataLayer() {
        try { localStorage.removeItem(LEGACY_CACHE_KEY); localStorage.removeItem('kael_catalog_cache_v2'); } catch (e) {}

        try {
            const savedSec = JSON.parse(localStorage.getItem(HOME_SECTIONS_KEY));
            if (savedSec && typeof savedSec === 'object') {
                state.storeSettings.homeSectionOrder = normalizeHomeSectionOrder(savedSec.order);
                state.storeSettings.homeSectionHidden = (savedSec.hidden && typeof savedSec.hidden === 'object') ? savedSec.hidden : {};
                applyHomeSectionOrder();
            }
        } catch (e) {}

        try {
            const savedShip = JSON.parse(localStorage.getItem(SHIPPING_CACHE_KEY));
            if (savedShip && typeof savedShip === 'object') {
                state.storeSettings.shippingConfig = normalizeShippingConfig(savedShip);
            }
        } catch (e) {}

        let hydratedFromCache = false;
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
            if (Array.isArray(cached) && cached.length) {
                state.products = mergeBuiltinCatalogItems(cached.map(p => expandCatalogEntry(p.dbKey || p.id, p)).filter(Boolean));
                if (state.products.length) {
                    hydratedFromCache = true;
                    state.loaded = true;
                    renderAllPageViews();
                }
            }
        } catch (e) {}

        if (!hydratedFromCache) {
            renderSkeletonPlaceholders();
            readCatalogFromIdb().then(idbList => {
                if (!state.loaded && Array.isArray(idbList) && idbList.length) {
                    state.products = mergeBuiltinCatalogItems(idbList.map(p => expandCatalogEntry(p.dbKey || p.id, p)).filter(Boolean));
                    if (state.products.length) {
                        hydratedFromCache = true;
                        state.loaded = true;
                        renderAllPageViews();
                    }
                }
            });
        }

        // On product.html, start fetching the single product immediately at t=0ms
        const pdWrap = document.getElementById('kael-product-detail');
        if (pdWrap) {
            const pdId = new URLSearchParams(window.location.search).get('id');
            if (pdId) loadSingleProductDetail(pdId, pdId);
        }

        // Fast REST fetch of store_settings (contains homeSectionOrder + lightweight catalogIndex)
        let fastSettingsApplied = false;
        try {
            const sResp = await fetch(`${RTDB_BASE}/store_settings.json`);
            if (sResp.ok) {
                const sv = await sResp.json();
                if (sv && typeof sv === 'object') {
                    if (sv.instapayPhone) state.storeSettings.instapayPhone = sv.instapayPhone;
                    if (sv.walletPhone) state.storeSettings.walletPhone = sv.walletPhone;
                    if (sv.transferPhone) state.storeSettings.transferPhone = sv.transferPhone;
                    if (sv.shippingConfig) {
                        state.storeSettings.shippingConfig = normalizeShippingConfig(sv.shippingConfig);
                        try { localStorage.setItem(SHIPPING_CACHE_KEY, JSON.stringify(state.storeSettings.shippingConfig)); } catch (err) {}
                    }
                    if (sv.homeSectionOrder || sv.homeSectionHidden) {
                        state.storeSettings.homeSectionOrder = normalizeHomeSectionOrder(sv.homeSectionOrder);
                        state.storeSettings.homeSectionHidden = (sv.homeSectionHidden && typeof sv.homeSectionHidden === 'object') ? sv.homeSectionHidden : {};
                        applyHomeSectionOrder();
                        try {
                            localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify({
                                order: state.storeSettings.homeSectionOrder,
                                hidden: state.storeSettings.homeSectionHidden
                            }));
                        } catch (err) {}
                    }
                    if (sv.catalogIndex && applyCatalogIndexMap(sv.catalogIndex)) {
                        fastSettingsApplied = true;
                    }
                }
            }
        } catch (e) {}

        // If catalogIndex is not yet generated in DB, fetch /products.json via fast REST directly without waiting for Firebase SDK
        if (!fastSettingsApplied) {
            try {
                const pResp = await fetch(`${RTDB_BASE}/products.json`);
                if (pResp.ok) {
                    const val = await pResp.json();
                    if (val && typeof val === 'object') {
                        const list = Object.entries(val).map(([k, v]) => normalizeProduct(v, k)).filter(Boolean);
                        if (list.length) {
                            state.products = mergeBuiltinCatalogItems(list);
                            state.loaded = true;
                            state.source = 'firebase-rest';
                            renderAllPageViews();
                            saveCatalogCache(state.products);
                        }
                    }
                }
            } catch (e) {}
        }

        try {
            const fa = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
            const fd = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js');
            let app;
            try { app = fa.initializeApp(FIREBASE_CFG, 'kaelStoreApp'); } catch (e) { app = fa.getApp('kaelStoreApp'); }
            const db = fd.getDatabase(app);
            state.fbMod = { db, ref: fd.ref, set: fd.set };

            fd.onValue(fd.ref(db, 'promo_codes'), snap => {
                const v = snap.val();
                state.promoCodes = v ? Object.values(v) : [];
                state.promoCodesLoaded = true;
                if (document.getElementById('kael-cart-app')) renderCartPage();
            }, () => {});

            fd.onValue(fd.ref(db, 'lucky_wheel'), snap => {
                const d = snap.val();
                state.wheelPrizes = Array.isArray(d) ? d : (d ? Object.values(d) : []);
                state.wheelPrizesLoaded = true;
                if (document.getElementById('kael-cart-app')) renderCartPage();
            }, () => {});

            // Security: Do NOT subscribe to the entire gift_cards or gift_card_redemptions nodes
            // in public browsers. Only verify the visitor's own applied code individually.
            if (document.getElementById('kael-cart-app')) {
                const storedPromo = getAppliedPromo();
                if (storedPromo && storedPromo.kind === 'giftcard' && storedPromo.code) {
                    resolveCodeLive(storedPromo.code).then(res => {
                        if (!res.ok) {
                            localStorage.removeItem(PROMO_KEY);
                        } else if (res.applied && res.applied.kind === 'giftcard') {
                            localStorage.setItem(PROMO_KEY, JSON.stringify(res.applied));
                        }
                        if (document.getElementById('kael-cart-app')) renderCartPage();
                    }).catch(() => {});
                }
            }

            fd.onValue(fd.ref(db, 'store_settings'), snap => {
                const v = snap.val();
                if (v && v.instapayPhone) state.storeSettings.instapayPhone = v.instapayPhone;
                if (v && v.walletPhone) state.storeSettings.walletPhone = v.walletPhone;
                if (v && v.transferPhone) state.storeSettings.transferPhone = v.transferPhone;
                if (v && v.shippingConfig) {
                    state.storeSettings.shippingConfig = normalizeShippingConfig(v.shippingConfig);
                    try { localStorage.setItem(SHIPPING_CACHE_KEY, JSON.stringify(state.storeSettings.shippingConfig)); } catch (err) {}
                }
                if (v && (v.homeSectionOrder || v.homeSectionHidden)) {
                    state.storeSettings.homeSectionOrder = normalizeHomeSectionOrder(v.homeSectionOrder);
                    state.storeSettings.homeSectionHidden = (v.homeSectionHidden && typeof v.homeSectionHidden === 'object') ? v.homeSectionHidden : {};
                    applyHomeSectionOrder();
                    try {
                        localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify({
                            order: state.storeSettings.homeSectionOrder,
                            hidden: state.storeSettings.homeSectionHidden
                        }));
                    } catch (err) {}
                }
                if (v && v.catalogIndex) {
                    applyCatalogIndexMap(v.catalogIndex);
                }
                if (document.getElementById('kael-cart-app')) renderCartPage();
            }, () => {});

            // Only attach heavy full /products listener if lightweight catalogIndex isn't available yet
            if (!state.usingCatalogIndex) {
                fd.onValue(fd.ref(db, 'products'), snap => {
                    if (state.usingCatalogIndex) return;
                    const val = snap.val();
                    if (val && typeof val === 'object') {
                        const list = Object.entries(val)
                            .map(([k, v]) => normalizeProduct(v, k))
                            .filter(Boolean);
                        if (list.length) {
                            state.products = mergeBuiltinCatalogItems(list);
                            state.loaded = true;
                            state.source = 'firebase';
                            renderAllPageViews();
                            saveCatalogCache(state.products);
                            return;
                        }
                    }
                    if (!state.loaded) fetchReflowFallback();
                }, () => {
                    if (!state.loaded) fetchReflowFallback();
                });
            }
        } catch (e) {
            if (!state.loaded) fetchReflowFallback();
        }
    }

    document.addEventListener('DOMContentLoaded', function() {
        initHeaderCartWidgets();
        if (!/kael-portal|kael-packaging|kael-setup/i.test(window.location.pathname)) {
            initDataLayer();
        }
    });

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('kael:langchange', function() {
            renderAllPageViews();
            syncCartUI();
        });
    }

    window.KaelStore = {
        getCart,
        addToCart,
        updateCartQty,
        removeFromCart,
        showToast,
        refreshCartPage: renderCartPage,
        refreshLanguage: () => { renderAllPageViews(); syncCartUI(); },
        getProducts: () => state.products
    };
})();

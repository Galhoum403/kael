// ============================================================
// KAEL STOREFRONT SEO, STRUCTURED DATA & GA4 ANALYTICS ENGINE
// Keeps all tracking config strictly in code (zero portal exposure)
// ============================================================
(function (global) {
    'use strict';

    const pathname = (global.location && global.location.pathname) || '';
    if (/kael-portal|kael-packaging|kael-setup/i.test(pathname)) {
        global.KaelSEO = {
            trackEvent: () => {},
            trackViewItem: () => {},
            trackViewItemList: () => {},
            trackAddToCart: () => {},
            trackRemoveFromCart: () => {},
            trackBeginCheckout: () => {},
            trackPurchase: () => {},
            trackSearch: () => {},
            trackLead: () => {},
            updateProductSeo: () => {},
            updateShopSeo: () => {}
        };
        return;
    }

    const cfg = (typeof LylixConfig !== 'undefined' && LylixConfig) ? LylixConfig : {};
    const seoCfg = (cfg && cfg.seo && typeof cfg.seo === 'object') ? cfg.seo : {};
    const SITE_URL = String(cfg.siteUrl || 'https://kael-egy.com').replace(/\/+$/, '');
    const DEFAULT_IMG = SITE_URL + '/assets/img/og-share.jpg';

    let gaInitialized = false;
    let clarityInitialized = false;
    let lastViewedItemId = '';
    let lastViewedListKey = '';
    let lastBeginCheckoutSig = '';

    function getCurrentLang() {
        if (global.KaelI18n && typeof global.KaelI18n.getLang === 'function') {
            return global.KaelI18n.getLang();
        }
        return (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('lang') === 'en') ? 'en' : 'ar';
    }

    function absUrl(raw) {
        const s = String(raw || '').trim();
        if (!s) return DEFAULT_IMG;
        if (/^data:/i.test(s)) return DEFAULT_IMG;
        if (/^https?:\/\//i.test(s)) return s;
        if (s.startsWith('//')) return 'https:' + s;
        return SITE_URL + '/' + s.replace(/^\/+/, '');
    }

    // 1. Google Search Console Verification Meta Tag
    function ensureSiteVerificationMeta() {
        const raw = String(seoCfg.googleSiteVerification || '').trim();
        if (!raw || typeof document === 'undefined' || !document.head) return;
        const m = /content=["']([^"']+)["']/i.exec(raw);
        const token = m ? m[1].trim() : raw;
        if (!token) return;
        let meta = document.querySelector('meta[name="google-site-verification"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'google-site-verification');
            document.head.appendChild(meta);
        }
        meta.setAttribute('content', token);
    }

    // 2. Google Analytics 4 (gtag.js) Loader
    function ensureGA4() {
        if (gaInitialized || typeof document === 'undefined' || !document.head) return;
        const id = String(seoCfg.ga4MeasurementId || '').trim();
        if (!/^G-[A-Z0-9]+$/i.test(id)) return;
        gaInitialized = true;

        global.dataLayer = global.dataLayer || [];
        const hasInlineBoot = Boolean(global.__kaelGaBootstrapped);
        if (typeof global.gtag !== 'function') {
            global.gtag = function () { global.dataLayer.push(arguments); };
        }
        if (!hasInlineBoot) {
            global.gtag('js', new Date());
            global.gtag('config', id, {
                send_page_view: false,
                anonymize_ip: true
            });
        }

        const existingScript = document.querySelector('script[src*="googletagmanager.com/gtag/js"]');
        if (!existingScript) {
            const s = document.createElement('script');
            s.async = true;
            s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
            document.head.appendChild(s);
        }

        // Initial page_view with language dimension
        global.gtag('event', 'page_view', {
            page_title: document.title || 'Kael Store',
            page_location: global.location ? global.location.href : SITE_URL,
            page_path: pathname || '/',
            language: getCurrentLang()
        });
    }

    // 3. Optional Microsoft Clarity Loader (Behavior Heatmaps & Session Insights)
    function ensureClarity() {
        if (clarityInitialized || typeof document === 'undefined' || !document.head) return;
        const cid = String(seoCfg.clarityId || '').trim();
        if (!/^[a-z0-9]{6,20}$/i.test(cid)) return;
        clarityInitialized = true;
        if (typeof global.clarity === 'function' || document.querySelector('script[src*="clarity.ms/tag/"]')) return;
        (function (c, l, a, r, i, t, y) {
            c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
            t = l.createElement(r);
            t.async = 1;
            t.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(i);
            y = l.getElementsByTagName(r)[0];
            if (y && y.parentNode) y.parentNode.insertBefore(t, y);
            else document.head.appendChild(t);
        })(global, document, 'clarity', 'script', cid);
    }

    function trackEvent(eventName, params) {
        if (!eventName || typeof global.gtag !== 'function' || !gaInitialized) return;
        try {
            global.gtag('event', eventName, Object.assign({
                language: getCurrentLang()
            }, params || {}));
        } catch (e) {}
    }

    function toGa4Item(item, index) {
        const cats = Array.isArray(item.categories) ? item.categories : [];
        const variantParts = [item.color, item.size].filter(Boolean);
        return {
            item_id: String(item.id || item.sku || item.name || 'item'),
            item_name: String(item.name || 'Kael Product').slice(0, 120),
            item_brand: 'Kael Store',
            item_category: cats[0] ? String(cats[0]) : (item.isGiftCard ? 'Gift Cards' : 'Gifts'),
            item_variant: variantParts.join(' / ') || undefined,
            price: Number(item.price || 0),
            quantity: Math.max(1, Number(item.qty || 1)),
            index: typeof index === 'number' ? index : undefined
        };
    }

    function trackViewItem(product, resolvedState) {
        if (!product || !product.id) return;
        const pid = String(product.id);
        if (lastViewedItemId === pid) return;
        lastViewedItemId = pid;
        const price = resolvedState && resolvedState.price != null ? Number(resolvedState.price) : Number(product.price || 0);
        const variant = [
            resolvedState && resolvedState.activeColor && resolvedState.activeColor.name,
            resolvedState && resolvedState.activeSize && resolvedState.activeSize.name
        ].filter(Boolean).join(' / ');
        trackEvent('view_item', {
            currency: 'EGP',
            value: price,
            items: [{
                item_id: pid,
                item_name: String(product.name || '').slice(0, 120),
                item_brand: 'Kael Store',
                item_category: (Array.isArray(product.categories) && product.categories[0]) ? String(product.categories[0]) : 'Gifts',
                item_variant: variant || undefined,
                price: price,
                quantity: 1
            }]
        });
    }

    function trackViewItemList(listId, listName, products) {
        if (!Array.isArray(products) || !products.length) return;
        const key = String(listId || '') + ':' + products.length;
        if (lastViewedListKey === key) return;
        lastViewedListKey = key;
        trackEvent('view_item_list', {
            item_list_id: String(listId || 'catalog'),
            item_list_name: String(listName || 'Store Catalog'),
            items: products.slice(0, 12).map((p, idx) => toGa4Item(p, idx))
        });
    }

    function trackAddToCart(item, qty) {
        if (!item) return;
        const q = Math.max(1, Number(qty || item.qty || 1));
        const unitPrice = Number(item.price || 0);
        trackEvent('add_to_cart', {
            currency: 'EGP',
            value: unitPrice * q,
            items: [toGa4Item(Object.assign({}, item, { qty: q }))]
        });
    }

    function trackRemoveFromCart(item) {
        if (!item) return;
        const q = Math.max(1, Number(item.qty || 1));
        trackEvent('remove_from_cart', {
            currency: 'EGP',
            value: Number(item.price || 0) * q,
            items: [toGa4Item(item)]
        });
    }

    function trackBeginCheckout(pricing) {
        if (!pricing || !Array.isArray(pricing.cart) || !pricing.cart.length) return;
        const sig = pricing.cart.map(x => `${x.id}:${x.qty || 1}`).join('|') + ':' + pricing.total;
        if (lastBeginCheckoutSig === sig) return;
        lastBeginCheckoutSig = sig;
        trackEvent('begin_checkout', {
            currency: 'EGP',
            value: Number(pricing.total || 0),
            coupon: pricing.promo ? String(pricing.promo.code || '') : undefined,
            items: pricing.cart.map((it, idx) => toGa4Item(it, idx))
        });
    }

    function trackPurchase(orderObj) {
        if (!orderObj || !orderObj.id) return;
        const items = Array.isArray(orderObj.items) ? orderObj.items : [];
        trackEvent('purchase', {
            transaction_id: String(orderObj.id),
            currency: 'EGP',
            value: Number(orderObj.total || 0),
            shipping: Number(orderObj.shippingFee || 0),
            coupon: orderObj.promoCode ? String(orderObj.promoCode) : undefined,
            items: items.map((it, idx) => toGa4Item(it, idx))
        });
    }

    function trackSearch(term) {
        const clean = String(term || '').trim();
        if (!clean) return;
        trackEvent('search', { search_term: clean.slice(0, 100) });
    }

    function trackLead(source, label) {
        trackEvent('generate_lead', {
            lead_source: String(source || 'website'),
            event_label: String(label || '')
        });
    }

    // 4. Dynamic Meta Tags + Canonical + JSON-LD Helper
    function setMetaTag(attrName, attrVal, content) {
        if (typeof document === 'undefined' || !document.head || content == null) return;
        const selector = `meta[${attrName}="${attrVal}"]`;
        let el = document.head.querySelector(selector);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute(attrName, attrVal);
            document.head.appendChild(el);
        }
        el.setAttribute('content', String(content));
    }

    function setCanonicalUrl(url) {
        if (typeof document === 'undefined' || !document.head || !url) return;
        let link = document.head.querySelector('link[rel="canonical"]');
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('rel', 'canonical');
            document.head.appendChild(link);
        }
        link.setAttribute('href', String(url));
    }

    function setJsonLd(id, payload) {
        if (typeof document === 'undefined' || !document.head || !payload) return;
        let scriptEl = document.getElementById(id);
        if (!scriptEl) {
            scriptEl = document.createElement('script');
            scriptEl.id = id;
            scriptEl.type = 'application/ld+json';
            document.head.appendChild(scriptEl);
        }
        scriptEl.textContent = JSON.stringify(payload);
    }

    function updateMetaBundle(opts) {
        if (!opts || typeof document === 'undefined') return;
        if (opts.title) document.title = opts.title;
        if (opts.description) setMetaTag('name', 'description', opts.description);
        if (opts.canonicalUrl) setCanonicalUrl(opts.canonicalUrl);
        if (opts.title) {
            setMetaTag('property', 'og:title', opts.title);
            setMetaTag('name', 'twitter:title', opts.title);
        }
        if (opts.description) {
            setMetaTag('property', 'og:description', opts.description);
            setMetaTag('name', 'twitter:description', opts.description);
        }
        if (opts.canonicalUrl) setMetaTag('property', 'og:url', opts.canonicalUrl);
        if (opts.ogImage) {
            setMetaTag('property', 'og:image', opts.ogImage);
            setMetaTag('name', 'twitter:image', opts.ogImage);
        }
        if (opts.ogType) setMetaTag('property', 'og:type', opts.ogType);
        setMetaTag('property', 'og:locale', getCurrentLang() === 'en' ? 'en_US' : 'ar_EG');
        if (opts.structuredData) {
            setJsonLd(opts.ldJsonId || 'kael-dynamic-ldjson', opts.structuredData);
        }
    }

    function updateProductSeo(product, displayCopy, resolvedState, categoryLabel) {
        if (!product || !product.id) return;
        const isEn = getCurrentLang() === 'en';
        const name = (displayCopy && displayCopy.name) ? displayCopy.name : product.name;
        const rawDesc = (displayCopy && (displayCopy.excerpt || displayCopy.description)) || product.excerpt || product.description || '';
        const cleanDesc = String(rawDesc).replace(/\s+/g, ' ').trim();
        const priceNum = resolvedState && resolvedState.price != null ? Number(resolvedState.price) : Number(product.price || 0);
        const inStock = resolvedState ? Boolean(resolvedState.inStock) : (product.inStock !== false);
        const canonical = `${SITE_URL}/product?id=${encodeURIComponent(String(product.id))}`;
        const rawImages = [resolvedState && resolvedState.image, product.image].concat(Array.isArray(product.gallery) ? product.gallery : []).filter(Boolean);
        const schemaImages = Array.from(new Set(rawImages.map(absUrl))).slice(0, 5);
        const primaryImg = schemaImages[0] || DEFAULT_IMG;

        const title = isEn
            ? `${name} | Buy Online at Kael Store Egypt`
            : `${name} | اطلب أونلاين من متجر Kael`;
        const metaDesc = cleanDesc
            ? cleanDesc.slice(0, 155)
            : (isEn
                ? `Shop ${name} (${priceNum} EGP) with luxury gift packaging and fast shipping across Egypt from Kael Store.`
                : `اطلب ${name} بسعر ${priceNum} ج.م مع تغليف هدايا فاخر وشحن سريع لجميع محافظات مصر من متجر Kael.`);

        const catLink = (Array.isArray(product.categories) && product.categories[0])
            ? `${SITE_URL}/shop?category=${encodeURIComponent(product.categories[0])}`
            : `${SITE_URL}/shop`;

        const structuredData = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'Product',
                    name: name,
                    image: schemaImages,
                    description: metaDesc,
                    sku: product.sku || String(product.id),
                    brand: {
                        '@type': 'Brand',
                        name: 'Kael Store'
                    },
                    category: categoryLabel || (isEn ? 'Luxury Gifts' : 'هدايا فاخرة'),
                    offers: {
                        '@type': 'Offer',
                        url: canonical,
                        priceCurrency: 'EGP',
                        price: priceNum.toFixed(2),
                        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                        itemCondition: 'https://schema.org/NewCondition',
                        seller: {
                            '@type': 'Organization',
                            name: 'Kael Store'
                        }
                    }
                },
                {
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        { '@type': 'ListItem', position: 1, name: isEn ? 'Home' : 'الرئيسية', item: SITE_URL + '/' },
                        { '@type': 'ListItem', position: 2, name: categoryLabel || (isEn ? 'Shop' : 'تسوق الآن'), item: catLink },
                        { '@type': 'ListItem', position: 3, name: name, item: canonical }
                    ]
                }
            ]
        };

        updateMetaBundle({
            title,
            description: metaDesc,
            canonicalUrl: canonical,
            ogImage: primaryImg,
            ogType: 'product',
            structuredData,
            ldJsonId: 'kael-product-ldjson'
        });
    }

    function updateShopSeo(opts) {
        if (!opts) return;
        const isEn = getCurrentLang() === 'en';
        const heading = String(opts.heading || '').trim();
        const catParam = String(opts.categoryParam || '').trim();
        const sectionParam = String(opts.sectionParam || '').trim();
        const searchTerm = String(opts.searchTerm || '').trim();
        const items = Array.isArray(opts.products) ? opts.products : [];

        // Keep canonical clean for primary shop / single category / primary section; avoid indexing arbitrary search queries
        let canonical = `${SITE_URL}/shop`;
        if (catParam && !searchTerm) {
            canonical = `${SITE_URL}/shop?category=${encodeURIComponent(catParam)}`;
        } else if (sectionParam && !searchTerm) {
            canonical = `${SITE_URL}/shop?section=${encodeURIComponent(sectionParam)}`;
        }

        const label = heading || (isEn ? 'All Products' : 'جميع المنتجات');
        const title = searchTerm
            ? (isEn ? `Search: ${searchTerm} | Kael Store` : `نتائج البحث: ${searchTerm} | متجر Kael`)
            : (isEn ? `${label} | Kael Store Luxury Gifts Egypt` : `${label} | متجر Kael للهدايا الفاخرة`);
        const description = isEn
            ? `Browse ${label} at Kael Store Egypt — luxury watches, wallets, accessories, gift boxes & digital gift cards with fast Egypt-wide shipping.`
            : `تسوق قسم ${label} من متجر Kael في مصر — ساعات فاخرة، محافظ، عطور، بوكسات هدايا وبطاقات هدايا بتغليف فاخر وشحن لجميع المحافظات.`;

        const structuredData = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'CollectionPage',
                    name: label,
                    description: description,
                    url: canonical,
                    isPartOf: { '@type': 'WebSite', name: 'Kael Store', url: SITE_URL + '/' },
                    mainEntity: {
                        '@type': 'ItemList',
                        numberOfItems: items.length,
                        itemListElement: items.slice(0, 12).map((p, idx) => ({
                            '@type': 'ListItem',
                            position: idx + 1,
                            url: `${SITE_URL}/product?id=${encodeURIComponent(String(p.id))}`,
                            name: String(p.name || '')
                        }))
                    }
                },
                {
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        { '@type': 'ListItem', position: 1, name: isEn ? 'Home' : 'الرئيسية', item: SITE_URL + '/' },
                        { '@type': 'ListItem', position: 2, name: label, item: canonical }
                    ]
                }
            ]
        };

        updateMetaBundle({
            title,
            description,
            canonicalUrl: canonical,
            ogType: 'website',
            structuredData,
            ldJsonId: 'kael-shop-ldjson'
        });
    }

    // Bind lightweight lead tracking on WhatsApp / Contact / Partner CTAs cleanly via delegation
    function bindLeadListeners() {
        if (typeof document === 'undefined') return;
        document.addEventListener('click', function (e) {
            const a = e.target && e.target.closest ? e.target.closest('a[href*="wa.me/"]') : null;
            if (a) {
                trackLead('whatsapp', a.id || (global.location && global.location.pathname) || 'whatsapp');
            }
        });
        document.addEventListener('submit', function (e) {
            const form = e.target;
            if (!form || !form.id) return;
            if (form.id === 'contactForm') trackLead('contact_form', 'contact');
            else if (form.id === 'partnerForm') trackLead('partner_form', 'partners');
        });
        if (typeof global.addEventListener === 'function') {
            global.addEventListener('kael:langchange', function (ev) {
                const lang = (ev && ev.detail && ev.detail.lang) || getCurrentLang();
                setMetaTag('property', 'og:locale', lang === 'en' ? 'en_US' : 'ar_EG');
                trackEvent('language_switch', { language: lang });
            });
        }
    }

    ensureSiteVerificationMeta();
    ensureGA4();
    ensureClarity();
    bindLeadListeners();

    global.KaelSEO = {
        trackEvent,
        trackViewItem,
        trackViewItemList,
        trackAddToCart,
        trackRemoveFromCart,
        trackBeginCheckout,
        trackPurchase,
        trackSearch,
        trackLead,
        updateMetaBundle,
        updateProductSeo,
        updateShopSeo
    };
})(typeof window !== 'undefined' ? window : globalThis);

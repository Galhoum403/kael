// ==========================================
// KAEL STOREFRONT ENGINE (Shopify-Style)
// Powered by Firebase Realtime DB + Reflow JSON Fallback
// ==========================================

(function() {
    'use strict';

    const CART_KEY = 'kael_cart';
    const PKG_KEY = 'kael_packaging_selection';
    const PROMO_KEY = 'kael_applied_promo';
    const CACHE_KEY = 'kael_products_cache_v1';

    const FIREBASE_CFG = {
        apiKey: 'AIzaSyDuynSBIWoQYcuyRYEjXEZ8qhnbMMU0pfE',
        authDomain: 'kael-85f70.firebaseapp.com',
        databaseURL: 'https://kael-85f70-default-rtdb.firebaseio.com',
        projectId: 'kael-85f70'
    };

    const state = {
        products: [],
        promoCodes: [],
        storeSettings: {
            transferPhone: (typeof LylixConfig !== 'undefined' && LylixConfig.transferNumber) ? LylixConfig.transferNumber : '0111 311 9058'
        },
        loaded: false,
        source: 'init',
        fbMod: null
    };

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str == null ? '' : String(str);
        return div.innerHTML;
    }

    function formatPrice(val) {
        const num = Number(val) || 0;
        return num.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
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
        return names[String(id)] || '';
    }

    // Normalize both Firebase product objects and Reflow API product objects
    function normalizeProduct(raw, idFallback) {
        if (!raw || raw.isHidden === true || raw.is_hidden === true) return null;

        // Reflow product format detection (cents integer + object === 'product')
        const isReflow = raw.object === 'product';
        const price = isReflow ? ((Number(raw.price) || 0) / 100) : (Number(raw.price) || 0);

        let compareAt = 0;
        if (isReflow) {
            if (raw.on_sale && raw.on_sale.enabled && raw.on_sale.original_price) {
                compareAt = (Number(raw.on_sale.original_price) || 0) / 100;
            }
        } else {
            compareAt = Number(raw.compareAtPrice || raw.originalPrice || 0);
        }

        let mainImg = 'assets/img/logo.png';
        let gallery = [];
        if (isReflow) {
            mainImg = (raw.image && (raw.image.md || raw.image.lg || raw.image.sm)) || mainImg;
            if (Array.isArray(raw.media)) {
                gallery = raw.media
                    .map(m => m && m.src && (m.src.lg || m.src.md || m.src.sm))
                    .filter(Boolean);
            }
        } else {
            mainImg = raw.image || mainImg;
            if (Array.isArray(raw.gallery)) gallery = raw.gallery.filter(Boolean);
            else if (typeof raw.gallery === 'string' && raw.gallery.trim()) {
                gallery = raw.gallery.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
            }
        }
        if (mainImg && !gallery.includes(mainImg)) gallery.unshift(mainImg);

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
            : raw.inStock !== false && (raw.stockQty === undefined || raw.stockQty === '' || Number(raw.stockQty) > 0);

        const discountPct = calcDiscount(price, compareAt);
        const onSale = Boolean(raw.onSale) || discountPct > 0 || cats.includes('52135929');
        const isNew = Boolean(raw.isNew) || cats.includes('74607950');
        const isFeatured = Boolean(raw.isFeatured) || cats.includes('52135929');

        return {
            id: String(raw.id || idFallback || Date.now()),
            name: String(raw.name || 'منتج بدون اسم').trim(),
            excerpt: String(raw.excerpt || '').trim(),
            description: String(raw.description || raw.excerpt || '').trim(),
            price: price,
            compareAtPrice: compareAt > price ? compareAt : 0,
            discountPct: discountPct,
            image: mainImg,
            gallery: gallery.length ? gallery : [mainImg],
            categories: cats,
            inStock: inStock,
            stockQty: raw.stockQty !== undefined && raw.stockQty !== '' ? Number(raw.stockQty) : null,
            isNew: isNew,
            isFeatured: isFeatured,
            onSale: onSale,
            badge: String(raw.badge || '').trim(),
            sku: String(raw.sku || '').trim(),
            createdAt: Number(raw.createdAt) || 0
        };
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

    function addToCart(product, qty) {
        if (!product || !product.inStock) return;
        const addQty = Math.max(1, parseInt(qty, 10) || 1);
        const cart = getCart();
        const idx = cart.findIndex(x => String(x.id) === String(product.id));
        if (idx >= 0) {
            cart[idx].qty = (cart[idx].qty || 1) + addQty;
            cart[idx].price = product.price;
            cart[idx].image = product.image;
            cart[idx].name = product.name;
        } else {
            cart.push({
                id: String(product.id),
                name: product.name,
                price: product.price,
                image: product.image,
                qty: addQty
            });
        }
        saveCart(cart);
        showToast('تمت إضافة "' + product.name + '" إلى عربة التسوق');
    }

    function updateCartQty(productId, delta) {
        let cart = getCart();
        const idx = cart.findIndex(x => String(x.id) === String(productId));
        if (idx < 0) return;
        cart[idx].qty = (cart[idx].qty || 1) + delta;
        if (cart[idx].qty <= 0) cart.splice(idx, 1);
        saveCart(cart);
        if (document.getElementById('kael-cart-app')) renderCartPage();
    }

    function removeFromCart(productId) {
        const cart = getCart().filter(x => String(x.id) !== String(productId));
        saveCart(cart);
        if (document.getElementById('kael-cart-app')) renderCartPage();
    }

    function showToast(msg) {
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                toast: true,
                position: 'bottom-start',
                icon: 'success',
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
                <button type="button" class="kael-cart-toggler" aria-label="عربة التسوق">
                    <span class="kael-cart-icon"></span>
                    <span class="kael-cart-label">عربتي</span>
                    <span class="qty kael-cart-count">0</span>
                </button>
                <div class="kael-cart-dropdown" dir="rtl">
                    <div class="kael-cart-dd-header">
                        <span><i class="fas fa-shopping-bag ms-1" style="color:var(--kael-gold,#C5A059);"></i> سلة المشتريات</span>
                        <span class="badge bg-dark kael-dd-count-text">0</span>
                    </div>
                    <div class="kael-cart-dd-items"></div>
                    <div class="kael-cart-dd-footer"></div>
                </div>`;
        });

        document.querySelectorAll('.kael-cart-wrapper .kael-cart-toggler').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const dd = btn.parentElement.querySelector('.kael-cart-dropdown');
                if (!dd) return;
                const willOpen = !dd.classList.contains('open');
                document.querySelectorAll('.kael-cart-dropdown.open').forEach(x => x.classList.remove('open'));
                if (willOpen) dd.classList.add('open');
            });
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
        document.querySelectorAll('.kael-dd-count-text').forEach(el => {
            el.textContent = totalQty + ' قطعة';
        });

        document.querySelectorAll('.kael-cart-dropdown').forEach(dd => {
            const listEl = dd.querySelector('.kael-cart-dd-items');
            const footEl = dd.querySelector('.kael-cart-dd-footer');
            if (!listEl || !footEl) return;

            if (!cart.length) {
                listEl.innerHTML = '<div class="text-center text-muted py-4"><i class="fas fa-gift fa-2x mb-2" style="color:var(--kael-gold,#C5A059);opacity:0.5;"></i><p class="mb-0 fw-bold">سلتك فارغة حالياً</p></div>';
                footEl.innerHTML = '<a href="shop.html" class="btn btn-sm btn-gold-kael w-100">تصفح المنتجات الآن</a>';
                return;
            }

            listEl.innerHTML = '';
            cart.forEach(item => {
                const row = document.createElement('div');
                row.className = 'kael-cart-dd-item';
                row.innerHTML = `
                    <img src="${escapeHtml(item.image || 'assets/img/logo.png')}" alt="${escapeHtml(item.name)}">
                    <div class="flex-grow-1" style="min-width:0;">
                        <a href="product.html?id=${encodeURIComponent(item.id)}" class="d-block fw-bold text-dark text-decoration-none text-truncate" style="font-size:13px;">${escapeHtml(item.name)}</a>
                        <small class="text-muted">${item.qty} × ${formatPrice(item.price)}</small>
                    </div>
                    <button type="button" class="btn btn-sm text-danger p-1 dd-rem-btn" title="حذف"><i class="fas fa-times"></i></button>`;
                row.querySelector('.dd-rem-btn').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    removeFromCart(item.id);
                });
                listEl.appendChild(row);
            });

            footEl.innerHTML = `
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="fw-bold text-dark">المجموع:</span>
                    <span class="fw-bold" style="color:var(--kael-gold,#C5A059); font-size:15px;">${formatPrice(subtotal)}</span>
                </div>
                <a href="cart.html" class="btn btn-sm w-100 fw-bold text-white" style="background:linear-gradient(135deg,#103C2B,#1b5e43); border-radius:20px; padding:8px;">عرض السلة وإتمام الطلب 🛍️</a>`;
        });
    }

    // ========== PRODUCT CARD RENDERER (Shopify Style) ==========
    function buildProductCard(product) {
        const card = document.createElement('article');
        card.className = 'kael-product-card';

        const productUrl = 'product.html?id=' + encodeURIComponent(product.id);
        const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
        const storeTitle = (typeof LylixConfig !== 'undefined' && LylixConfig.storeName) || 'Kael';
        const waHref = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(
            'مرحباً ' + storeTitle + '، أود الاستفسار عن:\n📦 ' + product.name + '\n💰 السعر: ' + formatPrice(product.price)
        );
        const isFav = window.KaelWishlist && window.KaelWishlist.has(product.name);
        const firstCatLabel = product.categories.map(getCategoryLabel).find(Boolean) || 'متجر الهدايا';

        let badgesHtml = '';
        if (!product.inStock) {
            badgesHtml += '<span class="kael-badge kael-badge-soldout">نفد المخزون</span>';
        } else {
            if (product.discountPct > 0) badgesHtml += `<span class="kael-badge kael-badge-sale">خصم ${product.discountPct}%</span>`;
            else if (product.onSale) badgesHtml += '<span class="kael-badge kael-badge-sale">عرض خاص 🔥</span>';
            if (product.badge) badgesHtml += `<span class="kael-badge kael-badge-featured">${escapeHtml(product.badge)}</span>`;
            else if (product.isNew) badgesHtml += '<span class="kael-badge kael-badge-new">جديد ✨</span>';
        }

        card.innerHTML = `
            <div class="kael-product-media">
                <div class="kael-product-badges">${badgesHtml}</div>
                <button type="button" class="kael-wishlist-btn" data-id="${escapeHtml(product.name)}" title="أضف للمفضلة" style="z-index:20;">
                    <i class="${isFav ? 'fas fa-heart active-heart' : 'far fa-heart'}"></i>
                </button>
                <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="lylix-wa-circle-btn" title="استفسار عبر واتساب" style="background:#25D366; z-index:20;">
                    <i class="fab fa-whatsapp"></i>
                </a>
                <a href="${productUrl}" class="d-flex align-items-center justify-content-center w-100 h-100">
                    <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.src='assets/img/logo.png'">
                </a>
            </div>
            <div class="kael-product-body">
                <div class="kael-product-cat">${escapeHtml(firstCatLabel)}</div>
                <a href="${productUrl}" class="kael-product-title">${escapeHtml(product.name)}</a>
                ${product.excerpt ? `<p class="kael-product-excerpt">${escapeHtml(product.excerpt)}</p>` : ''}
                <div class="kael-product-pricing">
                    <span class="kael-price-now">${formatPrice(product.price)}</span>
                    ${product.compareAtPrice > product.price ? `<span class="kael-price-old">${formatPrice(product.compareAtPrice)}</span>` : ''}
                </div>
                <button type="button" class="kael-add-cart-btn" ${!product.inStock ? 'disabled' : ''}>
                    <i class="fas fa-cart-plus ms-1"></i> ${product.inStock ? 'أضف للسلة' : 'غير متوفر حالياً'}
                </button>
            </div>`;

        card.querySelector('.kael-wishlist-btn').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (window.KaelWishlist) {
                window.KaelWishlist.toggle({
                    name: product.name,
                    price: formatPrice(product.price),
                    image: product.image
                });
            }
        });

        const addBtn = card.querySelector('.kael-add-cart-btn');
        if (addBtn && product.inStock) {
            addBtn.addEventListener('click', () => addToCart(product, 1));
        }

        return card;
    }

    function renderGrid(container, products, emptyMsg) {
        if (!container) return;
        container.innerHTML = '';
        if (!products.length) {
            container.innerHTML = `<div class="text-center py-5 w-100" style="grid-column: 1 / -1;"><i class="fas fa-box-open fa-3x mb-3" style="color:var(--kael-gold,#C5A059);opacity:0.6;"></i><h5 class="fw-bold text-muted">${escapeHtml(emptyMsg || 'لا توجد منتجات مطابقة حالياً')}</h5><a href="shop.html" class="btn btn-sm btn-gold-kael mt-2">عرض جميع المنتجات</a></div>`;
            return;
        }
        products.forEach(p => container.appendChild(buildProductCard(p)));
    }

    // ========== PAGE RENDERERS ==========
    function renderHomeSections() {
        const newEl = document.getElementById('kael-new-arrivals');
        const saleEl = document.getElementById('kael-sale-products');
        if (!newEl && !saleEl) return;

        const all = state.products;
        if (newEl) {
            let arrivals = all.filter(p => p.isNew || p.categories.includes('74607950'));
            if (!arrivals.length) arrivals = [...all].sort((a, b) => b.createdAt - a.createdAt);
            renderGrid(newEl, arrivals.slice(0, 8), 'سيتم إضافة أحدث المنتجات قريباً');
        }
        if (saleEl) {
            let deals = all.filter(p => p.onSale || p.compareAtPrice > p.price || p.isFeatured || p.categories.includes('52135929'));
            if (!deals.length) deals = all;
            renderGrid(saleEl, deals.slice(0, 8), 'لا توجد عروض حالياً');
        }
    }

    function renderShopCatalog() {
        const grid = document.getElementById('kael-shop-grid');
        if (!grid) return;

        const urlParams = new URLSearchParams(window.location.search);
        const searchInput = document.getElementById('kael-shop-search');
        const catSelect = document.getElementById('lylix-category-select');
        const sortSelect = document.getElementById('kael-sort-select');
        const saleOnlyChk = document.getElementById('kael-only-sale');
        const countBadge = document.getElementById('kael-shop-count');
        const shopTitle = document.getElementById('lylix-shop-title');
        const breadcrumb = document.getElementById('lylix-breadcrumb-current');

        const initialCat = resolveCategoryId(urlParams.get('category'));
        const initialSearch = (urlParams.get('search') || '').trim();
        const initialSale = urlParams.get('sale') === '1';

        if (!grid.dataset.eventsBound) {
            grid.dataset.eventsBound = 'true';
            if (searchInput && initialSearch) searchInput.value = initialSearch;
            if (saleOnlyChk && initialSale) saleOnlyChk.checked = true;
            if (catSelect && initialCat) catSelect.value = initialCat;

            const rerun = () => renderShopCatalog();
            if (searchInput) searchInput.addEventListener('input', rerun);
            if (sortSelect) sortSelect.addEventListener('change', rerun);
            if (saleOnlyChk) saleOnlyChk.addEventListener('change', rerun);
            if (catSelect) {
                catSelect.addEventListener('change', () => {
                    const val = catSelect.value;
                    const nextUrl = val ? ('shop.html?category=' + encodeURIComponent(val)) : 'shop.html';
                    if (window.history && window.history.replaceState) {
                        window.history.replaceState({}, '', nextUrl);
                    }
                    rerun();
                });
            }
        }

        const activeCat = catSelect ? catSelect.value : initialCat;
        const query = (searchInput ? searchInput.value : initialSearch).trim().toLowerCase();
        const onlySale = saleOnlyChk ? saleOnlyChk.checked : initialSale;
        const sortBy = sortSelect ? sortSelect.value : 'newest';

        if (shopTitle && breadcrumb) {
            if (query) {
                shopTitle.textContent = 'نتائج البحث عن: ' + (searchInput ? searchInput.value : initialSearch);
                breadcrumb.textContent = 'نتائج البحث';
            } else if (onlySale && !activeCat) {
                shopTitle.textContent = 'منتجات الخصومات والعروض';
                breadcrumb.textContent = 'الخصومات';
            } else if (activeCat) {
                const lbl = getCategoryLabel(activeCat) || 'القسم المحدد';
                shopTitle.textContent = lbl;
                breadcrumb.textContent = lbl;
            } else {
                shopTitle.textContent = 'جميع المنتجات';
                breadcrumb.textContent = 'جميع المنتجات';
            }
        }

        let list = state.products.filter(p => {
            if (activeCat) {
                // Support parent category groups seamlessly
                const parentMap = {
                    '979852273': ['601704586', '766123984', '780330277', '607399455', '1052647750', '865502379'],
                    '888236600': ['1333493095', '1237856653', '1243649810'],
                    '1079230708': ['1501892014', '1152034393', '1524486963']
                };
                const children = parentMap[activeCat] || [];
                const match = p.categories.includes(activeCat) || p.categories.some(c => children.includes(c));
                if (!match) return false;
            }
            if (onlySale && !(p.onSale || p.compareAtPrice > p.price || p.categories.includes('52135929'))) return false;
            if (query) {
                const hay = (p.name + ' ' + p.excerpt + ' ' + p.description + ' ' + p.sku).toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });

        if (sortBy === 'price-asc') list.sort((a, b) => a.price - b.price);
        else if (sortBy === 'price-desc') list.sort((a, b) => b.price - a.price);
        else if (sortBy === 'discount') list.sort((a, b) => b.discountPct - a.discountPct);
        else list.sort((a, b) => b.createdAt - a.createdAt);

        if (countBadge) countBadge.textContent = `${list.length} منتج`;
        renderGrid(grid, list, 'لم نجد منتجات مطابقة للبحث أو القسم المحدد');

        const recGrid = document.getElementById('kael-rec-grid');
        if (recGrid) {
            const recs = [...state.products].sort(() => 0.5 - Math.random()).slice(0, 4);
            renderGrid(recGrid, recs);
        }
    }

    function renderOffersCatalog() {
        const grid = document.getElementById('kael-offers-grid');
        if (!grid) return;

        const deals = state.products
            .filter(p => p.compareAtPrice > p.price || p.onSale || p.categories.includes('52135929'))
            .sort((a, b) => b.discountPct - a.discountPct);

        renderGrid(grid, deals, 'لا توجد منتجات مخفضة حالياً، تصفح جميع الهدايا!');

        const recGrid = document.getElementById('kael-rec-grid');
        if (recGrid) {
            const others = state.products.filter(p => !deals.includes(p)).slice(0, 4);
            renderGrid(recGrid, others.length ? others : state.products.slice(0, 4));
        }
    }

    function renderProductPage() {
        const wrap = document.getElementById('kael-product-detail');
        if (!wrap) return;

        const id = new URLSearchParams(window.location.search).get('id');
        const product = state.products.find(p => String(p.id) === String(id)) || state.products[0];

        if (!product) {
            wrap.innerHTML = '<div class="text-center py-5"><h3>المنتج غير موجود</h3><a href="shop.html" class="btn btn-gold-kael mt-3">العودة للمتجر</a></div>';
            return;
        }

        document.title = product.name + ' | Kael';
        const crumb = document.getElementById('product-breadcrumb-name');
        if (crumb) crumb.textContent = product.name;

        const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
        const savings = product.compareAtPrice > product.price ? (product.compareAtPrice - product.price) : 0;
        const catLabel = product.categories.map(getCategoryLabel).find(Boolean) || 'هدايا Kael';
        const isFav = window.KaelWishlist && window.KaelWishlist.has(product.name);

        wrap.innerHTML = `
            <div class="row g-4 align-items-start">
                <div class="col-lg-6">
                    <div class="bg-white border rounded-4 p-4 text-center shadow-sm position-relative" style="border-color:#eae5d9 !important;">
                        ${product.discountPct > 0 ? `<span class="kael-badge kael-badge-sale position-absolute" style="top:16px;left:16px;font-size:13px;padding:6px 14px;">خصم ${product.discountPct}%</span>` : ''}
                        <img id="kael-pd-main-img" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="img-fluid" style="max-height:420px; object-fit:contain;">
                    </div>
                    ${product.gallery.length > 1 ? `
                    <div class="d-flex gap-2 mt-3 flex-wrap justify-content-center">
                        ${product.gallery.map((g, i) => `
                            <img src="${escapeHtml(g)}" class="kael-pd-thumb border rounded-3 p-1 bg-white ${i === 0 ? 'border-warning' : ''}" style="width:72px;height:72px;object-fit:contain;cursor:pointer;" alt="صورة ${i + 1}">
                        `).join('')}
                    </div>` : ''}
                </div>
                <div class="col-lg-6">
                    <div class="mb-2"><span class="badge" style="background:var(--kael-cream,#F9F6F0);color:var(--kael-green-dark,#103C2B);border:1px solid var(--kael-gold,#C5A059);">${escapeHtml(catLabel)}</span></div>
                    <h1 class="fw-bold mb-3" style="color:#103C2B; font-size:1.9rem;">${escapeHtml(product.name)}</h1>

                    <div class="d-flex align-items-center gap-3 flex-wrap mb-3">
                        <span style="font-size:1.85rem;font-weight:900;color:#C5A059;">${formatPrice(product.price)}</span>
                        ${product.compareAtPrice > product.price ? `<span style="font-size:1.15rem;color:#999;text-decoration:line-through;">${formatPrice(product.compareAtPrice)}</span>` : ''}
                        ${savings > 0 ? `<span class="badge bg-danger">وفر ${formatPrice(savings)}</span>` : ''}
                    </div>

                    <div class="mb-3">
                        ${product.inStock
                            ? `<span class="text-success fw-bold"><i class="fas fa-check-circle ms-1"></i> متوفر في المخزون${product.stockQty !== null ? ` (${product.stockQty} قطعة)` : ''}</span>`
                            : `<span class="text-danger fw-bold"><i class="fas fa-times-circle ms-1"></i> غير متوفر حالياً</span>`}
                        ${product.sku ? `<span class="text-muted me-3" style="font-size:13px;">كود المنتج: ${escapeHtml(product.sku)}</span>` : ''}
                    </div>

                    <p class="text-muted mb-4" style="line-height:1.9; font-size:15.5px; white-space:pre-line;">${escapeHtml(product.description || product.excerpt || 'هدية فاخرة مختارة بعناية من متجر Kael.')}</p>

                    <div class="d-flex align-items-center gap-3 flex-wrap mb-4">
                        <div class="kael-qty-box">
                            <button type="button" id="pd-qty-minus">-</button>
                            <span id="pd-qty-val">1</span>
                            <button type="button" id="pd-qty-plus">+</button>
                        </div>
                        <button type="button" id="pd-add-cart" class="btn px-4 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#103C2B,#1b5e43);border-radius:30px;" ${!product.inStock ? 'disabled' : ''}>
                            <i class="fas fa-cart-plus ms-1"></i> أضف للسلة
                        </button>
                        <button type="button" id="pd-buy-now" class="btn px-4 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;" ${!product.inStock ? 'disabled' : ''}>
                            <i class="fas fa-bolt ms-1"></i> اشترِ الآن
                        </button>
                        <button type="button" id="pd-wishlist" class="btn btn-outline-secondary rounded-circle" style="width:42px;height:42px;" title="أضف للمفضلة">
                            <i class="${isFav ? 'fas fa-heart text-warning' : 'far fa-heart'}"></i>
                        </button>
                    </div>

                    <a href="https://wa.me/${waNum}?text=${encodeURIComponent('مرحباً، أريد طلب المنتج: ' + product.name + ' (' + formatPrice(product.price) + ')')}" target="_blank" rel="noopener noreferrer" class="btn btn-success w-100 py-2 fw-bold mb-4" style="border-radius:30px;">
                        <i class="fab fa-whatsapp ms-1"></i> اطلب مباشرة عبر واتساب
                    </a>

                    <div class="row g-2 text-center">
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas fa-shield-alt text-warning d-block mb-1"></i>دفع آمن 100%</div></div>
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas fa-shipping-fast text-warning d-block mb-1"></i>شحن سريع لكل مصر</div></div>
                        <div class="col-4"><div class="p-2 rounded border bg-light" style="font-size:12px;"><i class="fas fa-gift text-warning d-block mb-1"></i>تغليف هدايا فاخر</div></div>
                    </div>
                </div>
            </div>`;

        wrap.querySelectorAll('.kael-pd-thumb').forEach(thumb => {
            thumb.addEventListener('click', () => {
                document.getElementById('kael-pd-main-img').src = thumb.src;
                wrap.querySelectorAll('.kael-pd-thumb').forEach(t => t.classList.remove('border-warning'));
                thumb.classList.add('border-warning');
            });
        });

        let qty = 1;
        const qtySpan = document.getElementById('pd-qty-val');
        document.getElementById('pd-qty-minus').addEventListener('click', () => {
            if (qty > 1) { qty--; qtySpan.textContent = String(qty); }
        });
        document.getElementById('pd-qty-plus').addEventListener('click', () => {
            qty++; qtySpan.textContent = String(qty);
        });

        const addBtn = document.getElementById('pd-add-cart');
        if (addBtn && product.inStock) addBtn.addEventListener('click', () => addToCart(product, qty));

        const buyBtn = document.getElementById('pd-buy-now');
        if (buyBtn && product.inStock) {
            buyBtn.addEventListener('click', () => {
                addToCart(product, qty);
                window.location.href = 'cart.html';
            });
        }

        const wishBtn = document.getElementById('pd-wishlist');
        if (wishBtn) {
            wishBtn.addEventListener('click', () => {
                if (window.KaelWishlist) {
                    const added = window.KaelWishlist.toggle({
                        name: product.name,
                        price: formatPrice(product.price),
                        image: product.image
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

    function validatePromoCode(codeInput) {
        const code = String(codeInput || '').trim().toUpperCase();
        if (!code) return null;

        const match = state.promoCodes.find(c => c.active !== false && String(c.code || '').toUpperCase() === code);
        if (match) return { code: match.code, type: match.type || 'percent', value: Number(match.value) || 0 };

        // Built-in fallback for common Kael promo format if rules are closed
        const builtIn = { 'KAEL10': { code: 'KAEL10', type: 'percent', value: 10 } };
        return builtIn[code] || null;
    }

    function renderCartPage() {
        const appEl = document.getElementById('kael-cart-app');
        if (!appEl) return;

        const cart = getCart();
        const pkg = getPackagingSelection();
        const promo = getAppliedPromo();
        const transferPhone = state.storeSettings.transferPhone || (typeof LylixConfig !== 'undefined' && LylixConfig.transferNumber) || '0111 311 9058';

        if (!cart.length) {
            appEl.innerHTML = `
                <div class="kael-checkout-card text-center py-5">
                    <i class="fas fa-shopping-bag fa-4x mb-3" style="color:var(--kael-gold,#C5A059);opacity:0.55;"></i>
                    <h3 class="fw-bold mb-2" style="color:#103C2B;">سلة مشترياتك فارغة حالياً</h3>
                    <p class="text-muted mb-4">استكشف تشكيلتنا الفاخرة من الهدايا والساعات وأضف ما يعجبك</p>
                    <a href="shop.html" class="btn px-5 py-2 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;">تسوق الآن 🛍️</a>
                </div>`;
            return;
        }

        const subtotal = cart.reduce((sum, x) => sum + (Number(x.price) || 0) * (x.qty || 1), 0);
        const pkgPrice = pkg ? (Number(pkg.totalPrice) || 0) : 0;

        let discountAmount = 0;
        if (promo) {
            discountAmount = promo.type === 'fixed'
                ? Math.min(subtotal, Number(promo.value) || 0)
                : Math.round((subtotal * (Number(promo.value) || 0)) / 100);
        }
        const total = Math.max(0, subtotal + pkgPrice - discountAmount);

        appEl.innerHTML = `
            <div class="row g-4" dir="rtl">
                <!-- Cart Items & Promo -->
                <div class="col-lg-7">
                    <div class="kael-checkout-card mb-4">
                        <h4 class="fw-bold mb-3" style="color:#103C2B;"><i class="fas fa-shopping-basket ms-2" style="color:#C5A059;"></i> المنتجات في السلة (${cart.length})</h4>
                        <div id="kael-cart-rows"></div>

                        ${pkg ? `
                        <div class="mt-3 p-3 rounded d-flex justify-content-between align-items-center" style="background:#F9F6F0;border:1px dashed #C5A059;">
                            <div>
                                <div class="fw-bold" style="color:#103C2B;"><i class="fas fa-gift ms-1" style="color:#C5A059;"></i> تغليف مخصص (${escapeHtml(pkg.code)}): ${escapeHtml(pkg.boxName)}</div>
                                <small class="text-muted">الإضافات: ${escapeHtml(pkg.addons || 'بدون')}</small>
                            </div>
                            <div class="d-flex align-items-center gap-2">
                                <span class="fw-bold" style="color:#C5A059;">${formatPrice(pkgPrice)}</span>
                                <button type="button" id="kael-remove-pkg" class="btn btn-sm text-danger"><i class="fas fa-times"></i></button>
                            </div>
                        </div>` : ''}

                        <div class="mt-4 pt-3 border-top">
                            <label class="form-label fw-bold">هل لديك كود خصم؟</label>
                            <div class="input-group" style="max-width:360px;">
                                <input type="text" id="kael-promo-input" class="form-control text-end" placeholder="أدخل كود الخصم..." value="${promo ? escapeHtml(promo.code) : ''}" dir="ltr">
                                <button type="button" id="kael-apply-promo" class="btn btn-gold-kael">تطبيق</button>
                            </div>
                            ${promo ? `<small class="text-success fw-bold d-block mt-1">تم تطبيق كود ${escapeHtml(promo.code)} (خصم ${formatPrice(discountAmount)})</small>` : ''}
                        </div>
                    </div>
                </div>

                <!-- Checkout Form & Summary -->
                <div class="col-lg-5">
                    <div class="kael-checkout-card">
                        <h4 class="fw-bold mb-3" style="color:#103C2B;"><i class="fas fa-clipboard-check ms-2" style="color:#C5A059;"></i> إتمام الطلب</h4>

                        <div class="p-3 rounded mb-4" style="background:#FAF8F4; border:1px solid #EAE5D9;">
                            <div class="d-flex justify-content-between mb-2"><span>المجموع الفرعي:</span><span class="fw-bold">${formatPrice(subtotal)}</span></div>
                            ${pkg ? `<div class="d-flex justify-content-between mb-2"><span>التغليف المخصص:</span><span class="fw-bold">${formatPrice(pkgPrice)}</span></div>` : ''}
                            ${discountAmount > 0 ? `<div class="d-flex justify-content-between mb-2 text-success"><span>الخصم:</span><span class="fw-bold">- ${formatPrice(discountAmount)}</span></div>` : ''}
                            <hr class="my-2">
                            <div class="d-flex justify-content-between fs-5 fw-bold" style="color:#103C2B;"><span>الإجمالي المستحق:</span><span style="color:#C5A059;">${formatPrice(total)}</span></div>
                        </div>

                        <form id="kael-checkout-form">
                            <div class="mb-2">
                                <label class="form-label fw-bold small">الاسم بالكامل *</label>
                                <input type="text" id="co-name" class="form-control" placeholder="اكتب اسمك ثلاثي..." required>
                            </div>
                            <div class="mb-2">
                                <label class="form-label fw-bold small">رقم الموبايل / واتساب *</label>
                                <input type="tel" id="co-phone" class="form-control text-end" placeholder="01xxxxxxxxx" dir="ltr" required>
                            </div>
                            <div class="row g-2 mb-2">
                                <div class="col-6">
                                    <label class="form-label fw-bold small">المحافظة *</label>
                                    <input type="text" id="co-city" class="form-control" placeholder="القاهرة / الجيزة..." required>
                                </div>
                                <div class="col-6">
                                    <label class="form-label fw-bold small">علامة مميزة</label>
                                    <input type="text" id="co-landmark" class="form-control" placeholder="بجوار...">
                                </div>
                            </div>
                            <div class="mb-3">
                                <label class="form-label fw-bold small">العنوان بالتفصيل *</label>
                                <input type="text" id="co-address" class="form-control" placeholder="الشارع، رقم العمارة، الدور..." required>
                            </div>

                            <div class="mb-3">
                                <label class="form-label fw-bold small">طريقة الدفع *</label>
                                <div class="border rounded p-2 mb-2 bg-light">
                                    <label class="d-flex align-items-center gap-2 m-0" style="cursor:pointer;">
                                        <input type="radio" name="co-payment" value="cash" checked>
                                        <span class="fw-bold">الدفع عند الاستلام</span>
                                    </label>
                                </div>
                                <div class="border rounded p-2 bg-light">
                                    <label class="d-flex align-items-center gap-2 m-0" style="cursor:pointer;">
                                        <input type="radio" name="co-payment" value="instapay">
                                        <span class="fw-bold">انستاباي / محفظة إلكترونية</span>
                                    </label>
                                    <div id="co-transfer-box" class="mt-2 p-2 rounded bg-white border border-warning" style="display:none; font-size:13px;">
                                        حول المبلغ على رقم انستاباي / المحفظة:
                                        <div class="fw-bold fs-6 mt-1" style="color:#103C2B;" dir="ltr">${escapeHtml(transferPhone)}</div>
                                        <small class="text-muted">أرسل صورة التحويل على واتساب بعد تأكيد الطلب.</small>
                                    </div>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label class="form-label fw-bold small">ملاحظات إضافية</label>
                                <textarea id="co-notes" class="form-control" rows="2" placeholder="أي تعليمات إضافية للمندوب..."></textarea>
                            </div>

                            <button type="submit" id="co-submit-btn" class="btn w-100 py-3 fw-bold text-white" style="background:linear-gradient(135deg,#C5A059,#a98341);border-radius:30px;font-size:16px;">
                                تأكيد الطلب الآن 🛍️
                            </button>
                        </form>
                    </div>
                </div>
            </div>`;

        const rowsEl = document.getElementById('kael-cart-rows');
        cart.forEach(item => {
            const r = document.createElement('div');
            r.className = 'kael-cart-table-row';
            r.innerHTML = `
                <img src="${escapeHtml(item.image || 'assets/img/logo.png')}" alt="${escapeHtml(item.name)}">
                <div class="flex-grow-1" style="min-width:0;">
                    <a href="product.html?id=${encodeURIComponent(item.id)}" class="fw-bold text-dark text-decoration-none d-block">${escapeHtml(item.name)}</a>
                    <span class="fw-bold" style="color:#C5A059;">${formatPrice(item.price)}</span>
                </div>
                <div class="kael-qty-box">
                    <button type="button" class="q-minus">-</button>
                    <span>${item.qty || 1}</span>
                    <button type="button" class="q-plus">+</button>
                </div>
                <button type="button" class="btn btn-sm btn-outline-danger q-del" title="حذف"><i class="fas fa-trash-alt"></i></button>`;
            r.querySelector('.q-minus').addEventListener('click', () => updateCartQty(item.id, -1));
            r.querySelector('.q-plus').addEventListener('click', () => updateCartQty(item.id, 1));
            r.querySelector('.q-del').addEventListener('click', () => removeFromCart(item.id));
            rowsEl.appendChild(r);
        });

        const remPkgBtn = document.getElementById('kael-remove-pkg');
        if (remPkgBtn) {
            remPkgBtn.addEventListener('click', () => {
                localStorage.removeItem(PKG_KEY);
                renderCartPage();
            });
        }

        document.getElementById('kael-apply-promo').addEventListener('click', () => {
            const val = document.getElementById('kael-promo-input').value;
            const found = validatePromoCode(val);
            if (!found) {
                localStorage.removeItem(PROMO_KEY);
                if (typeof Swal !== 'undefined') Swal.fire({ icon: 'error', title: 'كود غير صالح', text: 'تأكد من صحة كود الخصم.' });
                else alert('كود الخصم غير صالح.');
            } else {
                localStorage.setItem(PROMO_KEY, JSON.stringify(found));
            }
            renderCartPage();
        });

        appEl.querySelectorAll('input[name="co-payment"]').forEach(rad => {
            rad.addEventListener('change', () => {
                document.getElementById('co-transfer-box').style.display =
                    document.querySelector('input[name="co-payment"]:checked').value === 'instapay' ? 'block' : 'none';
            });
        });

        document.getElementById('kael-checkout-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('co-submit-btn');
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin ms-1"></i> جاري تسجيل الطلب...';

            const orderId = 'ORD-' + Date.now().toString().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
            const payMethod = document.querySelector('input[name="co-payment"]:checked').value;

            const orderObj = {
                id: orderId,
                customerName: document.getElementById('co-name').value.trim(),
                phone: document.getElementById('co-phone').value.trim(),
                city: document.getElementById('co-city').value.trim(),
                landmark: document.getElementById('co-landmark').value.trim(),
                address: document.getElementById('co-address').value.trim(),
                paymentMethod: payMethod === 'instapay' ? 'انستاباي / محفظة إلكترونية' : 'الدفع عند الاستلام',
                notes: document.getElementById('co-notes').value.trim(),
                items: cart,
                packaging: pkg || null,
                promoCode: promo ? promo.code : '',
                discountAmount: discountAmount,
                subtotal: subtotal,
                total: total,
                status: 'جديد',
                date: new Date().toISOString()
            };

            // 1. Save to Firebase orders (if DB rules permit)
            if (state.fbMod) {
                try {
                    await state.fbMod.set(state.fbMod.ref(state.fbMod.db, 'orders/' + orderId), orderObj);
                } catch (err) {}
            }

            // 2. Notify via Web3Forms email backup
            try {
                const itemsText = cart.map(i => `${i.name} × ${i.qty} = ${i.price * i.qty} ج.م`).join('\n');
                const fd = new FormData();
                fd.append('access_key', (typeof LylixConfig !== 'undefined' && LylixConfig.web3formsAccessKey) || '');
                fd.append('subject', `طلب جديد #${orderId} من ${orderObj.customerName}`);
                fd.append('message',
                    `رقم الطلب: ${orderId}\nالعميل: ${orderObj.customerName}\nالهاتف: ${orderObj.phone}\nالعنوان: ${orderObj.city} - ${orderObj.address} (${orderObj.landmark})\nالدفع: ${orderObj.paymentMethod}\nالمنتجات:\n${itemsText}\n` +
                    (pkg ? `التغليف: ${pkg.code} - ${pkg.boxName} (${pkg.addons})\n` : '') +
                    (promo ? `كود الخصم: ${promo.code} (-${discountAmount} ج.م)\n` : '') +
                    `الإجمالي: ${total} ج.م\nملاحظات: ${orderObj.notes}`
                );
                await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd });
            } catch (err) {}

            // Clear cart
            localStorage.removeItem(CART_KEY);
            localStorage.removeItem(PKG_KEY);
            localStorage.removeItem(PROMO_KEY);
            syncCartUI();

            const waNum = (typeof LylixConfig !== 'undefined' && LylixConfig.whatsappNumber) || '201113119058';
            const waText = encodeURIComponent(
                `🛍️ طلب جديد من متجر Kael\nرقم الطلب: #${orderId}\nالاسم: ${orderObj.customerName}\nالموبايل: ${orderObj.phone}\nالعنوان: ${orderObj.city} - ${orderObj.address}\nالدفع: ${orderObj.paymentMethod}\n\nالمنتجات:\n` +
                cart.map(i => `- ${i.name} (×${i.qty}) = ${i.price * i.qty} ج.م`).join('\n') +
                (pkg ? `\n🎁 التغليف: ${pkg.boxName} (${pkg.code})` : '') +
                `\n💰 الإجمالي: ${formatPrice(total)}`
            );

            appEl.innerHTML = `
                <div class="kael-checkout-card text-center py-5">
                    <div class="mb-3" style="font-size:3.5rem; color:#25D366;"><i class="fas fa-check-circle"></i></div>
                    <h2 class="fw-bold mb-2" style="color:#103C2B;">تم استلام طلبك بنجاح! 🎉</h2>
                    <p class="text-muted mb-3">رقم الطلب الخاص بك: <strong style="color:#C5A059;" dir="ltr">#${escapeHtml(orderId)}</strong></p>
                    ${payMethod === 'instapay' ? `
                    <div class="alert alert-warning mx-auto mb-4" style="max-width:460px;">
                        <strong>تعليمات التحويل (انستاباي / محفظة):</strong><br>
                        يرجى تحويل مبلغ <strong>${formatPrice(total)}</strong> إلى الرقم:<br>
                        <strong class="fs-5" dir="ltr">${escapeHtml(transferPhone)}</strong><br>
                        <small>ثم إرسال صورة التحويل بالضغط على زر واتساب بالأسفل.</small>
                    </div>` : ''}
                    <div class="d-flex justify-content-center gap-3 flex-wrap">
                        <a href="https://wa.me/${waNum}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-success px-4 py-2 fw-bold" style="border-radius:30px;">
                            <i class="fab fa-whatsapp ms-1"></i> إرسال الطلب على واتساب الآن
                        </a>
                        <a href="shop.html" class="btn btn-outline-dark px-4 py-2 fw-bold" style="border-radius:30px;">متابعة التسوق</a>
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

    async function fetchReflowFallback() {
        const pid = (typeof LylixConfig !== 'undefined' && LylixConfig.reflowProjectID) || '1911270116';
        try {
            const resp = await fetch(`https://api.reflowhq.com/v2/projects/${pid}/products?perpage=50`);
            const json = await resp.json();
            const rawList = Array.isArray(json.data) ? json.data : [];
            const normalized = rawList.map(r => normalizeProduct(r)).filter(Boolean);
            if (normalized.length) {
                state.products = normalized;
                state.source = 'reflow-fallback';
                localStorage.setItem(CACHE_KEY, JSON.stringify(normalized));
            }
        } catch (e) {}
        renderAllPageViews();
    }

    async function initDataLayer() {
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
            if (Array.isArray(cached) && cached.length) {
                state.products = cached;
                renderAllPageViews();
            }
        } catch (e) {}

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
            }, () => {});

            fd.onValue(fd.ref(db, 'store_settings'), snap => {
                const v = snap.val();
                if (v && v.transferPhone) state.storeSettings.transferPhone = v.transferPhone;
                if (document.getElementById('kael-cart-app')) renderCartPage();
            }, () => {});

            fd.onValue(fd.ref(db, 'products'), snap => {
                const val = snap.val();
                if (val && typeof val === 'object') {
                    const list = Object.entries(val)
                        .map(([k, v]) => normalizeProduct(v, k))
                        .filter(Boolean);
                    if (list.length) {
                        state.products = list;
                        state.source = 'firebase';
                        localStorage.setItem(CACHE_KEY, JSON.stringify(list));
                        renderAllPageViews();
                        return;
                    }
                }
                fetchReflowFallback();
            }, () => {
                fetchReflowFallback();
            });
        } catch (e) {
            fetchReflowFallback();
        }
    }

    document.addEventListener('DOMContentLoaded', function() {
        initHeaderCartWidgets();
        if (!/kael-portal|kael-packaging|kael-setup/i.test(window.location.pathname)) {
            initDataLayer();
        }
    });

    window.KaelStore = {
        getCart,
        addToCart,
        updateCartQty,
        removeFromCart,
        refreshCartPage: renderCartPage,
        getProducts: () => state.products
    };
})();

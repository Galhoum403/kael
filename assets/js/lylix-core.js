// ==========================================
// LYLIX CORE LOGIC
// Shared storefront engine for Kael Store.
// ==========================================

document.addEventListener('DOMContentLoaded', async function() {
    const path = window.location.pathname || '/';
    const isAdminPage = /kael-portal|kael-packaging|kael-setup/i.test(path);
    const isBioPage = /\/links(\.html)?$/i.test(path);
    const isStorefrontPage = !isAdminPage && !isBioPage;

    // A. Apply Dynamic Theme Colors
    if (LylixConfig.colors) {
        document.documentElement.style.setProperty('--lylix-primary', LylixConfig.colors.primary);
        document.documentElement.style.setProperty('--lylix-secondary', LylixConfig.colors.secondary);
    }

    // B. SEO & Dynamic Content Injection
    if (!document.title || !document.title.includes(LylixConfig.storeName)) {
        document.title = LylixConfig.storeName;
    }

    if (!document.querySelector('meta[name="description"]') && LylixConfig.storeDescription) {
        const metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        metaDesc.content = LylixConfig.storeDescription;
        document.head.appendChild(metaDesc);
    }

    document.querySelectorAll('[data-lylix]').forEach(el => {
        const key = el.getAttribute('data-lylix');
        if (!LylixConfig[key]) return;
        if (el.tagName === 'A' && el.href.includes('mailto:')) el.href = 'mailto:' + LylixConfig[key];
        else if (el.tagName === 'A' && el.href.includes('tel:')) el.href = 'tel:' + LylixConfig[key];
        else el.textContent = LylixConfig[key];
    });

    // Clean top-header placeholder links (#) & sync config email across header/footer
    if (LylixConfig.email) {
        document.querySelectorAll('a[href^="mailto:"]').forEach(link => {
            link.href = 'mailto:' + LylixConfig.email;
            if (link.textContent.includes('@')) link.textContent = ' ' + LylixConfig.email;
        });
        document.querySelectorAll('#bottom-premium-footer li span, #premium-footer li span').forEach(sp => {
            if (sp.textContent.includes('@')) sp.textContent = LylixConfig.email;
        });
    }
    document.querySelectorAll('#top-header .header-links a[href="#"]').forEach(link => {
        const txt = link.textContent.trim();
        if (txt.includes('@')) link.href = 'mailto:' + (LylixConfig.email || txt);
        else link.href = 'contact.html';
    });

    // C. Init AOS
    if (typeof AOS !== 'undefined') {
        AOS.init({ duration: 800, once: true, offset: 50 });
    }

    // D. Sticky Header
    const header = document.getElementById('header');
    const mainNav = document.getElementById('navigation');
    if (header && !isAdminPage) {
        const stickyThreshold = (header.offsetTop || 0) + (header.offsetHeight || 90) + 90;
        window.addEventListener('scroll', () => {
            if (window.scrollY > stickyThreshold) {
                header.classList.add('sticky-glass');
                if (mainNav) mainNav.style.display = 'none';
            } else {
                header.classList.remove('sticky-glass');
                if (mainNav && window.innerWidth >= 768) mainNav.style.display = 'block';
            }
        });
    }

    // E. Web3Forms AJAX Override
    document.querySelectorAll('form').forEach(form => {
        const isWeb3 = form.querySelector('input[name="access_key"]');
        if (!isWeb3) return;

        isWeb3.value = LylixConfig.web3formsAccessKey;
        const redirectInput = form.querySelector('input[name="redirect"]');
        if (redirectInput) redirectInput.remove();

        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const originalText = btn ? btn.innerHTML : '';
            if (btn) {
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإرسال...';
                btn.disabled = true;
            }

            try {
                const response = await fetch('https://api.web3forms.com/submit', {
                    method: 'POST',
                    body: new FormData(form)
                });
                const data = await response.json();
                if (data.success) {
                    if (typeof Swal !== 'undefined') {
                        Swal.fire({
                            icon: 'success',
                            title: 'تم بنجاح!',
                            text: 'تم استلام طلبك وسنتواصل معك قريباً.',
                            confirmButtonColor: LylixConfig.colors.primary,
                            confirmButtonText: 'حسناً'
                        });
                    } else {
                        alert('تم استلام طلبك وسنتواصل معك قريباً.');
                    }
                    form.reset();
                } else {
                    throw new Error('فشل الإرسال');
                }
            } catch (error) {
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'error',
                        title: 'عذراً!',
                        text: 'حدث خطأ أثناء الإرسال. يرجى المحاولة مرة أخرى.',
                        confirmButtonColor: LylixConfig.colors.secondary,
                        confirmButtonText: 'حسناً'
                    });
                } else {
                    alert('حدث خطأ أثناء الإرسال. يرجى المحاولة مرة أخرى.');
                }
            } finally {
                if (btn) {
                    btn.innerHTML = originalText;
                    btn.disabled = false;
                }
            }
        });
    });

    // F. Category Resolution & Reflow Shop Filtering
    function resolveCategoryId(rawCat) {
        if (!rawCat) return '';
        const cleaned = String(rawCat).trim();
        const aliases = LylixConfig.categoryAliases || {};
        return aliases[cleaned.toLowerCase()] || cleaned;
    }

    function getCategoryDisplayName(catId) {
        const names = LylixConfig.categoryNames || {};
        return names[String(catId)] || '';
    }

    const urlParams = new URLSearchParams(window.location.search);
    const searchQuery = urlParams.get('search');
    const rawCategoryParam = urlParams.get('category');
    const resolvedCategoryId = resolveCategoryId(rawCategoryParam);

    const reflowShopList = document.querySelector('#kael-main-product-list[data-reflow-type="product-list"]') ||
        document.querySelector('[data-reflow-type="product-list"]');

    if (reflowShopList && !document.body.dataset.skipUrlFilter) {
        const shopTitle = document.getElementById('lylix-shop-title');
        const breadcrumb = document.getElementById('lylix-breadcrumb-current');

        if (searchQuery) {
            if (shopTitle) shopTitle.textContent = 'نتائج البحث عن: ' + searchQuery;
            if (breadcrumb) breadcrumb.textContent = 'نتائج البحث';
            reflowShopList.setAttribute('data-reflow-search', searchQuery);
        }

        if (resolvedCategoryId && /shop(\.html)?$/i.test(path)) {
            reflowShopList.setAttribute('data-reflow-category', resolvedCategoryId);
            const catLabel = getCategoryDisplayName(resolvedCategoryId);
            if (catLabel) {
                if (shopTitle) shopTitle.textContent = catLabel;
                if (breadcrumb) breadcrumb.textContent = catLabel;
            }
        }
    }

    // Populate Shop Category Dropdown Filter (Static Kael names + Reflow API fallback)
    const selectEl = document.getElementById('lylix-category-select');
    if (selectEl && !selectEl.dataset.populatedByStore) {
        selectEl.dataset.populatedByStore = 'true';
        const knownCategories = [
            { id: '52135929', name: 'عروض مميزة وتخفيضات' },
            { id: '74607950', name: 'وصل حديثاً' },
            { id: '766123984', name: 'هدايا أعياد الميلاد' },
            { id: '780330277', name: 'هدايا زواج وخطوبة' },
            { id: '601704586', name: 'تجهيز عرائس' },
            { id: '607399455', name: 'هدايا سبوع ومواليد' },
            { id: '1052647750', name: 'هدايا التخرج' },
            { id: '865502379', name: 'هدايا ذكرى سنوية' },
            { id: '1237856653', name: 'هدايا رجالي' },
            { id: '1243649810', name: 'هدايا نسائي' },
            { id: '1333493095', name: 'هدايا أطفال' },
            { id: '1601001001', name: 'محافظ وكراته' },
            { id: '1601001002', name: 'شنط وهاند باج' },
            { id: '1152034393', name: 'ساعات فاخرة' },
            { id: '1601001003', name: 'عطور وبرفانات' },
            { id: '1501892014', name: 'إكسسوارات' },
            { id: '1601001005', name: 'نظارات شمسية' },
            { id: '1601001004', name: 'بوكسات وأطقم هدايا' },
            { id: '1524486963', name: 'هدايا مخصصة بالاسم' }
        ];
        knownCategories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat.id;
            option.textContent = cat.name;
            if (resolvedCategoryId && String(resolvedCategoryId) === cat.id) {
                option.selected = true;
            }
            selectEl.appendChild(option);
        });
    }

    // G. Dynamic Navigation Builder (Desktop .main-nav + Mobile .mobile-nav)
    function isUrlActive(itemUrl, currentFile, currentCategory) {
        if (!itemUrl) return false;
        const [itemPathRaw, itemQuery] = itemUrl.split('?');
        const itemFile = itemPathRaw === '/' ? 'index.html' : itemPathRaw.split('/').pop();
        const normCurrent = (!currentFile || currentFile === '/') ? 'index.html' : currentFile;
        const normItem = itemFile.endsWith('.html') ? itemFile : itemFile + '.html';
        const normCurrHtml = normCurrent.endsWith('.html') ? normCurrent : normCurrent + '.html';

        if (normItem !== normCurrHtml) return false;
        if (!itemQuery) return !currentCategory;

        const itemCat = new URLSearchParams(itemQuery).get('category');
        return Boolean(itemCat && currentCategory && resolveCategoryId(itemCat) === currentCategory);
    }

    function buildNavList(navEl, isMobile) {
        const currentFile = (path.split('/').pop() || 'index.html');
        navEl.innerHTML = '';

        LylixConfig.navigation.forEach(item => {
            const li = document.createElement('li');

            if (item.isDropdown) {
                li.className = 'dropdown';
                const a = document.createElement('a');
                a.href = '#';
                a.className = 'dropdown-toggle';
                a.setAttribute('data-bs-toggle', 'dropdown');
                a.setAttribute('aria-expanded', 'false');
                a.style.cursor = 'pointer';
                a.textContent = item.title + ' ';
                const caretIcon = document.createElement('i');
                caretIcon.className = 'fas fa-chevron-down me-1';
                caretIcon.style.fontSize = '11px';
                a.appendChild(caretIcon);

                const ul = document.createElement('ul');
                ul.className = isMobile
                    ? 'dropdown-menu text-end border-0 bg-transparent pe-3'
                    : 'dropdown-menu shadow-sm';
                ul.style.cssText = isMobile
                    ? 'box-shadow: none;'
                    : 'text-align: right; border: 1px solid var(--lylix-primary, #C5A059); padding: 10px; border-radius: 8px;';

                item.items.forEach(subItem => {
                    const subLi = document.createElement('li');
                    const subA = document.createElement('a');
                    subA.className = 'dropdown-item';
                    subA.href = subItem.url;
                    subA.textContent = subItem.title;
                    if (isUrlActive(subItem.url, currentFile, resolvedCategoryId)) {
                        li.classList.add('active');
                        subA.style.color = 'var(--lylix-primary, #C5A059)';
                        subA.style.fontWeight = 'bold';
                    }
                    subLi.appendChild(subA);
                    ul.appendChild(subLi);
                });

                li.appendChild(a);
                li.appendChild(ul);
            } else {
                const a = document.createElement('a');
                a.href = item.url;
                a.textContent = item.title;

                if (item.highlight) {
                    a.style.color = 'var(--lylix-primary, #C5A059)';
                    a.style.fontWeight = 'bold';
                }

                if (isUrlActive(item.url, currentFile, resolvedCategoryId)) {
                    li.classList.add('active');
                }

                li.appendChild(a);
            }

            navEl.appendChild(li);
        });
    }

    function renderNavigation() {
        if (!Array.isArray(LylixConfig.navigation)) return;
        document.querySelectorAll('.main-nav').forEach(navEl => buildNavList(navEl, false));
        document.querySelectorAll('.mobile-nav').forEach(navEl => buildNavList(navEl, true));
    }
    renderNavigation();

    // G1. Mobile Offcanvas Search Wiring
    function setupMobileSearch() {
        const mobileMenu = document.getElementById('mobileMenu');
        if (!mobileMenu) return;
        const input = mobileMenu.querySelector('.input-group input[type="text"], .input-group input:not([type="hidden"])');
        const btn = mobileMenu.querySelector('.input-group button');
        if (!input || !btn) return;

        const runSearch = () => {
            const q = input.value.trim();
            if (!q) {
                input.focus();
                return;
            }
            window.location.href = 'shop.html?search=' + encodeURIComponent(q);
        };

        btn.addEventListener('click', runSearch);
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                runSearch();
            }
        });
    }
    setupMobileSearch();

    // G2. Social Media & Bio Links Sync
    function syncSocialLinks() {
        const social = LylixConfig.social || {};
        document.querySelectorAll('[data-social]').forEach(el => {
            const key = el.getAttribute('data-social');
            const url = social[key];
            if (url && url.trim() !== '') {
                el.href = url.trim();
                el.style.removeProperty('display');
            } else {
                el.style.display = 'none';
            }
        });
    }
    syncSocialLinks();

    // H. Unified Wishlist System (Header Badge + Modal + Product Hearts)
    const WISHLIST_KEY = 'kael_wishlist';

    function loadWishlist() {
        try {
            const raw = JSON.parse(localStorage.getItem(WISHLIST_KEY)) || [];
            if (!Array.isArray(raw)) return [];
            return raw.map(item => {
                if (typeof item === 'string' && item.trim() && item !== '#') {
                    return { name: item.trim(), price: '', image: 'assets/img/logo.png' };
                }
                if (item && typeof item === 'object' && item.name) {
                    return {
                        name: String(item.name).trim(),
                        price: item.price ? String(item.price).trim() : '',
                        image: item.image || 'assets/img/logo.png'
                    };
                }
                return null;
            }).filter(Boolean);
        } catch (e) {
            return [];
        }
    }

    function saveWishlist(items) {
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
        updateWishlistBadges(items.length);
    }

    function getHeaderWishlistLinks() {
        return Array.from(document.querySelectorAll('.header-ctn a')).filter(a =>
            a.querySelector('.fa-heart-o, .fa-heart') || a.textContent.includes('المفضلة')
        );
    }

    function updateWishlistBadges(count) {
        getHeaderWishlistLinks().forEach(link => {
            let badge = link.querySelector('.qty');
            if (!badge) {
                badge = document.createElement('div');
                badge.className = 'qty kael-wishlist-count';
                link.appendChild(badge);
            }
            badge.textContent = String(count);
        });
    }

    function ensureWishlistModal() {
        let modalEl = document.getElementById('kaelWishlistModal');
        if (modalEl) return modalEl;

        modalEl = document.createElement('div');
        modalEl.className = 'modal fade';
        modalEl.id = 'kaelWishlistModal';
        modalEl.tabIndex = -1;
        modalEl.dir = 'rtl';
        modalEl.innerHTML = `
            <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
                <div class="modal-content kael-wishlist-modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title fw-bold"><i class="fas fa-heart ms-2" style="color: var(--kael-gold, #C5A059);"></i> قائمة المفضلة</h5>
                        <button type="button" class="btn-close m-0" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                    <div class="modal-body" id="kaelWishlistBody"></div>
                    <div class="modal-footer justify-content-between">
                        <button type="button" class="btn btn-sm btn-outline-danger" id="kaelClearWishlistBtn">مسح الكل</button>
                        <a href="shop.html" class="btn btn-sm btn-gold-kael">تصفح كل الهدايا</a>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(modalEl);

        const clearBtn = document.getElementById('kaelClearWishlistBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                saveWishlist([]);
                syncAllHeartButtons();
                renderWishlistModal();
            });
        }
        return modalEl;
    }

    function syncAllHeartButtons() {
        const items = loadWishlist();
        const names = new Set(items.map(i => i.name));
        document.querySelectorAll('.kael-wishlist-btn').forEach(btn => {
            const name = btn.getAttribute('data-id');
            const icon = btn.querySelector('i');
            if (!icon) return;
            if (names.has(name)) {
                icon.className = 'fas fa-heart active-heart';
            } else {
                icon.className = 'far fa-heart';
            }
        });
    }

    function renderWishlistModal() {
        const body = document.getElementById('kaelWishlistBody');
        const clearBtn = document.getElementById('kaelClearWishlistBtn');
        if (!body) return;

        const items = loadWishlist();
        body.innerHTML = '';

        if (clearBtn) clearBtn.style.display = items.length ? 'inline-block' : 'none';

        if (!items.length) {
            const empty = document.createElement('div');
            empty.className = 'text-center py-4 text-muted';
            empty.innerHTML = '<i class="far fa-heart fa-3x mb-3" style="color: var(--kael-gold, #C5A059); opacity: 0.6;"></i><p class="mb-0 fw-bold">قائمة المفضلة فارغة حالياً</p><small>اضغط على علامة القلب على أي منتج لحفظه هنا</small>';
            body.appendChild(empty);
            return;
        }

        items.forEach(item => {
            const row = document.createElement('div');
            row.className = 'kael-wishlist-item';

            const img = document.createElement('img');
            const rawImg = item.image == null ? '' : String(item.image).trim();
            const isSafeImg = /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(rawImg) || /^https?:\/\//i.test(rawImg) || (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawImg) && !rawImg.startsWith('//'));
            img.src = (rawImg && isSafeImg) ? rawImg : 'assets/img/logo.png';
            img.alt = item.name;

            const info = document.createElement('div');
            info.className = 'kael-wishlist-item-info';

            const matchedProd = (window.KaelStore && typeof window.KaelStore.getProducts === 'function')
                ? window.KaelStore.getProducts().find(p => p.name === item.name)
                : null;

            const title = document.createElement('a');
            title.href = matchedProd
                ? ('product.html?id=' + encodeURIComponent(matchedProd.id))
                : ('shop.html?search=' + encodeURIComponent(item.name));
            title.className = 'kael-wishlist-item-title';
            title.textContent = item.name;
            info.appendChild(title);

            if (item.price) {
                const price = document.createElement('div');
                price.className = 'kael-wishlist-item-price';
                price.textContent = item.price;
                info.appendChild(price);
            }

            const actions = document.createElement('div');
            actions.className = 'kael-wishlist-item-actions';

            if (matchedProd && matchedProd.inStock && window.KaelStore.addToCart) {
                const cartBtn = document.createElement('button');
                cartBtn.type = 'button';
                cartBtn.className = 'btn btn-sm btn-gold-kael';
                cartBtn.title = 'أضف للسلة';
                cartBtn.innerHTML = '<i class="fas fa-cart-plus"></i>';
                cartBtn.addEventListener('click', () => window.KaelStore.addToCart(matchedProd, 1));
                actions.appendChild(cartBtn);
            }

            const waLink = document.createElement('a');
            waLink.href = 'https://wa.me/' + LylixConfig.whatsappNumber + '?text=' +
                encodeURIComponent('مرحباً ' + LylixConfig.storeName + '، أود الاستفسار عن المنتج من المفضلة: ' + item.name + (item.price ? ' (' + item.price + ')' : ''));
            waLink.target = '_blank';
            waLink.rel = 'noopener noreferrer';
            waLink.className = 'btn btn-sm btn-success';
            waLink.title = 'طلب عبر واتساب';
            waLink.innerHTML = '<i class="fab fa-whatsapp"></i>';

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn btn-sm btn-outline-danger';
            delBtn.title = 'إزالة';
            delBtn.innerHTML = '<i class="fas fa-trash-alt"></i>';
            delBtn.addEventListener('click', () => {
                const next = loadWishlist().filter(x => x.name !== item.name);
                saveWishlist(next);
                syncAllHeartButtons();
                renderWishlistModal();
            });

            actions.appendChild(waLink);
            actions.appendChild(delBtn);

            row.appendChild(img);
            row.appendChild(info);
            row.appendChild(actions);
            body.appendChild(row);
        });
    }

    function openWishlistModal(e) {
        if (e) e.preventDefault();
        const modalEl = ensureWishlistModal();
        renderWishlistModal();
        if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    }

    if (isStorefrontPage) {
        const initialWishlist = loadWishlist();
        saveWishlist(initialWishlist);

        getHeaderWishlistLinks().forEach(link => {
            link.href = '#kaelWishlistModal';
            link.addEventListener('click', openWishlistModal);
        });

        document.querySelectorAll('[data-open-wishlist]').forEach(el => {
            el.addEventListener('click', openWishlistModal);
        });

        window.KaelWishlist = {
            load: loadWishlist,
            has: (name) => loadWishlist().some(x => x.name === name),
            toggle: (item) => {
                if (!item || !item.name) return false;
                let list = loadWishlist();
                const exists = list.some(x => x.name === item.name);
                if (exists) list = list.filter(x => x.name !== item.name);
                else list.push({
                    name: String(item.name).trim(),
                    price: item.price ? String(item.price).trim() : '',
                    image: item.image || 'assets/img/logo.png'
                });
                saveWishlist(list);
                syncAllHeartButtons();
                return !exists;
            },
            sync: syncAllHeartButtons
        };
    }

    // I. Product Card Enhancement (WhatsApp Circle + Wishlist Heart via single MutationObserver)
    function enhanceReflowCards() {
        const currentWishlist = isStorefrontPage ? loadWishlist() : [];
        const savedNames = new Set(currentWishlist.map(i => i.name));

        document.querySelectorAll('.ref-product').forEach(product => {
            const nameEl = product.querySelector('.ref-name');
            const priceEl = product.querySelector('.ref-price');
            const mediaEl = product.querySelector('.ref-media') || product;
            const imgEl = product.querySelector('.ref-image, .ref-media img');
            if (!nameEl) return;

            const productName = nameEl.textContent.trim();
            const productPrice = priceEl ? priceEl.textContent.trim() : '';
            const productImage = imgEl ? imgEl.getAttribute('src') : 'assets/img/logo.png';
            if (!productName) return;

            if (!product.querySelector('.lylix-wa-circle-btn')) {
                const waMessage = encodeURIComponent(
                    'مرحباً ' + LylixConfig.storeName + '، أود الاستفسار عن هذا المنتج:\n📦 ' +
                    productName + '\n💰 السعر: ' + productPrice + '\nهل هو متوفر حالياً؟'
                );
                const waBtn = document.createElement('a');
                waBtn.className = 'lylix-wa-circle-btn';
                waBtn.href = 'https://wa.me/' + LylixConfig.whatsappNumber + '?text=' + waMessage;
                waBtn.target = '_blank';
                waBtn.rel = 'noopener noreferrer';
                waBtn.innerHTML = '<i class="fab fa-whatsapp"></i>';
                waBtn.title = 'استفسار عبر واتساب';
                waBtn.style.backgroundColor = '#25D366';
                waBtn.addEventListener('click', ev => ev.stopPropagation());
                mediaEl.appendChild(waBtn);
            }

            if (isStorefrontPage && !product.querySelector('.kael-wishlist-btn')) {
                const isFav = savedNames.has(productName);
                const heartBtn = document.createElement('button');
                heartBtn.type = 'button';
                heartBtn.className = 'kael-wishlist-btn';
                heartBtn.setAttribute('data-id', productName);
                heartBtn.style.zIndex = '99';
                heartBtn.title = 'أضف للمفضلة';
                heartBtn.innerHTML = `<i class="${isFav ? 'fas fa-heart active-heart' : 'far fa-heart'}"></i>`;
                heartBtn.addEventListener('click', function(ev) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    let list = loadWishlist();
                    const exists = list.some(x => x.name === productName);
                    if (exists) {
                        list = list.filter(x => x.name !== productName);
                    } else {
                        list.push({ name: productName, price: productPrice, image: productImage });
                    }
                    saveWishlist(list);
                    syncAllHeartButtons();
                });
                mediaEl.appendChild(heartBtn);
            }
        });
    }

    if (isStorefrontPage) {
        enhanceReflowCards();
        const cardObserver = new MutationObserver(enhanceReflowCards);
        cardObserver.observe(document.body, { childList: true, subtree: true });
    }

    // J. Smart WhatsApp Floating Button (Unified across all storefront pages)
    const waMainHref = 'https://wa.me/' + LylixConfig.whatsappNumber + '?text=' +
        encodeURIComponent('مرحباً، أود الاستفسار عن متجركم. أنا أتصفح هذه الصفحة: ') +
        encodeURIComponent(window.location.href);

    const mainWpBtn = document.getElementById('wp');
    if (mainWpBtn) mainWpBtn.href = waMainHref;

    if (isStorefrontPage) {
        if (!document.querySelector('link[href*="floating-whatsapp.css"]')) {
            const waCss = document.createElement('link');
            waCss.rel = 'stylesheet';
            waCss.href = 'assets/css/floating-whatsapp.css';
            document.head.appendChild(waCss);
        }
        let floatWa = document.querySelector('.floating-whatsapp');
        if (!floatWa) {
            floatWa = document.createElement('a');
            floatWa.className = 'floating-whatsapp';
            floatWa.target = '_blank';
            floatWa.rel = 'noopener noreferrer';
            floatWa.setAttribute('aria-label', 'تواصل عبر واتساب');
            floatWa.innerHTML = '<i class="fab fa-whatsapp"></i>';
            document.body.appendChild(floatWa);
        }
        floatWa.href = waMainHref;
    }

    // K. Unified Seasonal Theme Sync (Calm Year-End Sale Decoration) across ALL Storefront pages
    if (!isAdminPage) {
        if (!document.getElementById('kael-yearend-ribbon')) {
            const headerEl = document.querySelector('header');
            if (headerEl && headerEl.parentNode) {
                const ribbon = document.createElement('div');
                ribbon.id = 'kael-yearend-ribbon';
                ribbon.innerHTML =
                    '<span class="kael-yearend-star" aria-hidden="true">✦</span>' +
                    '<span class="kael-yearend-tag">عروض آخر السنة</span>' +
                    '<span>تخفيضات اخر السنه متاحه الان</span>' +
                    '<a href="offers.html" class="kael-yearend-cta">تصفح العروض</a>' +
                    '<span class="kael-yearend-star" aria-hidden="true">✦</span>';
                headerEl.parentNode.insertBefore(ribbon, headerEl);
            }
        }

        // Default calm Year-End accent ON until admin explicitly disables it
        if (document.body && document.body.classList) {
            document.body.classList.add('theme-yearend');
        }

        import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js')
            .then(fa => import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js').then(fd => {
                const cfg = {
                    apiKey: 'AIzaSyDuynSBIWoQYcuyRYEjXEZ8qhnbMMU0pfE',
                    databaseURL: 'https://kael-85f70-default-rtdb.firebaseio.com',
                    projectId: 'kael-85f70'
                };
                let app;
                try { app = fa.initializeApp(cfg, 'kaelThemeSync'); } catch (e) { app = fa.getApp('kaelThemeSync'); }
                const db = fd.getDatabase(app);
                fd.onValue(fd.ref(db, 'kael_config/seasonal_theme'), snap => {
                    const val = snap.val();
                    if (val === false) document.body.classList.remove('theme-yearend');
                    else if (val === true) document.body.classList.add('theme-yearend');
                });
            }))
            .catch(() => {});
    }

    // L. Anti-Inspect Protection (Storefront only; never blocks admin tools)
    if (!isAdminPage) {
        document.addEventListener('contextmenu', event => event.preventDefault());
        document.addEventListener('keydown', function(e) {
            if (e.key === 'F12' || e.keyCode === 123) { e.preventDefault(); return false; }
            if (e.ctrlKey && e.shiftKey && ['I', 'i', 'C', 'c', 'J', 'j'].includes(e.key)) { e.preventDefault(); return false; }
            if (e.ctrlKey && (e.key === 'U' || e.key === 'u' || e.keyCode === 85)) { e.preventDefault(); return false; }
        });
    }
});

// Preloader hide immediately once DOM is interactive (avoid 3s logo wall waiting on heavy assets)
function hideLylixPreloader() {
    const preloader = document.getElementById('lylix-preloader');
    if (preloader && preloader.style.display !== 'none') {
        preloader.style.opacity = '0';
        preloader.style.pointerEvents = 'none';
        setTimeout(() => { preloader.style.display = 'none'; }, 220);
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(hideLylixPreloader, 60));
} else {
    hideLylixPreloader();
}
window.addEventListener('load', hideLylixPreloader);
setTimeout(hideLylixPreloader, 650);

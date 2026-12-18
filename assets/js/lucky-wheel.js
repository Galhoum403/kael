/* ==========================================
   🎰 Lucky Wheel v11 - THE FORWARD-ONLY TRACK
   No DOM destruction, no faking infinity.
   Just one long track moving forward 3 times!
   ========================================== */
(function() {
    'use strict';

    var STORAGE_KEY = 'kael_wheel_spins';
    var MAX_SPINS = 3;
    var wheelTr = function(ar, en) { return (window.KaelI18n && window.KaelI18n.isEn()) ? en : ar; };
    var getWheelCurrency = function() { return wheelTr('ج.م', 'EGP'); };
    var wheelProducts = [];
    var isSpinning = false;
    var audioCtx = null;

    function safeWheelUrl(raw, fallback, allowDataImage) {
        var s = raw == null ? '' : String(raw).trim();
        if (!s) return fallback;
        if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(s)) return s;
        if (/^https?:\/\//i.test(s)) return s;
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) && s.indexOf('//') !== 0) return s;
        return fallback;
    }

    function secureRandomUnit() {
        try {
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
                var arr = new Uint32Array(1);
                crypto.getRandomValues(arr);
                return arr[0] / 4294967296;
            }
        } catch (e) {}
        return Math.random();
    }
    
    // We start at repetition 2 to give a buffer at the beginning
    var currentRep = 2; 

    var defaultProducts = [
        { name: 'ساعة كلاسيكية', image: 'assets/img/cat-watches.jpg', originalPrice: '350', wheelPrice: '280', weight: 20 },
        { name: 'سوار ذهبي', image: 'assets/img/cat-accessories.jpg', originalPrice: '120', wheelPrice: '85', weight: 25 },
        { name: 'طقم هدايا فاخر', image: 'assets/img/cat-giftboxes.jpg', originalPrice: '500', wheelPrice: '399', weight: 15 },
        { name: 'محفظة جلد فاخرة', image: 'assets/img/cat-wallets.jpg', originalPrice: '250', wheelPrice: '175', weight: 20 },
        { name: 'نظارة شمسية', image: 'assets/img/cat-sunglasses.jpg', originalPrice: '200', wheelPrice: '150', weight: 20 }
    ];

    // ===== SOUND ENGINE =====
    function initAudio() {
        if (audioCtx && audioCtx.state !== 'suspended') return;
        try { 
            var AC = window.AudioContext || window.webkitAudioContext;
            if(AC) { audioCtx = new AC(); if(audioCtx.state === 'suspended') audioCtx.resume(); }
        } catch(e) {}
    }
    
    function tick() {
        if (!audioCtx) return;
        try {
            var o = audioCtx.createOscillator();
            var g = audioCtx.createGain();
            o.connect(g); g.connect(audioCtx.destination);
            o.type = 'sine';
            o.frequency.value = 1600 + Math.random() * 500;
            g.gain.setValueAtTime(0.12, audioCtx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
            o.start(audioCtx.currentTime);
            o.stop(audioCtx.currentTime + 0.05);
        } catch(e) {}
    }

    function winSound() {
        if (!audioCtx) return;
        try {
            [523,659,784,1047].forEach(function(f,i) {
                var o = audioCtx.createOscillator(), g = audioCtx.createGain();
                o.connect(g); g.connect(audioCtx.destination);
                o.type = 'sine'; o.frequency.value = f;
                g.gain.setValueAtTime(0.15, audioCtx.currentTime + i*0.12);
                g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i*0.12 + 0.25);
                o.start(audioCtx.currentTime + i*0.12);
                o.stop(audioCtx.currentTime + i*0.12 + 0.25);
            });
        } catch(e) {}
    }

    function scheduleTicks(totalCards, durationMs) {
        var tickTimes = [];
        var interval = 30; 
        var elapsed = 0;
        for (var i = 0; i < totalCards; i++) {
            if (elapsed > durationMs - 500) break;
            tickTimes.push(elapsed);
            var progress = elapsed / durationMs;
            if (progress < 0.3) interval = 30 + progress * 50;
            else if (progress < 0.6) interval = 50 + (progress - 0.3) * 200;
            else if (progress < 0.85) interval = 110 + (progress - 0.6) * 600;
            else interval = 260 + (progress - 0.85) * 1500;
            elapsed += interval;
        }
        tickTimes.forEach(function(time) { setTimeout(tick, time); });
    }

    // ===== SPINS STATE =====
    function getSpinsLeft() {
        try { var d = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (!d || d.date !== new Date().toDateString()) return MAX_SPINS; return Math.max(0, MAX_SPINS - (d.count || 0)); } catch(e) { return MAX_SPINS; }
    }
    function useSpin() {
        var today = new Date().toDateString(), d;
        try { d = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch(e) { d = null; }
        if (!d || d.date !== today) d = { date: today, count: 1 }; else d.count = (d.count || 0) + 1;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    }
    function updateSpinsUI() {
        var left = getSpinsLeft();
        var badge = document.getElementById('wheel-spins-badge');
        var btn = document.getElementById('wheel-spin-btn');
        if (badge) badge.textContent = wheelTr('لديك ' + left + ' محاولات متبقية اليوم', 'You have ' + left + ' spins left today');
        if (btn) {
            btn.disabled = left <= 0;
            btn.innerHTML = left <= 0
                ? '<i class="fas fa-clock"></i> ' + wheelTr('انتهت محاولاتك اليوم', 'No spins left today')
                : '<i class="fas fa-dice"></i> ' + wheelTr('لف العجلة!', 'Spin the Wheel!');
        }
    }
    function pickWinner(products) {
        var tw = 0, i; for (i = 0; i < products.length; i++) tw += (parseInt(products[i].weight) || 1);
        var r = secureRandomUnit() * tw, c = 0;
        for (i = 0; i < products.length; i++) { c += (parseInt(products[i].weight) || 1); if (r <= c) return i; }
        return products.length - 1;
    }

    // ===== DOM MEASUREMENT =====
    function getExactCardUnit() {
        var strip = document.getElementById('wheel-strip');
        if (!strip) return 172; 
        var cards = strip.querySelectorAll('.wheel-card');
        if (cards.length < 2) return 172;
        var unit = Math.abs(cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left);
        if (unit <= 0 || unit > 500) {
            var gap = parseFloat(window.getComputedStyle(strip).gap) || 12;
            return cards[0].getBoundingClientRect().width + gap;
        }
        return unit;
    }

    // ===== CARD GENERATOR =====
    function makeCard(p) {
        var c = document.createElement('div'); c.className = 'wheel-card';
        var img = document.createElement('img'); img.src = safeWheelUrl(p.image, 'assets/img/logo.png', true); img.alt = p.name; img.width = 90; img.height = 90;
        var n = document.createElement('div'); n.className = 'wc-name'; n.textContent = p.name;
        var pr = document.createElement('div'); pr.className = 'wc-prices';
        var o = document.createElement('span'); o.className = 'wc-original'; o.textContent = p.originalPrice + ' ' + getWheelCurrency();
        var w = document.createElement('span'); w.className = 'wc-wheel'; w.textContent = p.wheelPrice + ' ' + getWheelCurrency();
        pr.appendChild(o); pr.appendChild(w);
        c.appendChild(img); c.appendChild(n); c.appendChild(pr);
        var safeLink = safeWheelUrl(p.link, '', false);
        if (safeLink) { c.style.cursor = 'pointer'; c.title = 'عرض المنتج'; c.addEventListener('click', function() { window.location.href = safeLink; }); }
        return c;
    }

    // Build the strip exactly ONCE with enough cards for all spins
    function buildIdleStrip(products) {
        var strip = document.getElementById('wheel-strip');
        if (!strip) return;
        
        strip.innerHTML = '';
        strip.style.transition = 'none';
        
        // Force LTR to prevent matching bugs
        strip.dir = 'ltr';
        strip.style.direction = 'ltr';
        
        // 50 reps is enough for 5 full spins (user only has 3 max)
        for (var r = 0; r < 50; r++) {
            for (var i = 0; i < products.length; i++) {
                strip.appendChild(makeCard(products[i]));
            }
        }

        // Center strip position helper
        function centerIdleTrack() {
            if (isSpinning) return;
            var cu = getExactCardUnit();
            var first = strip.querySelector('.wheel-card');
            var cardWidth = first ? first.getBoundingClientRect().width : cu;
            var ww = (document.querySelector('.wheel-track-wrapper') || {}).offsetWidth || 400;
            var centerOffset = (ww / 2) - (cardWidth / 2);
            var offset = (products.length * currentRep * cu) - centerOffset;
            strip.style.transition = 'none';
            strip.style.transform = 'translateX(-' + offset + 'px)';
        }
        setTimeout(centerIdleTrack, 100);
        if (!window._kaelWheelResizeBound) {
            window._kaelWheelResizeBound = true;
            window.addEventListener('resize', function() {
                if (!isSpinning) setTimeout(centerIdleTrack, 80);
            });
        }
    }

    // ===== 🎰 SPIN ENGINE =====
    function spin() {
        if (isSpinning || getSpinsLeft() <= 0) return;
        initAudio();
        isSpinning = true;
        
        var btn = document.getElementById('wheel-spin-btn');
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + wheelTr('جاري اللف...', 'Spinning...'); }

        var products = wheelProducts.length > 0 ? wheelProducts : defaultProducts;
        var n = products.length;
        var winIdx = pickWinner(products);
        var strip = document.getElementById('wheel-strip');
        
        // Remove winner class from previous spin if exists
        var oldWinners = strip.querySelectorAll('.winner');
        for (var w = 0; w < oldWinners.length; w++) oldWinners[w].classList.remove('winner');

        var cu = getExactCardUnit();
        var first = strip.querySelector('.wheel-card');
        var cardWidth = first ? first.getBoundingClientRect().width : cu;
        var ww = (document.querySelector('.wheel-track-wrapper') || {}).offsetWidth || 400;
        var centerOffset = (ww / 2) - (cardWidth / 2);

        // We travel exactly 10 repetitions forward per spin
        var targetRep = currentRep + 10;
        
        // The DOM index we want to land on
        var winDomIdx = (targetRep * n) + winIdx;
        var endX = (winDomIdx * cu) - centerOffset;

        var DURATION = 6500;
        var cardsTravel = winDomIdx - (currentRep * n); // Always 50+ cards
        scheduleTicks(cardsTravel, DURATION);

        // Transition forward
        strip.style.transition = 'transform ' + DURATION + 'ms cubic-bezier(0.12, 0.8, 0.08, 1)';
        strip.style.transform = 'translateX(-' + endX + 'px)';

        setTimeout(function() {
            var cards = strip.querySelectorAll('.wheel-card');
            if (cards[winDomIdx]) cards[winDomIdx].classList.add('winner');
            winSound();

            setTimeout(function() {
                // Update currentRep so the next spin starts from where this one ended
                currentRep = targetRep;
                
                useSpin();
                showWinPopup(products[winIdx]);
                isSpinning = false;
                updateSpinsUI();
            }, 800);
            
        }, DURATION + 100);
    }

    // ===== POPUP =====
    function showWinPopup(product) {
        var ov = document.getElementById('wheel-win-overlay'); if (!ov) return;
        var el = function(s) { return ov.querySelector(s); };
        if(el('.wwp-img')) el('.wwp-img').src = safeWheelUrl(product.image, 'assets/img/logo.png', true);
        if(el('.wwp-name')) el('.wwp-name').textContent = product.name;
        if(el('.wwp-original')) el('.wwp-original').textContent = product.originalPrice + ' ' + getWheelCurrency();
        if(el('.wwp-deal')) el('.wwp-deal').textContent = product.wheelPrice + ' ' + getWheelCurrency();

        var shopBtnEl = el('.wwp-shop-btn');
        if (shopBtnEl) {
            var safeShopLink = safeWheelUrl(product.link, '', false);
            if (safeShopLink) { shopBtnEl.href = safeShopLink; shopBtnEl.style.display = ''; }
            else { shopBtnEl.style.display = 'none'; }
        }

        // Reset Go-To-Cart CTA on fresh win popup open
        var goCartEl = el('.wwp-go-cart-btn');
        if (goCartEl) goCartEl.style.display = 'none';

        // Wire "Add to Cart at Wheel Price" button
        var addBtn = el('.wwp-add-cart-btn');
        if (addBtn) {
            var wpNum = Number(product.wheelPrice) || 0;
            addBtn.disabled = false;
            if (addBtn.classList) addBtn.classList.remove('added-done');
            if (wpNum > 0) {
                addBtn.innerHTML = '<i class="fas fa-cart-plus"></i> ' + wheelTr('أضف للعربة بسعر العجلة', 'Add to Cart at Wheel Price') + ' (' + wpNum + ' ' + getWheelCurrency() + ')';
                addBtn.onclick = function() { wheelAddToCart(product); };
                addBtn.style.display = '';
            } else {
                addBtn.style.display = 'none';
            }
        }

        if(el('.wwp-whatsapp')) {
            var num = '201113119058';
            try {
                if (typeof LylixConfig !== 'undefined' && (LylixConfig.whatsappNumber || LylixConfig.whatsapp)) {
                    num = String(LylixConfig.whatsappNumber || LylixConfig.whatsapp).replace(/[^0-9]/g, '');
                }
            } catch(e){}
            el('.wwp-whatsapp').href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(
                '🎰 مرحباً! ربحت عرض عجلة الحظ!\n\n📦 المنتج: ' + product.name +
                '\n💰 السعر الأصلي: ' + product.originalPrice + ' ج.م' +
                '\n🔥 سعر عرض العجلة: ' + product.wheelPrice + ' ج.م' +
                '\n\nأريد الاستفادة من هذا العرض!'
            );
        }
        ov.classList.add('active');
        spawnConfetti(ov.querySelector('.wheel-win-popup'));
    }

    function wheelAddToCart(product) {
        var hasWheelPrice = product.wheelPrice !== undefined && product.wheelPrice !== '' && !isNaN(Number(product.wheelPrice));
        var wheelPrice = hasWheelPrice ? Number(product.wheelPrice) : (Number(product.originalPrice) || 0);
        var origPrice  = Number(product.originalPrice) || 0;
        if (wheelPrice <= 0) return;

        var safeImg = safeWheelUrl(product.image, 'assets/img/logo.png', true);
        // Build a minimal product object compatible with KaelStore.addToCart
        var cartProduct = {
            id: product.linkedProductId || ('wheel-' + (product.name || 'prize').replace(/\s+/g, '-')),
            name: product.name,
            price: wheelPrice,
            image: safeImg,
            inStock: true,
            colors: [],
            sizes: []
        };

        var added = false;
        if (window.KaelStore && typeof window.KaelStore.addToCart === 'function') {
            window.KaelStore.addToCart(cartProduct, 1, {
                price: wheelPrice,
                wheelOrigPrice: origPrice,
                image: safeImg,
                wheelDeal: true
            });
            added = true;
        } else {
            // Fallback: write directly to localStorage cart (1 piece max per wheel reward)
            try {
                var cart = JSON.parse(localStorage.getItem('kael_cart') || '[]');
                var vKey = cartProduct.id + '::::::wheel';
                var idx = cart.findIndex(function(x) { return (x.variantKey || x.id) === vKey; });
                var item = {
                    id: cartProduct.id,
                    variantKey: vKey,
                    name: product.name,
                    price: wheelPrice,
                    wheelOrigPrice: origPrice,
                    image: safeImg,
                    color: '', colorHex: '', size: '',
                    qty: 1,
                    wheelDeal: true
                };
                if (idx >= 0) {
                    cart[idx].qty = 1;
                    cart[idx].price = wheelPrice;
                    cart[idx].wheelOrigPrice = origPrice;
                } else {
                    cart.push(item);
                }
                localStorage.setItem('kael_cart', JSON.stringify(cart));
                added = true;
            } catch(e) {}
        }

        if (added) {
            try {
                localStorage.setItem('kael_wheel_deal', JSON.stringify({
                    productId: cartProduct.id,
                    name: product.name,
                    wheelPrice: wheelPrice,
                    origPrice: origPrice,
                    image: product.image || ''
                }));
            } catch(e) {}

            var addBtn = document.querySelector('.wwp-add-cart-btn');
            if (addBtn) {
                addBtn.innerHTML = '<i class="fas fa-check-circle"></i> ' + wheelTr('تمت الإضافة بالسعر المخفض!', 'Added at Deal Price!');
                if (addBtn.classList) addBtn.classList.add('added-done');
                addBtn.disabled = true;
            }
            var goCartEl = document.querySelector('.wwp-go-cart-btn');
            if (goCartEl) {
                goCartEl.style.display = 'inline-flex';
            }
        }
    }

    function closeWinPopup() { var ov = document.getElementById('wheel-win-overlay'); if (ov) ov.classList.remove('active'); }

    function spawnConfetti(c) {
        if (!c) return; var cols = ['#C5A059','#FFD700','#fff','#d4af61','#103C2B'];
        for (var i = 0; i < 30; i++) {
            var p = document.createElement('div'); p.className = 'wheel-confetti';
            p.style.left = Math.random() * 100 + '%'; p.style.top = Math.random() * 30 + '%';
            p.style.backgroundColor = cols[Math.floor(Math.random() * cols.length)];
            p.style.animationDelay = (Math.random() * 0.5) + 's'; p.style.animationDuration = (1 + Math.random()) + 's';
            c.appendChild(p); setTimeout(function(el) { if (el.parentNode) el.parentNode.removeChild(el); }, 2500, p);
        }
    }

    // ===== FIREBASE + INSTANT CACHE =====
    var WHEEL_CACHE_KEY = 'kael_wheel_cache_v1';
    var lastWheelHash = '';
    function applyWheelData(list) {
        var clean = Array.isArray(list) ? list.filter(Boolean) : (list && typeof list === 'object' ? Object.values(list).filter(Boolean) : []);
        if (!clean.length) return;
        var h = JSON.stringify(clean);
        if (h === lastWheelHash) return;
        lastWheelHash = h;
        wheelProducts = clean;
        buildIdleStrip(wheelProducts);
        updateSpinsUI();
    }

    function loadFromFirebase() {
        var hasCached = false;
        try {
            var cached = JSON.parse(localStorage.getItem(WHEEL_CACHE_KEY));
            if (Array.isArray(cached) && cached.length) {
                hasCached = true;
                applyWheelData(cached);
            }
        } catch (e) {}

        fetch('https://kael-85f70-default-rtdb.firebaseio.com/lucky_wheel.json')
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(d) {
                var clean = Array.isArray(d) ? d.filter(Boolean) : (d && typeof d === 'object' ? Object.values(d).filter(Boolean) : []);
                if (clean.length) {
                    applyWheelData(clean);
                    try { localStorage.setItem(WHEEL_CACHE_KEY, JSON.stringify(clean)); } catch (err) {}
                } else if (!hasCached) {
                    applyWheelData(defaultProducts);
                }
            })
            .catch(function() {
                if (!hasCached) applyWheelData(defaultProducts);
            });

        import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js').then(function(fa) {
            import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js').then(function(fd) {
                var cfg = { apiKey:"AIzaSyDuynSBIWoQYcuyRYEjXEZ8qhnbMMU0pfE", databaseURL:"https://kael-85f70-default-rtdb.firebaseio.com", projectId:"kael-85f70" };
                var app; try { app = fa.initializeApp(cfg, 'wr'); } catch(e) { app = fa.getApp('wr'); }
                fd.onValue(fd.ref(fd.getDatabase(app), 'lucky_wheel'), function(snap) {
                    var d = snap.val();
                    var clean = Array.isArray(d) ? d.filter(Boolean) : (d && typeof d === 'object' ? Object.values(d).filter(Boolean) : []);
                    if (clean.length) {
                        applyWheelData(clean);
                        try { localStorage.setItem(WHEEL_CACHE_KEY, JSON.stringify(clean)); } catch (err) {}
                    } else if (!hasCached && !wheelProducts.length) {
                        applyWheelData(defaultProducts);
                    }
                });
            });
        }).catch(function() { if (!hasCached && !wheelProducts.length) applyWheelData(defaultProducts); });
    }

    // ===== INIT =====
    function init() {
        var btn = document.getElementById('wheel-spin-btn'); if (btn) btn.addEventListener('click', spin);
        var cl = document.getElementById('wheel-win-close'); if (cl) cl.addEventListener('click', closeWinPopup);
        var ov = document.getElementById('wheel-win-overlay'); if (ov) ov.addEventListener('click', function(e) { if(e.target === ov) closeWinPopup(); });
        loadFromFirebase();
    }

    window.KaelLuckyWheelRefresh = function() {
        if (wheelProducts.length) buildIdleStrip(wheelProducts);
        else buildIdleStrip(defaultProducts);
        updateSpinsUI();
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();


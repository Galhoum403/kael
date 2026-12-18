// ==========================================
// LYLIX SCRIPT CONFIGURATION
// Edit this file to customize your store!
// ==========================================

const LylixConfig = {
    // 1. General Settings
    storeName: "Kael",
    siteUrl: "https://kael-egy.com",
    storeDescription: "متجر Kael وجهتك الأولى للهدايا الفاخرة، الساعات، والإكسسوارات. تسوق الآن لأفضل الهدايا لجميع المناسبات.",

    // 2. Contact Information
    phone: "0111 311 9058",
    instapayNumber: "01146232215",
    walletNumber: "01063318540",
    transferNumber: "01146232215",
    email: "kael.customer@gmail.com",
    address: "القاهرة، مصر",
    whatsappNumber: "201113119058",

    // 2b. Social Media & Bio Links
    social: {
        facebook: "https://facebook.com/KaelOfficial1",
        instagram: "https://www.instagram.com/_.__kael__._",
        whatsapp: "https://wa.me/201113119058",
        tiktok: "https://tiktok.com/@kael_official_",
        linksPage: "links.html"
    },

    // 3. Integrations
    reflowProjectID: "1911270116",
    web3formsAccessKey: "585d1f02-f9d1-4a09-86f9-955c5233b239",

    // 3b. Google Analytics, Search Console & Behavior Analytics (Public Tracking IDs only - Safe for client code)
    seo: {
        // ضع كود Google Analytics 4 (Measurement ID) هنا بمجرد إنشائه، مثال: "G-XXXXXXXXXX"
        ga4MeasurementId: "G-KP6GER1XJF",
        // ضع كود التحقق من Google Search Console (قيمة content فقط)
        googleSiteVerification: "",
        // اختياري: Microsoft Clarity Project ID لخرائط الحرارة وسلوك الزوار
        clarityId: "zv6h67jddv"
    },

    // 4. Design & Colors
    colors: {
        primary: "#C5A059",    // Gold
        secondary: "#103C2B",  // Dark Green
        textDark: "#333333"
    },

    // 4b. Reflow Category Mapping (Friendly slugs -> Live Reflow Category IDs & Arabic titles)
    categoryAliases: {
        topsale: "52135929",
        offers: "52135929",
        justarrived: "74607950",
        occasions: "979852273",
        bridal: "601704586",
        birthday: "766123984",
        wedding: "780330277",
        baby: "607399455",
        graduation: "1052647750",
        anniversary: "865502379",
        recipient: "888236600",
        kids: "1333493095",
        men: "1237856653",
        women: "1243649810",
        departments: "1079230708",
        wallets: "1601001001",
        bags: "1601001002",
        perfumes: "1601001003",
        giftboxes: "1601001004",
        sunglasses: "1601001005",
        accessories: "1501892014",
        watches: "1152034393",
        custom: "1524486963",
        giftcard: "1601001006",
        giftcards: "1601001006"
    },

    categoryNames: {
        "52135929": "عروض مميزة",
        "74607950": "وصل حديثاً",
        "979852273": "تسوق بالمناسبة",
        "601704586": "تجهيز عرائس",
        "766123984": "هدايا أعياد الميلاد",
        "780330277": "هدايا زواج وخطوبة",
        "607399455": "هدايا سبوع ومواليد",
        "1052647750": "هدايا التخرج",
        "865502379": "هدايا ذكرى سنوية",
        "888236600": "لمن الهدية؟",
        "1333493095": "هدايا أطفال",
        "1237856653": "هدايا رجالي",
        "1243649810": "هدايا نسائي",
        "1079230708": "الأقسام العامة",
        "1601001001": "محافظ وكراته",
        "1601001002": "شنط وهاند باج",
        "1601001003": "عطور وبرفانات",
        "1601001004": "بوكسات وأطقم هدايا",
        "1601001005": "نظارات شمسية",
        "1501892014": "إكسسوارات",
        "1152034393": "ساعات فاخرة",
        "1524486963": "هدايا مخصصة بالاسم",
        "1601001006": "بطاقات الهدايا Gift Card"
    },

    // 5. Dynamic Navigation Menu (Rendered across both Desktop & Mobile menus automatically)
    navigation: [
        { title: "الرئيسية", url: "/" },
        { title: "تسوق الآن", url: "shop.html" },
        { title: "العروض الخاصة", url: "offers.html" },
        { title: "تسوق بالمناسبة 🎈", isDropdown: true, items: [
            { title: "هدايا أعياد الميلاد", url: "shop.html?category=766123984" },
            { title: "هدايا زواج وخطوبة", url: "shop.html?category=780330277" },
            { title: "تجهيز عرائس", url: "shop.html?category=601704586" },
            { title: "هدايا سبوع ومواليد", url: "shop.html?category=607399455" },
            { title: "هدايا التخرج", url: "shop.html?category=1052647750" },
            { title: "هدايا ذكرى سنوية", url: "shop.html?category=865502379" }
        ]},
        { title: "لمن الهدية؟ 🎁", isDropdown: true, items: [
            { title: "رجالي", url: "shop.html?category=1237856653" },
            { title: "نسائي", url: "shop.html?category=1243649810" },
            { title: "أطفال", url: "shop.html?category=1333493095" }
        ]},
        { title: "الأقسام 💎", isDropdown: true, items: [
            { title: "محافظ وكراته", url: "shop.html?category=1601001001" },
            { title: "شنط وهاند باج", url: "shop.html?category=1601001002" },
            { title: "ساعات فاخرة", url: "shop.html?category=1152034393" },
            { title: "عطور وبرفانات", url: "shop.html?category=1601001003" },
            { title: "إكسسوارات", url: "shop.html?category=1501892014" },
            { title: "نظارات شمسية", url: "shop.html?category=1601001005" },
            { title: "بوكسات وأطقم هدايا", url: "shop.html?category=1601001004" },
            { title: "مخصصة بالاسم", url: "shop.html?category=1524486963" },
            { title: "بطاقات الهدايا Gift Card", url: "shop.html?category=1601001006" }
        ]},
        { title: "اعرض منتجاتك 🤝", url: "partners.html", highlight: true },
        { title: "تواصل معنا", url: "contact.html" }
    ]
};

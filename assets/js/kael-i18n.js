// ==========================================
// KAEL STOREFRONT BILINGUAL ENGINE (AR <-> EN)
// ==========================================
(function (global) {
    'use strict';

    const LANG_KEY = 'kael_lang';
    const isInternalPortal = /kael-portal|kael-packaging|kael-setup/i.test((global.location && global.location.pathname) || '');

    function readSavedLang() {
        if (isInternalPortal) return 'ar';
        try {
            const v = global.localStorage && global.localStorage.getItem(LANG_KEY);
            return v === 'en' ? 'en' : 'ar';
        } catch (e) {
            return 'ar';
        }
    }

    let currentLang = readSavedLang();

    function applyHtmlAttrs(lang) {
        if (typeof document === 'undefined' || !document.documentElement) return;
        const root = document.documentElement;
        root.setAttribute('data-kael-lang', lang);
        root.setAttribute('lang', lang === 'en' ? 'en' : 'ar');
        root.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
    }

    if (!isInternalPortal) applyHtmlAttrs(currentLang);

    const CATEGORY_EN = {
        '52135929': 'Featured Offers',
        '74607950': 'Just Arrived',
        '979852273': 'Shop by Occasion',
        '601704586': 'Bridal Prep',
        '766123984': 'Birthday Gifts',
        '780330277': 'Wedding & Engagement',
        '607399455': 'Baby Shower & Newborn',
        '1052647750': 'Graduation Gifts',
        '865502379': 'Anniversary Gifts',
        '888236600': 'Who is the Gift For?',
        '1333493095': 'Kids Gifts',
        '1237856653': 'Gifts for Him',
        '1243649810': 'Gifts for Her',
        '1079230708': 'All Categories',
        '1601001001': 'Wallets & Cardholders',
        '1601001002': 'Bags & Handbags',
        '1601001003': 'Perfumes & Fragrances',
        '1601001004': 'Gift Boxes & Sets',
        '1601001005': 'Sunglasses',
        '1501892014': 'Accessories',
        '1152034393': 'Luxury Watches',
        '1524486963': 'Personalized Gifts',
        '1601001006': 'Gift Cards'
    };

    const CITY_EN = {
        'القاهرة': 'Cairo',
        'الجيزة': 'Giza',
        'القليوبية': 'Qalyubia',
        'الإسكندرية': 'Alexandria',
        'الدقهلية': 'Dakahlia',
        'الشرقية': 'Sharqia',
        'الغربية': 'Gharbia',
        'المنوفية': 'Monufia',
        'البحيرة': 'Beheira',
        'كفر الشيخ': 'Kafr El Sheikh',
        'دمياط': 'Damietta',
        'بورسعيد': 'Port Said',
        'الإسماعيلية': 'Ismailia',
        'السويس': 'Suez',
        'الفيوم': 'Fayoum',
        'بني سويف': 'Beni Suef',
        'المنيا': 'Minya',
        'أسيوط': 'Asyut',
        'سوهاج': 'Sohag',
        'قنا': 'Qena',
        'الأقصر': 'Luxor',
        'أسوان': 'Aswan',
        'البحر الأحمر': 'Red Sea',
        'مطروح': 'Matrouh',
        'جنوب سيناء': 'South Sinai',
        'شمال سيناء': 'North Sinai',
        'الوادي الجديد': 'New Valley'
    };

    const VARIANT_EN = {
        'أسود': 'Black',
        'أبيض': 'White',
        'ذهبي': 'Gold',
        'فضي': 'Silver',
        'روز جولد': 'Rose Gold',
        'كحلي': 'Navy',
        'زيتوني': 'Olive Green',
        'بني': 'Brown',
        'عنابي': 'Burgundy',
        'بيج': 'Beige',
        'رمادي': 'Gray',
        'أخضر': 'Green',
        'أزرق': 'Blue',
        'أحمر': 'Red',
        'أصفر': 'Yellow',
        'برتقالي': 'Orange',
        'بنفسجي': 'Purple',
        'وردي': 'Pink',
        'سماوي': 'Sky Blue',
        'جملي': 'Camel',
        'نحاسي': 'Bronze',
        'برونزي': 'Bronze',
        'بني فاتح': 'Light Brown',
        'بني غامق': 'Dark Brown',
        'رمادي غامق': 'Dark Gray',
        'ابيض': 'White',
        'برجندي': 'Burgundy',
        'هافان': 'Havana Tan',
        'شكل 1': 'Style 1',
        'شكل 2': 'Style 2',
        'شكل 3': 'Style 3',
        'شكل 4': 'Style 4',
        'كبير': 'Large',
        'متوسط': 'Medium',
        'صغير': 'Small',
        'مقاس موحد': 'One Size'
    };

    // Exact normalized text -> English dictionary for static HTML pages & shared UI
    const PHRASES = {
        // Top header, header & navigation
        'مصر': 'Egypt',
        'القاهرة، مصر': 'Cairo, Egypt',
        'القائمة': 'Menu',
        'المفضلة': 'Wishlist',
        'عربتي': 'Cart',
        'ابحث عن منتج...': 'Search products...',
        'بحث': 'Search',
        'الرئيسية': 'Home',
        'تسوق الآن': 'Shop Now',
        'عروض مميزة 🌟': 'Special Offers 🌟',
        'العروض الخاصة': 'Special Offers',
        'تسوق بالمناسبة 🎈': 'Occasions 🎈',
        'لمن الهدية؟ 🎁': 'Recipients 🎁',
        'الأقسام 💎': 'Categories 💎',
        'اعرض منتجاتك 🤝': 'Sell With Us 🤝',
        'تواصل معنا': 'Contact Us',
        'هدايا أعياد الميلاد': 'Birthday Gifts',
        'أعياد الميلاد': 'Birthdays',
        'هدايا زواج وخطوبة': 'Wedding & Engagement',
        'زواج وخطوبة': 'Wedding & Engagement',
        'تجهيز عرائس': 'Bridal Prep',
        'هدايا سبوع ومواليد': 'Newborn Gifts',
        'سبوع ومواليد': 'Newborn & Baby',
        'هدايا التخرج': 'Graduation Gifts',
        'تخرج': 'Graduation',
        'هدايا ذكرى سنوية': 'Anniversary Gifts',
        'ذكرى سنوية': 'Anniversary',
        'هدايا رجالي': 'For Him',
        'رجالي': 'For Him',
        'هدايا نسائي': 'For Her',
        'نسائي': 'For Her',
        'هدايا أطفال': 'For Kids',
        'أطفال': 'For Kids',
        'محافظ وكراته': 'Wallets & Cardholders',
        'شنط وهاند باج': 'Bags & Handbags',
        'ساعات فاخرة': 'Luxury Watches',
        'عطور وبرفانات': 'Perfumes & Fragrances',
        'إكسسوارات': 'Accessories',
        'نظارات شمسية': 'Sunglasses',
        'بوكسات وأطقم هدايا': 'Gift Boxes & Sets',
        'بوكسات هدايا': 'Gift Boxes',
        'هدايا مخصصة بالاسم': 'Personalized Gifts',
        'مخصصة بالاسم': 'Personalized',
        'بطاقات الهدايا Gift Card': 'Gift Cards',

        // Year-End Ribbon
        'عروض آخر السنة': 'Year-End Sale',
        'تخفيضات اخر السنه متاحه الان': 'Year-end discounts are live now',
        'تصفح العروض': 'Browse Offers',

        // Homepage Hero & Occasions & Type Showcase & Sections
        'أيام': 'Days',
        'ساعات': 'Hours',
        'دقيقة': 'Min',
        'ثانية': 'Sec',
        'تسوق بالمناسبة': 'Shop by Occasion',
        'الأقسام السابقة': 'Previous Categories',
        'الأقسام التالية': 'Next Categories',
        'جلد طبيعي، معدن وفلات أنيقة': 'Genuine leather, metal & sleek slim designs',
        'شنط يد وكتف وسفر بتصميم فاخر': 'Luxury handbags, shoulder & travel bags',
        'موديلات كلاسيك وعصرية راقية': 'Classic & modern refined timepieces',
        'روائح شرقية وعالمية مميزة': 'Signature oriental & international scents',
        'أقلام، أساور وإكسسوارات راقية': 'Pens, bracelets & refined accessories',
        'إطارات عصرية وحماية متكاملة': 'Modern frames & full UV protection',
        'أطقم جاهزة وتغليف يليق بمناسبتك': 'Ready sets wrapped for your occasion',
        'حفر وتجهيز خاص باسم من تحب': 'Custom engraved with your loved one’s name',
        'بطاقة هدايا رقمية بالإيميل (200 / 500 / 1000 ج.م)': 'Digital email gift cards (200 / 500 / 1000 EGP)',
        'تصفح القسم': 'Explore Category',
        'دفع آمن 100%': '100% Secure Payment',
        'نضمن لك حماية تامة لبياناتك': 'Complete protection for your data',
        'شحن سريع': 'Fast Shipping',
        'توصيل لباب البيت في أسرع وقت': 'Quick doorstep delivery',
        'جودة مضمونة': 'Guaranteed Quality',
        'خامات مختارة بعناية ومطابقة للوصف': 'Carefully curated premium materials',
        'وصل حديثاً': 'New Arrivals',
        'الأكثر مبيعاً': 'Best Sellers',
        'عروض وخصومات مميزة': 'Featured Offers & Deals',
        'جميع المنتجات': 'All Products',
        'عرض المزيد': 'View More',
        'عرض القسم': 'View Category',
        'بطاقات الهدايا Gift Cards 🎁': 'Kael Gift Cards 🎁',
        'هدية رقمية فاخرة تصل بالبريد الإلكتروني بدون مصاريف شحن لتُهديها لمن تحب': 'A luxury digital gift delivered via email with zero shipping fees for someone special',

        // Lucky Wheel static HTML
        '🎰 جرّب حظك واربح': '🎰 Try Your Luck & Win',
        'خصم فوري!': 'an Instant Deal!',
        'لف العجلة واحصل على عرض حصري لا يتكرر': 'Spin the wheel for a limited-time exclusive offer',
        '🎉 مبروك! ربحت عرض حصري': '🎉 Congrats! Exclusive Deal Won',
        'أضف المنتج مباشرة إلى سلة التسوق بالسعر الحصري بعد الخصم أو اطلب عبر واتساب!': 'Add directly to your cart at the exclusive wheel price or order via WhatsApp!',
        'اطلب عبر واتساب': 'Order via WhatsApp',
        'الذهاب للسلة لإتمام الطلب': 'Go to Cart to Checkout',
        'عرض المنتج': 'View Product',

        // Footer & Newsletter
        'اشترك في قائمتنا البريدية': 'Subscribe to Our Newsletter',
        'احصل على أحدث العروض الحصرية وكوبونات الخصم مباشرة على بريدك': 'Get exclusive offers and discount coupons straight to your inbox',
        'أدخل بريدك الإلكتروني...': 'Enter your email address...',
        'اشترك الآن': 'Subscribe',
        'نقدم لك تشكيلة فاخرة من الهدايا، الساعات، والإكسسوارات التي تليق بأصحاب الذوق الرفيع. الجودة والأناقة هما عنواننا.': 'We bring you a luxury collection of gifts, watches, and accessories crafted for refined taste. Quality and elegance are our signature.',
        'تابعنا على السوشيال ميديا': 'Follow Us on Social Media',
        'كل الروابط': 'All Links',
        'روابط هامة': 'Quick Links',
        'عروض مميزة': 'Special Offers',
        'اعرض منتجاتك': 'Sell With Us',
        'جميع الروابط': 'All Links',
        'خدمة العملاء': 'Customer Care',
        'قائمة المفضلة': 'My Wishlist',
        'عربة التسوق': 'Shopping Cart',
        'سياسة الاسترجاع والاستبدال': 'Return & Exchange Policy',
        'الشروط والأحكام': 'Terms & Conditions',
        '© 2026 جميع الحقوق محفوظة': '© 2026 All Rights Reserved',

        // Shop & Offers & Product pages
        'اكتشف تشكيلتنا الفاخرة من الهدايا والإكسسوارات لجميع المناسبات': 'Explore our luxury collection of gifts & accessories for every occasion',
        'وصل حديثاً ✨': 'New Arrivals ✨',
        'الأكثر مبيعاً 🔥': 'Best Sellers 🔥',
        'العروض والخصومات 🏷️': 'Deals & Discounts 🏷️',
        'Gift Card 🎁': 'Gift Cards 🎁',
        'ابحث داخل المنتجات...': 'Search products...',
        'ابحث داخل العروض...': 'Search offers...',
        'جميع الأقسام': 'All Categories',
        'الأحدث': 'Newest',
        'الأكثر خصماً': 'Biggest Discount',
        'السعر: الأقل للأعلى': 'Price: Low to High',
        'السعر: الأعلى للأقل': 'Price: High to Low',
        'الخصومات فقط 🏷️': 'On Sale Only 🏷️',
        'المتاح فقط': 'In Stock Only',
        'إعادة ضبط': 'Reset',
        'منتجات قد تعجبك': 'You May Also Like',
        'منتجات قد تعجبك أيضاً': 'You May Also Like',
        'تشكيلة مختارة بعناية خصيصاً لك': 'Handpicked selection tailored for you',
        'أبرز العروض والخصومات': 'Top Deals & Discounts',
        'تسوق الآن واستفد من الخصومات الحصرية': 'Shop now and enjoy exclusive limited-time savings',
        'جاري تحميل تفاصيل المنتج...': 'Loading product details...',

        // Cart & Custom Packaging Modal
        'كيف تحب أن نغلف هديتك؟': 'How Would You Like Your Gift Wrapped?',
        'اختر التغليف الذي يناسب ذوقك ليجعل هديتك لا تُنسى (اختياري)': 'Pick a luxury wrapping option to make your gift unforgettable (optional)',
        'تغليف عادي (مجاني)': 'Standard Wrap (Free)',
        'تغليف مخصص فاخر ✨': 'Luxury Custom Wrap ✨',
        'صمم تغليفك بنفسك': 'Customize Your Gift Box',
        '1. اختر نوع البوكس:': '1. Choose Box Style:',
        'بوكس كلاسيك': 'Classic Box',
        'بوكس قطيفة فاخر': 'Luxury Velvet Box',
        'بوكس خشبي محفور': 'Engraved Wooden Box',
        '2. إضافات الهدية:': '2. Gift Add-ons:',
        'بابلز لحماية الهدية': 'Protective Bubble Wrap',
        'كارت إهداء مطبوع': 'Printed Gift Card',
        'متاح قريباً': 'Coming Soon',
        '3. تخصيص الاسم (اختياري):': '3. Custom Name Engraving (Optional):',
        'حفر / طباعة اسم على البوكس': 'Engrave / Print Name on Box',
        'اكتب الاسم هنا (مثال: أحمد)...': 'Enter name here (e.g. Ahmed)...',
        'إجمالي التغليف:': 'Wrapping Total:',
        'إلغاء': 'Cancel',
        'حفظ وإرفاق بالطلب': 'Save & Attach to Order',

        // Contact Page
        'نحن هنا لخدمتك': 'We Are Here to Help',
        'لديك استفسار عن منتج؟ واجهت مشكلة في الطلب؟ أو ترغب في التعاون معنا؟ فريقنا مستعد للرد عليك في أسرع وقت ممكن.': 'Have a question about a product, need help with an order, or want to partner with us? Our team will get back to you promptly.',
        'معلومات التواصل': 'Contact Information',
        'العنوان': 'Address',
        'مدينة نصر، القاهرة، جمهورية مصر العربية': 'Nasr City, Cairo, Egypt',
        'هاتف / واتساب': 'Phone / WhatsApp',
        'البريد الإلكتروني': 'Email',
        'أرسل لنا رسالة': 'Send Us a Message',
        'الاسم بالكامل': 'Full Name',
        'اكتب اسمك هنا...': 'Enter your name...',
        'رقم الهاتف': 'Phone Number',
        'رقم الموبايل...': 'Mobile number...',
        'الرسالة أو الاستفسار': 'Message or Inquiry',
        'اكتب رسالتك أو استفسارك هنا...': 'Write your message or inquiry here...',
        'إرسال الرسالة الآن': 'Send Message',

        // Partners Page
        'النجاح لا يكتمل إلا بك!': 'Success Is Better Together!',
        'نحن في Kael نؤمن بأن الشراكات القوية هي أساس النمو المتبادل. مكانك محفوظ بيننا، وعلامتك التجارية تستحق أن تتألق على منصتنا لتصل إلى عملائنا المميزين الذين يبحثون عن الجودة والفخامة.': 'At Kael, we believe strong partnerships drive mutual growth. Your brand deserves to shine on our platform and reach discerning shoppers seeking luxury and quality.',
        'لماذا تعرض منتجاتك في Kael؟': 'Why Showcase Your Products on Kael?',
        'جمهور مستهدف': 'Targeted Audience',
        'نحن نستقطب شريحة واسعة من العملاء الباحثين عن المنتجات الراقية، الهدايا، والعطور. منتجك سيُعرض أمام العميل الصحيح.': 'We attract shoppers specifically looking for luxury gifts, watches, and fragrances — putting your products in front of the right buyers.',
        'واجهة عرض فاخرة': 'Luxury Storefront',
        'لن يكون منتجك مجرد عنصر في قائمة طويلة. نحن نصمم تجربة تصفح تبرز فخامة منتجك وتزيد من جاذبيته للمشتري.': 'Your products won’t get lost in a generic list. We craft a curated presentation that elevates your brand appeal.',
        'تسويق رقمي قوي': 'Strong Digital Marketing',
        'نستثمر في الحملات الإعلانية وتحسين محركات البحث (SEO) لضمان تدفق مستمر للزوار وزيادة مطردة في المبيعات لك ولنا.': 'We invest in targeted ad campaigns and SEO to drive steady traffic and continuous sales growth.',
        'شروط وسياسات الانضمام': 'Partnership Requirements',
        'الجودة العالية:': 'High Quality:',
        'يجب أن تتوافق المنتجات مع معايير الجودة الخاصة بنا (خامات ممتازة، تغليف احترافي).': 'Products must meet our quality standards (premium materials and neat packaging).',
        'توفر المخزون:': 'Stock Availability:',
        'الالتزام بتوفير كميات مناسبة من المنتجات المعروضة لتجنب إلغاء طلبات العملاء.': 'Maintain reliable inventory quantities to avoid order cancellations.',
        'صور احترافية:': 'Clean Photography:',
        'يشترط تقديم صور واضحة وعالية الدقة للمنتجات بخلفيات موحدة تليق بهوية الموقع.': 'Provide crisp, high-resolution product photos consistent with our store aesthetic.',
        'الأسعار التنافسية:': 'Competitive Pricing:',
        'تقديم أفضل الأسعار والعروض الخاصة لعملاء Kael لضمان سرعة دوران المبيعات.': 'Offer fair pricing and attractive deals for Kael customers to drive turnover.',
        'الجدية والالتزام:': 'Commitment:',
        'نحن نبحث عن شركاء حقيقيين للنجاح على المدى الطويل وليس لمجرد عرض عابر.': 'We seek reliable long-term partners committed to lasting growth.',
        '"نحن لا نبحث عن موردين، بل نبحث عن شركاء يكملون معنا لوحة النجاح."': '“We don’t just look for suppliers — we look for partners who grow with us.”',
        'جاهز لتنضم لفريق الكبار؟': 'Ready to Partner With Us?',
        'تواصل معنا الآن عبر واتساب وأرسل نبذة عن منتجاتك لنبدأ تقييم الشراكة فوراً.': 'Reach out on WhatsApp with a brief overview of your products and let’s get started.',
        'تواصل لتقديم طلب شراكة': 'Apply via WhatsApp',

        // Return Policy Page
        'في': 'At',
        '، نلتزم بتقديم أفضل تجربة تسوق لعملائنا، ونطبق سياسات الاسترجاع وفقاً لقانون حماية المستهلك المصري لضمان حقوقكم كاملة.': ', we are committed to providing an exceptional shopping experience and apply return policies in accordance with Egyptian Consumer Protection Law.',
        '1. فترات الاسترجاع المسموحة': '1. Eligible Return Windows',
        'الاسترجاع العادي (تغيير الرأي):': 'Standard Return (Change of Mind):',
        'يحق للعميل استرجاع المنتج خلال': 'Customers may return a product within',
        '14 يوماً': '14 days',
        'من تاريخ الاستلام، بشرط أن يكون المنتج بحالته الأصلية تماماً ولم يتم استخدامه.': 'of delivery, provided it remains completely unused and in original condition.',
        'المنتجات المعيبة:': 'Defective Items:',
        'يحق للعميل استرجاع أو استبدال المنتج خلال': 'Customers may return or exchange an item within',
        '30 يوماً': '30 days',
        'من تاريخ الاستلام في حال اكتشاف عيب صناعة، وفقاً لقانون حماية المستهلك.': 'of delivery if a manufacturing defect is found, under consumer protection law.',
        '2. شروط قبول الاسترجاع': '2. Return Conditions',
        'يجب إرجاع المنتج في عبوته الأصلية وبنفس الحالة التي تم استلامه بها، مع كافة الملصقات والملحقات والهدايا الترويجية المرفقة (إن وجدت).': 'Items must be returned in their original packaging and condition, with all tags, accessories, and promotional gifts (if any).',
        'استثناءات غير قابلة للاسترجاع:': 'Non-Returnable Exceptions:',
        'المنتجات القابلة للتلف السريع، العطور ومستحضرات التجميل (إذا تم فتح الغلاف البلاستيكي لأسباب صحية)، والمنتجات المصنعة خصيصاً أو المنقوشة بناءً على طلب العميل (إلا إذا كان بها عيب مصنعي).': 'Perishables, opened perfumes/cosmetics (for hygiene reasons), and custom-made or engraved items (unless defective).',
        '3. مصاريف وتكاليف الشحن': '3. Return Shipping Fees',
        'إذا كان الاسترجاع بسبب': 'If the return is due to a',
        'منتج معيب أو خطأ في الطلب': 'defective item or order mistake',
        '، يتحمل متجر Kael كافة رسوم الشحن وإرجاع المنتج.': ', Kael Store covers all return shipping costs.',
        'تغيير الرغبة أو الخطأ من قبل العميل': 'change of mind or customer selection error',
        '(مثل اختيار مقاس أو لون خاطئ)، يتحمل العميل رسوم الشحن للإرجاع.': '(such as picking the wrong size/color), the customer covers return shipping.',
        '4. آلية استرداد الأموال': '4. Refund Process',
        'بعد استلامنا للمنتج المرتجع وفحصه في مستودعاتنا (يستغرق الفحص من 2 إلى 4 أيام عمل)، سيتم إرسال رسالة تأكيد بقبول الاسترجاع.': 'Once received and inspected at our warehouse (2–4 business days), a confirmation notice will be sent.',
        'الدفع عند الاستلام:': 'Cash on Delivery:',
        'سيتم رد المبلغ عبر قسيمة شراء (Voucher) صالحة لمدة عام، أو عبر تحويل بنكي / محفظة إلكترونية حسب رغبة العميل.': 'Refunded via a 1-year store voucher, bank transfer, or e-wallet per your preference.',
        'البطاقات الائتمانية:': 'Credit/Debit Cards:',
        'سيتم رد المبلغ إلى نفس البطاقة المستخدمة في الدفع، وقد يستغرق ظهور المبلغ في حسابك من 7 إلى 14 يوم عمل حسب سياسة البنك المصدر.': 'Refunded to the original card within 7–14 business days depending on your issuing bank.',
        'إذا كان لديك أي استفسار حول طلبك، لا تتردد في': 'If you have any questions about your order, feel free to',
        'التواصل مع خدمة العملاء': 'contact Customer Care',

        // Terms Page
        'مرحباً بك في موقع': 'Welcome to',
        '. تخضع عملية استخدامك لهذا الموقع وشرائك للمنتجات للشروط والأحكام التالية، المتوافقة مع القوانين التجارية في جمهورية مصر العربية.': '. Your use of this website and purchases made here are governed by the following Terms & Conditions under Egyptian commercial law.',
        '1. شروط الاستخدام وحساب العميل': '1. Terms of Use & Accounts',
        'يجب أن لا يقل عمر المستخدم عن 18 عاماً لإجراء عمليات الشراء، أو أن يتم ذلك تحت إشراف الوالدين أو الوصي القانوني.': 'Users must be at least 18 years old to place orders, or shop under the supervision of a parent or legal guardian.',
        'أنت مسؤول بالكامل عن الحفاظ على سرية بيانات حسابك وكلمة المرور، وعن كافة الأنشطة التي تحدث تحت حسابك.': 'You are solely responsible for maintaining account confidentiality and all activity under your account.',
        'يحتفظ الموقع بالحق في تعليق أو إلغاء الحسابات التي تنتهك هذه الشروط أو تعرض أمان الموقع للخطر.': 'We reserve the right to suspend or terminate accounts that violate these terms or compromise site security.',
        '2. الطلبات، التسعير وتوافر المنتجات': '2. Orders, Pricing & Availability',
        'جميع الطلبات تخضع للقبول وتوافر المنتج. في حال نفاد المنتج بعد إتمام الطلب، سيتم إبلاغك واسترداد المبلغ كاملاً.': 'All orders are subject to acceptance and stock availability. If an item becomes unavailable after ordering, we will notify and refund you in full.',
        'نحرص على دقة الأسعار، ولكن في حال وجود خطأ مطبعي في تسعير منتج، يحتفظ Kael بالحق في إلغاء الطلب (مع إشعار العميل) ورد المبلغ المدفوع.': 'While we strive for pricing accuracy, in the event of a typographical pricing error, Kael reserves the right to cancel the order and refund any payment.',
        '3. التوصيل واستلام الطلبات': '3. Delivery & Order Receipt',
        'مدة التوصيل المحددة هي مجرد تقديرات وتعتمد على شركة الشحن وعنوان التسليم داخل محافظات مصر.': 'Delivery timeframes are estimates depending on the courier and destination governorate in Egypt.',
        'يُعد توقيع العميل على إيصال الاستلام بمثابة إقرار باستلام المنتجات بحالة ممتازة وخالية من أي عيوب ظاهرية.': 'Signing the delivery receipt confirms that the items arrived in good condition with no visible defects.',
        'باستخدامك للموقع، فإنك توافق ضمنياً على هذه الشروط. إذا كان لديك استفسار، يرجى': 'By using this website, you agree to these terms. If you have questions, please',
        'الاتصال بنا': 'contact us',

        // 404 Page
        'عذراً، هذه الصفحة غير موجودة!': 'Sorry, This Page Was Not Found!',
        'يبدو أن الرابط الذي تحاول فتحه غير صحيح أو تم نقله. يمكنك العودة إلى متجر Kael أو تصفح أحدث الهدايا والعروض الحصرية.': 'The link you opened may be incorrect or moved. Return to Kael Store or browse our latest gifts and exclusive deals.',

        // Links Page
        'المتجر الرئيسي': 'Main Store',
        'مشاركة الروابط': 'Share Links',
        'متجر الهدايا الفاخرة، الساعات، والإكسسوارات ✨': 'Luxury Gifts, Watches & Accessories Store ✨',
        'كل روابطنا الرسمية وتواصلنا المباشر في مكان واحد': 'All our official links & direct contact in one place',
        'حسابات التواصل الاجتماعي': 'Social Media Channels',
        'صفحة فيسبوك الرسمية | Facebook': 'Official Facebook Page',
        'حساب إنستجرام الرسمي | Instagram': 'Official Instagram Account',
        'حساب تيك توك | TikTok': 'Official TikTok Account',
        'تواصل معنا عبر واتساب | WhatsApp': 'Chat With Us on WhatsApp',
        'المتجر والخدمات': 'Store & Services',
        'المتجر الإلكتروني — Kael Store': 'Online Store — Kael Store',
        'تصفح جميع الهدايا والأقسام': 'Browse All Gifts & Categories',
        'العروض الخاصة والتخفيضات 🌟': 'Special Offers & Deals 🌟',
        'اعرض منتجاتك معنا (شركاء النجاح) 🤝': 'Sell With Us (Partners) 🤝',
        'تواصل معنا وموقعنا': 'Contact Us & Location',
        'الحساب الرسمي الموثق': 'Verified Official Account',
        'اتصل بنا': 'Call Us',
        'اتصال هاتفي': 'Phone Call',
        'صفحة روابط Kael': 'Kael Official Links Page',
        'تم نسخ رابط الصفحة بنجاح! ✅': 'Page link copied successfully! ✅',

        // Social titles / aria-labels & misc static strings
        'صفحة فيسبوك': 'Facebook Page',
        'فيسبوك': 'Facebook',
        'حساب إنستجرام': 'Instagram Account',
        'إنستجرام': 'Instagram',
        'حساب تيك توك': 'TikTok Account',
        'تيك توك': 'TikTok',
        'تواصل واتساب': 'WhatsApp Chat',
        'واتساب': 'WhatsApp',
        'تفاصيل المنتج': 'Product Details',
        'اعرض منتجاتك (شركاء النجاح)': 'Sell With Us (Partners)',
        'اكتب رسالتك أو استفسارك هنا...': 'Write your message or inquiry here...',
        'ج.م': 'EGP',

        // Lucky Wheel static HTML placeholders
        'لديك 3 محاولات متبقية اليوم': 'You have 3 spins left today',
        'لف العجلة!': 'Spin the Wheel!',
        'اسم المنتج': 'Product Name',
        'أضف للعربة بسعر العجلة': 'Add to Cart at Wheel Price'
    };

    const originalTextMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    const originalAttrMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

    function normText(s) {
        return String(s || '').replace(/\s+/g, ' ').trim();
    }

    function translateTextValue(raw, lang) {
        if (!raw) return raw;
        const clean = normText(raw);
        if (!clean) return raw;
        const leading = (raw.match(/^\s*/) || [''])[0];
        const trailing = (raw.match(/\s*$/) || [''])[0];
        if (lang === 'en') {
            let en = PHRASES[clean] || CITY_EN[clean] || VARIANT_EN[clean] || CATEGORY_EN[clean];
            if (!en && /^[+-]?\s*[\d,.\u0660-\u0669]+\s*ج\.م$/.test(clean)) {
                en = clean.replace(/\s*ج\.م$/, ' EGP');
            }
            if (!en) return raw;
            return leading + en + trailing;
        }
        return raw;
    }

    function shouldSkipElement(el, forAttr) {
        if (!el || !el.tagName) return true;
        const tag = el.tagName.toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'PRE') return true;
        if (!forAttr && tag === 'TEXTAREA') return true;
        if (el.id === 'kael-lang-toggle' || (el.closest && el.closest('#kael-lang-toggle, [data-no-i18n]'))) return true;
        return false;
    }

    function translateDom(rootEl) {
        if (isInternalPortal || !rootEl || typeof document === 'undefined') return;
        const lang = currentLang;

        // 1. Text nodes
        const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
            if (!node.parentElement || shouldSkipElement(node.parentElement)) continue;
            textNodes.push(node);
        }

        textNodes.forEach(tn => {
            if (originalTextMap && !originalTextMap.has(tn)) {
                originalTextMap.set(tn, tn.nodeValue);
            }
            const orig = originalTextMap ? originalTextMap.get(tn) : tn.nodeValue;
            if (lang === 'ar') {
                if (tn.nodeValue !== orig) tn.nodeValue = orig;
            } else {
                const translated = translateTextValue(orig, 'en');
                if (translated !== tn.nodeValue) tn.nodeValue = translated;
            }
        });

        // 2. Attributes (placeholder, title, aria-label, alt on category cards)
        const attrNames = ['placeholder', 'title', 'aria-label'];
        const allEls = rootEl.querySelectorAll ? rootEl.querySelectorAll('[placeholder], [title], [aria-label]') : [];
        allEls.forEach(el => {
            if (shouldSkipElement(el, true)) return;
            let saved = originalAttrMap ? originalAttrMap.get(el) : null;
            if (!saved) {
                saved = {};
                attrNames.forEach(attr => {
                    if (el.hasAttribute(attr)) saved[attr] = el.getAttribute(attr);
                });
                if (originalAttrMap) originalAttrMap.set(el, saved);
            }
            attrNames.forEach(attr => {
                if (!(attr in saved)) return;
                const origAttr = saved[attr];
                if (lang === 'ar') {
                    if (el.getAttribute(attr) !== origAttr) el.setAttribute(attr, origAttr);
                } else {
                    const tr = PHRASES[normText(origAttr)] || origAttr;
                    if (el.getAttribute(attr) !== tr) el.setAttribute(attr, tr);
                }
            });
        });
    }

    function t(arText, enText) {
        return currentLang === 'en' ? enText : arText;
    }

    function formatPrice(val) {
        const num = Number(val) || 0;
        return currentLang === 'en'
            ? num.toLocaleString('en-US') + ' EGP'
            : num.toLocaleString('ar-EG') + ' ج.م';
    }

    function translateCategory(catIdOrAr, fallbackAr) {
        if (currentLang !== 'en') return fallbackAr || String(catIdOrAr || '');
        const key = String(catIdOrAr || '').trim();
        return CATEGORY_EN[key] || PHRASES[normText(fallbackAr || key)] || fallbackAr || key;
    }

    function translateCity(arCity) {
        const clean = normText(arCity);
        if (currentLang !== 'en') return arCity;
        return CITY_EN[clean] || clean;
    }

    function translateVariant(val) {
        const clean = normText(val);
        if (currentLang !== 'en') return val;
        return VARIANT_EN[clean] || clean;
    }

    function updateToggleButtons() {
        document.querySelectorAll('.kael-lang-btn').forEach(btn => {
            if (currentLang === 'en') {
                btn.innerHTML = '<i class="fas fa-globe" aria-hidden="true"></i><span>عربي</span>';
                btn.setAttribute('title', 'التبديل إلى اللغة العربية');
                btn.setAttribute('aria-label', 'Switch to Arabic');
            } else {
                btn.innerHTML = '<i class="fas fa-globe" aria-hidden="true"></i><span>EN</span>';
                btn.setAttribute('title', 'Switch to English');
                btn.setAttribute('aria-label', 'Switch to English');
            }
        });
    }

    function setLang(nextLang) {
        if (isInternalPortal) return;
        const normalized = nextLang === 'en' ? 'en' : 'ar';
        if (normalized === currentLang) {
            updateToggleButtons();
            return;
        }
        currentLang = normalized;
        try {
            if (global.localStorage) global.localStorage.setItem(LANG_KEY, currentLang);
        } catch (e) {}

        applyHtmlAttrs(currentLang);
        translateDom(document.body);
        updateToggleButtons();

        if (global.KaelWishlist && typeof global.KaelWishlist.refreshLanguage === 'function') {
            global.KaelWishlist.refreshLanguage();
        }
        if (global.KaelStore && typeof global.KaelStore.refreshLanguage === 'function') {
            global.KaelStore.refreshLanguage();
        }
        if (typeof global.KaelLuckyWheelRefresh === 'function') {
            global.KaelLuckyWheelRefresh();
        }
        try {
            global.dispatchEvent(new CustomEvent('kael:langchange', { detail: { lang: currentLang } }));
        } catch (e) {}
    }

    function toggleLang() {
        setLang(currentLang === 'en' ? 'ar' : 'en');
    }

    global.KaelI18n = {
        getLang: () => currentLang,
        isEn: () => currentLang === 'en',
        setLang,
        toggleLang,
        t,
        formatPrice,
        translateCategory,
        translateCity,
        translateVariant,
        translateDom,
        updateToggleButtons
    };
})(window);

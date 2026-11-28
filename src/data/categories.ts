export interface CategoryFaq {
  q: string;
  a: string;
}

export interface CanonicalCategory {
  slug: string;
  ar: string;
  en: string;
  rawCategories: string[];
  seoTitleAr: string;
  seoTitleEn: string;
  seoDescAr: string;
  seoDescEn: string;
  introAr: string;
  introEn: string;
  faqsAr: CategoryFaq[];
  faqsEn: CategoryFaq[];
}

export const CANONICAL_CATEGORIES: CanonicalCategory[] = [
  {
    slug: 'gift-favor-boxes',
    ar: 'علب الهدايا والتوزيعات',
    en: 'Gift & Favor Boxes',
    rawCategories: ['علب هدايا وتوزيعات', 'علب هدايا وأطقم', 'إكسسوارات وبراويز هدايا'],
    seoTitleAr: 'علب هدايا وتوزيعات وأطقم بالجملة | المربع الفضي السعودية',
    seoTitleEn: 'Wholesale Gift & Favor Boxes in Saudi Arabia | Silver Square',
    seoDescAr: 'تشكيلة واسعة من علب الهدايا والتوزيعات الفاخرة وأطقم العلب بالجملة في السعودية مع إمكانية طباعة شعار متجرك وتوصيل لجميع المدن.',
    seoDescEn: 'Wholesale luxury gift boxes, favor boxes, and rigid box sets in Saudi Arabia with custom logo printing and nationwide delivery.',
    introAr: 'نوفر لك تشكيلة متكاملة من علب الهدايا والتوزيعات الفاخرة وأطقم البوكسات بمقاسات وألوان متعددة جاهزة للشحن بالجملة مع خدمة طباعة الهوية البصرية لمشروعك.',
    introEn: 'Explore our wholesale collection of luxury gift boxes, favor boxes, and rigid box sets available in multiple dimensions and colors with custom branding options.',
    faqsAr: [
      { q: 'هل تتوفر طباعة الشعار على علب الهدايا والتوزيعات؟', a: 'نعم، تتوفر طباعة الشعار باللون الواحد أو الختم الحراري الذهبي والفضي والطباعة الكاملة حسب الكمية المطلوبة.' },
      { q: 'كيف تتم التعبئة والطلب بالجملة؟', a: 'تُباع المنتجات بالكرتون الجاهز للشحن، وتقدر تضيف الأصناف لسلة التسعيرة وترسلها مباشرة لمندوب المبيعات عبر واتساب.' },
      { q: 'هل يوجد توصيل لمدن السعودية خارج الخبر؟', a: 'نعم، نشحن لجميع مدن المملكة بما فيها الرياض، جدة، الدمام، مكة، المدينة، أبها، وخميس مشيط.' },
    ],
    faqsEn: [
      { q: 'Can you print our brand logo on gift boxes?', a: 'Yes, we offer single-color printing, gold/silver foil stamping, and full-color custom branding based on order volume.' },
      { q: 'How are wholesale orders packed?', a: 'Products are supplied in factory-sealed master cartons. Add your selected items to the quote cart to receive an instant wholesale quote via WhatsApp.' },
      { q: 'Do you deliver across Saudi Arabia?', a: 'Yes, we ship from Al Khobar to Riyadh, Jeddah, Dammam, Makkah, Madinah, Abha, Khamis Mushait, and all Saudi cities.' },
    ],
  },
  {
    slug: 'sweets-bakery-boxes',
    ar: 'علب الحلى والمخبوزات',
    en: 'Sweets & Bakery Boxes',
    rawCategories: ['علب الحلى', 'علب الحلى والمخبوزات', 'علب واكواب الحلى'],
    seoTitleAr: 'علب حلى ومخبوزات وكب كيك بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Sweets, Dessert & Bakery Boxes | Silver Square',
    seoDescAr: 'علب حلى، علب كب كيك، علب شوكولاتة ومخبوزات آمنة غذائياً بنافذة شفافة أو طباعة خاصة للكافيهات والأسر المنتجة في السعودية.',
    seoDescEn: 'Food-safe wholesale dessert boxes, cupcake boxes, chocolate boxes, and bakery packaging with window and custom logo printing in Saudi Arabia.',
    introAr: 'علب حلى وكب كيك ومخبوزات مصنوعة من ورق مقوى آمن غذائياً يحافظ على شكل وجودة الحلويات أثناء العرض والتوصيل، بمقاسات تناسب الشوكولاتة والكيك والمعجنات.',
    introEn: 'Food-grade paperboard dessert, chocolate, and cupcake boxes engineered to keep pastries intact and visually appealing during display and delivery.',
    faqsAr: [
      { q: 'هل علب الحلى آمنة لملامسة الطعام مباشرة؟', a: 'نعم، جميع علب الحلى والمخبوزات مصنوعة من خامات ورقية غذائية معتمدة ومناسبة للحلويات والشوكولاتة والمخبوزات.' },
      { q: 'هل تتوفر علب بنافذة شفافة وتقسيمات للكب كيك؟', a: 'نعم، نوفر علب كب كيك بـ 4 و6 و12 فتحة وعلب حلى بنافذة علوية شفافة وبأحجام متعددة.' },
      { q: 'كم مدة تنفيذ الطلبات المطبوعة؟', a: 'الطلبات الجاهزة السادة تُشحن فوراً، والطلبات المطبوعة بشعار مشروعك تستغرق عادة من 10 إلى 14 يوم عمل.' },
    ],
    faqsEn: [
      { q: 'Are your bakery boxes food-safe?', a: 'Yes, all our sweets and bakery boxes are made from certified food-grade paperboard suitable for direct contact with desserts and pastries.' },
      { q: 'Do you stock windowed boxes and cupcake inserts?', a: 'Yes, we offer 4, 6, and 12-cavity cupcake boxes as well as clear-window pastry boxes in multiple sizes.' },
      { q: 'What is the turnaround time for custom printed boxes?', a: 'Plain stock items ship immediately; custom-printed orders typically take 10 to 14 working days.' },
    ],
  },
  {
    slug: 'paper-fabric-bags',
    ar: 'الأكياس الورقية والقماش',
    en: 'Paper & Fabric Bags',
    rawCategories: ['أكياس ورقية', 'أكياس ورقية وقماش', 'اكياس  ورق', 'أكياس ملابس وفساتين'],
    seoTitleAr: 'أكياس ورقية وقماش بالجملة مع الطباعة | المربع الفضي',
    seoTitleEn: 'Wholesale Paper & Non-Woven Fabric Bags | Silver Square',
    seoDescAr: 'أكياس ورقية كرافت وملونة وأكياس قماش بيد حبل أو مبروم للمطاعم والكافيهات ومتاجر الهدايا بالجملة في السعودية.',
    seoDescEn: 'Wholesale kraft paper bags, laminated gift bags, and non-woven fabric tote bags for restaurants, cafes, and retail stores in Saudi Arabia.',
    introAr: 'مجموعة ضخمة من الأكياس الورقية الفاخرة وأكياس القماش القابلة لإعادة الاستخدام بجميع المقاسات والألوان، مثالية لطلبات التوصيل ومتاجر القهوة والهدايا.',
    introEn: 'A comprehensive range of kraft, laminated paper, and reusable fabric bags in dozens of dimensions and colors for takeaway, cafes, and retail.',
    faqsAr: [
      { q: 'هل تتحمل الأكياس الورقية وزن وجبات المطاعم والمشروبات؟', a: 'نعم، تتوفر سماكات عالية (كرافت ومقوى) بقاعدة عريضة تتحمل علب الطعام وحاملات الأكواب بثبات.' },
      { q: 'هل يمكن طباعة شعار المطعم أو المتجر على الأكياس؟', a: 'نعم، ننفذ طباعة الشعار بلون واحد أو ألوان متعددة على الأكياس الورقية والقماشية.' },
      { q: 'هل تتوفر مقاسات صغيرة للتوزيعات وكبيرة للطلبات العائلية؟', a: 'نعم، تبدأ المقاسات من 12 سم للتوزيعات والعطور وتصل حتى 45+ سم للطلبات الكبيرة والملابس.' },
    ],
    faqsEn: [
      { q: 'Are the paper bags strong enough for restaurant orders?', a: 'Yes, our heavy-duty kraft and wide-gusset bags securely hold meal boxes and cup carriers.' },
      { q: 'Can we print our brand logo on paper and fabric bags?', a: 'Yes, we provide single-color and multi-color custom printing on both paper and non-woven fabric bags.' },
      { q: 'What sizes are available?', a: 'Sizes range from compact 12 cm favor bags up to 45+ cm retail and family-order takeaway bags.' },
    ],
  },
  {
    slug: 'shipping-packaging-bags',
    ar: 'أكياس التغليف والشحن',
    en: 'Shipping & Packaging Bags',
    rawCategories: ['أكياس تغليف وشحن'],
    seoTitleAr: 'أكياس شحن وتغليف سلوفان وبلاستيك بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Poly Mailers & Packaging Pouches | Silver Square',
    seoDescAr: 'أكياس شحن للمتاجر الإلكترونية، أكياس سلوفان ذاتية اللصق، وأكياس تغليف بيد وسحاب بالجملة في السعودية.',
    seoDescEn: 'Wholesale e-commerce shipping poly mailers, self-sealing cellophane bags, and zippered packaging pouches in Saudi Arabia.',
    introAr: 'حلول عملية للمتاجر الإلكترونية ومشاريع التوصيل: أكياس شحن مقاومة للتمزق بشريط لاصق محكم، وأكياس تغليف شفافة وسلوفان بجميع المقاسات.',
    introEn: 'Durable shipping mailers with tamper-evident adhesive strips alongside self-sealing clear pouches for e-commerce and retail operations.',
    faqsAr: [
      { q: 'هل أكياس الشحن مقاومة للماء والتمزق؟', a: 'نعم، مصنوعة من بولي إيثيلين عالي المتانة بشريط إغلاق ذاتي محكم يحمي الشحنات أثناء النقل.' },
      { q: 'هل تتوفر أكياس تغليف شفافة للمنتجات والحلويات؟', a: 'نعم، تتوفر أكياس سلوفان وOPP شفافة وسادة ومنقوشة بمقاسات تبدأ من 7×9 سم.' },
      { q: 'هل يمكن طلب كميات جملة للمتاجر الإلكترونية؟', a: 'نعم، جميع الأصناف متوفرة بأسعار الجملة وبالكرتون مع توصيل سريع لكل مناطق المملكة.' },
    ],
    faqsEn: [
      { q: 'Are your shipping mailers waterproof and tear-resistant?', a: 'Yes, they are made from high-tensile polyethylene with strong self-sealing adhesive strips.' },
      { q: 'Do you carry clear OPP/cellophane bags?', a: 'Yes, clear self-adhesive bags are available in multiple dimensions starting from 7x9 cm.' },
      { q: 'Do you supply bulk wholesale quantities for e-commerce brands?', a: 'Yes, all pouches and mailers are stocked in wholesale cartons with delivery across Saudi Arabia.' },
    ],
  },
  {
    slug: 'food-boxes',
    ar: 'علب وبوكسات الطعام',
    en: 'Food Packaging Boxes',
    rawCategories: ['علب طعام', 'بوكس', 'بوكسات', 'صحون', 'زبادي ورقية'],
    seoTitleAr: 'بوكسات طعام وعلب برجر ومطاعم بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Restaurant Food & Burger Boxes | Silver Square',
    seoDescAr: 'علب طعام، بوكسات برجر وبطاطس، علب وجبات مع حامل كوب، وصحون وزبادي ورقية للمطاعم والكافيهات في السعودية.',
    seoDescEn: 'Wholesale food boxes, burger boxes, combo meal boxes with cup holders, paper bowls, and plates for Saudi restaurants and cafes.',
    introAr: 'علب وبوكسات طعام مصممة خصيصاً للمطاعم والسحابية والكافيهات: علب برجر، علب وجبات سريعة، بوكسات جمعة، وبوكسات مدمجة بحامل كوب مقاومة للزيوت والحرارة.',
    introEn: 'Grease-resistant, heat-retaining meal boxes, burger boxes, combo boxes with cup holders, and paper bowls built for high-volume restaurants and cloud kitchens.',
    faqsAr: [
      { q: 'هل علب الطعام مقاومة للزيوت والرطوبة؟', a: 'نعم، مزودة بطبقة عزل غذائية تمنع تسرب الزيوت وتحفظ حرارة وقرمشة الطعام أثناء التوصيل.' },
      { q: 'هل توفرون تصميم وطباعة هوية كاملة لبوكسات المطعم؟', a: 'نعم، فريق التصميم يجهز بروفة كاملة لشعار مطعمك على جميع مقاسات البوكسات قبل بدء الطباعة.' },
      { q: 'ما الحد الأدنى لطلب بوكسات الطعام المطبوعة؟', a: 'الحد الأدنى يختلف حسب المقاس ونوع الطباعة، أضف الأصناف لسلة التسعيرة ويزودك المندوب بالتفاصيل فوراً.' },
    ],
    faqsEn: [
      { q: 'Are the food boxes grease- and moisture-resistant?', a: 'Yes, they feature food-safe barrier linings that prevent oil leakage and preserve warmth during delivery.' },
      { q: 'Do you design and print full restaurant branding?', a: 'Yes, our in-house design team prepares complete mockups across your entire packaging lineup before production.' },
      { q: 'What is the minimum order quantity for custom printed boxes?', a: 'MOQs vary by box style and print finish. Add items to the quote cart for an exact rep quotation.' },
    ],
  },
  {
    slug: 'corrugated-cartons',
    ar: 'البوكسات وكراتين الشحن',
    en: 'Boxes & Shipping Cartons',
    rawCategories: ['بوكسات وكراتين', 'كراتين شحن وتغليف'],
    seoTitleAr: 'كراتين شحن وبوكسات كرتون مقوى بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Corrugated Shipping Cartons & Mailer Boxes | Silver Square',
    seoDescAr: 'كراتين شحن متينة بمقاسات متعددة وبوكسات كرتون مموج (كرافت وأبيض وأسود) للمتاجر والمطاعم والشحن في السعودية.',
    seoDescEn: 'Heavy-duty wholesale corrugated shipping cartons and mailer boxes in kraft, white, and black across Saudi Arabia.',
    introAr: 'كراتين شحن وبوكسات كرتون مموج عالية التحمل لحماية منتجاتك أثناء الشحن البري والجوي، متوفرة بمقاسات قياسية للشحن المحلي والدولي مع خيار الطباعة الخارجية والداخلية.',
    introEn: 'Heavy-duty corrugated shipping cartons and mailer boxes engineered to protect shipments nationwide, available plain or custom-printed inside and out.',
    faqsAr: [
      { q: 'كم طبقة سماكة كراتين الشحن المتوفرة؟', a: 'تتوفر كراتين 3 طبقات (E-Flute / B-Flute) للشحن الخفيف والمتوسط و5 طبقات للأحمال الثقيلة.' },
      { q: 'هل تتوفر كراتين شحن بمقاسات المتاجر الإلكترونية (بوكسات بريدية)؟', a: 'نعم، تتوفر بوكسات شحن ذاتية الإغلاق بألوان كرافت وأبيض وأسود بمقاسات متعددة.' },
      { q: 'هل يمكن طباعة شعار المتجر على كراتين الشحن؟', a: 'نعم، نوفر طباعة خارجية وداخلية احترافية تعكس هوية علامتك التجارية عند فتح الشحنة.' },
    ],
    faqsEn: [
      { q: 'What corrugated board strengths do you offer?', a: 'We supply 3-ply (E-Flute/B-Flute) for standard e-commerce mailers and 5-ply heavy-duty master cartons.' },
      { q: 'Do you stock self-locking mailer boxes?', a: 'Yes, mailer boxes are stocked in kraft, white, and black across multiple sizes.' },
      { q: 'Can we print our logo inside and outside the carton?', a: 'Yes, both exterior and interior custom branding are available for an elevated unboxing experience.' },
    ],
  },
  {
    slug: 'cups-lids',
    ar: 'الأكواب والأغطية',
    en: 'Paper & Plastic Cups & Lids',
    rawCategories: ['اكواب', 'اغطية اكواب', 'اكواب بلاستيك', 'علب كانز'],
    seoTitleAr: 'أكواب ورقية وبلاستيكية وأغطية للكافيهات مع الطباعة | المربع الفضي',
    seoTitleEn: 'Custom Printed Paper & Plastic Cups & Lids | Silver Square',
    seoDescAr: 'طباعة وتوريد أكواب قهوة ورقية (سنجل ودبل وول)، أكواب بلاستيك PET/PP للمشروبات الباردة، وأغطية محكمة الإغلاق للكافيهات في السعودية.',
    seoDescEn: 'Wholesale custom-printed single-wall and double-wall paper coffee cups, cold PET/PP plastic cups, and secure-fit lids for Saudi cafes.',
    introAr: 'أكواب ورقية للمشروبات الساخنة وأكواب بلاستيكية شفافة للقهوة الباردة والعصائر مع أغطيتها المحكمة بجميع المقاسات (4، 7، 8، 9، 12، 16 أونص) وجودة طباعة فائقة.',
    introEn: 'Hot paper cups (single and double wall), crystal-clear cold PET/PP cups, and leak-proof lids in all standard cafe sizes (4–16 oz) with crisp logo printing.',
    faqsAr: [
      { q: 'ما المقاسات المتوفرة لأكواب القهوة الورقية والبلاستيكية؟', a: 'نوفر جميع مقاسات الكافيهات القياسية: 4، 7، 8، 9، 12، و16 أونص مع أغطية شرب ومسطحة وقبة.' },
      { q: 'هل الأغطية محكمة الإغلاق وما تسرّب مع التوصيل؟', a: 'نعم، الأغطية مصممة بمقاسات مطابقة للأكواب (80مم و90مم) لضمان ثبات كامل وعدم التسرب.' },
      { q: 'هل يتوفر كوب دبل وول (طبقتين) للمشروبات الساخنة؟', a: 'نعم، تتوفر أكواب طبقة واحدة وطبقتين (دبل وول) ومموجة لعزل الحرارة بدون حاجة لكم إضافي.' },
    ],
    faqsEn: [
      { q: 'What cup sizes do you supply?', a: 'We stock all standard cafe sizes: 4, 7, 8, 9, 12, and 16 oz with matching sip, flat, and dome lids.' },
      { q: 'Are your lids leak-resistant for delivery?', a: 'Yes, precision 80mm and 90mm rim fits ensure a tight, spill-resistant seal for delivery apps.' },
      { q: 'Do you offer double-wall insulated hot cups?', a: 'Yes, single-wall, double-wall, and ripple-wall hot cups are available plain or custom printed.' },
    ],
  },
  {
    slug: 'cafe-supplies',
    ar: 'مستلزمات المقاهي والكافيهات',
    en: 'Cafe & Coffee Supplies',
    rawCategories: ['مستلزمات مقاهي', 'ترمس', 'زجاج'],
    seoTitleAr: 'مستلزمات كافيهات ومقاهي بالجملة (فلاتر V60، ترمس، حاملات) | المربع الفضي',
    seoTitleEn: 'Wholesale Cafe & Specialty Coffee Supplies | Silver Square',
    seoDescAr: 'مستلزمات المقاهي والقهوة المختصة بالجملة: فلاتر قهوة V60، بوكسات الجمعات والترمس، حاملات أكواب، وأكياس محامص في السعودية.',
    seoDescEn: 'Wholesale cafe essentials in Saudi Arabia: V60 coffee filters, gathering coffee dispensers, cup carriers, and specialty coffee supplies.',
    introAr: 'كل ما يحتاجه الكافيه ومحامص القهوة المختصة من مستلزمات يومية: فلاتر V60 معتمدة، بوكسات الجمعات الحرارية، حاملات الأكواب، وزجاجات المشروبات الباردة.',
    introEn: 'Essential daily supplies for cafes and specialty coffee roasteries: FSC-certified V60 filters, insulated gathering boxes, cup holders, and cold-brew bottles.',
    faqsAr: [
      { q: 'هل فلاتر القهوة V60 متوفرة بمقاسات 01 و02؟', a: 'نعم، تتوفر فلاتر ورقية نقية معتمدة بشهادة FSC بمقاسات 01 و02.' },
      { q: 'كم مدة حفظ الحرارة في بوكس الجمعات (الترمس)؟', a: 'يحتوي على كيس ألمنيوم حراري داخلي يحفظ حرارة القهوة لساعات ومناسب لتوصيل طلبات الجمعات والمكاتب.' },
      { q: 'هل يمكن تجهيز باقة كاملة لمشروع كافيه جديد؟', a: 'نعم، نوفر باقات متكاملة تشمل الأكواب والأكياس والبوكسات والمناديل بهوية بصرية موحدة.' },
    ],
    faqsEn: [
      { q: 'Do you supply both V60 size 01 and 02 filters?', a: 'Yes, we supply pure FSC-certified conical paper filters in sizes 01 and 02.' },
      { q: 'How well do the gathering coffee dispenser boxes retain heat?', a: 'They include an internal insulated aluminum bladder that keeps coffee hot for hours during delivery and events.' },
      { q: 'Can you equip a brand-new cafe with a full packaging launch kit?', a: 'Yes, we offer turnkey cafe packaging packages with unified branding across every item.' },
    ],
  },
  {
    slug: 'party-decoration',
    ar: 'مستلزمات الحفلات والتزيين',
    en: 'Party & Decoration Supplies',
    rawCategories: ['مستلزمات حفلات وتزيين', 'شرائط وخيوط تغليف'],
    seoTitleAr: 'مستلزمات حفلات وتغليف وتزيين وشرائط بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Party, Cake Toppers & Ribbons | Silver Square',
    seoDescAr: 'تغريسات حلى، شرائط ساتان وخيوط خيش، وزينة وتفاصيل تغليف الهدايا والحفلات بالجملة في السعودية.',
    seoDescEn: 'Wholesale cake toppers, satin ribbons, jute twine, and decorative finishing supplies for bakeries and gift shops in Saudi Arabia.',
    introAr: 'إضافات التزيين اللي ترفع قيمة التقديم والتغليف: شرائط تغليف، خيوط خيش، تغريسات حلى، وتفاصيل فاخرة لمحلات الهدايا والمخابز والكافيهات.',
    introEn: 'Finishing touches that elevate presentation: decorative cake picks, jute twine, ribbons, and gift accents supplied at wholesale carton prices.',
    faqsAr: [
      { q: 'هل تتوفر شرائط مطبوعة بشعار المتجر؟', a: 'نعم، تتوفر شرائط سادة جاهزة بالجملة وإمكانية الطباعة الخاصة حسب الكمية.' },
      { q: 'هل تغريسات الحلى آمنة غذائياً؟', a: 'نعم، مصنوعة من خامات خشبية وبلاستيكية آمنة مخصصة لتقديم الحلويات والفواكه.' },
      { q: 'هل تُباع مستلزمات التزيين بالكرتون أو بالدرزن؟', a: 'تُباع بكميات الجملة (بالكرتون أو الدرزن حسب كل صنف)، وتفاصيل الشد موضحة في صفحة كل منتج.' },
    ],
    faqsEn: [
      { q: 'Are custom logo-printed ribbons available?', a: 'Yes, we supply stock wholesale ribbons and offer custom logo ribbon printing based on quantity.' },
      { q: 'Are dessert picks food-safe?', a: 'Yes, our wooden and decorative picks are food-grade and hygienic for pastry and fruit presentation.' },
      { q: 'How are decoration supplies sold?', a: 'Items are sold in wholesale cartons or dozens; exact packing details are listed on each product page.' },
    ],
  },
  {
    slug: 'wrapping-paper',
    ar: 'ورق التغليف واللف والكريشة',
    en: 'Wrapping & Sandwich Paper',
    rawCategories: ['ورق تغليف وكريشة', 'ورق لف'],
    seoTitleAr: 'ورق ساندوتش وورق تغليف وكريشة بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Sandwich Wrap & Gift Wrapping Paper | Silver Square',
    seoDescAr: 'ورق لف ساندوتش مقاوم للدهون مطبوع بشعار مطعمك، وورق كريشة وتغليف هدايا بألوان متعددة بالجملة في السعودية.',
    seoDescEn: 'Wholesale greaseproof custom-printed sandwich wrap paper alongside colorful tissue and crepe wrapping paper in Saudi Arabia.',
    introAr: 'ورق لف ساندوتش وبرجر مقاوم للزيوت للمطاعم مع إمكانية طباعة شعارك، بالإضافة إلى تشكيلة واسعة من ورق الكريشة وورق التغليف الملون لمتاجر الهدايا والورود.',
    introEn: 'Greaseproof sandwich and burger wrap paper with custom logo printing, plus colorful crepe and gift-wrapping sheets for retail and floral shops.',
    faqsAr: [
      { q: 'هل ورق لف الساندوتش مقاوم للزيوت والحرارة؟', a: 'نعم، ورق غذائي مخصص للبرجر والشاورما والفطائر يمنع تسرّب الدهون ويحافظ على نظافة التقديم.' },
      { q: 'هل يمكن طباعة شعار المطعم بنمط متكرر على ورق الساندوتش؟', a: 'نعم، ننفذ طباعة باترن شعارك بلون واحد أو لونين بأحبار غذائية آمنة.' },
      { q: 'هل يتوفر ورق كريشة وورق زبدة بألوان متعددة؟', a: 'نعم، تتوفر ألوان متعددة جاهزة بالجملة لمتاجر الهدايا والمخابز.' },
    ],
    faqsEn: [
      { q: 'Is the sandwich wrap paper greaseproof?', a: 'Yes, it is food-grade greaseproof paper engineered for burgers, shawarma, and pastries.' },
      { q: 'Can you print a repeating brand logo pattern on wrap paper?', a: 'Yes, we print custom repeating logo patterns using food-safe inks.' },
      { q: 'Do you carry colored crepe and tissue paper in bulk?', a: 'Yes, multiple colors are stocked in wholesale cartons for gift and bakery wrapping.' },
    ],
  },
  {
    slug: 'transparent-cake-boxes',
    ar: 'علب الكيك والتورتة الشفافة',
    en: 'Transparent Cake & Torte Boxes',
    rawCategories: ['علب كيك وتورتة شفافة'],
    seoTitleAr: 'علب كيك وتورتة شفافة مرتفعة بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Transparent Clear Cake & Torte Boxes | Silver Square',
    seoDescAr: 'علب كيك وتورتة شفافة مرتفعة بقاعدة مقوى وغطاء أنيق لعرض الكيك متعدد الأدوار بالجملة في السعودية.',
    seoDescEn: 'Wholesale tall clear transparent cake and torte display boxes with sturdy bases and lids across Saudi Arabia.',
    introAr: 'علب تورتة وكيك شفافة فاخرة تبرز جمال تصميم الكيك وتوفر حماية كاملة أثناء النقل والتوصيل، متوفرة بارتفاعات ومقاسات متعددة للكيك العادي والمرتفع.',
    introEn: 'Crystal-clear tall cake and torte display boxes with reinforced bases and lids to showcase tiered cakes securely during transport.',
    faqsAr: [
      { q: 'هل تأتي علب التورتة الشفافة مع القاعدة والغطاء؟', a: 'نعم، كل علبة تشمل القاعدة المقوى والهيكل الشفاف والغطاء العلوي بألوان متعددة (أبيض، أسود، كرافت، سكري).' },
      { q: 'هل يوجد غشاء حماية على البلاستيك الشفاف؟', a: 'نعم، الجوانب الشفافة محمية بطبقة حماية تُزال قبل الاستخدام لتظهر بوضوح ولمعان كامل.' },
      { q: 'ما المقاسات المتوفرة لعلب التورتة؟', a: 'تتوفر مقاسات من 20×20 سم وحتى 30×30 سم وبارتفاعات تصل للكيك المرتفع.' },
    ],
    faqsEn: [
      { q: 'Do the transparent cake boxes include base and lid?', a: 'Yes, each set includes a reinforced base, crystal-clear walls, and matching lid.' },
      { q: 'Is the clear film protected against scratches?', a: 'Yes, clear panels come with a protective peel-off film to ensure spotless transparency.' },
      { q: 'What dimensions are stocked?', a: 'Sizes range from 20x20 cm up to 30x30+ cm with tall clearance for layered cakes.' },
    ],
  },
  {
    slug: 'plastic-jars',
    ar: 'البرطمانات والعلب البلاستيكية',
    en: 'Plastic Jars & Containers',
    rawCategories: ['برطمانات وعلب بلاستيك'],
    seoTitleAr: 'برطمانات وعلب بلاستيك شفافة غذائية بالجملة | المربع الفضي',
    seoTitleEn: 'Wholesale Food-Grade Clear Plastic Jars & Containers | Silver Square',
    seoDescAr: 'برطمانات بلاستيك PET شفافة بغطاء محكم للبهارات، المكسرات، الحلويات، والصوصات بالجملة في السعودية.',
    seoDescEn: 'Wholesale food-grade clear PET plastic jars and airtight containers for spices, nuts, sweets, and sauces in Saudi Arabia.',
    introAr: 'برطمانات وعلب بلاستيك PET شفافة وآمنة غذائياً بغطاء محكم الإغلاق، مناسبة لمحلات المكسرات والحلويات والبهارات ومشاريع الأسر المنتجة.',
    introEn: 'Food-grade clear PET plastic jars and airtight containers ideal for nuts, confectionery, spices, and specialty food brands.',
    faqsAr: [
      { q: 'هل البرطمانات البلاستيكية آمنة لتعبئة المواد الغذائية؟', a: 'نعم، مصنوعة من خامة PET الغذائية الشفافة والمعتمدة للاستخدام الغذائي.' },
      { q: 'هل الأغطية محكمة الإغلاق لحفظ القرمشة والنكهة؟', a: 'نعم، أغطية برم محكمة تحافظ على جودة المنتج وتمنع الرطوبة.' },
      { q: 'هل تتوفر خدمة طباعة ستيكرات خاصة للبرطمانات؟', a: 'نعم، نطبع لك ستيكرات مقاومة للماء بمقاس البرطمان وهوية علامتك التجارية.' },
    ],
    faqsEn: [
      { q: 'Are the plastic jars food-grade?', a: 'Yes, manufactured from clear food-grade PET safe for food storage.' },
      { q: 'Do the lids seal tightly?', a: 'Yes, screw-top lids provide a secure closure to lock in freshness.' },
      { q: 'Can you also print custom waterproof labels for the jars?', a: 'Yes, we print custom waterproof brand stickers sized specifically for your jars.' },
    ],
  },
  {
    slug: 'packaging-machines',
    ar: 'مكائن التعبئة والتغليف',
    en: 'Packaging Machines',
    rawCategories: ['مكائن التعبئة والتغليف'],
    seoTitleAr: 'مكائن تعبئة وتغليف ولحام أكواب للكافيهات | المربع الفضي',
    seoTitleEn: 'Packaging & Cup Sealing Machines | Silver Square',
    seoDescAr: 'مكائن تعبئة وتغليف ولحام حراري للأكواب والعلب للمطاعم والكافيهات في السعودية مع دعم فني وتوريد مستلزمات التشغيل.',
    seoDescEn: 'Commercial packaging and cup-sealing machines for restaurants and cafes in Saudi Arabia with consumables supply.',
    introAr: 'مكائن تعبئة وتغليف عملية للمطاعم والكافيهات ترفع سرعة التجهيز وتضمن إغلاقاً محكماً للطلبات والمنتجات.',
    introEn: 'Commercial packaging and sealing machines designed to speed up cafe and restaurant fulfillment with leak-proof seals.',
    faqsAr: [
      { q: 'هل تتوفر مستلزمات التشغيل (الأكواب والرولات) للمكائن؟', a: 'نعم، نوفر المكائن مع كامل مستلزماتها من أكواب ورولات تغليف بمقاسات مطابقة.' },
      { q: 'كيف أطلب مواصفات وعرض سعر للماكينة؟', a: 'اضغط على طلب تسعيرة عبر واتساب أو أضفها لسلة التسعيرة ليزودك فريق المبيعات بالمواصفات الكاملة والسعر.' },
      { q: 'هل يوجد شحن للمكائن لجميع مدن السعودية؟', a: 'نعم، يتم الشحن المؤمّن لجميع مناطق المملكة.' },
    ],
    faqsEn: [
      { q: 'Do you supply compatible consumables like cups and sealing films?', a: 'Yes, we supply both the machines and matching consumables.' },
      { q: 'How do I get technical specs and pricing?', a: 'Add the machine to your quote cart or tap WhatsApp to receive full specs and pricing from our sales team.' },
      { q: 'Do you ship machines nationwide?', a: 'Yes, insured delivery is available to all Saudi cities.' },
    ],
  },
];

const RAW_TO_CATEGORY = new Map<string, CanonicalCategory>();
for (const cat of CANONICAL_CATEGORIES) {
  for (const raw of cat.rawCategories) {
    RAW_TO_CATEGORY.set(raw.trim().toLowerCase(), cat);
  }
}

export function getCanonicalCategory(rawCategory?: string): CanonicalCategory {
  const key = (rawCategory || '').trim().toLowerCase();
  return RAW_TO_CATEGORY.get(key) || CANONICAL_CATEGORIES[0];
}

export function getCategoryBySlug(slug: string): CanonicalCategory | undefined {
  return CANONICAL_CATEGORIES.find((c) => c.slug === slug);
}

export interface CitySolutionPage {
  slug: string;
  cityAr: string;
  cityEn: string;
  regionAr: string;
  regionEn: string;
  deliveryAr: string;
  deliveryEn: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  headlineAr: string;
  headlineEn: string;
  introAr: string;
  introEn: string;
  featuredCategories: string[];
  faqsAr: { q: string; a: string }[];
  faqsEn: { q: string; a: string }[];
}

export const CITY_SOLUTIONS: CitySolutionPage[] = [
  {
    slug: 'riyadh-restaurant-packaging',
    cityAr: 'الرياض',
    cityEn: 'Riyadh',
    regionAr: 'منطقة الرياض',
    regionEn: 'Riyadh Province',
    deliveryAr: 'شحن سريع خلال 2–3 أيام عمل للمنتجات الجاهزة، و10–14 يوم عمل للمطبوعة',
    deliveryEn: '2–3 business days for stock items, 10–14 business days for custom printed orders',
    titleAr: 'تغليف مطاعم وكافيهات الرياض — مصنع المربع الفضي للتعبئة والتغليف',
    titleEn: 'Restaurant & Cafe Packaging Supplier in Riyadh | Silver Square',
    descAr: 'توريد وطباعة تغليف المطاعم والكافيهات في الرياض: أكواب ورقية وبلاستيكية، بوكسات طعام، أكياس ورقية، وعلب حلى بالجملة مباشرة من مصنع المربع الفضي.',
    descEn: 'Direct factory supply of custom printed cups, food boxes, paper bags, and dessert packaging for restaurants and cafes in Riyadh, Saudi Arabia.',
    headlineAr: 'تجهيز وتوريد تغليف المطاعم والكافيهات في الرياض',
    headlineEn: 'Custom Restaurant & Cafe Packaging Supply in Riyadh',
    introAr: 'نخدم أكثر من عشرات العلامات والمطاعم السحابية والكافيهات في الرياض بتغليف موحّد عالي الجودة وطباعة شعار دقيقة، مع شحن مباشر لباب الفرع أو المستودع وتخطيط للطلبات الدورية.',
    introEn: 'We supply Riyadh restaurants, cloud kitchens, and specialty cafes with unified custom-printed packaging, direct branch delivery, and scheduled replenishment.',
    featuredCategories: ['cups-lids', 'food-boxes', 'paper-fabric-bags', 'sweets-bakery-boxes'],
    faqsAr: [
      { q: 'هل توصلون طلبات التغليف لجميع أحياء الرياض؟', a: 'نعم، نشحن يومياً للرياض مع توصيل مباشر لمستودعات المطاعم والفروع في شمال وشرق وغرب وجنوب الرياض.' },
      { q: 'هل أقدر أطلب عينات قبل اعتماد الطباعة؟', a: 'نعم، نرسل لك عينات خامات ومقاسات للرياض لتفحص الجودة قبل بدء الإنتاج.' },
      { q: 'هل توفرون تخزين وإرسال دفعات دورية لفروع الرياض؟', a: 'نعم، نرتّب جدول توريد شهري أو دوري حسب استهلاك فروعك عشان ما ينقطع مخزونك.' },
    ],
    faqsEn: [
      { q: 'Do you deliver across all Riyadh districts?', a: 'Yes, we ship daily to Riyadh with direct drop-off to branches and central kitchens.' },
      { q: 'Can we inspect material samples in Riyadh before printing?', a: 'Yes, we dispatch material and size samples to Riyadh before production sign-off.' },
      { q: 'Do you support recurring branch replenishment in Riyadh?', a: 'Yes, we schedule periodic deliveries aligned with your monthly branch consumption.' },
    ],
  },
  {
    slug: 'khobar-packaging-factory',
    cityAr: 'الخبر',
    cityEn: 'Al Khobar',
    regionAr: 'المنطقة الشرقية',
    regionEn: 'Eastern Province',
    deliveryAr: 'تسليم فوري وسريع داخل الخبر والظهران خلال 24 ساعة للجاهز، و10–14 يوم للمطبوع',
    deliveryEn: 'Same/next-day delivery in Al Khobar for stock items; 10–14 days for custom print',
    titleAr: 'مصنع تغليف مطاعم وكافيهات في الخبر | المربع الفضي للتعبئة والتغليف',
    titleEn: 'Packaging Factory in Al Khobar for Restaurants & Cafes | Silver Square',
    descAr: 'مصنع المربع الفضي في الخبر لتصميم وطباعة أكواب القهوة، بوكسات المطاعم، الأكياس الورقية، وعلب الحلويات بالجملة مع تسليم سريع للخبر والظهران.',
    descEn: 'Al Khobar packaging factory specializing in custom coffee cups, meal boxes, paper bags, and wholesale bakery boxes with fast local delivery.',
    headlineAr: 'مصنع المربع الفضي في الخبر — تغليف مطعمك من التصميم لباب الفرع',
    headlineEn: 'Your Local Packaging Factory in Al Khobar',
    introAr: 'مقرنا ومصنعنا في مدينة الخبر يخدم مطاعم وكافيهات الخبر والظهران والراكة والعزيزية بأسرع استجابة، مع إمكانية معاينة العينات والطباعة المخصصة بدون وسطاء.',
    introEn: 'Headquartered in Al Khobar, we serve cafes, bakeries, and restaurants across Al Khobar and Dhahran directly from the factory with zero middlemen.',
    featuredCategories: ['cups-lids', 'cafe-supplies', 'food-boxes', 'paper-fabric-bags'],
    faqsAr: [
      { q: 'هل يمكنني معاينة العينات في الخبر مباشرة؟', a: 'نعم، فريق المبيعات الميداني في الخبر يزورك أو يرتب لك استلام العينات مباشرة.' },
      { q: 'كم يستغرق التوصيل داخل الخبر والظهران؟', a: 'الأصناف الجاهزة تسلم خلال 24 ساعة داخل الخبر والظهران، والطباعة الخاصة خلال 10–14 يوم عمل.' },
      { q: 'هل توفرون تغليف للمخابز والأسر المنتجة في الخبر؟', a: 'نعم، نوفر علب حلى وكيك وتوزيعات وأكياس ورقية بكميات جملة تناسب كل أحجام المشاريع.' },
    ],
    faqsEn: [
      { q: 'Can we view physical samples in Al Khobar?', a: 'Yes, our Al Khobar field sales team can bring samples directly to your cafe or office.' },
      { q: 'How fast is delivery in Al Khobar and Dhahran?', a: 'Stock items deliver within 24 hours; custom printed runs complete in 10–14 working days.' },
      { q: 'Do you serve bakeries and home businesses in Al Khobar?', a: 'Yes, we stock wholesale pastry, cake, and gift boxes tailored for bakeries and growing brands.' },
    ],
  },
  {
    slug: 'dammam-wholesale-packaging',
    cityAr: 'الدمام',
    cityEn: 'Dammam',
    regionAr: 'المنطقة الشرقية',
    regionEn: 'Eastern Province',
    deliveryAr: 'توصيل خلال 24–48 ساعة داخل الدمام للجاهز و10–14 يوم عمل للمطبوع',
    deliveryEn: '24–48h delivery in Dammam for stock items; 10–14 working days for custom print',
    titleAr: 'تغليف مطاعم وكافيهات وعلب جملة في الدمام | المربع الفضي',
    titleEn: 'Wholesale Packaging & Custom Printing in Dammam | Silver Square',
    descAr: 'توريد علب الطعام، أكواب القهوة، الأكياس الورقية، وعلب الهدايا والحلى بالجملة في الدمام مع طباعة شعار احترافية وتوصيل مباشر.',
    descEn: 'Wholesale food boxes, printed coffee cups, paper bags, and dessert boxes delivered directly to Dammam restaurants, cafes, and stores.',
    headlineAr: 'توريد وطباعة التغليف بالجملة في الدمام',
    headlineEn: 'Wholesale Packaging & Printing Solutions in Dammam',
    introAr: 'نغطي جميع أحياء ومناطق الدمام (الشاطئ، الفيصلية، الصناعية الثانية، وسط الدمام) بتوريد مباشر من مصنعنا في الخبر لعلب المطاعم والكافيهات وعلب الهدايا وكراتين الشحن.',
    introEn: 'Direct factory supply from nearby Al Khobar to all Dammam districts for restaurants, cafes, gift shops, and logistics cartons.',
    featuredCategories: ['food-boxes', 'paper-fabric-bags', 'gift-favor-boxes', 'corrugated-cartons'],
    faqsAr: [
      { q: 'هل التوصيل للدمام مباشر من مستودعاتكم؟', a: 'نعم، بحكم قربنا في الخبر يتم التوصيل للدمام مباشرة خلال 24 إلى 48 ساعة للطلبات الجاهزة.' },
      { q: 'هل توفرون كراتين شحن وعلب هدايا للمتاجر في الدمام؟', a: 'نعم، لدينا أكثر من 1,200 منتج تشمل كراتين الشحن وعلب الهدايا وأكياس القماش والورق.' },
      { q: 'هل الأسعار تشمل ضريبة القيمة المضافة؟', a: 'نصصدر فواتير ضريبية رسمية معتمدة منشأة سعودية (الرقم الضريبي: 312743558700003).' },
    ],
    faqsEn: [
      { q: 'Is delivery to Dammam direct from your facility?', a: 'Yes, our proximity in Al Khobar allows 24–48 hour delivery for stock cartons in Dammam.' },
      { q: 'Do you supply shipping cartons and gift boxes in Dammam?', a: 'Yes, over 1,200 wholesale SKUs covering corrugated cartons, gift sets, and paper bags.' },
      { q: 'Do you issue official Saudi VAT invoices?', a: 'Yes, all B2B orders include official ZATCA-compliant tax invoices.' },
    ],
  },
  {
    slug: 'jeddah-cafe-packaging',
    cityAr: 'جدة',
    cityEn: 'Jeddah',
    regionAr: 'منطقة مكة المكرمة',
    regionEn: 'Makkah Province',
    deliveryAr: 'شحن مؤمّن إلى جدة خلال 3–4 أيام عمل للجاهز و10–14 يوم للمطبوع',
    deliveryEn: '3–4 business days to Jeddah for stock items; 10–14 business days for custom print',
    titleAr: 'تغليف كافيهات ومطاعم جدة — طباعة أكواب وعلب بالجملة | المربع الفضي',
    titleEn: 'Cafe & Restaurant Packaging Supplier in Jeddah | Silver Square',
    descAr: 'طباعة أكواب ورقية وبلاستيكية، بوكسات برجر وحلويات، وأكياس ورقية فاخرة لمطاعم وكافيهات جدة مع شحن سريع وموثوق.',
    descEn: 'Custom-printed coffee cups, burger boxes, dessert packaging, and luxury paper bags shipped directly to Jeddah cafes and restaurants.',
    headlineAr: 'حلول تغليف الكافيهات والمطاعم في جدة',
    headlineEn: 'Custom Cafe & Restaurant Packaging for Jeddah Brands',
    introAr: 'نساعد مطاعم وكافيهات ومتاجر الحلويات في جدة على التميز بهوية تغليف احترافية تشمل الأكواب والبوكسات والأكياس وستيكرات البراند بأسعار مصنع وشحن منتظم.',
    introEn: 'Helping Jeddah cafes, patisseries, and restaurant chains stand out with factory-direct custom packaging and reliable nationwide shipping.',
    featuredCategories: ['cups-lids', 'sweets-bakery-boxes', 'transparent-cake-boxes', 'paper-fabric-bags'],
    faqsAr: [
      { q: 'كيف يتم شحن الطلبات من المصنع إلى جدة؟', a: 'نشحن عبر شركات شحن تجارية معتمدة بتغليف كرتوني محكم حتى باب فرعك أو مستودعك في جدة.' },
      { q: 'هل توفرون علب تورتة وحلى شفافة لمخابز جدة؟', a: 'نعم، تشكيلة واسعة من علب التورتة الشفافة وعلب الكب كيك والشوكولاتة متوفرة بالجملة.' },
      { q: 'هل أقدر أجمع أكثر من منتج في شحنة وحدة لجدة؟', a: 'نعم، أضف كل الأصناف في سلة التسعيرة ونجهز لك عرض سعر وشحنة موحدة توفر عليك تكلفة النقل.' },
    ],
    faqsEn: [
      { q: 'How are orders shipped to Jeddah?', a: 'We ship via commercial freight carriers in reinforced cartons straight to your Jeddah branch or warehouse.' },
      { q: 'Do you supply tall clear cake boxes for Jeddah bakeries?', a: 'Yes, we stock multiple sizes of clear cake boxes, cupcake boxes, and chocolate boxes.' },
      { q: 'Can we consolidate multiple SKUs into one shipment to Jeddah?', a: 'Yes, add all items to your quote cart for a consolidated quote and lower freight cost.' },
    ],
  },
  {
    slug: 'abha-khamis-packaging',
    cityAr: 'أبها وخميس مشيط',
    cityEn: 'Abha & Khamis Mushait',
    regionAr: 'منطقة عسير',
    regionEn: 'Asir Province',
    deliveryAr: 'مندوب ميداني مخصص في عسير + شحن منتظم خلال 3–5 أيام عمل',
    deliveryEn: 'Dedicated Asir field representative + 3–5 business day shipping',
    titleAr: 'تغليف مطاعم وكافيهات أبها وخميس مشيط | المربع الفضي',
    titleEn: 'Restaurant & Cafe Packaging in Abha & Khamis Mushait | Silver Square',
    descAr: 'توريد وطباعة تغليف المطاعم والكافيهات في أبها وخميس مشيط ومنطقة عسير مع مندوب ميداني مباشر وأكواب وبوكسات وأكياس بالجملة.',
    descEn: 'Dedicated field sales support and wholesale custom packaging for cafes, restaurants, and bakeries in Abha, Khamis Mushait, and Asir.',
    headlineAr: 'تغليف المطاعم والكافيهات في أبها وخميس مشيط (عسير)',
    headlineEn: 'Dedicated Packaging Supply for Abha & Khamis Mushait',
    introAr: 'يتواجد مندوبنا الميداني في خميس مشيط وأبها لخدمة كافيهات ومطاعم ومخابز منطقة عسير مباشرة، مع توريد كامل للأكواب والبوكسات والأكياس وعلب الحلويات.',
    introEn: 'Our dedicated Asir field representative serves cafes, restaurants, and bakeries across Abha and Khamis Mushait with direct catalog consultations and factory pricing.',
    featuredCategories: ['cups-lids', 'food-boxes', 'sweets-bakery-boxes', 'paper-fabric-bags'],
    faqsAr: [
      { q: 'هل لديكم مندوب في خميس مشيط وأبها؟', a: 'نعم، لدينا مندوب مبيعات مخصص لمنطقة عسير يزور مشروعك ويعرض عليك العينات مباشرة.' },
      { q: 'هل تغليف الأكواب الدبل وول مناسب لأجواء أبها الباردة؟', a: 'نعم، أكواب الدبل وول تحافظ على حرارة القهوة والمشروبات الساخنة لفترة أطول في الأجواء الباردة.' },
      { q: 'كم مدة التوصيل لمنطقة عسير؟', a: 'يصل الشحن التجاري خلال 3 إلى 5 أيام عمل للأصناف الجاهزة.' },
    ],
    faqsEn: [
      { q: 'Do you have a local representative in Khamis Mushait and Abha?', a: 'Yes, our dedicated Asir sales rep visits businesses across Abha and Khamis Mushait with samples.' },
      { q: 'Do you stock insulated hot cups suited for Abha’s cool climate?', a: 'Yes, our double-wall hot cups retain beverage heat longer without needing an extra sleeve.' },
      { q: 'What is the shipping time to Asir?', a: 'Stock wholesale shipments reach Abha and Khamis Mushait within 3 to 5 business days.' },
    ],
  },
  {
    slug: 'makkah-madinah-packaging',
    cityAr: 'مكة والمدينة',
    cityEn: 'Makkah & Madinah',
    regionAr: 'المنطقة الغربية',
    regionEn: 'Western Region',
    deliveryAr: 'شحن تجاري منتظم خلال 3–5 أيام عمل لجميع الأحياء والمناطق المركزية',
    deliveryEn: '3–5 business day commercial shipping to Makkah and Madinah',
    titleAr: 'تغليف مطاعم وحلويات وضيافة مكة والمدينة بالجملة | المربع الفضي',
    titleEn: 'Wholesale Food, Dates & Hospitality Packaging in Makkah & Madinah | Silver Square',
    descAr: 'توريد علب ضيافة وتوزيعات، علب تمور وحلويات، أكواب قهوة، وبوكسات مطاعم بالجملة لمكة المكرمة والمدينة المنورة.',
    descEn: 'Wholesale hospitality boxes, dates and sweets packaging, coffee cups, and restaurant meal boxes shipped to Makkah and Madinah.',
    headlineAr: 'تغليف المطاعم والضيافة والحلويات في مكة والمدينة',
    headlineEn: 'Hospitality, Dates & Restaurant Packaging for Makkah & Madinah',
    introAr: 'نلبي احتياجات مطاعم الإعاشة والكافيهات ومحلات التمور والهدايا في مكة المكرمة والمدينة المنورة بقدرة إنتاجية عالية وتوريد منتظم للمواسم ورمضان والحج.',
    introEn: 'High-volume packaging supply for catering kitchens, cafes, and dates/gift stores in Makkah and Madinah, ready for peak Ramadan and Hajj seasons.',
    featuredCategories: ['gift-favor-boxes', 'food-boxes', 'cups-lids', 'sweets-bakery-boxes'],
    faqsAr: [
      { q: 'هل تغطون طلبات المواسم العالية (رمضان والحج)؟', a: 'نعم، نخطط معك كميات المواسم مسبقاً لضمان توفر الأكواب وبوكسات الإعاشة وعلب الهدايا بدون تأخير.' },
      { q: 'هل تتوفر علب فاخرة للتمور والهدايا والتوزيعات؟', a: 'نعم، لدينا أكثر من 270 موديل لعلب الهدايا والتوزيعات والتمور بمقاسات متنوعة.' },
      { q: 'هل الشحن متوفر للفنادق والمطابخ المركزية؟', a: 'نعم، نوصل شحنات الجملة مباشرة للمستودعات والمطابخ المركزية في مكة والمدينة.' },
    ],
    faqsEn: [
      { q: 'Can you handle high-volume Ramadan and Hajj orders?', a: 'Yes, we plan seasonal production runs ahead of peak periods to guarantee uninterrupted supply.' },
      { q: 'Do you carry luxury dates and gift boxes?', a: 'Yes, over 270 wholesale gift and favor box styles suitable for dates, sweets, and souvenirs.' },
      { q: 'Do you deliver to central kitchens and hotels?', a: 'Yes, commercial bulk shipments deliver straight to central warehouses in Makkah and Madinah.' },
    ],
  },
  {
    slug: 'alahsa-jubail-packaging',
    cityAr: 'الأحساء والجبيل',
    cityEn: 'Al-Ahsa & Jubail',
    regionAr: 'المنطقة الشرقية',
    regionEn: 'Eastern Province',
    deliveryAr: 'توصيل سريع خلال 24–48 ساعة للجاهز و10–14 يوم للمطبوع',
    deliveryEn: '24–48h delivery for stock items; 10–14 working days for custom print',
    titleAr: 'تغليف مطاعم وكافيهات الأحساء والجبيل بالجملة | المربع الفضي',
    titleEn: 'Wholesale Restaurant & Cafe Packaging in Al-Ahsa & Jubail | Silver Square',
    descAr: 'توريد سريع من مصنع الخبر لتغليف مطاعم وكافيهات ومتاجر الأحساء والجبيل: أكواب مطبوعة، بوكسات طعام، علب حلى، وأكياس ورقية.',
    descEn: 'Fast factory-direct packaging delivery from Al Khobar to Al-Ahsa and Jubail for cafes, restaurants, and bakeries.',
    headlineAr: 'توريد تغليف المطاعم والكافيهات في الأحساء والجبيل',
    headlineEn: 'Fast Packaging Supply for Al-Ahsa & Jubail Businesses',
    introAr: 'بحكم وجود مصنعنا في المنطقة الشرقية، نخدم مشاريع الأحساء والجبيل بأسرع زمن توصيل وأقل تكلفة شحن لكل مستلزمات التغليف والطباعة المخصصة.',
    introEn: 'From our Eastern Province factory, we provide Al-Ahsa and Jubail brands with fast delivery and low freight costs across all custom and stock packaging.',
    featuredCategories: ['cups-lids', 'food-boxes', 'sweets-bakery-boxes', 'paper-fabric-bags'],
    faqsAr: [
      { q: 'كم مدة التوصيل للأحساء أو الجبيل؟', a: 'الأصناف الجاهزة تصل خلال 24 إلى 48 ساعة بحكم القرب الجغرافي من مصنعنا في الخبر.' },
      { q: 'هل توجد علب مخصصة للتمور والحلويات الشعبية في الأحساء؟', a: 'نعم، تتوفر علب مقوى فاخرة وعلب بنافذة شفافة وبوكسات توزيعات تناسب التمور والحلويات.' },
      { q: 'هل تقدمون تصميم مجاني للطباعة الخاصة؟', a: 'نساعدك في تجهيز ملفات الطباعة والبروفة الرقمية قبل الإنتاج لضمان دقة الألوان والمقاس.' },
    ],
    faqsEn: [
      { q: 'How fast do orders reach Al-Ahsa and Jubail?', a: 'Stock items typically arrive within 24 to 48 hours from our Al Khobar facility.' },
      { q: 'Do you carry boxes suited for dates and traditional sweets?', a: 'Yes, rigid gift boxes and clear-window boxes ideal for Al-Ahsa dates and confectionery.' },
      { q: 'Do you assist with artwork prep before printing?', a: 'Yes, we prepare print-ready dielines and digital proofs for approval before production.' },
    ],
  },
  {
    slug: 'qassim-packaging',
    cityAr: 'القصيم (بريدة وعنيزة)',
    cityEn: 'Qassim (Buraydah & Unaizah)',
    regionAr: 'منطقة القصيم',
    regionEn: 'Qassim Province',
    deliveryAr: 'شحن خلال 2–4 أيام عمل للجاهز و10–14 يوم للمطبوع',
    deliveryEn: '2–4 business days for stock items; 10–14 working days for custom print',
    titleAr: 'تغليف كافيهات ومطاعم ومتاجر التمور في القصيم | المربع الفضي',
    titleEn: 'Cafe, Restaurant & Dates Packaging in Qassim | Silver Square',
    descAr: 'توريد علب تمور وحلويات، أكواب قهوة مطبوعة، بوكسات مطاعم، وأكياس ورقية بالجملة لبريدة وعنيزة ومنطقة القصيم.',
    descEn: 'Wholesale dates boxes, custom coffee cups, food boxes, and paper bags shipped to Buraydah, Unaizah, and Qassim.',
    headlineAr: 'حلول التغليف للمقاهي والمطاعم ومتاجر القصيم',
    headlineEn: 'Custom Packaging Supply for Qassim Cafes, Restaurants & Dates Brands',
    introAr: 'نوفر لكافيهات ومطاعم ومتاجر التمور والكليجا في بريدة وعنيزة تشكيلة متكاملة من علب التقديم والهدايا والأكواب المطبوعة بأسعار جملة مباشرة من المصنع.',
    introEn: 'Supplying Buraydah and Unaizah cafes, bakeries, and dates brands with wholesale boxes, custom printed cups, and durable bags directly from our factory.',
    featuredCategories: ['gift-favor-boxes', 'sweets-bakery-boxes', 'cups-lids', 'paper-fabric-bags'],
    faqsAr: [
      { q: 'هل توفرون علب فاخرة لتعبئة التمور والحلويات في القصيم؟', a: 'نعم، تتوفر علب هدايا مقوى وعلب بنافذة شفافة وأكياس ورقية مطابقة لمقاسات التمور والحلويات.' },
      { q: 'كيف أطلب تسعيرة للكميات التجارية في القصيم؟', a: 'أضف الأصناف اللي تحتاجها لسلة التسعيرة وحدد الكمية، وبتوصلك تسعيرة فورية عبر واتساب.' },
      { q: 'هل الشحن متوفر لبريدة وعنيزة والرس؟', a: 'نعم، الشحن يغطي بريدة وعنيزة والرس وجميع محافظات القصيم.' },
    ],
    faqsEn: [
      { q: 'Do you supply rigid boxes for Qassim dates and sweets?', a: 'Yes, we stock rigid gift boxes, window boxes, and matching paper bags.' },
      { q: 'How can I request a bulk quote for Qassim?', a: 'Add your items to the quote cart and submit via WhatsApp for an immediate factory quote.' },
      { q: 'Do you ship to Buraydah, Unaizah, and Al Rass?', a: 'Yes, we deliver across all Qassim cities and towns.' },
    ],
  },
];

export function getCitySolutionBySlug(slug: string): CitySolutionPage | undefined {
  return CITY_SOLUTIONS.find((c) => c.slug === slug);
}

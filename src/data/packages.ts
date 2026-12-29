export interface Package {
  id: string;
  name: string;
  category: 'Web Design & Development' | 'Graphic Design & Branding' | 'App Development';
  tier: 'Tier 1' | 'Tier 2' | 'Tier 3' | 'Tier 4' | string;
  appType?: 'Android' | 'WebApp';
  price: number;
  priceDisplay: string;
  priceNote?: string;
  deliveryTimeline: string;
  deliveryDays: number;
  suitability: string;
  description: string;
  features: string[];
  deliverables: string[];
  distinguishingFactor?: string;
  popular?: boolean;
}

export const CATEGORIES = [
  'Web Design & Development',
  'Graphic Design & Branding',
  'App Development',
] as const;

export type Category = typeof CATEGORIES[number];

export const CATEGORY_DESCRIPTIONS: Record<Category, string> = {
  'Web Design & Development':
    'Fast, modern websites, online storefronts, and custom web portals built for any growing business.',
  'Graphic Design & Branding':
    'Clean logos, complete brand kits, stationery, and packaging/print branding for businesses across every industry.',
  'App Development':
    'Practical Android mobile apps and installable web apps (PWA) built for bookings, catalogs, and daily operations.',
};

export const ALL_PACKAGES: Package[] = [
  // ==========================================
  // CATEGORY 1: WEB DESIGN & DEVELOPMENT
  // ==========================================
  {
    id: 'web-digital-nexus-core',
    name: 'Business Website',
    category: 'Web Design & Development',
    tier: 'Tier 1',
    price: 18000,
    priceDisplay: '₹18,000 – ₹40,000',
    deliveryTimeline: '7 to 10 Business Days',
    deliveryDays: 10,
    suitability:
      'Local businesses, clinics, cafes, service firms, and growing companies that need a clean, trustworthy online presence and direct inquiries.',
    description:
      'Clean, mobile-first company website with WhatsApp inquiry triggers, quotation forms, and search-ready setup.',
    features: [
      '4 to 6 responsive pages (Home, About, Services, Gallery/Work, Testimonials, Contact)',
      'Mobile-first fast-loading layout',
      'Direct WhatsApp chat & inquiry button',
      'Validated client inquiry & quotation forms',
      'Services & offerings showcase',
      'SSL security and basic Google SEO setup',
    ],
    deliverables: [
      'Production-ready website build',
      'Domain & DNS linking',
      'Source asset handoff',
      'Cross-browser testing',
    ],
    distinguishingFactor:
      'Best for businesses ready to look credible online and turn visitors into direct WhatsApp or form inquiries.',
  },
  {
    id: 'web-enterprise-grid',
    name: 'Multi-Page Portal & Store',
    category: 'Web Design & Development',
    tier: 'Tier 2',
    price: 45000,
    priceDisplay: '₹45,000 – ₹80,000',
    deliveryTimeline: '14 to 20 Business Days',
    deliveryDays: 20,
    popular: true,
    suitability:
      'Multi-branch businesses, retail brands, wholesalers, and service providers needing detailed product catalogs, branch maps, and dynamic quote forms.',
    description:
      'Structured multi-page business portal or online catalog with dynamic quote forms, branch maps, and downloadable brochures.',
    features: [
      '8 to 12 structured pages with dedicated service or product category paths',
      'Dynamic inquiry & quote forms with instant alerts',
      'Downloadable PDF brochures, menus, or spec sheets',
      'Interactive multi-branch location maps',
      'Full on-page SEO & performance caching',
    ],
    deliverables: [
      'Structured CMS or web build',
      'Integrated downloadable PDF assets',
      'Interactive branch mapping',
      'Form submission logging',
      '30 days post-launch technical support',
    ],
    distinguishingFactor:
      'Built for multi-branch businesses and growing brands needing rich catalogs, quote capture, and branch maps.',
  },
  {
    id: 'web-synapse-b2b-suite',
    name: 'Custom Web Application',
    category: 'Web Design & Development',
    tier: 'Tier 3',
    price: 85000,
    priceDisplay: '₹85,000 – ₹1,60,000+',
    deliveryTimeline: '25 to 35 Business Days',
    deliveryDays: 35,
    suitability:
      'Wholesalers, clinics, agencies, e-commerce brands, and enterprises needing custom portals, client logins, calculators, and API integrations.',
    description:
      'Custom web platform featuring client/dealer portals, live pricing calculators, API integrations, and cloud databases.',
    features: [
      'Custom frontend and backend architecture',
      'Interactive pricing, booking, or bulk order calculator',
      'Third-party payment, CRM, or webhook/API integration',
      'Role-gated client portal for invoices, orders, and documents',
      'High-concurrency cloud database with fast global routing',
    ],
    deliverables: [
      'Custom codebase',
      'API documentation',
      'Admin control panel',
      'Database setup',
      'Deployment pipeline setup',
    ],
    distinguishingFactor:
      'Complete custom web platform with role-gated client/dealer portals, APIs, and live pricing or order workflows.',
  },

  // ==========================================
  // CATEGORY 2: GRAPHIC DESIGN & BRANDING
  // ==========================================
  {
    id: 'brand-vector-vectorial-mark',
    name: 'Logo Design',
    category: 'Graphic Design & Branding',
    tier: 'Tier 1',
    price: 1999,
    priceDisplay: '₹1,999',
    deliveryTimeline: '2 to 3 Business Days',
    deliveryDays: 3,
    suitability:
      'New startups, cafes, clinics, shops, and independent professionals needing a clean, original logo to launch with confidence.',
    description:
      'Clean, scalable vector logo design ready for websites, social media, shop signage, and print.',
    features: [
      '2 custom logo concepts tailored to your brand',
      'Light-mode, dark-mode, and single-color lockups',
      'Scalable master files for web, print, signage, and embroidery',
    ],
    deliverables: [
      'Master vector files (SVG, EPS, high-res PNG)',
      'Exact hex & CMYK color codes',
    ],
    distinguishingFactor:
      'Fast, clean, original vector logo files ready for both digital screens and physical print signage.',
  },
  {
    id: 'brand-system-identity-matrix',
    name: 'Complete Brand Kit',
    category: 'Graphic Design & Branding',
    tier: 'Tier 2',
    price: 5499,
    priceDisplay: '₹5,499',
    deliveryTimeline: '5 to 7 Business Days',
    deliveryDays: 7,
    popular: true,
    suitability:
      'Growing businesses, clinics, restaurants, and agencies wanting consistent branding across stationery, invoices, and social media.',
    description:
      'Complete brand guideline handbook, business stationery (cards, letterhead, invoices), and social media launch kit.',
    features: [
      '3 refined logo concepts with horizontal and icon lockups',
      'Business stationery system (visiting cards, letterhead, invoice templates, email signatures)',
      'Social media launch kit with 6 editable templates',
      'Typography & color brand guidelines',
    ],
    deliverables: [
      'Brand guideline handbook (PDF)',
      'Editable source files',
      'Print-ready stationery PDFs',
      'Digital social kit',
    ],
    distinguishingFactor:
      'Unifies all client-facing paperwork, invoices, visiting cards, and social channels under one cohesive look.',
  },
  {
    id: 'brand-industrial-livery-matrix',
    name: 'Packaging & Print Branding',
    category: 'Graphic Design & Branding',
    tier: 'Tier 3',
    price: 12499,
    priceDisplay: '₹12,499',
    deliveryTimeline: '8 to 10 Business Days',
    deliveryDays: 10,
    suitability:
      'Retail brands, D2C products, cafes, multi-outlet stores, and field-service companies needing physical packaging, uniforms, and signage.',
    description:
      'Custom product packaging, carry bags, staff uniforms, storefront signage, and vehicle/merchandise branding blueprints.',
    features: [
      'Product packaging, box/pouch layouts, and custom tape/sticker graphics',
      'Staff wear & merchandise specs (t-shirts, aprons, caps, jackets, ID badges)',
      'Storefront signage, standees, and optional vehicle wrap layouts',
    ],
    deliverables: [
      'Print-ready vector production files',
      'Dimensional layout specs with scale markers',
      'Complete physical branding kit',
    ],
    distinguishingFactor:
      'Production-ready physical branding blueprints for packaging, retail merch, uniforms, and signage.',
  },

  // ==========================================
  // CATEGORY 3: APP DEVELOPMENT
  // ==========================================
  {
    id: 'app-mobile-utility-android',
    name: 'Android App (Standard)',
    category: 'App Development',
    tier: 'Tier 1',
    appType: 'Android',
    price: 3999,
    priceDisplay: '₹3,999',
    deliveryTimeline: '5 to 7 Business Days',
    deliveryDays: 7,
    suitability:
      'Local shops, service teams, clinics, or community groups needing a lightweight, branded Android app for quick access, catalogs, or contact.',
    description:
      'Clean, lightweight Android app with offline support, one-tap WhatsApp/call triggers, and custom branded splash screen.',
    features: [
      'Up to 4 custom native-style screens',
      'Offline caching for core content and catalogs',
      'Direct one-tap call and WhatsApp inquiry integration',
      'Custom app icon with branded splash screen',
    ],
    deliverables: [
      'Ready-to-install signed Android APK',
      'Screen assets & app icons',
    ],
    distinguishingFactor:
      'Clean, zero-clutter Android app ready to install and share directly with customers or staff.',
  },
  {
    id: 'app-core-android-runtime',
    name: 'Android App (Pro)',
    category: 'App Development',
    tier: 'Tier 2',
    appType: 'Android',
    price: 9999,
    priceDisplay: '₹9,999',
    deliveryTimeline: '12 to 15 Business Days',
    deliveryDays: 15,
    popular: true,
    suitability:
      'Booking apps, retail stores, coaching centers, and service businesses needing user logins, live databases, and online payments.',
    description:
      'Full dynamic Android app with user login, live database sync, Razorpay/UPI payments, and push notifications.',
    features: [
      '8 to 10 dynamic UI screens',
      'User authentication (Email/Phone OTP or password login)',
      'Real-time database sync for orders, bookings, or content',
      'Payment gateway integration (Razorpay/UPI)',
      'Push notification triggers & alerts',
    ],
    deliverables: [
      'Google Play Store-ready Android App Bundle (AAB)',
      'Signed APK package',
      'Backend configuration',
      'Payment gateway setup',
    ],
    distinguishingFactor:
      'Live database sync, user accounts, in-app Razorpay/UPI payments, and Google Play Store readiness.',
  },
  {
    id: 'app-progressive-edge-pwa',
    name: 'Web App / PWA (Standard)',
    category: 'App Development',
    tier: 'Tier 3',
    appType: 'WebApp',
    price: 3999,
    priceDisplay: '₹3,999',
    deliveryTimeline: '5 to 7 Business Days',
    deliveryDays: 7,
    suitability:
      'Restaurants, boutiques, booking desks, and service brands wanting an instant app experience via a link without Play Store friction.',
    description:
      'Instant cross-device web app (PWA) that works in any browser and installs to Android, iOS, and Desktop home screens.',
    features: [
      'Zero-install web app accessible from any browser on mobile and desktop',
      'Add to Home Screen install prompt',
      'Up to 4 interactive views with search and filter logic',
      'Offline caching via service workers',
    ],
    deliverables: [
      'Web app manifest configuration',
      'Service worker caching setup',
      'Production web bundle',
      'Cross-device testing report',
    ],
    distinguishingFactor:
      'Works instantly across iOS, Android, and Desktop with a single shareable link and home-screen icon.',
  },
  {
    id: 'app-full-stack-application',
    name: 'Full-Stack App (Pro)',
    category: 'App Development',
    tier: 'Tier 4',
    appType: 'WebApp',
    price: 9999,
    priceDisplay: '₹9,999',
    deliveryTimeline: '12 to 15 Business Days',
    deliveryDays: 15,
    suitability:
      'Businesses of any stream needing a cloud-backed customer portal, booking/order management system, or internal admin dashboard.',
    description:
      'Cloud-backed full-stack web app with Admin/Client logins, live order/booking management, payments, and CSV exports.',
    features: [
      'Dynamic cloud-backed web application',
      'Multi-role authentication (Admin vs. Client)',
      'Full CRUD management for orders, bookings, or records',
      'Interactive data tables with search and CSV export',
      'Payment gateway hooks & transaction tracking',
    ],
    deliverables: [
      'Deployed web application',
      'Complete database setup',
      'Master admin credentials',
      'Admin usage documentation',
    ],
    distinguishingFactor:
      'Complete cloud web app with role-based logins, live order/booking management, and CSV reporting.',
  },
];

export const getPackagesByCategory = (category: Category) =>
  ALL_PACKAGES.filter((p) => p.category === category);

export const getFeaturedPackages = () =>
  ALL_PACKAGES.filter((p) => p.popular);

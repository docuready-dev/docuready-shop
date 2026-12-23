import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ServicePillar, VARIANT_OPTIONS } from '../types';

export type PlaybookLang = 'en' | 'hi';

export const MOCKUP_DIRECTION_PRESETS: Record<
  ServicePillar | 'ALL',
  { label: string; value: string }[]
> = {
  ALL: [
    { label: 'Clean Home + WA Inquiry', value: 'Clean mobile-first home page + direct WhatsApp inquiry button' },
    { label: 'Logo + Stationery Preview', value: 'Minimalist geometric logo + matching invoice & social card preview' },
    { label: 'Booking + Catalog Flow', value: 'Service catalog grid + 1-tap WhatsApp booking drawer' },
  ],
  BRAND_IDENTITY: [
    { label: 'Geometric Logo + Tag', value: 'Sharp minimalist geometric mark + shop board & packaging tag preview' },
    { label: 'Full Brand + Stationery', value: 'Unified logo + matching letterhead, invoice & Instagram post kit' },
    { label: 'Fleet & Packaging Livery', value: 'Vehicle/van decal layout + shipping box & uniform branding preview' },
  ],
  WEB_INFRASTRUCTURE: [
    { label: '4-6 Page Business Site', value: 'Fast mobile-ready 5-page site + Google Maps & WhatsApp inquiry CTA' },
    { label: 'Clinic / Service Booking', value: 'Clean service list + appointment request form & clinic location map' },
    { label: 'Multi-Branch / Quote Portal', value: 'Structured catalog modules + downloadable spec PDFs & RFQ quote drawer' },
  ],
  SOFTWARE_APPS: [
    { label: 'Field Staff Android APK', value: 'Lightweight offline Android app + 1-tap call & daily dispatch log' },
    { label: 'Customer Booking App', value: 'Clean customer app flow + login, booking screen & status alerts' },
    { label: 'Cloud Admin Dashboard', value: 'Central web dashboard + searchable orders/leads & CSV export' },
  ],
};

export const REVIEW_WINDOW_PRESETS = [
  'Today 5:30 PM IST',
  'Today 7:00 PM IST',
  'Tomorrow 11:30 AM IST',
  'Tomorrow 4:00 PM IST',
];

export const NOTES_PRESETS: Record<PlaybookLang, string[]> = {
  en: [
    'Owner decision-maker confirmed on call; ready to transfer to Founder.',
    'Currently only on Instagram/Maps; needs proper site & WhatsApp inquiry.',
    'Interested in 50% kickoff / 50% delivery split; ready for 3-way Founder group.',
    'Qualified scope (₹3,000+); ready for 3-way WhatsApp intro with Founder.',
  ],
  hi: [
    'Owner se baat hui; Founder ke saath 3-way group transfer ke liye ready hain.',
    'Abhi sirf Instagram/Maps par hain; website aur direct inquiry chahiye.',
    '50% advance / 50% delivery par comfortable hain; Founder group ke liye ready.',
    'Qualified scope (₹3,000+); Founder ke saath 3-way WhatsApp intro ke liye ready.',
  ],
};

const FIELD_GUIDES: Record<
  PlaybookLang,
  { field: string; whenToUse: string; options: { scenario: string; reply: string }[] }[]
> = {
  en: [
    {
      field: 'Call Status',
      whenToUse:
        'Pick CALLBACK if they asked to call later, NO_ANSWER if unanswered, NOT_INTERESTED if declined, and HIGH_TICKET_GROUP (Founder Transfer) for every interested/qualified client so Founder Ashley takes over directly.',
      options: [
        { scenario: 'Owner Busy (Callback)', reply: 'No problem at all, Sir/Ma’am. When is a quieter 2-minute window: this evening or tomorrow morning at 11:30 AM?' },
        { scenario: 'Gatekeeper / Receptionist', reply: 'Hi, I’m calling from DocuReady Dev for the owner regarding a quick website/brand preview we can put together. Could you connect me or share the best time?' },
        { scenario: 'Wants WhatsApp Only', reply: 'Sure, I’ll connect you directly with our founder Ashley in a quick 3-way WhatsApp group (Ref DR-XXXX) so he can share everything clearly.' },
        { scenario: 'Price Shopper', reply: 'Our founder confirms exact quotes directly after understanding your goals. Let me connect you with him in a quick 3-way WhatsApp group right now.' },
        { scenario: 'Interested Client (Standard or Custom)', reply: 'Great! I’ll create a quick 3-way WhatsApp group directly with our founder Ashley (+91 90048 04043) so he can take it forward and share a tailored preview.' },
        { scenario: 'High-Ticket (₹15k+ / ₹40k+)', reply: 'Since you need multi-branch/custom portals, I’ll create a 3-way WhatsApp group directly with our founder Ashley to review the architecture.' },
        { scenario: 'Already Has Agency', reply: 'Glad you invest in digital. Many clients keep us as a fast-turnaround backup team. Mind if I drop a quick intro on WhatsApp?' },
        { scenario: 'Wants Meeting / Demo', reply: 'Let’s lock a 15-minute discovery slot with our founder. Does tomorrow at 4:00 PM IST work for a quick call?' },
        { scenario: 'Polite Decline', reply: 'Understood, thank you for your time today. Wishing your business continued growth!' },
        { scenario: 'No Answer (WhatsApp Ping)', reply: 'Hi [Name], tried reaching you from DocuReady Dev regarding [Business Name]. Let me know a good 2-minute slot to connect.' },
      ],
    },
    {
      field: 'Service Pillar & Variant (10 Tiers)',
      whenToUse:
        'Match their business bottleneck to 1 of the 3 pillars and 10 variants. Minimum deal value for 20% commission is ₹3,000.',
      options: [
        { scenario: 'Clinic / Doctor (Digital Nexus)', reply: 'We can build a fast 5-page clinic site with doctor timings, Google Maps, and 1-tap WhatsApp appointment booking.' },
        { scenario: 'Local Shop / Cafe (Vectorial Mark)', reply: 'A sharp geometric logo system with clean typography and print/social files will make your shop board and packaging stand out.' },
        { scenario: 'D2C / Retail Brand (System Identity)', reply: 'We unify your logo, packaging labels, invoices, and Instagram templates under one clean visual identity manual.' },
        { scenario: 'Logistics / Fleet (Industrial Livery)', reply: 'We design practical vehicle wraps, container decals, uniform branding, and industrial signage specs for your fleet.' },
        { scenario: 'Multi-Branch / Real Estate (Enterprise Grid)', reply: 'You get an 8–12 module site with dynamic property/product filtering, downloadable brochures, and branch maps.' },
        { scenario: 'B2B Distributor (Synapse B2B Suite)', reply: 'We build a custom B2B dealer portal with role logins, live quote calculators, and automated order workflows.' },
        { scenario: 'Field / Delivery Team (Mobile Utility)', reply: 'A lightweight offline-ready Android APK lets your field staff log deliveries and call customers in one tap.' },
        { scenario: 'Booking / Coaching Startup (Core Android)', reply: 'A native Android app with student/customer logins, live sync, push alerts, and Play Store release readiness.' },
        { scenario: 'Restaurant / Retail Chain (PWA)', reply: 'An installable web app that works across iOS, Android, and desktop without forcing customers to download from an app store.' },
        { scenario: 'Ops-Heavy Team (Full-Stack App)', reply: 'A central cloud web + mobile dashboard to replace scattered Excel sheets with role logins and CSV exports.' },
      ],
    },
    {
      field: 'Est. Budget (₹)',
      whenToUse:
        'Enter a realistic number (e.g., 18000 or 45000+) for internal qualification. Never quote a binding final price on a cold call.',
      options: [
        { scenario: 'Soft Budget Discovery', reply: 'Our brand packages start around ₹6,000 and business websites around ₹18,000. What budget range are you roughly keeping aside?' },
        { scenario: 'Client Has No Budget Idea', reply: 'Totally fine, just to match the right tier, are you thinking starter range (₹6k to ₹18k) or a full custom build (₹45k+)?' },
        { scenario: 'Small Shop / Tight Budget', reply: 'We can start lean with a focused core build first and add extra modules later as inquiries grow.' },
        { scenario: 'Comparing Cheap ₹2k Freelancers', reply: 'Cheap templates break on mobile and need constant rework. We build clean, fast assets with full source/IP ownership.' },
        { scenario: 'Asking for Payment Split', reply: 'Yes, standard projects run on a 50% kickoff advance and 50% upon verified delivery via direct bank/UPI transfer.' },
        { scenario: 'Growing Brand (₹15k to ₹35k)', reply: 'For that range we can cover a complete responsive site or full brand identity kit, and our founder will confirm the exact fit.' },
        { scenario: 'Enterprise / B2B (₹45k–₹1.6L+)', reply: 'For multi-branch portals or custom workflows, our founder scopes the exact modules 1-on-1 before sharing a formal quote.' },
        { scenario: 'Mobile App Inquiry (₹25k–₹95k)', reply: 'Depending on whether you need a focused field utility or a full Play Store app, builds range from ₹25,000 to ₹95,000.' },
        { scenario: 'Client Says "Send Quote First"', reply: 'Quotes depend on exact screens and features. Let us share a tailored mockup direction first so we quote accurately.' },
        { scenario: 'Confirming Qualification Range', reply: 'Got it, I’ll note ₹[Amount] as your ballpark comfort range so Ashley prepares the right scope options.' },
      ],
    },
    {
      field: 'Mockup Direction (Style / Focus Screen)',
      whenToUse:
        'Log exact visual style and 1 key screen/item Ashley should prepare. Never write vague words.',
      options: [
        { scenario: 'Asking Client What to Preview', reply: 'What is the #1 screen or visual you’d like to see first: your homepage with a WhatsApp quote button, or your logo on packaging?' },
        { scenario: 'Clinic / Salon Website', reply: 'Clean white-and-teal service page + doctor/stylist profile + 1-tap WhatsApp appointment booking drawer.' },
        { scenario: 'Local Shop / Retail', reply: 'Mobile-first product showcase grid + store Google Map pin + direct WhatsApp order inquiry trigger.' },
        { scenario: 'B2B / Manufacturer', reply: 'Industrial dark/navy hero + downloadable spec sheet PDFs + bulk RFQ quote request form.' },
        { scenario: 'Logistics / Fleet', reply: 'Bold transport vehicle wrap + container decal layout + uniform & shipping box branding preview.' },
        { scenario: 'D2C / Food / Bakery', reply: 'Warm editorial brand identity + primary logo mark + product box label and Instagram post template.' },
        { scenario: 'Real Estate / Multi-Branch', reply: 'Interactive property/branch filter grid + location map + instant site-visit callback drawer.' },
        { scenario: 'Field Staff Android App', reply: 'Simple 3-screen Android utility: daily task list, offline customer lookup, and 1-tap call/WhatsApp.' },
        { scenario: 'Coaching / Institute App', reply: 'Student login screen + course schedule cards + push notification & fee status preview.' },
        { scenario: 'Operations Dashboard', reply: 'Central cloud admin table with search, status filters, role login, and 1-click CSV export.' },
      ],
    },
    {
      field: 'Agreed Review Window',
      whenToUse: 'Lock a concrete day and time when the owner will check WhatsApp.',
      options: [
        { scenario: 'Same-Day Evening', reply: 'If we share your mockup direction on WhatsApp today around 5:30 PM IST, will you be free to take a quick look?' },
        { scenario: 'After Shop/Clinic Hours', reply: 'Got it, since evening is busy with customers, shall we send it for 7:30 PM IST when you wrap up?' },
        { scenario: 'Tomorrow Morning', reply: 'Let’s lock tomorrow at 11:30 AM IST. We’ll drop the preview before 11:15 AM so it’s ready on your WhatsApp.' },
        { scenario: 'Tomorrow Afternoon', reply: 'Does tomorrow post-lunch around 3:30 PM IST work for you to review the mockup and share quick feedback?' },
        { scenario: 'Reviewing With Partner', reply: 'Perfect, when are you and your partner sitting together so we send it right before that?' },
        { scenario: 'Weekend / Saturday Slot', reply: 'Sure, let’s keep Saturday 12:00 PM IST as your review window so you can check it calmly.' },
        { scenario: 'High-Ticket Group Intro', reply: 'I’ll add Ashley to our 3-way WhatsApp group right now. Are you good for a quick look by 6:00 PM today?' },
        { scenario: 'Client Travelling Today', reply: 'No rush, since you’re travelling today, shall I schedule the mockup preview for tomorrow 11:00 AM IST?' },
        { scenario: 'Urgent Launch Need', reply: 'Since you want to launch this week, we’ll prioritize your mockup by 4:00 PM IST today.' },
        { scenario: 'Confirming Reply Channel', reply: 'Locked for [Window]. Please reply right inside our official DocuReady WhatsApp thread once you see it.' },
      ],
    },
    {
      field: '1-Line Notes + Checkboxes',
      whenToUse:
        'Write who you spoke to + their main gap + timeline. Tick both Mockup Agreed and WhatsApp Consent before clicking Route to Founder.',
      options: [
        { scenario: 'Standard Owner Handoff', reply: 'Spoke to owner [Name]; no website yet, currently only on Maps; agreed to WA mockup by [Window].' },
        { scenario: 'Outdated Site Upgrade', reply: 'Owner [Name] confirmed current site is slow on mobile; wants fast 5-page redesign + WA CTA.' },
        { scenario: 'Brand + Stationery Fit', reply: 'Spoke to founder [Name]; scattered social/invoice visuals; wants unified brand kit within 2 weeks.' },
        { scenario: 'High-Ticket B2B Portal', reply: 'Director [Name] handles 200+ dealers manually; needs B2B portal + quote calculator (₹45k+ scope).' },
        { scenario: 'Fleet / Factory Livery', reply: 'Ops head [Name] expanding 12-truck fleet; needs vehicle decals, uniform & packaging specs.' },
        { scenario: 'App / Dashboard Lead', reply: 'Owner [Name] tracking orders on Excel/WA; wants Android/web dashboard with CSV export.' },
        { scenario: 'Callback Scheduled', reply: 'Spoke briefly to [Name]; busy with client, asked to call back tomorrow at 11:30 AM IST.' },
        { scenario: 'Gatekeeper Note', reply: 'Receptionist [Name] answered; owner available post 4:00 PM IST. Re-dial in afternoon block.' },
        { scenario: '50/50 Milestone Ready', reply: 'Owner [Name] comfortable with 50% kickoff / 50% delivery terms; ready to review mockup.' },
        { scenario: 'Official WA Reminder', reply: 'Your reference code is DR-XXXX. Please reply only on DocuReady Dev’s official verified WhatsApp thread.' },
      ],
    },
  ],
  hi: [
    {
      field: 'Call Status',
      whenToUse:
        'Baad mein call ke liye CALLBACK, na uthe toh NO_ANSWER, mana karein toh NOT_INTERESTED. Har interested/qualified client ke liye HIGH_TICKET_GROUP (Founder Transfer) chunein taaki Founder Ashley directly takeover karein.',
      options: [
        { scenario: 'Owner Busy (Callback)', reply: 'Koi baat nahi Sir/Ma’am. Aaj shaam ya kal subah 11:30 AM par 2 minute baat karne ka sahi time rahega?' },
        { scenario: 'Receptionist / Staff', reply: 'Namaste, main DocuReady Dev se owner ke liye call kar raha hoon. Unke business ke liye ek website/brand preview par baat karni thi. Kya aap connect kar sakte hain?' },
        { scenario: 'Sirf WhatsApp Chahiye', reply: 'Bilkul, main aapka Ref DR-XXXX note karke aapko aur humare founder Ashley ko ek 3-way WhatsApp group mein connect kar raha hoon taaki wo sab clear share kar sakein.' },
        { scenario: 'Price Pooch Rahe Hain', reply: 'Exact quote humare founder aapke goals dekh kar directly confirm karte hain. Main aapko unke saath ek quick 3-way WhatsApp group mein connect kar raha hoon.' },
        { scenario: 'Interested Client (Any Size)', reply: 'Badhiya! Main abhi humare founder Ashley (+91 90048 04043) ke saath ek 3-way WhatsApp group bana raha hoon taaki wo aage ka kaam aur preview directly sambhal lein.' },
        { scenario: 'High-Ticket (₹15k+ / ₹40k+)', reply: 'Kyunki aapko multi-branch ya custom portal chahiye, main founder Ashley ke saath ek 3-way WhatsApp group bana raha hoon.' },
        { scenario: 'Pehle Se Agency Hai', reply: 'Bahut achhi baat hai. Kaafi clients humein fast backup team ke liye rakhte hain. Kya main WhatsApp par apna intro drop kar doon?' },
        { scenario: 'Meeting / Demo Chahiye', reply: 'Chaliye founder ke saath 15 minute ki call lock karte hain. Kya kal shaam 4:00 PM IST sahi rahega?' },
        { scenario: 'Mana Kar Diya', reply: 'Samajh gaya Sir, apna time dene ke liye dhanyawad. Aapke business ke liye shubhkamnayein!' },
        { scenario: 'Phone Nahi Utha (WA Ping)', reply: 'Namaste [Name], main DocuReady Dev se [Business Name] ke liye call kar raha tha. Jab free hon toh 2 minute ka time bata dein.' },
      ],
    },
    {
      field: 'Service Pillar & Variant (10 Tiers)',
      whenToUse:
        'Client ki problem ke hisaab se 3 pillars aur 10 variants mein se sahi chunein. 20% commission ke liye deal value kam se kam ₹3,000 honi chahiye.',
      options: [
        { scenario: 'Clinic / Doctor (Digital Nexus)', reply: 'Hum ek fast 5-page clinic site bana sakte hain jisme timings, Google Maps aur 1-tap WhatsApp appointment button hoga.' },
        { scenario: 'Shop / Cafe (Vectorial Mark)', reply: 'Clean geometric logo aur print/social files se aapka shop board aur packaging kaafi professional dikhega.' },
        { scenario: 'D2C / Retail (System Identity)', reply: 'Hum aapka logo, packaging labels, invoice aur Instagram templates sab ek clean brand look mein set kar dete hain.' },
        { scenario: 'Logistics / Fleet (Industrial Livery)', reply: 'Aapki gaadiyon ke wraps, container decals, uniform aur box branding ke liye complete industrial layout ban jayega.' },
        { scenario: 'Multi-Branch (Enterprise Grid)', reply: '8–12 pages ki site jisme product/property filters, downloadable brochures aur branch map sab included hoga.' },
        { scenario: 'B2B Distributor (Synapse B2B)', reply: 'Custom B2B dealer portal jisme login, live quote calculator aur automated order tracking milega.' },
        { scenario: 'Field / Delivery Staff (Mobile Utility)', reply: 'Halka offline Android APK jisse delivery staff bina internet ke bhi entries aur 1-tap call kar sakein.' },
        { scenario: 'Startup / Coaching (Core Android)', reply: 'Full Android app login, live sync, push notifications aur Play Store upload readiness ke saath.' },
        { scenario: 'Restaurant / Chain (PWA)', reply: 'Bina Play Store download karwaye seedhe mobile aur desktop par install hone wala fast web app.' },
        { scenario: 'Ops Team (Full-Stack App)', reply: 'Excel aur scattered WhatsApp chats hatane ke liye central cloud dashboard, staff logins aur CSV export ke saath.' },
      ],
    },
    {
      field: 'Est. Budget (₹)',
      whenToUse:
        'Internal idea ke liye realistic number daalein (jaise 18000 ya 45000+). Call par final fixed price kabhi mat boliye.',
      options: [
        { scenario: 'Soft Budget Sawal', reply: 'Humare brand kits ₹6,000 aur websites ₹18,000 ke aas-paas se shuru hote hain. Aapne approx kitna budget socha hai?' },
        { scenario: 'Client Ko Idea Nahi Hai', reply: 'Koi baat nahi, bas tier samajhne ke liye, aap starter range (₹6k to ₹18k) dekh rahe hain ya full custom setup (₹45k+)?' },
        { scenario: 'Chhoti Dukaan / Tight Budget', reply: 'Hum pehle ek lean core setup se shuru kar sakte hain aur jab inquiries badhein tab aage ke features add kar sakte hain.' },
        { scenario: 'Saste ₹2k Freelancer Comparison', reply: 'Saste templates mobile par slow chalte hain aur baar-baar kharab hote hain. Hum clean fast build dete hain full source ownership ke saath.' },
        { scenario: 'Payment Split Sawal', reply: 'Haan ji, standard kaam 50% kickoff advance aur 50% delivery par direct bank/UPI se hota hai.' },
        { scenario: 'Growing Brand (₹15k to ₹35k)', reply: 'Is range mein ek solid responsive site ya complete brand kit aaram se ban jayega, exact fit founder confirm karenge.' },
        { scenario: 'Enterprise / B2B (₹45k–₹1.6L+)', reply: 'Multi-branch portals ke liye founder aapse 1-on-1 modules samajh kar exact quote share karenge.' },
        { scenario: 'Mobile App Inquiry (₹25k–₹95k)', reply: 'Aapko simple field tool chahiye ya Play Store app, uske hisaab se ₹25,000 se ₹95,000 tak range rehti hai.' },
        { scenario: '"Pehle Quote Bhejo"', reply: 'Exact quote features aur screens par depend karta hai. Pehle hum ek tailored mockup dikha dete hain taaki quote bilkul sahi bane.' },
        { scenario: 'Budget Note Karna', reply: 'Samajh gaya, main ₹[Amount] aapka comfortable range note kar raha hoon taaki Ashley sahi options ready karein.' },
      ],
    },
    {
      field: 'Mockup Direction (Style / Focus Screen)',
      whenToUse:
        'Clear likhein ki founder ko kya style aur screen dikhani hai. Kabhi vague words mat likhein.',
      options: [
        { scenario: 'Client Se Puchhna', reply: 'Aap sabse pehle kya dekhna chahenge: aapki website ka home screen WhatsApp quote button ke saath, ya packaging par naya logo?' },
        { scenario: 'Clinic / Salon Site', reply: 'Clean white-and-teal clinic page + doctor timings + 1-tap WhatsApp appointment booking drawer.' },
        { scenario: 'Local Shop / Retail', reply: 'Mobile-first product grid + Google Map pin + direct WhatsApp order inquiry button.' },
        { scenario: 'B2B / Factory', reply: 'Clean navy industrial hero + downloadable spec PDFs + bulk RFQ quote request form.' },
        { scenario: 'Logistics / Fleet', reply: 'Truck/van decal layout + container graphics + uniform aur shipping box branding preview.' },
        { scenario: 'D2C / Bakery / Food', reply: 'Warm brand identity + primary logo + product box label aur Instagram post template.' },
        { scenario: 'Real Estate / Branches', reply: 'Property/branch filter grid + location map + instant site-visit callback button.' },
        { scenario: 'Field Staff APK', reply: 'Simple 3-screen Android tool: daily tasks, offline customer list, aur 1-tap call/WhatsApp.' },
        { scenario: 'Coaching App', reply: 'Student login screen + batch timetable cards + push notification aur fee status view.' },
        { scenario: 'Cloud Dashboard', reply: 'Central admin table search, status filters, staff login aur 1-click CSV export ke saath.' },
      ],
    },
    {
      field: 'Agreed Review Window',
      whenToUse: 'Client se ek pakka din aur time pooch kar likhein jab woh WhatsApp dekhenge.',
      options: [
        { scenario: 'Aaj Shaam', reply: 'Agar hum aaj shaam 5:30 PM IST ke aas-paas WhatsApp par mockup bhejein, toh kya aap dekh payenge?' },
        { scenario: 'Dukaan Band Hone Ke Baad', reply: 'Samajh gaya shaam ko rush rehta hai, kya 7:30 PM IST par bhejein jab aap free ho jayein?' },
        { scenario: 'Kal Subah', reply: 'Kal subah 11:30 AM IST lock karte hain, 11:15 AM tak aapke WhatsApp par preview aa jayega.' },
        { scenario: 'Kal Dopahar', reply: 'Kal lunch ke baad 3:30 PM IST sahi rahega mockup dekh kar feedback dene ke liye?' },
        { scenario: 'Partner Ke Saath Dekhna', reply: 'Bilkul, aap aur aapke partner kis time saath baith rahe hain taaki usse pehle bhej dein?' },
        { scenario: 'Saturday Slot', reply: 'Thik hai, Saturday 12:00 PM IST ka window rakhte hain jab aap aaram se dekh sakein.' },
        { scenario: 'High-Ticket Group', reply: 'Main abhi Ashley ko 3-way WhatsApp group mein add kar raha hoon. Aaj 6:00 PM tak dekh lenge?' },
        { scenario: 'Client Travel Mein Hai', reply: 'Koi jaldi nahi, aaj aap travel kar rahe hain toh kal 11:00 AM IST ke liye schedule kar doon?' },
        { scenario: 'Urgent Requirement', reply: 'Kyunki aapko is hafte launch karna hai, hum aaj 4:00 PM IST tak mockup priority par bhejenge.' },
        { scenario: 'Reply Channel Confirm', reply: '[Window] ke liye lock kar diya hai. Dekhne ke baad please DocuReady ke official WhatsApp thread par hi reply karein.' },
      ],
    },
    {
      field: '1-Line Notes + Checkboxes',
      whenToUse:
        'Likhein kis se baat hui, kya gap hai, aur timeline kya hai. Route to Founder dabane se pehle dono checkboxes tick karein.',
      options: [
        { scenario: 'Standard Owner Handoff', reply: 'Owner [Name] se baat hui; abhi website nahi hai sirf Maps par hain; [Window] par WA mockup dekhne ko ready.' },
        { scenario: 'Purani Site Upgrade', reply: 'Owner [Name] ne bataya current site mobile par slow hai; fast 5-page redesign + WA CTA chahiye.' },
        { scenario: 'Brand Kit Fit', reply: 'Founder [Name] se baat hui; social/invoice look alag-alag hai; 2 weeks mein unified brand kit chahiye.' },
        { scenario: 'High-Ticket B2B', reply: 'Director [Name] 200+ dealers manually handle karte hain; B2B portal + quote calculator chahiye (₹45k+).' },
        { scenario: 'Fleet Livery', reply: 'Ops head [Name] 12 trucks expand kar rahe hain; vehicle decals, uniform aur box branding chahiye.' },
        { scenario: 'App / Dashboard', reply: 'Owner [Name] orders Excel/WA par chalate hain; Android/web dashboard CSV export ke saath chahiye.' },
        { scenario: 'Callback Note', reply: '[Name] se short baat hui; abhi busy the, kal 11:30 AM IST par call karne ko bola hai.' },
        { scenario: 'Staff / Gatekeeper', reply: 'Staff [Name] ne call uthaya; owner shaam 4:00 PM IST ke baad milenge, afternoon mein dubara try karein.' },
        { scenario: '50/50 Terms OK', reply: 'Owner [Name] 50% kickoff / 50% delivery split ke liye comfortable hain; mockup review ke liye ready.' },
        { scenario: 'Official WA Reminder', reply: 'Aapka Ref Code DR-XXXX hai, kripya sirf DocuReady Dev ke official verified WhatsApp par hi reply kijiyega.' },
      ],
    },
  ],
};

const CALL_SCRIPTS: Record<
  PlaybookLang,
  { id: string; title: string; text: string }[]
> = {
  en: [
    {
      id: 'opener',
      title: '1. 15-Second Opener',
      text: 'Hi [Owner Name / Sir / Ma’am], good [morning / afternoon]. This is [Your Name] calling from DocuReady Dev. Hope I’m not catching you at a busy moment, do you have two minutes?',
    },
    {
      id: 'hook',
      title: '2. Compliment + Specific Gap + Mockup Ask',
      text: 'I was checking [Business Name] on [Google / Instagram] and your [reviews / products] look solid. I noticed [specific gap: e.g., you don’t have a dedicated website yet / booking is still manual on WhatsApp]. We build clean brand kits, fast websites, and custom apps. Would you be open to us sharing a tailored mockup direction on WhatsApp so you can take a look whenever convenient?',
    },
    {
      id: 'obj_wa',
      title: 'Objection: "Just send details on WhatsApp"',
      text: 'Happy to! So we share something relevant instead of a generic PDF, are you mainly looking at a website, brand design, or an app right now?',
    },
    {
      id: 'obj_price',
      title: 'Objection: "What are your charges?"',
      text: 'It depends completely on the exact features you need. Our founder confirms the exact quote personally after reviewing your goals. Let me note your reference code DR-XXXX and share a tailored mockup direction first.',
    },
    {
      id: 'obj_designer',
      title: 'Objection: "We already have a designer / developer"',
      text: 'That’s great, it means you value your digital setup. Many clients keep us as a reliable backup team for faster turnarounds. Mind if we drop a quick intro on WhatsApp for future projects?',
    },
  ],
  hi: [
    {
      id: 'opener',
      title: '1. 15-Second Opener (Hinglish)',
      text: 'Namaste [Name / Sir / Ma’am], main [Aapka Naam] bol raha/rahi hoon DocuReady Dev se. Umeed hai aapko disturb nahi kiya, kya aapke paas 2 minute baat karne ka time hai?',
    },
    {
      id: 'hook',
      title: '2. Compliment + Gap + Mockup Ask (Hinglish)',
      text: 'Abhi main [Business Name] ka [Google / Instagram] dekh raha/rahi tha, aapka kaam aur reviews kaafi achhe hain. Bas ek cheez notice ki ki [abhi aapki apni website live nahi hai / booking manual WhatsApp par ho rahi hai]. Hum log clean branding, fast websites aur custom apps banate hain. Kya aap chahenge ki hum aapke business ke liye ek chhota mockup direction WhatsApp par bhej dein, taaki aap aaram se dekh sakein?',
    },
    {
      id: 'obj_wa',
      title: 'Objection: "WhatsApp par details bhej do"',
      text: 'Zaroor! Bas generic PDF bhejne ke bajay aapke kaam ki cheez bhejoon, aapko abhi mainly website, logo/branding, ya app mein interest hai?',
    },
    {
      id: 'obj_price',
      title: 'Objection: "Kitna kharcha aayega?"',
      text: 'Sir, exact price aapke features par depend karta hai. Humare founder aapki requirement dekh kar exact quote dete hain. Pehle aapke business ke liye ek mockup direction WhatsApp par dekh lijiye.',
    },
    {
      id: 'obj_designer',
      title: 'Objection: "Humare paas pehle se designer hai"',
      text: 'Bahut badhiya hai Sir, matlab aap digital presence par dhyan dete hain. Kaafi clients humein backup team ki tarah rakhte hain fast updates ke liye. Kya hum apna intro WhatsApp par drop kar dein future ke liye?',
    },
  ],
};

export const BDE_KIT_DOCUMENTS = [
  {
    slug: 'Doc-01-Offer-and-Commission-Agreement',
    title: 'Doc 01: Offer of Engagement & Commission Agreement',
    desc: 'Schedule, Tier 1–4 base slabs (₹5k–₹10k), 20% commission, ₹3,000 floor, Weekly/Monthly payout & handover rules.',
  },
  {
    slug: 'Doc-02-Day1-Welcome-and-Workspace-Guide',
    title: 'Doc 02: Day-1 Welcome & Private Workspace Access Guide',
    desc: 'Unlisted URL login, PIN rotation, anti-theft reveal rules, daily IST schedule & 5:00 PM self-sourcing.',
  },
  {
    slug: 'Doc-03-One-Page-Calling-Script-and-Playbook',
    title: 'Doc 03: One-Page Calling Script & Field Playbook',
    desc: '15-second opener, 30-second discovery questions, rapid objection handlers & Mockup-First close.',
  },
  {
    slug: 'Doc-04-Services-and-Ballpark-Cheat-Sheet',
    title: 'Doc 04: Service & Anchor Cheat Sheet (3 Pillars / 10 Variants)',
    desc: 'Official 3 pillars, 10 service variants, deliverables, ballpark anchors & routing triggers.',
  },
  {
    slug: 'Doc-05-Mockup-First-Funnel-Playbook',
    title: 'Doc 05: Mockup-First Pitch Funnel & Handoff Protocol',
    desc: 'Zero-portfolio-link policy, 4-point handoff checklist, DR-XXXX templates & 3-way group escalation.',
  },
  {
    slug: 'Doc-06-Payout-and-Commission-Statement',
    title: 'Doc 06: Monthly Payout & Commission Statement Template',
    desc: 'Attendance & dial qualification, cleared 20% milestone ledger, pending pipeline & net settlement math.',
  },
];

export default function BdePlaybookPanel({ showDocuments = true }: { showDocuments?: boolean }) {
  const [lang, setLang] = useState<PlaybookLang>('en');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedFields, setExpandedFields] = useState<Record<string, boolean>>({});

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      {showDocuments && (
        <div className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#F9FAFB]">
            <h2 className="text-sm font-semibold text-[#181818]">
              DocuReady Dev Onboarding &amp; Operations Kit (English &amp; Hinglish PDFs)
            </h2>
            <p className="text-[11px] text-[#5C6773]">
              All 6 official documents on DocuReady letterhead. Open or download in English or everyday Hinglish.
            </p>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {BDE_KIT_DOCUMENTS.map((docItem) => (
              <div
                key={docItem.slug}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F9FAFB]"
              >
                <div>
                  <p className="text-xs font-semibold text-[#181818]">{docItem.title}</p>
                  <p className="text-[11px] text-[#5C6773] mt-0.5">{docItem.desc}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`/bde-kit/english/${docItem.slug}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0176D3] hover:bg-[#014486] text-white text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>English PDF</span>
                  </a>
                  <a
                    href={`/bde-kit/hinglish/${docItem.slug}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] text-[#181818] text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Hinglish PDF</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header + EN / Hinglish Toggle */}
      <div className="bg-white border border-[#D8DDE6] rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#181818]">
            BDE Training Playbook &amp; Field Guide
          </h2>
          <p className="text-[11px] text-[#5C6773]">
            Everyday scripts, objection pivots, and exact instructions for filling every CRM field.
          </p>
        </div>
        <div className="inline-flex items-center bg-[#F3F6FA] border border-[#D8DDE6] rounded p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-3 py-1 rounded transition-colors ${
              lang === 'en' ? 'bg-[#0176D3] text-white' : 'text-[#444444] hover:text-[#181818]'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-3 py-1 rounded transition-colors ${
              lang === 'hi' ? 'bg-[#0176D3] text-white' : 'text-[#444444] hover:text-[#181818]'
            }`}
          >
            Hinglish (Everyday)
          </button>
        </div>
      </div>

      {/* Field-by-Field CRM Guide */}
      <div className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <h3 className="text-xs font-semibold text-[#181818]">
            How to Fill Every CRM Field ({lang === 'en' ? 'English' : 'Hinglish'})
          </h3>
        </div>
        <div className="divide-y divide-[#E5E7EB]">
          {FIELD_GUIDES[lang].map((item) => {
            const isExpanded = Boolean(expandedFields[item.field]);
            const visibleOptions = isExpanded ? item.options : item.options.slice(0, 3);
            return (
              <div key={item.field} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                <div className="md:col-span-3 space-y-1">
                  <div className="font-semibold text-[#0176D3]">{item.field}</div>
                  <p className="text-[11px] text-[#5C6773] leading-relaxed">{item.whenToUse}</p>
                </div>
                <div className="md:col-span-9 space-y-2">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    {visibleOptions.map((opt, idx) => {
                      const optKey = `${item.field}_${idx}`;
                      return (
                        <div
                          key={optKey}
                          className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-[#0176D3]">
                              {opt.scenario}
                            </span>
                            <p className="text-[#181818] leading-snug">{opt.reply}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(optKey, opt.reply)}
                            className="p-1 text-[#706E6B] hover:text-[#0176D3] shrink-0"
                            title="Copy reply"
                          >
                            {copiedId === optKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {item.options.length > 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedFields((prev) => ({ ...prev, [item.field]: !prev[item.field] }))
                      }
                      className="text-[11px] font-medium text-[#0176D3] hover:underline"
                    >
                      {isExpanded
                        ? 'Show fewer scenarios'
                        : `Show all ${item.options.length} scenario replies`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Call Scripts & Objection Pivots */}
      <div className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <h3 className="text-xs font-semibold text-[#181818]">
            Calling Script &amp; Objection Pivots ({lang === 'en' ? 'English' : 'Hinglish'})
          </h3>
        </div>
        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
          {CALL_SCRIPTS[lang].map((s) => (
            <div key={s.id} className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#181818]">{s.title}</span>
                <button
                  type="button"
                  onClick={() => copyText(s.id, s.text)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#C9C7C5] text-[11px] font-medium text-[#444444] hover:text-[#0176D3]"
                >
                  {copiedId === s.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === s.id ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs text-[#444444] leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 10-Variant Quick Anchor Reference */}
      <div className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <h3 className="text-xs font-semibold text-[#181818]">
            10 Service Variants &amp; Commission Floor Quick Reference
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F9FAFB] text-[#5C6773] border-b border-[#E5E7EB]">
              <tr>
                <th className="px-4 py-2 font-medium">Variant</th>
                <th className="px-4 py-2 font-medium">Pillar</th>
                <th className="px-4 py-2 font-medium">Anchor Range</th>
                <th className="px-4 py-2 font-medium">20% Eligible / Routing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {VARIANT_OPTIONS.map((v) => {
                const isFloorBelow = v.key === 'VECTORIAL_MARK';
                const isHighTicket = v.key === 'ENTERPRISE_GRID' || v.key === 'SYNAPSE_B2B_SUITE';
                return (
                  <tr key={v.key}>
                    <td className="px-4 py-2 font-medium text-[#181818]">{v.label}</td>
                    <td className="px-4 py-2 text-[#5C6773]">{v.pillar}</td>
                    <td className="px-4 py-2 tabular-nums text-[#181818]">{v.priceRange}</td>
                    <td className="px-4 py-2">
                      {isFloorBelow ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-medium">
                          Below ₹3,000 floor (0% comm)
                        </span>
                      ) : isHighTicket ? (
                        <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#0176D3] border border-[#B0C4DF] text-[10px] font-medium">
                          20% Eligible • HIGH_TICKET_GROUP
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
                          20% Eligible • INTERESTED_WA
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

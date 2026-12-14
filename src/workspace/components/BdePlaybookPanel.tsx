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
    'Owner decision-maker confirmed on call; agreed to WA mockup.',
    'Currently only on Instagram/Maps; needs proper site & WhatsApp inquiry.',
    'Interested in 50% kickoff / 50% delivery split; call back after review.',
    'High-ticket multi-feature scope (₹40k+); ready for 3-way WA group.',
  ],
  hi: [
    'Owner se baat hui; WhatsApp par mockup dekhne ke liye ready hain.',
    'Abhi sirf Instagram/Maps par hain; website aur direct inquiry chahiye.',
    '50% advance / 50% delivery par kaam karne mein comfortable hain.',
    'Bada custom project (₹40k+); 3-way WhatsApp group ke liye ready hain.',
  ],
};

const FIELD_GUIDES: Record<
  PlaybookLang,
  { field: string; whenToUse: string; howToAsk: string }[]
> = {
  en: [
    {
      field: 'Call Status',
      whenToUse:
        'Pick CALLBACK if they asked to call later, NO_ANSWER if unanswered, NOT_INTERESTED if declined, INTERESTED_WA for standard mockup routing, and HIGH_TICKET_GROUP for Enterprise Grid / Synapse B2B / ₹40,000+ scope.',
      howToAsk: 'Always update from NEW right after hanging up so your next number unlocks.',
    },
    {
      field: 'Service Pillar & Variant (10 Tiers)',
      whenToUse:
        'Match their problem to 1 of the 3 pillars and 10 variants. Note: Vectorial Mark (₹1,999) is below the ₹3,000 commission floor; System Identity Matrix (₹5,499+) and all Web/App tiers earn 20% commission.',
      howToAsk: '"Are you looking first for a clean logo/brand look, a fast business website, or a mobile/web app for operations?"',
    },
    {
      field: 'Est. Budget (₹)',
      whenToUse:
        'Enter a realistic number (e.g., 18000 or 45000+) for internal qualification. Never quote a final binding price on a cold call.',
      howToAsk: '"Our starting packages range around ₹5,500 for full branding or ₹18,000+ for websites—roughly what budget range are you keeping aside for this?"',
    },
    {
      field: 'Mockup Direction (Style / Focus Screen)',
      whenToUse:
        'Describe the exact style and 1 key screen/item Ashley should prepare (never write vague words). Use the 1-click chips below the field.',
      howToAsk: '"What is the #1 screen or visual you want to see first—for example, your homepage with a WhatsApp quote button or your logo on packaging?"',
    },
    {
      field: 'Agreed Review Window',
      whenToUse: 'Lock a concrete day and time when the owner will check WhatsApp.',
      howToAsk: '"If we share your mockup direction on WhatsApp around 5:30 PM today, will you be free to take a quick look?"',
    },
    {
      field: '1-Line Notes + Checkboxes',
      whenToUse:
        'Write who you spoke to + their main gap + timeline. Tick both Mockup Agreed and WhatsApp Consent before clicking Route to Founder.',
      howToAsk: '"Your reference code is DR-XXXX—please reply only on DocuReady Dev’s official verified WhatsApp thread."',
    },
  ],
  hi: [
    {
      field: 'Call Status',
      whenToUse:
        'Agar baad mein call karne bole toh CALLBACK, phone na uthe toh NO_ANSWER, mana karein toh NOT_INTERESTED. Normal mockup ke liye INTERESTED_WA aur ₹40,000+ / Enterprise / Synapse ke liye HIGH_TICKET_GROUP chunein.',
      howToAsk: 'Call khatam hote hi NEW status badalna zaroori hai tabhi agla number khulega.',
    },
    {
      field: 'Service Pillar & Variant (10 Tiers)',
      whenToUse:
        'Unki zaroorat ke hisaab se 10 mein se sahi package chunein. Dhyan dein: Vectorial Mark (₹1,999) ₹3,000 floor se niche hai; System Identity (₹5,499+) aur sabhi Web/App packages par 20% commission milta hai.',
      howToAsk: '"Aapko abhi sabse pehle kya chahiye—clean logo/branding, ek fast business website, ya daily kaam ke liye app/dashboard?"',
    },
    {
      field: 'Est. Budget (₹)',
      whenToUse:
        'Internal idea ke liye number daalein (jaise 18000 ya 45000+). Call par final fixed price kabhi mat boliye.',
      howToAsk: '"Humara full brand kit ₹5,500 ke aas-paas aur websites ₹18,000 se start hoti hain—aapne is kaam ke liye approx kitna budget socha hai?"',
    },
    {
      field: 'Mockup Direction (Style / Focus Screen)',
      whenToUse:
        'Clear likhein ki founder ko kya dikhana hai (jaise homepage + WhatsApp button ya packaging logo). Niche diye 1-click chips use karein.',
      howToAsk: '"Aap sabse pehle kya dekhna chahenge—aapki website ka home screen WhatsApp inquiry ke saath, ya aapka naya logo aur visiting card?"',
    },
    {
      field: 'Agreed Review Window',
      whenToUse: 'Client se ek pakka time pooch kar likhein jab woh WhatsApp check karenge.',
      howToAsk: '"Agar hum aaj shaam 5:30 PM ke aas-paas WhatsApp par mockup bhejein, toh kya aap tab dekh payenge?"',
    },
    {
      field: '1-Line Notes + Checkboxes',
      whenToUse:
        'Likhein kis se baat hui aur unki main problem kya hai. Route to Founder dabane se pehle dono checkboxes tick karein.',
      howToAsk: '"Aapka Ref Code DR-XXXX hai—kripya sirf DocuReady Dev ke official WhatsApp par hi reply kijiyega."',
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
      text: 'Hi [Owner Name / Sir / Ma’am], good [morning / afternoon]. This is [Your Name] calling from DocuReady Dev. Hope I’m not catching you at a busy moment—do you have two minutes?',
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
      text: 'That’s great—it means you value your digital setup. Many clients keep us as a reliable backup team for faster turnarounds. Mind if we drop a quick intro on WhatsApp for future projects?',
    },
  ],
  hi: [
    {
      id: 'opener',
      title: '1. 15-Second Opener (Hinglish)',
      text: 'Namaste [Name / Sir / Ma’am], main [Aapka Naam] bol raha/rahi hoon DocuReady Dev se. Umeed hai aapko disturb nahi kiya—kya aapke paas 2 minute baat karne ka time hai?',
    },
    {
      id: 'hook',
      title: '2. Compliment + Gap + Mockup Ask (Hinglish)',
      text: 'Abhi main [Business Name] ka [Google / Instagram] dekh raha/rahi tha, aapka kaam aur reviews kaafi achhe hain. Bas ek cheez notice ki ki [abhi aapki apni website live nahi hai / booking manual WhatsApp par ho rahi hai]. Hum log clean branding, fast websites aur custom apps banate hain. Kya aap chahenge ki hum aapke business ke liye ek chhota mockup direction WhatsApp par bhej dein, taaki aap aaram se dekh sakein?',
    },
    {
      id: 'obj_wa',
      title: 'Objection: "WhatsApp par details bhej do"',
      text: 'Zaroor! Bas generic PDF bhejne ke bajay aapke kaam ki cheez bhejoon—aapko abhi mainly website, logo/branding, ya app mein interest hai?',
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
    title: 'Doc 01 — Offer of Engagement & Commission Agreement',
    desc: 'Schedule, Tier 1–4 base slabs (₹5k–₹10k), 20% commission, ₹3,000 floor, Weekly/Monthly payout & handover rules.',
  },
  {
    slug: 'Doc-02-Day1-Welcome-and-Workspace-Guide',
    title: 'Doc 02 — Day-1 Welcome & Private Workspace Access Guide',
    desc: 'Unlisted URL login, PIN rotation, anti-theft reveal rules, daily IST schedule & 5:00 PM self-sourcing.',
  },
  {
    slug: 'Doc-03-One-Page-Calling-Script-and-Playbook',
    title: 'Doc 03 — One-Page Calling Script & Field Playbook',
    desc: '15-second opener, 30-second discovery questions, rapid objection handlers & Mockup-First close.',
  },
  {
    slug: 'Doc-04-Services-and-Ballpark-Cheat-Sheet',
    title: 'Doc 04 — Service & Anchor Cheat Sheet (3 Pillars / 10 Variants)',
    desc: 'Official 3 pillars, 10 service variants, deliverables, ballpark anchors & routing triggers.',
  },
  {
    slug: 'Doc-05-Mockup-First-Funnel-Playbook',
    title: 'Doc 05 — Mockup-First Pitch Funnel & Handoff Protocol',
    desc: 'Zero-portfolio-link policy, 4-point handoff checklist, DR-XXXX templates & 3-way group escalation.',
  },
  {
    slug: 'Doc-06-Payout-and-Commission-Statement',
    title: 'Doc 06 — Monthly Payout & Commission Statement Template',
    desc: 'Attendance & dial qualification, cleared 20% milestone ledger, pending pipeline & net settlement math.',
  },
];

export default function BdePlaybookPanel({ showDocuments = true }: { showDocuments?: boolean }) {
  const [lang, setLang] = useState<PlaybookLang>('en');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
              All 6 official documents on DocuReady letterhead — open or download in English or everyday Hinglish.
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
          {FIELD_GUIDES[lang].map((item) => (
            <div key={item.field} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-3 font-semibold text-[#0176D3]">{item.field}</div>
              <div className="md:col-span-5 text-[#181818]">{item.whenToUse}</div>
              <div className="md:col-span-4 bg-[#F9FAFB] border border-[#E5E7EB] rounded p-2.5 text-[#444444] flex items-start justify-between gap-2">
                <span>{item.howToAsk}</span>
                <button
                  type="button"
                  onClick={() => copyText(item.field, item.howToAsk)}
                  className="p-1 text-[#706E6B] hover:text-[#0176D3] shrink-0"
                  title="Copy line"
                >
                  {copiedId === item.field ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          ))}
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

import { addDoc, collection } from 'firebase/firestore';
import { ensureFirebaseAuth, getFirestoreDb, isFirebaseConfigured } from '@/workspace/firebase';

export type TestLang = 'en' | 'hi';

export interface McqOption {
  id: string;
  label: { en: string; hi: string };
  closenessScore: number; // Lenient 5..10 scale
}

export interface BdeTestMcqQuestion {
  id: string;
  type: 'mcq';
  scenario: { en: string; hi: string };
  options: McqOption[];
}

export interface BdeTestTextQuestion {
  id: string;
  type: 'text';
  scenario: { en: string; hi: string };
  placeholder: { en: string; hi: string };
  idealKeywords: string[];
}

export type BdeTestQuestion = BdeTestMcqQuestion | BdeTestTextQuestion;

export const BDE_TEST_QUESTIONS: BdeTestQuestion[] = [
  {
    id: 'q1_instagram_vs_website',
    type: 'mcq',
    scenario: {
      en: '1. A Bandra cafe owner says on the call: "I already get orders from my Instagram page, why should I spend money on a website?" What is your most natural response?',
      hi: '1. Bandra ke ek cafe owner ne call par bola: "Mujhe toh Instagram se hi orders mil jaate hain, main website par paise kyun kharch karoon?" Aapka sabse natural jawaab kya hoga?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Totally fair, Instagram is great for discovery! A website just makes sure when someone searches your cafe on Google or wants your menu/order link without logging in, they trust you like an established brand, and we can show you a quick free mockup first."',
          hi: '"Bilkul sahi, Instagram discovery ke liye badhiya hai! Website bas ye ensure karti hai ki jab koi Google par search kare ya bina login ke menu/order link chahe, toh aap ek established brand lago, aur hum pehle aapko ek free mockup dikha sakte hain."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Instagram algorithms change every month, so having your own website gives you full control and better Google visibility for local customers."',
          hi: '"Instagram ka algorithm har mahine badalta hai, isliye apni website hone se aapko full control aur Google par better visibility milti hai."',
        },
      },
      {
        id: 'c',
        closenessScore: 6,
        label: {
          en: '"Yes, but every serious business needs a website nowadays. Our starter landing page is very affordable, should I send pricing?"',
          hi: '"Haan, par aajkal har serious business ko website chahiye hoti hai. Hamara starter plan kaafi affordable hai, kya main pricing bhej doon?"',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"Instagram is only for photos, you cannot run a real business without a website."',
          hi: '"Instagram sirf photos ke liye hai, bina website ke aap real business nahi chala sakte."',
        },
      },
    ],
  },
  {
    id: 'q2_price_objection_cousin',
    type: 'mcq',
    scenario: {
      en: '2. A clinic owner says: "₹8,999 for a full web/mobile app? My nephew or a local freelancer said he can make something for ₹2,000." How do you handle this?',
      hi: '2. Ek clinic owner bolte hain: "Web/mobile app ke liye ₹8,999? Mera bhanja ya local freelancer toh ₹2,000 mein bana dega." Aap isko kaise handle karoge?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"That makes sense if you just want a basic template. With DocuReady, ₹8,999 gives you a live database, login, Razorpay payments, and 100% portable code with zero agency lock-in, so you do not get stuck rebuilding it in 3 months."',
          hi: '"Agar aapko sirf basic template chahiye toh wo theek hai. DocuReady mein ₹8,999 mein live database, login, Razorpay aur 100% portable code milta hai bina kisi lock-in ke, taaki aapko 3 mahine baad dubara kharcha na karna pade."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Freelancers at ₹2,000 often disappear when you need updates or payment integration. We give you a structured build and direct founder support."',
          hi: '"₹2,000 wale freelancers aksar updates ya payment integration ke time gayab ho jaate hain. Hum aapko proper build aur direct founder support dete hain."',
        },
      },
      {
        id: 'c',
        closenessScore: 7,
        label: {
          en: '"If ₹8,999 feels high right now, we also have our Standard ₹3,599 tier to get you started cleanly without compromising quality."',
          hi: '"Agar abhi ₹8,999 zyada lag raha hai, toh humare paas ₹3,599 ka Standard plan bhi hai jisse aap cleanly start kar sakte ho."',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"Okay, let me ask my manager if we can match ₹2,000 for you."',
          hi: '"Theek hai, main apne manager se poochta hoon ki kya hum ₹2,000 mein kar sakte hain."',
        },
      },
    ],
  },
  {
    id: 'q3_send_details_whatsapp',
    type: 'mcq',
    scenario: {
      en: '3. Ten seconds into your call, a busy shop owner says: "Send details on WhatsApp, I will check later" and is about to hang up. What do you say in the last 5 seconds?',
      hi: '3. Call ke 10 second baad hi ek busy shop owner bolte hain: "Details WhatsApp par bhej do, baad mein dekhunga" aur phone rakhne wale hain. Aakhri 5 second mein aap kya bologe?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Sure, I will send it right away! Just one quick thing so I do not spam you, are you looking more for a website, a logo refresh, or an order app? I will send a custom 1-screen preview instead of a boring PDF."',
          hi: '"Bilkul, main abhi bhejta hoon! Bas ek second taaki main aapko faltu spam na karoon, aapko website chahiye, logo refresh, ya order app? Main boring PDF ke bajay ek custom preview bhej dunga."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Definitely! Should I message you on this same number, and is 5 PM a good time for a quick 2-minute follow-up?"',
          hi: '"Zaroor! Kya main isi number par WhatsApp karoon, aur kya shaam 5 baje 2 minute follow-up call kar sakta hoon?"',
        },
      },
      {
        id: 'c',
        closenessScore: 6,
        label: {
          en: '"Okay sir, sending our full rate card and brochure on WhatsApp now. Please check and reply."',
          hi: '"Okay sir, main abhi poora rate card aur brochure WhatsApp kar raha hoon. Please dekh kar reply kijiyega."',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"Sir, nobody reads WhatsApp messages, please give me 2 minutes on the call right now."',
          hi: '"Sir, WhatsApp par koi nahi padhta, please mujhe abhi call par 2 minute de dijiye."',
        },
      },
    ],
  },
  {
    id: 'q4_pay_after_delivery',
    type: 'mcq',
    scenario: {
      en: '4. A prospect likes the idea but asks: "Can I pay 100% only after the entire app or website is live and delivered?" How do you respond?',
      hi: '4. Ek prospect ko idea pasand aaya par wo poochte hain: "Kya main poora 100% payment tab kar sakta hoon jab website ya app live aur deliver ho jaaye?" Aap kya jawaab doge?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"We keep it super fair and transparent: we show you a visual mockup/direction first, then start build on a 50% kickoff milestone with live order tracking at /dashboard, and the remaining 50% only after you review the build."',
          hi: '"Hum bilkul fair aur transparent rakhte hain: pehle aapko visual mockup dikhate hain, phir 50% kickoff milestone par kaam start hota hai jisme aapko /dashboard par live tracking milti hai, aur baaki 50% review ke baad."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Because our founder builds custom assets from day one, we work on a 50% advance and 50% on delivery milestone structure so both sides are protected."',
          hi: '"Kyunki hamare founder day-one se custom build karte hain, hum 50% advance aur 50% delivery milestone par kaam karte hain taaki dono sides safe rahein."',
        },
      },
      {
        id: 'c',
        closenessScore: 6,
        label: {
          en: '"No, company policy requires advance payment before we start any work."',
          hi: '"Nahi, company policy ke hisaab se kaam shuru karne se pehle advance payment zaroori hai."',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"Sure, we can build the whole app first for free and you can pay later if you like it."',
          hi: '"Bilkul, hum pehle poora app free mein bana denge, pasand aaye toh baad mein pay kar dena."',
        },
      },
    ],
  },
  {
    id: 'q5_wholesale_portal',
    type: 'mcq',
    scenario: {
      en: '5. A wholesale spice distributor tells you their regular buyers call 20 times a day just to ask today\'s rates and place repeat orders. Which solution + pitch fits best?',
      hi: '5. Ek wholesale spice distributor bolte hain ki unke regular buyers din mein 20 baar call karke aaj ke rates poochte hain aur repeat orders dete hain. Kaunsa solution + pitch sabse best rahega?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Pitch a Premium Web Portal or PWA (₹8,999) where their buyers log in, see live daily rates, and place bulk orders in 30 seconds, saving 2+ hours of daily phone calls."',
          hi: '"Unhein Premium Web Portal ya PWA (₹8,999) pitch karunga jahan buyers login karke live daily rates dekh sakein aur 30 second mein bulk order daal sakein, isse unke roz ke 2+ ghante bachenge."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Pitch an Online Storefront / Catalog Website so buyers can browse products online instead of calling."',
          hi: '"Unhein Online Storefront / Catalog Website pitch karunga taaki buyers call karne ke bajay online products dekh sakein."',
        },
      },
      {
        id: 'c',
        closenessScore: 6,
        label: {
          en: '"Pitch a Graphic Design Logo & Social Media Pack so their brand looks bigger to buyers."',
          hi: '"Unhein Graphic Design Logo & Social Media Pack pitch karunga taaki unka brand bada lage."',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"Tell them to hire a receptionist to answer the 20 phone calls."',
          hi: '"Unhein bolunga ki 20 calls uthane ke liye ek receptionist rakh lein."',
        },
      },
    ],
  },
  {
    id: 'q6_call_next_month',
    type: 'mcq',
    scenario: {
      en: '6. A prospect says: "Sounds good, but I\'m swamped with inventory this week. Call me next month." What is the smartest BDE move?',
      hi: '6. Ek prospect bolte hain: "Idea achha hai, par is hafte main inventory mein bahut busy hoon. Agle mahine call karna." Sabse smart BDE move kya hoga?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"No problem at all! Let me mark a quick follow-up for [exact date 10–14 days out], and in the meantime, I\'ll drop a 1-image mockup idea on WhatsApp so you can glance at it whenever you have 30 seconds."',
          hi: '"Bilkul koi baat nahi! Main [10–14 din baad ki exact date] ka follow-up mark kar leta hoon, aur tab tak WhatsApp par ek chhota sa mockup idea bhej dunga taaki jab 30 second milein toh dekh lena."',
        },
      },
      {
        id: 'b',
        closenessScore: 8,
        label: {
          en: '"Sure, what date next month works best? I will put it on my calendar and give you a quick ring then."',
          hi: '"Zaroor, agle mahine kaunsi date best rahegi? Main calendar mein note karke us din call kar lunga."',
        },
      },
      {
        id: 'c',
        closenessScore: 6,
        label: {
          en: '"Okay, I will call you next month." (Marks lead as Not Interested / Closed).',
          hi: '"Theek hai, agle mahine call karunga." (Aur lead ko close mark kar diya).',
        },
      },
      {
        id: 'd',
        closenessScore: 5,
        label: {
          en: '"If you wait till next month our discount will expire, you should book today."',
          hi: '"Agar aap agle mahine tak wait karoge toh discount khatam ho jayega, aaj hi book kar lo."',
        },
      },
    ],
  },
  {
    id: 'q7_outdated_site_voice',
    type: 'text',
    scenario: {
      en: '7. Reality Check (Your Own Words): You open a local dental clinic\'s website on your phone, the text is tiny, half the buttons are broken, and it takes 8 seconds to load. Write the exact 2–3 friendly lines you would say when the doctor picks up.',
      hi: '7. Reality Check (Apne Shabdon Mein): Aapne ek local dental clinic ki website phone par kholi, text bahut chhota hai, buttons toot rahe hain, aur load hone mein 8 second lagte hain. Doctor ke call uthane par aap exact kya 2–3 friendly lines bologe?',
    },
    placeholder: {
      en: 'Write your natural 2–3 line opener here (avoid copy-pasting from AI)...',
      hi: 'Apni natural 2–3 opening lines yahan likhein (AI se copy-paste na karein)...',
    },
    idealKeywords: [
      'website',
      'mobile',
      'phone',
      'slow',
      'clinic',
      'patient',
      'patients',
      'mockup',
      'preview',
      'doctor',
      'hi',
      'hello',
      'namaste',
      'google',
      'design',
      'check',
      'dekha',
      'khola',
      'banaya',
    ],
  },
  {
    id: 'q8_ghosted_after_mockup',
    type: 'text',
    scenario: {
      en: '8. Reality Check (Your Own Words): A prospect said "Yes, send me the free mockup!" Two days ago you sent it on WhatsApp, they saw the blue ticks and did not reply. Write the exact short, non-pushy follow-up message you would send today.',
      hi: '8. Reality Check (Apne Shabdon Mein): Ek prospect ne bola tha "Haan, free mockup bhejo!" 2 din pehle aapne WhatsApp par bheja, blue tick ho gaya par reply nahi aaya. Aaj aap bina pushy lage kya short follow-up message bhejoge?',
    },
    placeholder: {
      en: 'Write your short WhatsApp follow-up message here...',
      hi: 'Apna short WhatsApp follow-up message yahan likhein...',
    },
    idealKeywords: [
      'hi',
      'hello',
      'mockup',
      'preview',
      'feedback',
      'change',
      'changes',
      'busy',
      'check',
      'dekha',
      'kaisa',
      'laga',
      'update',
      'quick',
      'sir',
      'ji',
      'call',
    ],
  },
];

export interface AiCheckResult {
  status: 'CLEAN' | 'WARNING';
  reasons: string[];
}

export interface BdeTestEvaluation {
  score: number;
  maxScore: number;
  percentage: number;
  salaryBracket: string;
  bracketTitle: { en: string; hi: string };
  encouragement: { en: string; hi: string };
  aiCheck: AiCheckResult;
}

const AI_PHRASING_PATTERNS = [
  /as an ai/i,
  /delve into/i,
  /leverage/i,
  /synergy/i,
  /streamline your digital presence/i,
  /in today's fast-paced digital/i,
  /elevate your brand/i,
  /cutting-edge solution/i,
  /bespoke digital/i,
  /unlock your business potential/i,
];

function scoreTextAnswer(text: string, idealKeywords: string[]): number {
  const clean = text.trim().toLowerCase();
  if (!clean) return 5;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const matchedKeywords = idealKeywords.filter((kw) => clean.includes(kw)).length;

  // Lenient human-centered scoring: 6 baseline for any genuine attempt, up to 10
  let pts = 6;
  if (wordCount >= 8) pts += 1;
  if (wordCount >= 16) pts += 1;
  if (matchedKeywords >= 2) pts += 1;
  if (matchedKeywords >= 4) pts += 1;
  return Math.min(10, pts);
}

export function evaluateBdeTest(
  answers: Record<string, string>,
  elapsedSeconds: number,
  pasteEventsCount: number
): BdeTestEvaluation {
  let score = 0;
  const maxScore = BDE_TEST_QUESTIONS.length * 10;

  for (const q of BDE_TEST_QUESTIONS) {
    const ans = answers[q.id] || '';
    if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === ans);
      score += opt ? opt.closenessScore : 5;
    } else {
      score += scoreTextAnswer(ans, q.idealKeywords);
    }
  }

  const percentage = Math.round((score / maxScore) * 100);

  // Lenient ₹5,000 - ₹10,000 bracket mapping (never demotivating)
  let salaryBracket = '₹5,000 – ₹6,500 / month + 20% Commission';
  let bracketTitle = {
    en: 'Foundation & Onboarding Bracket',
    hi: 'Foundation & Onboarding Bracket',
  };
  let encouragement = {
    en: 'You have a solid starting foundation! With a few real-world pitch tweaks during your first week with the founder, you can easily move into higher brackets and earn strong 20% commissions.',
    hi: 'Aapka starting base bilkul solid hai! Pehle hafte mein founder ke saath kuch real-world pitch tweaks seekh kar aap aasani se upar wale bracket aur badhiya 20% commission tak pahunch sakte ho.',
  };

  if (percentage >= 82) {
    salaryBracket = '₹8,500 – ₹10,000 / month + 20% Commission';
    bracketTitle = {
      en: 'Top Closer Bracket',
      hi: 'Top Closer Bracket',
    };
    encouragement = {
      en: 'Outstanding instincts! You naturally handle price, trust, and follow-up objections like a consultative closer without sounding pushy.',
      hi: 'Shandaar instincts! Aap price, trust aur follow-up objections ko bina pushy lage ek consultative closer ki tarah handle karte ho.',
    };
  } else if (percentage >= 62) {
    salaryBracket = '₹6,500 – ₹8,500 / month + 20% Commission';
    bracketTitle = {
      en: 'Strong Growth Bracket',
      hi: 'Strong Growth Bracket',
    };
    encouragement = {
      en: 'Great potential! You already understand the customer mindset well, with a little Mockup-First practice, you are right on track for the top ₹10,000 slab.',
      hi: 'Bahut badhiya potential hai! Aap customer ki soch achhe se samajhte ho, thodi Mockup-First practice ke saath aap aasani se ₹10,000 slab tak pahunch jaoge.',
    };
  }

  // AI / Integrity Check (transparent warning on both ends)
  const aiReasons: string[] = [];
  if (pasteEventsCount > 0) {
    aiReasons.push(`Detected ${pasteEventsCount} paste action(s) in written responses`);
  }
  if (elapsedSeconds < 25) {
    aiReasons.push(`Completed unusually fast (${elapsedSeconds}s)`);
  }
  const combinedText = `${answers.q7_outdated_site_voice || ''} ${answers.q8_ghosted_after_mockup || ''}`;
  const matchedAiPatterns = AI_PHRASING_PATTERNS.filter((rx) => rx.test(combinedText));
  if (matchedAiPatterns.length > 0) {
    aiReasons.push('Text contains common AI-template phrasing patterns');
  }

  return {
    score,
    maxScore,
    percentage,
    salaryBracket,
    bracketTitle,
    encouragement,
    aiCheck: {
      status: aiReasons.length > 0 ? 'WARNING' : 'CLEAN',
      reasons: aiReasons,
    },
  };
}

const LOCAL_TEST_KEY = 'docuready_bde_assessments_v1';

export async function submitBdeTestResult(payload: {
  full_name: string;
  whatsapp: string;
  language: TestLang;
  answers: Record<string, string>;
  evaluation: BdeTestEvaluation;
  elapsedSeconds: number;
}): Promise<{ savedTo: 'firestore' | 'local_fallback'; emailSent: boolean }> {
  const { full_name, whatsapp, language, answers, evaluation, elapsedSeconds } = payload;

  // Format readable answers for Formspree
  const readableAnswers: Record<string, string> = {};
  for (const q of BDE_TEST_QUESTIONS) {
    const raw = answers[q.id] || '';
    if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === raw);
      readableAnswers[q.id] = opt
        ? `[${opt.closenessScore}/10] ${opt.label.en}`
        : raw;
    } else {
      readableAnswers[q.id] = raw;
    }
  }

  let emailSent = false;
  const targetUrl = (
    import.meta.env.VITE_FORMSPREE_URL ||
    import.meta.env.VITE_ALERT_WEBHOOK_URL ||
    ''
  ).trim();

  if (targetUrl) {
    try {
      const resp = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: `BDE Scenario Test: ${full_name} - ${evaluation.salaryBracket} (${evaluation.percentage}%)`,
          Candidate_Name: full_name,
          WhatsApp: `+91 ${whatsapp}`,
          Language_Used: language === 'hi' ? 'Hinglish' : 'English',
          Closeness_Score: `${evaluation.score} / ${evaluation.maxScore} (${evaluation.percentage}%)`,
          Recommended_Salary_Bracket: evaluation.salaryBracket,
          AI_Integrity_Check:
            evaluation.aiCheck.status === 'CLEAN'
              ? 'CLEAN'
              : `WARNING: ${evaluation.aiCheck.reasons.join('; ')}`,
          Time_Taken_Seconds: `${elapsedSeconds}s`,
          ...readableAnswers,
        }),
      });
      if (resp.ok) emailSent = true;
    } catch {
      // Non-fatal
    }
  }

  const record = {
    full_name,
    whatsapp,
    language,
    answers,
    readable_answers: readableAnswers,
    score: evaluation.score,
    max_score: evaluation.maxScore,
    percentage: evaluation.percentage,
    salary_bracket: evaluation.salaryBracket,
    ai_check_status: evaluation.aiCheck.status,
    ai_check_reasons: evaluation.aiCheck.reasons,
    elapsed_seconds: elapsedSeconds,
    created_at: new Date().toISOString(),
  };

  if (isFirebaseConfigured()) {
    try {
      try {
        await ensureFirebaseAuth();
      } catch {
        // Proceed even if anonymous auth is disabled
      }
      const db = getFirestoreDb();
      await addDoc(collection(db, 'bde_assessments'), record);
      return { savedTo: 'firestore', emailSent };
    } catch {
      // Fall back to localStorage
    }
  }

  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_TEST_KEY) || '[]');
    const arr = Array.isArray(existing) ? existing : [];
    localStorage.setItem(LOCAL_TEST_KEY, JSON.stringify([record, ...arr]));
  } catch {
    // Ignore storage errors
  }

  return { savedTo: 'local_fallback', emailSent };
}

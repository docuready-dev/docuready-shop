import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { ensureFirebaseAuth, getFirestoreDb, isFirebaseConfigured } from '@/workspace/firebase';

export type TestLang = 'en' | 'hi';
export type AssessmentOutcome = 'PASS' | 'HOLD' | 'FAIL';
export type AssessmentReviewStatus = 'NEW' | 'SHORTLISTED' | 'INTERVIEWED' | 'REJECTED';

export interface BdeAssessmentRecord {
  id: string;
  full_name: string;
  whatsapp: string;
  language: TestLang;
  outcome: AssessmentOutcome;
  submission_status?: 'SUBMITTED' | 'INCOMPLETE_UNSUBMITTED';
  review_status?: AssessmentReviewStatus;
  answers: Record<string, string>;
  readable_answers?: Record<string, string>;
  score: number;
  max_score: number;
  percentage: number;
  salary_bracket: string;
  ai_check_status: 'CLEAN' | 'INTEGRITY_FAIL' | 'WARNING';
  ai_check_reasons: string[];
  tab_switches?: number;
  paste_attempts?: number;
  keystroke_ratio?: number;
  answered_count?: number;
  total_questions?: number;
  is_incomplete?: boolean;
  elapsed_seconds: number;
  created_at: string;
  source: 'firestore' | 'local';
}

export interface McqOption {
  id: string;
  label: { en: string; hi: string };
  closenessScore: number; // Strict 0, 3, 7, 10 scale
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

export const TEST_DURATION_SECONDS = 12 * 60; // 12-minute strict window

export const BDE_TEST_QUESTIONS: BdeTestQuestion[] = [
  {
    id: 'q1_instagram_vs_website',
    type: 'mcq',
    scenario: {
      en: '1. A Bandra cafe owner says on the call: "I already get steady orders from my Instagram page, why should I spend money on a website right now?" Which reply is closest to DocuReady\'s approach?',
      hi: '1. Bandra ke ek cafe owner call par bolte hain: "Mujhe toh Instagram se hi steady orders mil jaate hain, main abhi website par paise kyun kharch karoon?" DocuReady ke hisaab se sabse sahi reply kaunsa hai?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Instagram is great for discovery! A website just ensures that when someone Googles your cafe or wants your menu without logging in, you look like an established brand. Can I send a free 1-screen mockup so you can see the difference?"',
          hi: '"Instagram discovery ke liye badhiya hai! Website bas ye ensure karti hai ki jab koi Google par search kare ya bina login ke menu chahe, toh aap ek established brand lago. Kya main aapko ek free 1-screen mockup bhejoon?"',
        },
      },
      {
        id: 'b',
        closenessScore: 7,
        label: {
          en: '"Social media algorithms keep changing every month, so having your own website gives you long-term control and better Google search ranking."',
          hi: '"Social media algorithms har mahine badalte hain, isliye apni website hone se aapko long-term control aur Google par better ranking milti hai."',
        },
      },
      {
        id: 'c',
        closenessScore: 3,
        label: {
          en: '"Every serious cafe has a website today, and our starter landing page is very affordable. Should I share our rate card on WhatsApp?"',
          hi: '"Aajkal har serious cafe ke paas website hoti hai, aur hamara starter plan kaafi affordable hai. Kya main WhatsApp par rate card bhejoon?"',
        },
      },
      {
        id: 'd',
        closenessScore: 0,
        label: {
          en: '"Instagram is fine for photos, but customers do not trust businesses that do not have a website."',
          hi: '"Instagram sirf photos ke liye theek hai, par bina website ke customers business par trust nahi karte."',
        },
      },
    ],
  },
  {
    id: 'q2_pay_after_delivery',
    type: 'mcq',
    scenario: {
      en: '2. A clinic owner likes your pitch but asks: "Can I pay 100% only after the entire website or app is built and live?" How should you respond?',
      hi: '2. Ek clinic owner ko pitch pasand aayi par wo poochte hain: "Kya main poora 100% payment tab kar sakta hoon jab website ya app poori tarah live ho jaaye?" Aapka response kya hona chahiye?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"To keep it fair for both sides, we first show you a visual mockup direction. Once you approve it, we start on a 50% kickoff milestone with live order tracking at /dashboard, and the final 50% is only after you review the build."',
          hi: '"Dono sides ke liye fair rakhne ke liye, pehle hum aapko visual mockup direction dikhate hain. Approve karne par 50% kickoff milestone se kaam shuru hota hai /dashboard live tracking ke saath, aur baaki 50% review ke baad."',
        },
      },
      {
        id: 'b',
        closenessScore: 7,
        label: {
          en: '"Because our team builds everything custom from scratch, we follow a 50% advance and 50% delivery milestone structure."',
          hi: '"Kyunki hamari team sab kuch custom scratch se banati hai, hum 50% advance aur 50% delivery milestone par kaam karte hain."',
        },
      },
      {
        id: 'c',
        closenessScore: 3,
        label: {
          en: '"Unfortunately company policy does not allow work to begin without an advance payment first."',
          hi: '"Company policy ke hisaab se bina advance payment ke hum kaam shuru nahi kar sakte."',
        },
      },
      {
        id: 'd',
        closenessScore: 0,
        label: {
          en: '"Sure, let me check with the founder if we can build the whole project first and collect payment later."',
          hi: '"Theek hai, main founder se poochta hoon ki kya hum pehle poora project bana kar baad mein payment le sakte hain."',
        },
      },
    ],
  },
  {
    id: 'q3_wholesale_portal',
    type: 'mcq',
    scenario: {
      en: '3. A wholesale distributor tells you their regular buyers call 20 times a day just to check today\'s stock rates and place repeat bulk orders. What is the sharpest pitch?',
      hi: '3. Ek wholesale distributor batate hain ki unke regular buyers din mein 20 baar call karke aaj ke stock rates poochte hain aur repeat bulk orders dete hain. Sabse sharp pitch kaunsi hai?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Pitch a Premium Web Portal or PWA (₹8,999) where buyers log in, check live daily rates, and place bulk orders in 30 seconds, saving them 2+ hours of daily phone calls."',
          hi: '"Unhein Premium Web Portal ya PWA (₹8,999) pitch karein jahan buyers login karke live daily rates dekhein aur 30 second mein bulk order daalein, jisse unke roz ke 2+ ghante bachenge."',
        },
      },
      {
        id: 'b',
        closenessScore: 7,
        label: {
          en: '"Pitch a standard online catalog website so buyers can browse their product list anytime without calling."',
          hi: '"Unhein ek standard online catalog website pitch karein taaki buyers bina call kiye products dekh sakein."',
        },
      },
      {
        id: 'c',
        closenessScore: 3,
        label: {
          en: '"Pitch a Graphic Design & Social Creative Pack so their wholesale brand looks more professional to new buyers."',
          hi: '"Unhein Graphic Design & Social Creative Pack pitch karein taaki naye buyers ke saamne unka brand professional lage."',
        },
      },
      {
        id: 'd',
        closenessScore: 0,
        label: {
          en: '"Pitch a ₹3,599 static 4-screen APK without login or database so it fits a lower budget."',
          hi: '"Unhein bina login ya database wala ₹3,599 ka static 4-screen APK pitch karein taaki budget kam rahe."',
        },
      },
    ],
  },
  {
    id: 'q4_call_next_month',
    type: 'mcq',
    scenario: {
      en: '4. A prospect says: "Sounds interesting, but I am swamped with inventory this week. Call me next month." What do you do?',
      hi: '4. Ek prospect bolte hain: "Idea achha hai, par is hafte main inventory mein bahut busy hoon. Agle mahine call karna." Aap kya karoge?',
    },
    options: [
      {
        id: 'a',
        closenessScore: 10,
        label: {
          en: '"Totally understand! Let me schedule a quick follow-up for [exact date 10-14 days out], and I will drop a 1-image mockup idea on WhatsApp today so you can glance at it whenever you get 30 seconds."',
          hi: '"Bilkul samajhta hoon! Main [10-14 din baad ki exact date] ka follow-up set kar leta hoon, aur tab tak WhatsApp par ek 1-image mockup idea bhej dunga taaki jab 30 second milein toh dekh lena."',
        },
      },
      {
        id: 'b',
        closenessScore: 7,
        label: {
          en: '"Sure, what exact date next month works best? I will mark it on my calendar and call you back then."',
          hi: '"Zaroor, agle mahine kaunsi exact date best rahegi? Main calendar par mark karke us din call kar lunga."',
        },
      },
      {
        id: 'c',
        closenessScore: 3,
        label: {
          en: '"Okay sir, I will call you next month." (No mockup sent, no exact date set).',
          hi: '"Okay sir, main agle mahine call karunga." (Na mockup bheja, na exact date fix ki).',
        },
      },
      {
        id: 'd',
        closenessScore: 0,
        label: {
          en: '"Our pricing may increase next month, so it is better if you lock in your slot today."',
          hi: '"Agle mahine hamare prices badh sakte hain, isliye aaj hi slot book kar lena better rahega."',
        },
      },
    ],
  },
  {
    id: 'q5_price_objection_typed',
    type: 'text',
    scenario: {
      en: '5. Reality Response (Your Own Words): A prospect says "₹8,999 is too expensive, a local freelancer offered to build it for ₹2,000." Write the exact 2-3 natural sentences you would say on the phone.',
      hi: '5. Reality Response (Apne Shabdon Mein): Ek prospect bolta hai "₹8,999 bahut mehnga hai, ek local freelancer ₹2,000 mein bana raha hai." Call par aap exact kya 2-3 natural sentences bologe?',
    },
    placeholder: {
      en: 'Type your own natural 2-3 sentence reply (copy-paste is blocked)...',
      hi: 'Apna natural 2-3 sentence jawaab type karein (copy-paste blocked hai)...',
    },
    idealKeywords: [
      'database',
      'razorpay',
      'payment',
      'support',
      'lock',
      'portable',
      'template',
      'quality',
      'disappear',
      'rebuild',
      'standard',
      '3599',
      '3,599',
      'login',
      'security',
      'trust',
      'mockup',
      'bharosa',
      'sasta',
      'kaam',
    ],
  },
  {
    id: 'q6_whatsapp_hangup_typed',
    type: 'text',
    scenario: {
      en: '6. Reality Response (Your Own Words): Ten seconds into the call, a busy owner says "Just send details on WhatsApp" and is about to hang up. What exact 1-2 lines do you say before they disconnect?',
      hi: '6. Reality Response (Apne Shabdon Mein): Call ke 10 second baad hi ek busy owner bolta hai "Details WhatsApp par bhej do" aur phone rakhne wala hai. Disconnect hone se pehle aap exact kya 1-2 lines bologe?',
    },
    placeholder: {
      en: 'Type your quick 1-2 line response...',
      hi: 'Apni quick 1-2 lines type karein...',
    },
    idealKeywords: [
      'website',
      'logo',
      'app',
      'mockup',
      'preview',
      'spam',
      'same',
      'number',
      'time',
      'evening',
      'kal',
      'shaam',
      'bhej',
      'chahiye',
      'quick',
      'custom',
      'follow',
    ],
  },
  {
    id: 'q7_outdated_site_voice',
    type: 'text',
    scenario: {
      en: '7. Reality Response (Your Own Words): You open a dental clinic\'s website on your phone: tiny text, broken buttons, 8-second load time. Write the exact 2-3 friendly lines you say when the doctor picks up.',
      hi: '7. Reality Response (Apne Shabdon Mein): Aapne ek dental clinic ki website phone par kholi: text chhota hai, buttons toot rahe hain, 8 second mein load hoti hai. Doctor ke call uthane par aap exact kya 2-3 friendly lines bologe?',
    },
    placeholder: {
      en: 'Write your natural 2-3 line cold-call opener...',
      hi: 'Apni natural 2-3 opening lines type karein...',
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
      en: '8. Reality Response (Your Own Words): A prospect asked for a free mockup 2 days ago. You sent it on WhatsApp, saw blue ticks, and got no reply. Write the exact short, non-pushy follow-up message you send today.',
      hi: '8. Reality Response (Apne Shabdon Mein): Ek prospect ne 2 din pehle free mockup manga tha. Aapne WhatsApp par bheja, blue tick hua par reply nahi aaya. Aaj aap bina pushy lage kya short follow-up message bhejoge?',
    },
    placeholder: {
      en: 'Write your short WhatsApp follow-up message...',
      hi: 'Apna short WhatsApp follow-up message type karein...',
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
  status: 'CLEAN' | 'INTEGRITY_FAIL';
  reasons: string[];
  tabSwitches: number;
  pasteAttempts: number;
  keystrokeRatio: number;
}

export interface BdeTestEvaluation {
  outcome: AssessmentOutcome;
  score: number;
  maxScore: number;
  percentage: number;
  answeredCount: number;
  totalQuestions: number;
  isIncomplete: boolean;
  salaryBracket: string;
  outcomeTitle: { en: string; hi: string };
  outcomeMessage: { en: string; hi: string };
  aiCheck: AiCheckResult;
}

const STRICT_AI_PATTERNS = [
  /as an ai/i,
  /delve into/i,
  /leverage/i,
  /synergy/i,
  /streamline/i,
  /in today's fast-paced/i,
  /elevate your brand/i,
  /cutting-edge/i,
  /bespoke/i,
  /unlock your/i,
  /furthermore/i,
  /moreover/i,
  /in conclusion/i,
  /certainly!/i,
  /i understand your concern/i,
  /value proposition/i,
  /digital footprint/i,
  /comprehensive solution/i,
  /\*\*[^*]+\*\*/,
  /(^|\n)\s*[-*]\s+/m,
];

function scoreTypedAnswerStrict(text: string, idealKeywords: string[]): number {
  const clean = text.trim().toLowerCase();
  if (!clean) return 0;

  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const matchedKeywords = idealKeywords.filter((kw) => clean.includes(kw)).length;

  // Strict scoring: too short (< 8 words) or essay-length (> 75 words) is penalized
  if (wordCount < 6) return 2;

  let pts = 3;
  if (wordCount >= 10 && wordCount <= 65) pts += 2;
  else if (wordCount > 65) pts += 0; // Robotic/essay-length penalty

  if (matchedKeywords >= 1) pts += 1;
  if (matchedKeywords >= 2) pts += 2;
  if (matchedKeywords >= 4) pts += 2;

  return Math.min(10, pts);
}

export function evaluateBdeTest(params: {
  answers: Record<string, string>;
  elapsedSeconds: number;
  pasteAttempts: number;
  tabSwitches: number;
  totalKeystrokes: number;
}): BdeTestEvaluation {
  const { answers, elapsedSeconds, pasteAttempts, tabSwitches, totalKeystrokes } = params;
  let score = 0;
  const maxScore = BDE_TEST_QUESTIONS.length * 10;

  let totalTypedChars = 0;
  let combinedTypedText = '';
  let answeredCount = 0;
  const totalQuestions = BDE_TEST_QUESTIONS.length;

  for (const q of BDE_TEST_QUESTIONS) {
    const ans = (answers[q.id] || '').trim();
    if (ans) answeredCount += 1;
    if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === ans);
      score += opt ? opt.closenessScore : 0;
    } else {
      totalTypedChars += ans.length;
      combinedTypedText += ` ${ans}`;
      score += scoreTypedAnswerStrict(ans, q.idealKeywords);
    }
  }

  const isIncomplete = answeredCount < totalQuestions;

  const percentage = Math.round((score / maxScore) * 100);
  const keystrokeRatio =
    totalTypedChars > 0 ? Number((totalKeystrokes / totalTypedChars).toFixed(2)) : 1;

  // Ultra-strict AI & Integrity checks
  const aiReasons: string[] = [];
  if (pasteAttempts > 0) {
    aiReasons.push(`Blocked ${pasteAttempts} paste/drop attempt(s)`);
  }
  if (tabSwitches >= 2) {
    aiReasons.push(`Switched tabs/windows ${tabSwitches} time(s) during test`);
  }
  if (totalTypedChars >= 40 && keystrokeRatio < 0.45) {
    aiReasons.push(`Low keystroke-to-text ratio (${keystrokeRatio}) indicating injected text`);
  }
  if (elapsedSeconds < 45) {
    aiReasons.push(`Completed unrealistically fast (${elapsedSeconds}s)`);
  }
  const matchedAiPatterns = STRICT_AI_PATTERNS.filter((rx) => rx.test(combinedTypedText));
  if (matchedAiPatterns.length > 0) {
    aiReasons.push(`Detected ${matchedAiPatterns.length} AI-style phrasing/formatting pattern(s)`);
  }

  const aiCheck: AiCheckResult = {
    status: aiReasons.length > 0 ? 'INTEGRITY_FAIL' : 'CLEAN',
    reasons: aiReasons,
    tabSwitches,
    pasteAttempts,
    keystrokeRatio,
  };

  // Strict 3-way gate: PASS (>= 82% & CLEAN), HOLD (65-81% & CLEAN), FAIL (< 65% or INTEGRITY_FAIL)
  let outcome: AssessmentOutcome = 'FAIL';
  let salaryBracket = 'Not Qualified This Round';
  let outcomeTitle = {
    en: 'Not Shortlisted This Round',
    hi: 'Is Round Mein Shortlist Nahi Hue',
  };
  let outcomeMessage = {
    en: 'Thank you for taking the time to complete the scenario check. For this 3-seat batch, we are moving forward with candidates who matched our exact calling style.',
    hi: 'Scenario check poora karne ke liye dhanyavaad. Is 3-seat batch ke liye hum un candidates ke saath aage badh rahe hain jinka calling style hamari requirement se exact match hua.',
  };

  if (aiCheck.status === 'INTEGRITY_FAIL') {
    outcome = 'FAIL';
    salaryBracket = 'Integrity Hold (Flagged)';
    outcomeTitle = {
      en: 'Flagged for Integrity Review',
      hi: 'Integrity Review Ke Liye Flagged',
    };
    outcomeMessage = {
      en: 'Our strict integrity check detected tab-switching, paste attempts, or AI-style phrasing. Because we only shortlist 3 candidates per batch, flagged attempts do not pass automatically.',
      hi: 'Hamare strict integrity check ne tab-switching, paste attempt, ya AI-style phrasing detect ki hai. Kyunki hum har batch mein sirf 3 candidates shortlist karte hain, flagged attempts pass nahi hote.',
    };
  } else if (percentage >= 82) {
    outcome = 'PASS';
    salaryBracket = '₹8,500 - ₹10,000 / month + 20% Commission';
    outcomeTitle = {
      en: 'PASS: Shortlisted for Top 3 Pool',
      hi: 'PASS: Top 3 Pool Ke Liye Shortlisted',
    };
    outcomeMessage = {
      en: 'Strong instincts and zero integrity flags! You passed our strict screening gate. The founder will review the top scorers and reach out on WhatsApp for the final 3 spots.',
      hi: 'Shandaar instincts aur zero integrity flags! Aapne hamara strict screening gate pass kar liya hai. Founder top scorers ko review karke final 3 spots ke liye WhatsApp karenge.',
    };
  } else if (percentage >= 65) {
    outcome = 'HOLD';
    salaryBracket = '₹6,500 - ₹8,500 / month + 20% Commission (Waitlist)';
    outcomeTitle = {
      en: 'HOLD: Under Review / Waitlist',
      hi: 'HOLD: Review Pool / Waitlist',
    };
    outcomeMessage = {
      en: 'Good effort and clean integrity check! You are in our review waitlist and may be contacted if any of the top 3 seats remain open.',
      hi: 'Achha effort aur clean integrity check! Aap hamari review waitlist mein hain aur agar top 3 seats mein jagah bachti hai toh founder aapse connect karenge.',
    };
  }

  return {
    outcome,
    score,
    maxScore,
    percentage,
    answeredCount,
    totalQuestions,
    isIncomplete,
    salaryBracket,
    outcomeTitle,
    outcomeMessage,
    aiCheck,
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

  const readableAnswers: Record<string, string> = {};
  for (const q of BDE_TEST_QUESTIONS) {
    const raw = (answers[q.id] || '').trim();
    if (!raw) {
      readableAnswers[q.id] = '[UNANSWERED]';
    } else if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === raw);
      readableAnswers[q.id] = opt ? `[${opt.closenessScore}/10] ${opt.label.en}` : raw;
    } else {
      readableAnswers[q.id] = raw;
    }
  }

  const completionTag = evaluation.isIncomplete
    ? `INCOMPLETE (${evaluation.answeredCount}/${evaluation.totalQuestions})`
    : `COMPLETE (${evaluation.answeredCount}/${evaluation.totalQuestions})`;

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
          _subject: `[${evaluation.outcome}${evaluation.isIncomplete ? ' | INCOMPLETE' : ''}] BDE Test: ${full_name} (${evaluation.percentage}% | ${evaluation.aiCheck.status})`,
          Outcome_Gate: evaluation.outcome,
          Completion_Status: completionTag,
          Candidate_Name: full_name,
          WhatsApp: `+91 ${whatsapp}`,
          Language_Used: language === 'hi' ? 'Hinglish' : 'English',
          Score: `${evaluation.score} / ${evaluation.maxScore} (${evaluation.percentage}%)`,
          Salary_Bracket: evaluation.salaryBracket,
          AI_Integrity_Check:
            evaluation.aiCheck.status === 'CLEAN'
              ? `CLEAN (Tabs: ${evaluation.aiCheck.tabSwitches}, Paste: ${evaluation.aiCheck.pasteAttempts}, KeyRatio: ${evaluation.aiCheck.keystrokeRatio})`
              : `INTEGRITY_FAIL: ${evaluation.aiCheck.reasons.join('; ')}`,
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
    outcome: evaluation.outcome,
    submission_status: 'SUBMITTED' as const,
    answers,
    readable_answers: readableAnswers,
    score: evaluation.score,
    max_score: evaluation.maxScore,
    percentage: evaluation.percentage,
    answered_count: evaluation.answeredCount,
    total_questions: evaluation.totalQuestions,
    is_incomplete: evaluation.isIncomplete,
    salary_bracket: evaluation.salaryBracket,
    ai_check_status: evaluation.aiCheck.status,
    ai_check_reasons: evaluation.aiCheck.reasons,
    tab_switches: evaluation.aiCheck.tabSwitches,
    paste_attempts: evaluation.aiCheck.pasteAttempts,
    keystroke_ratio: evaluation.aiCheck.keystrokeRatio,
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
    const localRecord = {
      ...record,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      review_status: 'NEW' as AssessmentReviewStatus,
      source: 'local' as const,
    };
    localStorage.setItem(LOCAL_TEST_KEY, JSON.stringify([localRecord, ...arr]));
  } catch {
    // Ignore storage errors
  }

  return { savedTo: 'local_fallback', emailSent };
}

export async function saveBdeTestDraft(payload: {
  full_name: string;
  whatsapp: string;
  language: TestLang;
  answers: Record<string, string>;
  elapsedSeconds: number;
  pasteAttempts: number;
  tabSwitches: number;
  totalKeystrokes: number;
}): Promise<void> {
  const {
    full_name,
    whatsapp,
    language,
    answers,
    elapsedSeconds,
    pasteAttempts,
    tabSwitches,
    totalKeystrokes,
  } = payload;
  if (!full_name.trim() || whatsapp.length !== 10) return;

  const evaluation = evaluateBdeTest({
    answers,
    elapsedSeconds,
    pasteAttempts,
    tabSwitches,
    totalKeystrokes,
  });

  const readableAnswers: Record<string, string> = {};
  for (const q of BDE_TEST_QUESTIONS) {
    const raw = (answers[q.id] || '').trim();
    if (!raw) {
      readableAnswers[q.id] = '[UNANSWERED]';
    } else if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === raw);
      readableAnswers[q.id] = opt ? `[${opt.closenessScore}/10] ${opt.label.en}` : raw;
    } else {
      readableAnswers[q.id] = raw;
    }
  }

  const draftId = `draft_${whatsapp}`;
  const draftRecord = {
    full_name: full_name.trim(),
    whatsapp,
    language,
    outcome: evaluation.outcome,
    submission_status: 'INCOMPLETE_UNSUBMITTED' as const,
    answers,
    readable_answers: readableAnswers,
    score: evaluation.score,
    max_score: evaluation.maxScore,
    percentage: evaluation.percentage,
    answered_count: evaluation.answeredCount,
    total_questions: evaluation.totalQuestions,
    is_incomplete: true,
    salary_bracket: evaluation.salaryBracket,
    ai_check_status: evaluation.aiCheck.status,
    ai_check_reasons: evaluation.aiCheck.reasons,
    tab_switches: evaluation.aiCheck.tabSwitches,
    paste_attempts: evaluation.aiCheck.pasteAttempts,
    keystroke_ratio: evaluation.aiCheck.keystrokeRatio,
    elapsed_seconds: elapsedSeconds,
    created_at: new Date().toISOString(),
  };

  if (isFirebaseConfigured()) {
    try {
      try {
        await ensureFirebaseAuth();
      } catch {
        // Ignore
      }
      const db = getFirestoreDb();
      await setDoc(doc(db, 'bde_assessments', draftId), draftRecord, { merge: true });
    } catch {
      // Non-fatal
    }
  }

  try {
    const existing = readLocalAssessments().filter((i) => i.id !== draftId);
    const localDraft: BdeAssessmentRecord = {
      ...draftRecord,
      id: draftId,
      review_status: 'NEW',
      source: 'local',
    };
    localStorage.setItem(LOCAL_TEST_KEY, JSON.stringify([localDraft, ...existing]));
  } catch {
    // Ignore
  }
}

export function sendUnsubmittedDraftBeacon(payload: {
  full_name: string;
  whatsapp: string;
  language: TestLang;
  answers: Record<string, string>;
  elapsedSeconds: number;
  pasteAttempts: number;
  tabSwitches: number;
  totalKeystrokes: number;
}): void {
  const {
    full_name,
    whatsapp,
    language,
    answers,
    elapsedSeconds,
    pasteAttempts,
    tabSwitches,
    totalKeystrokes,
  } = payload;
  if (!full_name.trim() || whatsapp.length !== 10) return;

  const targetUrl = (
    import.meta.env.VITE_FORMSPREE_URL ||
    import.meta.env.VITE_ALERT_WEBHOOK_URL ||
    ''
  ).trim();
  if (!targetUrl) return;

  const evaluation = evaluateBdeTest({
    answers,
    elapsedSeconds,
    pasteAttempts,
    tabSwitches,
    totalKeystrokes,
  });

  const readableAnswers: Record<string, string> = {};
  for (const q of BDE_TEST_QUESTIONS) {
    const raw = (answers[q.id] || '').trim();
    if (!raw) {
      readableAnswers[q.id] = '[UNANSWERED]';
    } else if (q.type === 'mcq') {
      const opt = q.options.find((o) => o.id === raw);
      readableAnswers[q.id] = opt ? `[${opt.closenessScore}/10] ${opt.label.en}` : raw;
    } else {
      readableAnswers[q.id] = raw;
    }
  }

  try {
    fetch(targetUrl, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        _subject: `[UNSUBMITTED DRAFT | ${evaluation.answeredCount}/${evaluation.totalQuestions}] BDE Test: ${full_name.trim()} (${evaluation.percentage}%)`,
        Outcome_Gate: evaluation.outcome,
        Completion_Status: `INCOMPLETE_UNSUBMITTED (${evaluation.answeredCount}/${evaluation.totalQuestions})`,
        Candidate_Name: full_name.trim(),
        WhatsApp: `+91 ${whatsapp}`,
        Language_Used: language === 'hi' ? 'Hinglish' : 'English',
        Score: `${evaluation.score} / ${evaluation.maxScore} (${evaluation.percentage}%)`,
        AI_Integrity_Check:
          evaluation.aiCheck.status === 'CLEAN'
            ? `CLEAN (Tabs: ${evaluation.aiCheck.tabSwitches}, Paste: ${evaluation.aiCheck.pasteAttempts})`
            : `INTEGRITY_FAIL: ${evaluation.aiCheck.reasons.join('; ')}`,
        Time_Taken_Seconds: `${elapsedSeconds}s`,
        ...readableAnswers,
      }),
    }).catch(() => {});
  } catch {
    // Ignore beacon errors
  }
}

function readLocalAssessments(): BdeAssessmentRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_TEST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item, idx) => ({
      ...item,
      id: item.id || `local-${idx}-${item.created_at || Date.now()}`,
      review_status: item.review_status || 'NEW',
      source: 'local' as const,
    }));
  } catch {
    return [];
  }
}

export async function fetchBdeAssessments(): Promise<BdeAssessmentRecord[]> {
  const localItems = readLocalAssessments();
  if (!isFirebaseConfigured()) {
    return localItems;
  }

  try {
    const db = getFirestoreDb();
    const q = query(collection(db, 'bde_assessments'), orderBy('created_at', 'desc'));
    const snap = await getDocs(q);
    const remoteItems: BdeAssessmentRecord[] = snap.docs.map((d) => {
      const data = d.data() as Omit<BdeAssessmentRecord, 'id' | 'source'>;
      return {
        ...data,
        id: d.id,
        outcome: data.outcome || (data.percentage >= 82 ? 'PASS' : data.percentage >= 65 ? 'HOLD' : 'FAIL'),
        review_status: data.review_status || 'NEW',
        ai_check_status: data.ai_check_status || 'CLEAN',
        ai_check_reasons: Array.isArray(data.ai_check_reasons) ? data.ai_check_reasons : [],
        source: 'firestore',
      };
    });
    const remoteIds = new Set(remoteItems.map((r) => r.id));
    const merged = [...remoteItems, ...localItems.filter((l) => !remoteIds.has(l.id))];
    const submittedPhones = new Set(
      merged
        .filter((m) => (m.submission_status || 'SUBMITTED') === 'SUBMITTED')
        .map((m) => m.whatsapp)
    );
    const deduped = merged.filter(
      (m) =>
        (m.submission_status || 'SUBMITTED') === 'SUBMITTED' ||
        !submittedPhones.has(m.whatsapp)
    );
    deduped.sort((a, b) => (b.percentage || 0) - (a.percentage || 0));
    return deduped;
  } catch {
    return localItems;
  }
}

export async function updateBdeAssessmentReviewStatus(
  item: BdeAssessmentRecord,
  review_status: AssessmentReviewStatus
): Promise<void> {
  if (item.source === 'firestore' && isFirebaseConfigured()) {
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'bde_assessments', item.id), { review_status });
  } else {
    const localItems = readLocalAssessments();
    const updated = localItems.map((entry) =>
      entry.id === item.id ? { ...entry, review_status } : entry
    );
    try {
      localStorage.setItem(LOCAL_TEST_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  }
}

import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { ensureFirebaseAuth, getFirestoreDb, isFirebaseConfigured } from '@/workspace/firebase';

export type BdeApplicationStatus = 'NEW' | 'SHORTLISTED' | 'INTERVIEWED' | 'REJECTED';
export type BdeFitFlag = 'STRONG_FIT' | 'FLAGGED_MISMATCH';

export interface BdeApplicationInput {
  full_name: string;
  age_and_city: string;
  whatsapp: string;
  languages_and_setup: string[];
  q5_founder_stage_alignment: string;
  q6_schedule_and_meets_fit: string;
  q7_compensation_fit: string;
  q8_graphic_design_pitch: string;
  q9_website_vs_instagram: string;
  q10_mobile_app_example: string;
  q11_wholesale_portal_match: string;
  q12_outdated_site_opener: string;
  q13_why_docuready_now: string;
  q14_global_growth_vision: string;
  q15_discipline_and_drive: string;
  q16_rejection_reset: string;
  q17_direct_feedback_style: string;
  q18_income_and_call_goal: string;
  q19_candidate_questions: string;
}

export interface BdeApplication extends BdeApplicationInput {
  id: string;
  created_at: string;
  status: BdeApplicationStatus;
  fit_flag: BdeFitFlag;
  fit_reasons: string[];
  source: 'firestore' | 'local';
}

export const DISQUALIFYING_Q5 =
  "Honestly, I'm only looking for a large, already-established corporate company";
export const DISQUALIFYING_Q6 =
  "No, I won't be able to do 6 days a week or attend in-person meets";
export const DISQUALIFYING_Q7 =
  "No, I'm only looking for a higher fixed salary regardless of sales";

const LOCAL_STORAGE_KEY = 'docuready_bde_applications_v1';

export function computeFitAssessment(input: BdeApplicationInput): {
  fit_flag: BdeFitFlag;
  fit_reasons: string[];
} {
  const reasons: string[] = [];
  if (input.q5_founder_stage_alignment === DISQUALIFYING_Q5) {
    reasons.push('Q5: Prefers large, already-established corporate company');
  }
  if (input.q6_schedule_and_meets_fit === DISQUALIFYING_Q6) {
    reasons.push('Q6: Cannot commit to 6-day week or Mumbai in-person meets');
  }
  if (input.q7_compensation_fit === DISQUALIFYING_Q7) {
    reasons.push('Q7: Only looking for higher fixed salary regardless of sales');
  }

  return {
    fit_flag: reasons.length > 0 ? 'FLAGGED_MISMATCH' : 'STRONG_FIT',
    fit_reasons: reasons,
  };
}

function readLocalApplications(): BdeApplication[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalApplications(apps: BdeApplication[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(apps));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildMailtoFallbackUrl(input: BdeApplicationInput): string {
  const subject = encodeURIComponent(
    `BDE Application — ${input.full_name} (${input.age_and_city})`
  );
  const body = encodeURIComponent(
    [
      `Name: ${input.full_name}`,
      `Age & City: ${input.age_and_city}`,
      `WhatsApp: +91 ${input.whatsapp}`,
      `Languages & Setup: ${input.languages_and_setup.join(', ')}`,
      `Q5 (Founder-led stage): ${input.q5_founder_stage_alignment}`,
      `Q6 (Schedule & Mumbai meets): ${input.q6_schedule_and_meets_fit}`,
      `Q7 (Pay structure): ${input.q7_compensation_fit}`,
      '',
      `Q8 (Graphic Design pitch): ${input.q8_graphic_design_pitch}`,
      `Q9 (Website vs Instagram): ${input.q9_website_vs_instagram}`,
      `Q10 (Mobile App example): ${input.q10_mobile_app_example}`,
      `Q11 (Wholesale portal match): ${input.q11_wholesale_portal_match}`,
      `Q12 (Cold call opener): ${input.q12_outdated_site_opener}`,
      '',
      `Q13 (Why DocuReady Dev): ${input.q13_why_docuready_now}`,
      `Q14 (6-12 mo vision): ${input.q14_global_growth_vision}`,
      `Q15 (Discipline & drive): ${input.q15_discipline_and_drive}`,
      `Q16 (Rejection reset): ${input.q16_rejection_reset}`,
      `Q17 (Direct feedback): ${input.q17_direct_feedback_style}`,
      `Q18 (Income & call goal): ${input.q18_income_and_call_goal}`,
      `Q19 (Questions): ${input.q19_candidate_questions || 'None'}`,
    ].join('\n')
  );
  return `mailto:desk@docuready.space?subject=${subject}&body=${body}`;
}

export async function submitBdeApplication(
  input: BdeApplicationInput
): Promise<{
  application: BdeApplication;
  savedTo: 'firestore' | 'local_fallback';
  emailSent: boolean;
  mailtoUrl: string;
}> {
  const now = new Date().toISOString();
  const { fit_flag, fit_reasons } = computeFitAssessment(input);
  const mailtoUrl = buildMailtoFallbackUrl(input);

  const baseRecord = {
    ...input,
    created_at: now,
    status: 'NEW' as BdeApplicationStatus,
    fit_flag,
    fit_reasons,
  };

  // Fire email notification via FormSubmit (and optional VITE_ALERT_WEBHOOK_URL)
  let emailSent = false;
  const emailPayload = {
    _subject: `New BDE Application: ${input.full_name} (${fit_flag === 'STRONG_FIT' ? 'Strong Fit' : 'Flagged'})`,
    _cc: 'desk@docuready.space',
    _template: 'table',
    _captcha: 'false',
    Fit_Assessment: fit_flag === 'STRONG_FIT' ? 'STRONG FIT' : `FLAGGED: ${fit_reasons.join('; ')}`,
    Q1_Full_Name: input.full_name,
    Q2_Age_And_City: input.age_and_city,
    Q3_WhatsApp: `+91 ${input.whatsapp}`,
    Q4_Languages_And_Setup: input.languages_and_setup.join(' | '),
    Q5_Founder_Stage_Alignment: input.q5_founder_stage_alignment,
    Q6_Schedule_And_Meets_Fit: input.q6_schedule_and_meets_fit,
    Q7_Compensation_Fit: input.q7_compensation_fit,
    Q8_Graphic_Design_Pitch: input.q8_graphic_design_pitch,
    Q9_Website_Vs_Instagram: input.q9_website_vs_instagram,
    Q10_Mobile_App_Example: input.q10_mobile_app_example,
    Q11_Wholesale_Portal_Match: input.q11_wholesale_portal_match,
    Q12_Cold_Call_Opener: input.q12_outdated_site_opener,
    Q13_Why_DocuReady_Now: input.q13_why_docuready_now,
    Q14_Global_Growth_Vision: input.q14_global_growth_vision,
    Q15_Discipline_And_Drive: input.q15_discipline_and_drive,
    Q16_Rejection_Reset: input.q16_rejection_reset,
    Q17_Direct_Feedback_Style: input.q17_direct_feedback_style,
    Q18_Income_And_Call_Goal: input.q18_income_and_call_goal,
    Q19_Candidate_Questions: input.q19_candidate_questions || 'None',
  };

  try {
    const webhookUrl = (import.meta.env.VITE_ALERT_WEBHOOK_URL || '').trim();
    const targetUrl = webhookUrl || 'https://formsubmit.co/ajax/ashleyghose64@gmail.com';
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(emailPayload),
    });
    if (resp.ok) {
      emailSent = true;
    }
  } catch {
    // Non-fatal: Firestore + localStorage fallback still proceed
  }

  if (isFirebaseConfigured()) {
    try {
      try {
        await ensureFirebaseAuth();
      } catch {
        // Proceed even if anonymous auth is not enabled; rules may allow public create
      }
      const db = getFirestoreDb();
      const docRef = await addDoc(collection(db, 'bde_applications'), baseRecord);
      const saved: BdeApplication = {
        ...baseRecord,
        id: docRef.id,
        source: 'firestore',
      };
      return { application: saved, savedTo: 'firestore', emailSent, mailtoUrl };
    } catch {
      // Graceful fallback to localStorage if Firebase fails or is blocked
    }
  }

  const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const localApp: BdeApplication = {
    ...baseRecord,
    id: localId,
    source: 'local',
  };
  const existing = readLocalApplications();
  writeLocalApplications([localApp, ...existing]);

  return { application: localApp, savedTo: 'local_fallback', emailSent, mailtoUrl };
}

export async function fetchBdeApplications(): Promise<BdeApplication[]> {
  const localApps = readLocalApplications();
  if (!isFirebaseConfigured()) {
    return localApps;
  }

  try {
    const db = getFirestoreDb();
    const q = query(collection(db, 'bde_applications'), orderBy('created_at', 'desc'));
    const snap = await getDocs(q);
    const remoteApps: BdeApplication[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<BdeApplication, 'id' | 'source'>),
      id: d.id,
      source: 'firestore',
    }));
    // Merge any local fallback submissions that weren't synced
    const remoteIds = new Set(remoteApps.map((a) => a.id));
    const merged = [...remoteApps, ...localApps.filter((a) => !remoteIds.has(a.id))];
    merged.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    return merged;
  } catch {
    return localApps;
  }
}

export async function updateBdeApplicationStatus(
  app: BdeApplication,
  status: BdeApplicationStatus
): Promise<void> {
  if (app.source === 'firestore' && isFirebaseConfigured()) {
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'bde_applications', app.id), { status });
  } else {
    const localApps = readLocalApplications();
    const updated = localApps.map((item) =>
      item.id === app.id ? { ...item, status } : item
    );
    writeLocalApplications(updated);
  }
}

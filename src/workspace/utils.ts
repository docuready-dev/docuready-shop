import {
  LeadStatus,
  PILLAR_OPTIONS,
  PaymentMilestone,
  VARIANT_OPTIONS,
  WorkspaceLead,
  WorkspaceUser,
} from './types';

export const COMMISSION_RATE = 0.2;
export const MIN_DEAL_VALUE_FOR_COMMISSION = 3000;
export const MAX_FAILED_PIN_ATTEMPTS = 5;
export const MAX_REVEALS_PER_HOUR = 15;
export const HIGH_TICKET_BUDGET_FLOOR = 40000;

export const HANDOFF_STATUSES: LeadStatus[] = ['INTERESTED_WA', 'HIGH_TICKET_GROUP'];
export const POSITIVE_PIPELINE_STATUSES: LeadStatus[] = [
  'INTERESTED_WA',
  'HIGH_TICKET_GROUP',
  'MEETING_BOOKED',
  'CLOSED_WON',
];

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'PIN_RESET',
  'REVEAL_PHONE',
  'STATUS_UPDATE',
  'SELF_SOURCE_LEAD',
  'ROUTE_TO_FOUNDER',
  'ADMIN_OVERRIDE',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const IST_TIMEZONE = 'Asia/Kolkata';

export function getIstParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of formatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  const minute = Number(parts.minute);
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayOfWeek =
    weekdayMap[parts.weekday] ?? new Date(`${dateStr}T00:00:00+05:30`).getUTCDay();
  return { year, month, day, dayOfWeek, hour, minute, dateStr };
}

export function getIstDateString(date = new Date()): string {
  return getIstParts(date).dateStr;
}

export function getIstDayBounds(dateStr = getIstDateString()) {
  const start = new Date(`${dateStr}T00:00:00.000+05:30`);
  const end = new Date(`${dateStr}T23:59:59.999+05:30`);
  return {
    start,
    end,
    startMs: start.getTime(),
    endMs: end.getTime(),
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function getYesterdayIstDateString(date = new Date()): string {
  const todayStr = getIstDateString(date);
  const todayNoon = new Date(`${todayStr}T12:00:00.000+05:30`);
  const yesterday = new Date(todayNoon.getTime() - 24 * 60 * 60 * 1000);
  return getIstDateString(yesterday);
}

/**
 * Returns false for:
 *  - Every Sunday (dayOfWeek === 0)
 *  - 2nd Saturday and 4th Saturday of every month
 */
export function isWorkingDayIst(date = new Date()): boolean {
  const { day, dayOfWeek } = getIstParts(date);
  if (dayOfWeek === 0) return false;
  if (dayOfWeek === 6) {
    const saturdayOccurrence = Math.ceil(day / 7);
    if (saturdayOccurrence === 2 || saturdayOccurrence === 4) {
      return false;
    }
  }
  return true;
}

export function getWorkingDatesInMonthIst(monthStr: string): string[] {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const workingDates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, '0');
    const dateStr = `${yStr}-${mStr}-${dd}`;
    const dt = new Date(`${dateStr}T12:00:00.000+05:30`);
    if (isWorkingDayIst(dt)) workingDates.push(dateStr);
  }
  return workingDates;
}

export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!/^\d{10}$/.test(digits)) return null;
  return digits;
}

export function hasReached830AmIst(date = new Date()): boolean {
  const { hour, minute } = getIstParts(date);
  return hour > 8 || (hour === 8 && minute >= 30);
}

export interface PoolRunwayForecast {
  unassignedPoolCount: number;
  activeBdeCount: number;
  totalDailyQuota: number;
  daysRemaining: number;
  depletionDateIst: string | null;
  refillReminderDateIst: string;
  perDaySchedule: { dateIst: string; assignedCount: number; remainingAfter: number }[];
  googleCalendarUrl: string;
  icsContent: string;
  eventSummary: string;
  eventDescription: string;
}

function addIstDays(dateStr: string, offsetDays: number): string {
  const base = new Date(`${dateStr}T12:00:00.000+05:30`);
  const next = new Date(base.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  return getIstDateString(next);
}

export function computePoolRunwayForecast({
  unassignedPoolCount,
  activeCallers,
  todayDrippedAlready,
  now = new Date(),
  ownerEmail = 'ashleyghose28@gmail.com',
}: {
  unassignedPoolCount: number;
  activeCallers: { daily_quota: number; is_active?: boolean; is_locked?: boolean }[];
  todayDrippedAlready: boolean;
  now?: Date;
  ownerEmail?: string;
}): PoolRunwayForecast {
  const activeBdes = activeCallers.filter((c) => c.is_active !== false && c.is_locked !== true);
  const totalDailyQuota = activeBdes.reduce((sum, c) => sum + Math.max(0, c.daily_quota || 40), 0);
  const todayIst = getIstDateString(now);

  const startOffset =
    !isWorkingDayIst(now) || todayDrippedAlready || hasReached830AmIst(now) && todayDrippedAlready
      ? 1
      : hasReached830AmIst(now) && todayDrippedAlready
        ? 1
        : 0;

  let remaining = Math.max(0, unassignedPoolCount);
  const perDaySchedule: { dateIst: string; assignedCount: number; remainingAfter: number }[] = [];

  if (remaining > 0 && totalDailyQuota > 0) {
    let dayOffset = startOffset;
    let safety = 0;
    while (remaining > 0 && safety < 365) {
      const candidate = addIstDays(todayIst, dayOffset);
      const dt = new Date(`${candidate}T08:30:00.000+05:30`);
      if (isWorkingDayIst(dt)) {
        const consumed = Math.min(remaining, totalDailyQuota);
        remaining -= consumed;
        perDaySchedule.push({
          dateIst: candidate,
          assignedCount: consumed,
          remainingAfter: remaining,
        });
      }
      dayOffset++;
      safety++;
    }
  }

  const daysRemaining = perDaySchedule.length;
  const depletionDateIst = daysRemaining > 0 ? perDaySchedule[daysRemaining - 1].dateIst : null;

  // Find next working date if pool is already empty today
  let fallbackDate = todayIst;
  for (let i = 0; i < 10; i++) {
    const d = addIstDays(todayIst, i);
    if (isWorkingDayIst(new Date(`${d}T12:00:00.000+05:30`))) {
      fallbackDate = d;
      break;
    }
  }

  const refillReminderDateIst = depletionDateIst || fallbackDate;
  const eventSummary =
    unassignedPoolCount === 0
      ? `[DocuReady CRM] Lead Pool Empty — Upload New Leads Now`
      : `[DocuReady CRM] Refill Master Lead Pool (Finishes After ${refillReminderDateIst} 8:30 AM Drip)`;

  const eventDescription = [
    `DocuReady Dev Workspace Automated Pool Alert (${ownerEmail})`,
    `• Current Master Pool: ${unassignedPoolCount} unassigned leads`,
    `• Active BDEs: ${activeBdes.length} (${totalDailyQuota} total leads dripped per 8:30 AM IST working day)`,
    daysRemaining > 0
      ? `• Expected Exhaustion: After the ${depletionDateIst} 8:30 AM IST drip (${daysRemaining} working day${daysRemaining === 1 ? '' : 's'} runway)`
      : `• Expected Exhaustion: Master pool currently has 0 unassigned leads.`,
    ``,
    `Upload CSV or add leads here: https://docuready.space/workspace/admin`,
  ].join('\n');

  // Reminder slot: 5:00 PM - 5:30 PM IST (11:30 - 12:00 UTC) on refillReminderDateIst
  const compactDate = refillReminderDateIst.replace(/-/g, '');
  const gcalDates = `${compactDate}T113000Z/${compactDate}T120000Z`;
  const googleCalendarUrl =
    `https://calendar.google.com/calendar/render?action=TEMPLATE` +
    `&text=${encodeURIComponent(eventSummary)}` +
    `&dates=${gcalDates}` +
    `&details=${encodeURIComponent(eventDescription)}` +
    `&location=${encodeURIComponent('https://docuready.space/workspace/admin')}` +
    `&add=${encodeURIComponent(ownerEmail)}` +
    `&authuser=${encodeURIComponent(ownerEmail)}`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DocuReady Dev//Workspace Pool Alert//EN',
    'BEGIN:VEVENT',
    `UID:docuready-pool-refill-${compactDate}@docuready.space`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${compactDate}T113000Z`,
    `DTEND:${compactDate}T120000Z`,
    `SUMMARY:${eventSummary}`,
    `DESCRIPTION:${eventDescription.replace(/\n/g, '\\n')}`,
    `URL:https://docuready.space/workspace/admin`,
    `ATTENDEE;CN=Ashley:mailto:${ownerEmail}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Refill DocuReady CRM Lead Pool',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return {
    unassignedPoolCount,
    activeBdeCount: activeBdes.length,
    totalDailyQuota,
    daysRemaining,
    depletionDateIst,
    refillReminderDateIst,
    perDaySchedule,
    googleCalendarUrl,
    icsContent,
    eventSummary,
    eventDescription,
  };
}

export function maskPhone(normalized10?: string | null): string {
  if (!normalized10 || normalized10.length < 4) return '+91 XXXXXXXXXX';
  const d = String(normalized10);
  return `+91 ${d.slice(0, 2)}XXXXXX${d.slice(-2)}`;
}

/**
 * Computes lowercase SHA-256 hex digest using Web Crypto with deterministic pure-JS fallback
 * for non-secure LAN HTTP preview origins where crypto.subtle is unavailable.
 */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(input);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  return pureJsSha256(input);
}

function pureJsSha256(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  const result: string[] = [];
  const words: number[] = [];
  const utf8 = unescape(encodeURIComponent(ascii));
  const asciiBitLength = utf8.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const padded = utf8 + '\x80';
  let padZeroes = padded;
  while ((padZeroes.length % 64) - 56) padZeroes += '\x00';

  for (let i = 0; i < padZeroes.length; i++) {
    const j = padZeroes.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result.push((b < 16 ? '0' : '') + b.toString(16));
    }
  }
  return result.join('');
}

export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = (cells[idx] ?? '').trim();
    });
    return obj;
  });
}

export function calculateMilestoneCommission({
  dealValue,
  stage,
  amountCleared,
}: {
  dealValue: number;
  stage: PaymentMilestone['stage'];
  amountCleared: number;
}) {
  const numericAmount = Math.abs(Math.round(Number(amountCleared) || 0));
  if (numericAmount <= 0) {
    throw new Error('Amount cleared must be greater than zero.');
  }

  const signedAmount = stage === 'REFUND_CLAWBACK' ? -numericAmount : numericAmount;
  const eligible = Number(dealValue) >= MIN_DEAL_VALUE_FOR_COMMISSION;

  if (!eligible) {
    return {
      amount_cleared: signedAmount,
      commission_rate: COMMISSION_RATE,
      commission_amount: 0,
      eligible: false,
    };
  }

  return {
    amount_cleared: signedAmount,
    commission_rate: COMMISSION_RATE,
    commission_amount: Math.round(signedAmount * COMMISSION_RATE),
    eligible: true,
  };
}

export function evaluateMonthlyBaseSlab({
  attendancePct,
  avgDailyDials,
  verifiedHandoffs,
}: {
  attendancePct: number;
  avgDailyDials: number;
  verifiedHandoffs: number;
}) {
  if (attendancePct >= 95 && avgDailyDials >= 40 && verifiedHandoffs >= 12) {
    return {
      slabAmount: 10000,
      tierLabel: 'Peak Execution Slab (95%+ Attendance • 40+ Avg Dials)',
    };
  }
  if (attendancePct >= 90 && avgDailyDials >= 35 && verifiedHandoffs >= 8) {
    return {
      slabAmount: 8000,
      tierLabel: 'High Consistency Slab (90%+ Attendance • 35+ Avg Dials)',
    };
  }
  if (attendancePct >= 85 && avgDailyDials >= 25 && verifiedHandoffs >= 4) {
    return {
      slabAmount: 6500,
      tierLabel: 'Core Target Slab (85%+ Attendance • 25+ Avg Dials)',
    };
  }
  return {
    slabAmount: 5000,
    tierLabel: 'Standard Base Slab (Performance-Linked Floor)',
  };
}

export function buildOutboundWhatsAppUrl(lead: Pick<WorkspaceLead, 'phone_number' | 'service_variant' | 'contact_person' | 'reference_code' | 'business_name' | 'review_window'>): string {
  const cleanPhone = String(lead.phone_number || '').replace(/\D/g, '').slice(-10);
  const variantLabel =
    VARIANT_OPTIONS.find((v) => v.key === lead.service_variant)?.label ||
    lead.service_variant ||
    'Digital Studio Build';
  const greeting = `Hi ${lead.contact_person || 'there'}, this is Ashley from DocuReady Dev (Ref ${lead.reference_code}). As discussed regarding the ${variantLabel} mockup for ${lead.business_name}, sharing our preview concept shortly as scheduled (${lead.review_window || 'today'}). Note: Keep our conversation inside this official DocuReady thread.`;
  return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(greeting)}`;
}

export function buildCopyTemplates(lead: WorkspaceLead, caller: Pick<WorkspaceUser, 'name'>) {
  const variantLabel =
    VARIANT_OPTIONS.find((v) => v.key === lead.service_variant)?.label || 'Digital Solution';
  const dmTemplate = [
    `Hi ${lead.contact_person}, Ashley's coordinator (${caller.name}) from DocuReady Dev here regarding *${lead.business_name}* (Ref: *${lead.reference_code}*).`,
    `As discussed, Ashley is preparing a tailored *${variantLabel}* mockup concept focused on: "${lead.mockup_direction}".`,
    `We will share your custom preview directly on this official DocuReady WhatsApp thread for review around *${lead.review_window}*.`,
    `Please reply right inside this verified WhatsApp chat once reviewed. Thank you!`,
  ].join('\n\n');

  const groupTemplate = [
    `Welcome to the Official Project Group — *${lead.business_name}* × *DocuReady Dev* (Ref: *${lead.reference_code}*)`,
    `Adding Ashley (Founder & Lead Architect, DocuReady Dev) alongside ${lead.contact_person} here.`,
    `• Proposed Scope: *${variantLabel}*`,
    `• Mockup Focus: ${lead.mockup_direction}`,
    `• Review Window: ${lead.review_window}`,
    `We will coordinate all previews, proposals, and timelines strictly inside this official group thread.`,
  ].join('\n');

  return { dmTemplate, groupTemplate };
}

export function buildHandoffMailtoUrl(lead: WorkspaceLead, caller: Pick<WorkspaceUser, 'name' | 'mobile_number'>): string {
  const variantLabel =
    VARIANT_OPTIONS.find((v) => v.key === lead.service_variant)?.label ||
    lead.service_variant ||
    'Unspecified';
  const pillarLabel =
    PILLAR_OPTIONS.find((p) => p.key === lead.service_pitched)?.label ||
    lead.service_pitched ||
    'Unspecified';
  const waUrl = buildOutboundWhatsAppUrl(lead);
  const routeTypeLabel =
    lead.status === 'HIGH_TICKET_GROUP' ? 'HIGH-TICKET 3-WAY GROUP' : 'DIRECT WHATSAPP HANDOFF';

  const subject = `[Hot Lead | ${lead.reference_code}] ${lead.business_name} — ${variantLabel}`;
  const body = [
    `Route Type: ${routeTypeLabel}`,
    `Reference Code: ${lead.reference_code}`,
    `Caller: ${caller.name} (+91 ${caller.mobile_number})`,
    `Business Name: ${lead.business_name}`,
    `Contact Person: ${lead.contact_person}`,
    `Phone: +91 ${lead.phone_number}`,
    `City / Category: ${lead.city} | ${lead.category}`,
    `Pillar: ${pillarLabel}`,
    `Variant: ${variantLabel}`,
    `Mockup Direction: ${lead.mockup_direction || 'N/A'}`,
    `Review Window: ${lead.review_window || 'N/A'}`,
    `Estimated Budget: ${lead.estimated_budget || 'Unspecified'}`,
    `Pre-call Notes: ${lead.notes || 'None'}`,
    ``,
    `1-Tap WhatsApp Thread: ${waUrl}`,
  ].join('\n');

  return `mailto:desk@docuready.space?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

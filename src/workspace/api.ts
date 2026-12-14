import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ensureFirebaseAuth, getFirestoreDb } from './firebase';
import { isWorkspaceSeeded, seedStarterWorkspaceData } from './seedStarterData';
import {
  LeadStatus,
  PILLAR_OPTIONS,
  PaymentMilestone,
  PayoutCycle,
  STATUS_OPTIONS,
  ServicePillar,
  ServiceVariant,
  UserRole,
  VARIANT_OPTIONS,
  WorkspaceLead,
  WorkspaceUser,
  isHighTicketHint,
} from './types';
import {
  AUDIT_ACTIONS,
  COMMISSION_RATE,
  HANDOFF_STATUSES,
  MAX_FAILED_PIN_ATTEMPTS,
  MAX_REVEALS_PER_HOUR,
  MIN_DEAL_VALUE_FOR_COMMISSION,
  POSITIVE_PIPELINE_STATUSES,
  buildCopyTemplates,
  buildHandoffMailtoUrl,
  buildOutboundWhatsAppUrl,
  calculateMilestoneCommission,
  computePoolRunwayForecast,
  evaluateMonthlyBaseSlab,
  getIstDateString,
  getIstDayBounds,
  hasReached830AmIst,
  getWorkingDatesInMonthIst,
  getYesterdayIstDateString,
  isWorkingDayIst,
  maskPhone,
  normalizePhone,
  parseCsvRecords,
  sha256Hex,
} from './utils';

const LOCAL_SESSION_KEY = 'docuready_ws_session_v1';

interface StoredSession {
  userId: string;
  credHash: string;
  loginAt: string;
}

interface InternalUserRecord extends WorkspaceUser {
  pin_hash?: string;
  created_at?: string;
  updated_at?: string;
}

interface InternalActivityLog {
  id: string;
  user_id: string;
  lead_id: string | null;
  action: string;
  ip_address: string;
  metadata: string | null;
  timestamp: string;
}

interface InternalAttendanceRecord {
  id: string;
  user_id: string;
  work_date_ist: string;
  is_working_day: boolean;
  first_login_at: string | null;
  dials_count: number;
  reveals_count: number;
  handoffs_count: number;
  status: 'PRESENT' | 'PARTIAL' | 'ABSENT' | 'HOLIDAY';
  updated_at?: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  blocking_lead_id?: string;

  constructor(message: string, status: number, code?: string, blockingLeadId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.blocking_lead_id = blockingLeadId;
  }
}

function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    return parsed?.userId && parsed?.credHash ? parsed : null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession) {
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
}

function clearStoredSession() {
  localStorage.removeItem(LOCAL_SESSION_KEY);
}

function sanitizeUser(u: InternalUserRecord): WorkspaceUser {
  const { pin_hash: _ph, created_at: _ca, updated_at: _ua, ...safe } = u;
  return safe;
}

function stripCanaryAndMask(lead: WorkspaceLead, { mask = true } = {}): WorkspaceLead {
  const { is_canary: _hidden, ...rest } = lead;
  return {
    ...rest,
    phone_masked: maskPhone(lead.phone_number),
    phone_number: mask ? maskPhone(lead.phone_number) : lead.phone_number,
  };
}

function formatAdminLead(lead: WorkspaceLead, role: UserRole): WorkspaceLead {
  if (role === 'SUPERADMIN') return lead;
  const { is_canary: _hidden, ...rest } = lead;
  return rest;
}

function toMs(val?: string | null): number {
  if (!val) return 0;
  const ms = new Date(val).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function generateId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function writeActivityLog(entry: {
  user_id: string;
  lead_id?: string | null;
  action: string;
  metadata?: string | null;
}) {
  const db = getFirestoreDb();
  const id = generateId('log');
  await setDoc(doc(db, 'activity_logs', id), {
    id,
    user_id: entry.user_id,
    lead_id: entry.lead_id ?? null,
    action: entry.action,
    ip_address: 'web-client',
    metadata: entry.metadata ?? null,
    timestamp: new Date().toISOString(),
  });
}

function computeAttendanceStatus({
  isWorkingDay,
  dialsCount,
  revealsCount,
  firstLoginAt,
}: {
  isWorkingDay: boolean;
  dialsCount: number;
  revealsCount: number;
  firstLoginAt: string | null;
}): InternalAttendanceRecord['status'] {
  if (!isWorkingDay) return 'HOLIDAY';
  if (dialsCount >= 20) return 'PRESENT';
  if (dialsCount > 0 || revealsCount > 0 || Boolean(firstLoginAt)) return 'PARTIAL';
  return 'ABSENT';
}

async function recordLoginAttendance(userId: string, now = new Date()) {
  const db = getFirestoreDb();
  const workDate = getIstDateString(now);
  const workingDay = isWorkingDayIst(now);
  const docId = `${userId}_${workDate}`;
  const attRef = doc(db, 'daily_attendance', docId);
  const nowIso = now.toISOString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(attRef);
    if (!snap.exists()) {
      tx.set(attRef, {
        id: docId,
        user_id: userId,
        work_date_ist: workDate,
        is_working_day: workingDay,
        first_login_at: nowIso,
        dials_count: 0,
        reveals_count: 0,
        handoffs_count: 0,
        status: workingDay ? 'PARTIAL' : 'HOLIDAY',
        updated_at: nowIso,
      });
      return;
    }

    const existing = snap.data() as InternalAttendanceRecord;
    const nextFirstLogin = existing.first_login_at || nowIso;
    const nextStatus = computeAttendanceStatus({
      isWorkingDay: existing.is_working_day,
      dialsCount: existing.dials_count || 0,
      revealsCount: existing.reveals_count || 0,
      firstLoginAt: nextFirstLogin,
    });
    tx.update(attRef, {
      first_login_at: nextFirstLogin,
      status: nextStatus,
      updated_at: nowIso,
    });
  });
}

async function incrementAttendanceMetrics(
  userId: string,
  deltas: { dials?: number; reveals?: number; handoffs?: number },
  now = new Date()
) {
  const db = getFirestoreDb();
  const workDate = getIstDateString(now);
  const workingDay = isWorkingDayIst(now);
  const docId = `${userId}_${workDate}`;
  const attRef = doc(db, 'daily_attendance', docId);
  const nowIso = now.toISOString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(attRef);
    if (!snap.exists()) {
      const dials = deltas.dials || 0;
      const reveals = deltas.reveals || 0;
      const handoffs = deltas.handoffs || 0;
      tx.set(attRef, {
        id: docId,
        user_id: userId,
        work_date_ist: workDate,
        is_working_day: workingDay,
        first_login_at: nowIso,
        dials_count: dials,
        reveals_count: reveals,
        handoffs_count: handoffs,
        status: computeAttendanceStatus({
          isWorkingDay: workingDay,
          dialsCount: dials,
          revealsCount: reveals,
          firstLoginAt: nowIso,
        }),
        updated_at: nowIso,
      });
      return;
    }

    const existing = snap.data() as InternalAttendanceRecord;
    const nextDials = (existing.dials_count || 0) + (deltas.dials || 0);
    const nextReveals = (existing.reveals_count || 0) + (deltas.reveals || 0);
    const nextHandoffs = (existing.handoffs_count || 0) + (deltas.handoffs || 0);
    const firstLoginAt = existing.first_login_at || nowIso;

    tx.update(attRef, {
      dials_count: nextDials,
      reveals_count: nextReveals,
      handoffs_count: nextHandoffs,
      status: computeAttendanceStatus({
        isWorkingDay: existing.is_working_day,
        dialsCount: nextDials,
        revealsCount: nextReveals,
        firstLoginAt,
      }),
      updated_at: nowIso,
    });
  });
}

async function allocateReferenceCodes(count = 1): Promise<number> {
  const db = getFirestoreDb();
  const counterRef = doc(db, 'system_meta', 'counters');
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const currentMax = snap.exists() ? Number(snap.data()?.next_ref_number || 1000) : 1000;
    const startNumber = currentMax + 1;
    tx.set(
      counterRef,
      {
        next_ref_number: currentMax + count,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    return startNumber;
  });
}

/**
 * Verifies live Firebase Auth session, Firestore workspace session binding,
 * active status, lock status, and optional role / PIN-rotation guard.
 */
async function requireAuthUser(opts: {
  allowMustChangePin?: boolean;
  roles?: UserRole[];
} = {}): Promise<InternalUserRecord> {
  const authUid = await ensureFirebaseAuth();
  const stored = getStoredSession();
  if (!stored) {
    throw new ApiError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const db = getFirestoreDb();
  const sessionRef = doc(db, 'workspace_sessions', authUid);
  const sessionSnap = await getDoc(sessionRef);

  // Sync Firebase Auth session binding cleanly if anonymous UID rotated across reloads
  if (!sessionSnap.exists() || sessionSnap.data()?.cred_hash !== stored.credHash) {
    const lookupSnap = await getDoc(doc(db, 'auth_lookup', stored.credHash));
    if (!lookupSnap.exists() || lookupSnap.data()?.user_id !== stored.userId) {
      clearStoredSession();
      throw new ApiError('Session expired. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
    try {
      await setDoc(sessionRef, {
        auth_uid: authUid,
        user_id: stored.userId,
        cred_hash: stored.credHash,
        updated_at: new Date().toISOString(),
      });
    } catch {
      clearStoredSession();
      throw new ApiError('Security credentials updated. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
  }

  const userSnap = await getDoc(doc(db, 'users', stored.userId));
  if (!userSnap.exists()) {
    clearStoredSession();
    throw new ApiError('Account not found.', 401, 'UNAUTHORIZED');
  }

  const user = userSnap.data() as InternalUserRecord;
  if (!user.is_active) {
    clearStoredSession();
    await deleteDoc(sessionRef).catch(() => {});
    throw new ApiError('Account deactivated by Superadmin.', 403, 'ACCOUNT_DISABLED');
  }
  if (user.is_locked) {
    clearStoredSession();
    await deleteDoc(sessionRef).catch(() => {});
    throw new ApiError(
      'Account locked due to 5 failed PIN attempts. Ask Superadmin to unlock.',
      403,
      'ACCOUNT_LOCKED'
    );
  }
  if (!opts.allowMustChangePin && user.must_change_pin) {
    throw new ApiError('You must set a private 6-digit PIN first.', 403, 'PIN_CHANGE_REQUIRED');
  }
  if (opts.roles && !opts.roles.includes(user.role)) {
    throw new ApiError('Insufficient role permissions for this resource.', 403, 'FORBIDDEN');
  }

  return user;
}

/**
 * Idempotent on-demand daily working-day lead drip (IST).
 * Runs automatically when an active user opens /workspace/dialer or /workspace/admin
 * on Monday-Saturday (skipping Sundays & 2nd/4th Saturdays unless manual override).
 */
export async function ensureDailyDripIST(
  user: InternalUserRecord,
  {
    triggeredBy = 'AUTO',
    now = new Date(),
    allowHolidayManual = false,
  }: { triggeredBy?: 'AUTO' | 'MANUAL'; now?: Date; allowHolidayManual?: boolean } = {}
) {
  const db = getFirestoreDb();
  const runDateIst = getIstDateString(now);
  const workingDay = isWorkingDayIst(now);

  if (!workingDay && !(triggeredBy === 'MANUAL' && allowHolidayManual)) {
    return {
      skipped: true,
      reason: 'NON_WORKING_DAY_IST',
      runDateIst,
      leadsAssignedCount: 0,
    };
  }

  // Automatic daily drip releases at or after 8:30 AM IST on working days
  if (triggeredBy === 'AUTO' && !hasReached830AmIst(now)) {
    return {
      skipped: true,
      reason: 'BEFORE_830_AM_IST',
      runDateIst,
      leadsAssignedCount: 0,
    };
  }

  const dripLogRef = doc(db, 'drip_run_logs', runDateIst);
  const existingLogSnap = await getDoc(dripLogRef);
  const existingLogData = existingLogSnap.exists() ? existingLogSnap.data() : null;
  const alreadyMap: Record<string, number> = existingLogData?.per_caller_dripped || {};

  // Fast exit when auto-triggered on a working day and already fulfilled
  if (triggeredBy === 'AUTO') {
    if (user.role === 'CALLER' && typeof alreadyMap[user.id] === 'number') {
      return {
        skipped: true,
        alreadyRan: true,
        reason: 'ALREADY_DRIPPED_TODAY',
        runDateIst,
        leadsAssignedCount: 0,
      };
    }
    if (user.role !== 'CALLER' && existingLogData?.admin_full_sweep === true) {
      return {
        skipped: true,
        alreadyRan: true,
        reason: 'ALREADY_DRIPPED_TODAY',
        runDateIst,
        leadsAssignedCount: 0,
      };
    }
  }

  // Determine target callers based on role permissions
  let targetCallers: InternalUserRecord[] = [];
  if (user.role === 'CALLER') {
    if (!user.is_active || user.is_locked) {
      return { skipped: true, reason: 'CALLER_INACTIVE', runDateIst, leadsAssignedCount: 0 };
    }
    targetCallers = [user];
  } else {
    const callersSnap = await getDocs(
      query(collection(db, 'users'), where('role', '==', 'CALLER'))
    );
    targetCallers = callersSnap.docs
      .map((d) => d.data() as InternalUserRecord)
      .filter((u) => u.is_active && !u.is_locked)
      .sort((a, b) => toMs(a.created_at) - toMs(b.created_at));
  }

  if (targetCallers.length === 0) {
    return { skipped: false, runDateIst, leadsAssignedCount: 0, perCaller: [] };
  }

  const { startMs, endMs } = getIstDayBounds(runDateIst);

  // Count how many drip leads each target caller already received today
  const quotasNeeded: { caller: InternalUserRecord; quotaLeft: number }[] = [];
  for (const caller of targetCallers) {
    if (triggeredBy === 'AUTO' && typeof alreadyMap[caller.id] === 'number') {
      continue;
    }
    const assignedSnap = await getDocs(
      query(collection(db, 'leads'), where('assigned_to', '==', caller.id))
    );
    const assignedToday = assignedSnap.docs.filter((d) => {
      const data = d.data() as WorkspaceLead;
      const relMs = toMs(data.released_date);
      return data.source === 'DRIP_POOL' && relMs >= startMs && relMs <= endMs;
    }).length;
    const quotaLeft = Math.max(0, (caller.daily_quota || 40) - assignedToday);
    if (quotaLeft > 0) {
      quotasNeeded.push({ caller, quotaLeft });
    }
  }

  // Fetch unassigned master pool leads
  const totalQuotaNeeded = quotasNeeded.reduce((sum, q) => sum + q.quotaLeft, 0);
  const poolSnap =
    totalQuotaNeeded > 0
      ? await getDocs(
          query(
            collection(db, 'leads'),
            where('assigned_to', '==', null),
            limit(Math.min(400, totalQuotaNeeded + 25))
          )
        )
      : null;

  const poolCandidates = (poolSnap ? poolSnap.docs.map((d) => d.data() as WorkspaceLead) : [])
    .filter((l) => l.assigned_to === null && l.released_date === null)
    .sort((a, b) => {
      const ca = a.is_canary ? 1 : 0;
      const cb = b.is_canary ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return toMs((a as unknown as InternalUserRecord).created_at) - toMs((b as unknown as InternalUserRecord).created_at);
    });

  // Allocate candidate leads inside an atomic Firestore transaction
  const nowIso = now.toISOString();
  const assignments: { leadId: string; callerId: string }[] = [];
  let cursor = 0;
  for (const item of quotasNeeded) {
    let taken = 0;
    while (taken < item.quotaLeft && cursor < poolCandidates.length && assignments.length < 400) {
      assignments.push({ leadId: poolCandidates[cursor].id, callerId: item.caller.id });
      cursor++;
      taken++;
    }
  }

  return runTransaction(db, async (tx) => {
    const freshLogSnap = await tx.get(dripLogRef);
    const freshLog = freshLogSnap.exists() ? freshLogSnap.data() : null;
    const freshPerCaller: Record<string, number> = {
      ...(freshLog?.per_caller_dripped || {}),
    };

    if (triggeredBy === 'AUTO') {
      if (user.role === 'CALLER' && typeof freshPerCaller[user.id] === 'number') {
        return {
          skipped: true,
          alreadyRan: true,
          reason: 'ALREADY_DRIPPED_TODAY',
          runDateIst,
          leadsAssignedCount: 0,
        };
      }
      if (user.role !== 'CALLER' && freshLog?.admin_full_sweep === true) {
        return {
          skipped: true,
          alreadyRan: true,
          reason: 'ALREADY_DRIPPED_TODAY',
          runDateIst,
          leadsAssignedCount: 0,
        };
      }
    }

    // Read all candidate lead docs inside the transaction before writing
    const leadSnaps = await Promise.all(
      assignments.map((a) => tx.get(doc(db, 'leads', a.leadId)))
    );

    let assignedCount = 0;
    const perCallerResult: Record<string, number> = {};

    leadSnaps.forEach((snap, idx) => {
      if (!snap.exists()) return;
      const data = snap.data() as WorkspaceLead;
      if (data.assigned_to !== null || data.released_date !== null) return;
      const targetCallerId = assignments[idx].callerId;
      tx.update(snap.ref, {
        assigned_to: targetCallerId,
        released_date: nowIso,
        updated_at: nowIso,
      });
      assignedCount++;
      perCallerResult[targetCallerId] = (perCallerResult[targetCallerId] || 0) + 1;
    });

    for (const q of quotasNeeded) {
      freshPerCaller[q.caller.id] =
        (freshPerCaller[q.caller.id] || 0) + (perCallerResult[q.caller.id] || 0);
    }
    for (const caller of targetCallers) {
      if (typeof freshPerCaller[caller.id] !== 'number') {
        freshPerCaller[caller.id] = 0;
      }
    }

    const previousCount = Number(freshLog?.leads_assigned_count || 0);
    tx.set(dripLogRef, {
      id: runDateIst,
      run_date_ist: runDateIst,
      leads_assigned_count: previousCount + assignedCount,
      triggered_by: triggeredBy,
      per_caller_dripped: freshPerCaller,
      admin_full_sweep: user.role !== 'CALLER' ? true : Boolean(freshLog?.admin_full_sweep),
      updated_at: nowIso,
    });

    return {
      skipped: false,
      runDateIst,
      leadsAssignedCount: assignedCount,
      perCaller: targetCallers.map((c) => ({
        callerId: c.id,
        name: c.name,
        assigned: perCallerResult[c.id] || 0,
      })),
    };
  });
}

async function generateDoc6Statement(callerId: string, monthStr: string) {
  const db = getFirestoreDb();
  const callerSnap = await getDoc(doc(db, 'users', callerId));
  if (!callerSnap.exists()) {
    throw new ApiError('Caller account not found.', 404);
  }
  const caller = callerSnap.data() as InternalUserRecord;

  const allWorkingDates = getWorkingDatesInMonthIst(monthStr);
  const todayIst = getIstDateString();
  const elapsedWorkingDates = allWorkingDates.filter((d) => d <= todayIst);
  const denominatorDays = Math.max(1, elapsedWorkingDates.length);

  const [attSnap, leadsSnap, milestonesSnap] = await Promise.all([
    getDocs(query(collection(db, 'daily_attendance'), where('user_id', '==', callerId))),
    getDocs(query(collection(db, 'leads'), where('assigned_to', '==', callerId))),
    getDocs(query(collection(db, 'payment_milestones'), where('caller_id', '==', callerId))),
  ]);

  const attendanceRows = attSnap.docs
    .map((d) => d.data() as InternalAttendanceRecord)
    .filter((a) => String(a.work_date_ist || '').startsWith(`${monthStr}-`));

  const presentOrPartialDays = attendanceRows.filter(
    (a) => a.is_working_day && (a.status === 'PRESENT' || a.status === 'PARTIAL')
  ).length;
  const fullPresentDays = attendanceRows.filter(
    (a) => a.is_working_day && a.status === 'PRESENT'
  ).length;

  const attendancePct = Math.min(100, Math.round((presentOrPartialDays / denominatorDays) * 100));
  const totalDials = attendanceRows.reduce((sum, a) => sum + (a.dials_count || 0), 0);
  const totalReveals = attendanceRows.reduce((sum, a) => sum + (a.reveals_count || 0), 0);
  const avgDailyDials = Number((totalDials / denominatorDays).toFixed(1));

  const monthStart = new Date(`${monthStr}-01T00:00:00.000+05:30`);
  const nextMonthDate = new Date(monthStart.getTime() + 35 * 24 * 60 * 60 * 1000);
  const nextMonthStr = getIstDateString(nextMonthDate).slice(0, 7);
  const monthEnd = new Date(`${nextMonthStr}-01T00:00:00.000+05:30`);
  const monthStartMs = monthStart.getTime();
  const monthEndMs = monthEnd.getTime();

  const callerLeads = leadsSnap.docs.map((d) => d.data() as WorkspaceLead);
  const leadById = new Map(callerLeads.map((l) => [l.id, l]));

  const verifiedHandoffs = callerLeads.filter((l) => {
    const updMs = toMs(l.updated_at);
    return (
      updMs >= monthStartMs &&
      updMs < monthEndMs &&
      POSITIVE_PIPELINE_STATUSES.includes(l.status) &&
      l.is_verified_handoff !== false
    );
  }).length;

  const milestones = milestonesSnap.docs
    .map((d) => d.data() as PaymentMilestone)
    .filter((m) => {
      const cms = toMs(m.cleared_at);
      return cms >= monthStartMs && cms < monthEndMs;
    })
    .sort((a, b) => toMs(b.cleared_at) - toMs(a.cleared_at));

  const totalClearedRevenue = milestones.reduce((s, m) => s + m.amount_cleared, 0);
  const totalClearedCommission = milestones.reduce((s, m) => s + m.commission_amount, 0);
  const priorWeeklyPaid = milestones
    .filter((m) => m.payout_status === 'PAID')
    .reduce((s, m) => s + m.commission_amount, 0);
  const unpaidCommissionBalance = milestones
    .filter((m) => m.payout_status === 'UNPAID')
    .reduce((s, m) => s + m.commission_amount, 0);

  const baseEval = evaluateMonthlyBaseSlab({
    attendancePct,
    avgDailyDials,
    verifiedHandoffs,
  });

  const istToday = getIstDateString();
  const istDay = Number(istToday.split('-')[2]);
  const isFifthOfMonth = istDay === 5;
  const netPayableTotal = Math.max(
    0,
    (isFifthOfMonth ? baseEval.slabAmount : 0) + unpaidCommissionBalance
  );

  return {
    document_title: `DocuReady Dev — Doc 6 Payout & Commission Statement (${monthStr})`,
    month: monthStr,
    generated_at_ist: istToday,
    caller: {
      id: caller.id,
      name: caller.name,
      mobile_number: caller.mobile_number,
      payout_cycle: caller.payout_cycle,
      payout_destination_masked: caller.payout_destination_masked || 'Not registered',
      daily_quota: caller.daily_quota,
    },
    attendance_metrics: {
      working_days_in_month: allWorkingDates.length,
      working_days_elapsed: elapsedWorkingDates.length,
      days_logged: presentOrPartialDays,
      full_present_days: fullPresentDays,
      attendance_pct: attendancePct,
      total_dials: totalDials,
      total_reveals: totalReveals,
      avg_daily_dials: avgDailyDials,
      daily_dial_target: 40,
      verified_handoffs: verifiedHandoffs,
    },
    compensation: {
      base_salary_slab: baseEval.slabAmount,
      base_tier_label: baseEval.tierLabel,
      total_cleared_revenue: totalClearedRevenue,
      total_earned_commission: totalClearedCommission,
      prior_settled_commission_deducted: priorWeeklyPaid,
      unpaid_commission_due: unpaidCommissionBalance,
      net_total_payable: netPayableTotal,
      is_fifth_of_month: isFifthOfMonth,
    },
    milestones: milestones.map((m) => {
      const lead = leadById.get(m.lead_id);
      return {
        id: m.id,
        lead_id: m.lead_id,
        reference_code: lead?.reference_code || '',
        business_name: lead?.business_name || '',
        deal_value: lead?.deal_value || 0,
        stage: m.stage,
        amount_cleared: m.amount_cleared,
        commission_amount: m.commission_amount,
        utr_ref: m.utr_ref,
        cleared_at: m.cleared_at,
        payout_status: m.payout_status,
        payout_statement_id: m.payout_statement_id,
      };
    }),
  };
}

// ============================================================================
// AUTH HANDLERS
// ============================================================================
async function handleAuth(method: string, route: string, body: any) {
  const db = getFirestoreDb();

  if (route === '/api/auth/me' && method === 'GET') {
    const user = await requireAuthUser({ allowMustChangePin: true });
    if (!user.must_change_pin) {
      await ensureDailyDripIST(user).catch((err) => {
        console.warn('[DRIP:AUTO-NONFATAL]', err?.message || err);
      });
    }
    return {
      user: sanitizeUser(user),
      must_change_pin: user.must_change_pin,
    };
  }

  if (route === '/api/auth/logout' && method === 'POST') {
    const stored = getStoredSession();
    clearStoredSession();
    try {
      const authUid = await ensureFirebaseAuth();
      if (stored) {
        await deleteDoc(doc(db, 'workspace_sessions', authUid)).catch(() => {});
      }
    } catch {
      // Ignore logout cleanup errors
    }
    return { ok: true };
  }

  if (route === '/api/auth/login' && method === 'POST') {
    const mobile = normalizePhone(body?.mobile_number);
    const pin = String(body?.pin || '').trim();
    if (!mobile || !/^\d{6}$/.test(pin)) {
      throw new ApiError('Enter a valid 10-digit mobile number and 6-digit numeric PIN.', 400);
    }

    const authUid = await ensureFirebaseAuth();
    const mobileSnap = await getDoc(doc(db, 'mobile_to_uid', mobile));
    if (!mobileSnap.exists()) {
      throw new ApiError('Invalid mobile number or security PIN.', 401);
    }
    const targetUserId = String(mobileSnap.data()?.user_id || '');
    if (!targetUserId) {
      throw new ApiError('Invalid mobile number or security PIN.', 401);
    }

    const guardRef = doc(db, 'login_guards', targetUserId);
    const guardSnap = await getDoc(guardRef);
    const guardData = guardSnap.exists() ? guardSnap.data() : null;

    if (guardData?.is_active === false) {
      throw new ApiError('Account deactivated by Superadmin. Contact desk@docuready.space.', 403, 'ACCOUNT_DISABLED');
    }
    if (guardData?.is_locked === true) {
      throw new ApiError(
        'Account locked after 5 consecutive failed PIN attempts. Ask Superadmin to unlock.',
        403,
        'ACCOUNT_LOCKED'
      );
    }

    const [pinHash, credHash] = await Promise.all([
      sha256Hex(pin),
      sha256Hex(`${targetUserId}:${pin}`),
    ]);

    const recordFailedAttempt = async () => {
      const currentAttempts = Number(guardData?.failed_attempts || 0);
      const nextAttempts = currentAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_PIN_ATTEMPTS;

      await setDoc(
        guardRef,
        {
          user_id: targetUserId,
          failed_attempts: nextAttempts,
          is_locked: shouldLock,
          is_active: guardData?.is_active !== false,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );

      await writeActivityLog({
        user_id: targetUserId,
        action: 'LOGIN_FAILED',
        metadata: `attempt=${nextAttempts};locked=${shouldLock}`,
      }).catch(() => {});

      if (shouldLock) {
        throw new ApiError(
          'Account locked due to 5 consecutive failed PIN attempts. Contact Superadmin to unlock.',
          403,
          'ACCOUNT_LOCKED'
        );
      }

      const remaining = MAX_FAILED_PIN_ATTEMPTS - nextAttempts;
      throw new ApiError(
        `Incorrect PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} left before lockout.`,
        401
      );
    };

    const lookupSnap = await getDoc(doc(db, 'auth_lookup', credHash));
    if (!lookupSnap.exists()) {
      await recordFailedAttempt();
    }

    const sessionRef = doc(db, 'workspace_sessions', authUid);
    try {
      await setDoc(sessionRef, {
        auth_uid: authUid,
        user_id: targetUserId,
        cred_hash: credHash,
        updated_at: new Date().toISOString(),
      });
    } catch {
      await recordFailedAttempt();
    }

    const userRef = doc(db, 'users', targetUserId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      throw new ApiError('Invalid mobile number or security PIN.', 401);
    }
    const user = userSnap.data() as InternalUserRecord;
    if (!user.is_active) {
      await deleteDoc(sessionRef).catch(() => {});
      throw new ApiError('Account deactivated by Superadmin.', 403, 'ACCOUNT_DISABLED');
    }
    if (user.is_locked) {
      await deleteDoc(sessionRef).catch(() => {});
      throw new ApiError('Account locked after 5 failed PIN attempts.', 403, 'ACCOUNT_LOCKED');
    }
    if (user.pin_hash !== pinHash) {
      await deleteDoc(sessionRef).catch(() => {});
      await recordFailedAttempt();
    }

    // Success: reset failure counters, bind session, log LOGIN_SUCCESS & attendance
    const nowIso = new Date().toISOString();
    await Promise.all([
      updateDoc(userRef, { failed_pin_attempts: 0, updated_at: nowIso }),
      setDoc(
        guardRef,
        {
          user_id: targetUserId,
          failed_attempts: 0,
          is_locked: false,
          is_active: true,
          updated_at: nowIso,
        },
        { merge: true }
      ),
    ]);

    saveStoredSession({ userId: targetUserId, credHash, loginAt: nowIso });
    await recordLoginAttendance(targetUserId, new Date());
    await writeActivityLog({ user_id: targetUserId, action: 'LOGIN_SUCCESS' });

    if (!user.must_change_pin) {
      await ensureDailyDripIST(user).catch(() => {});
    }

    return {
      user: sanitizeUser({ ...user, failed_pin_attempts: 0 }),
      must_change_pin: user.must_change_pin,
    };
  }

  if (route === '/api/auth/change-pin' && method === 'POST') {
    const user = await requireAuthUser({ allowMustChangePin: true });
    const currentPin = body?.current_pin ? String(body.current_pin).trim() : '';
    const newPin = String(body?.new_pin || '').trim();
    if (!/^\d{6}$/.test(newPin)) {
      throw new ApiError('New Security PIN must be exactly 6 digits.', 400);
    }

    if (!user.must_change_pin) {
      if (!/^\d{6}$/.test(currentPin)) {
        throw new ApiError('Current 6-digit PIN is required.', 400);
      }
      const currentHash = await sha256Hex(currentPin);
      if (currentHash !== user.pin_hash) {
        throw new ApiError('Current PIN is incorrect.', 401);
      }
    }

    const newPinHash = await sha256Hex(newPin);
    if (user.must_change_pin && newPinHash === user.pin_hash) {
      throw new ApiError(
        'Please choose a new private 6-digit PIN different from the temporary PIN.',
        400
      );
    }

    const stored = getStoredSession();
    const newCredHash = await sha256Hex(`${user.id}:${newPin}`);
    const authUid = await ensureFirebaseAuth();
    const nowIso = new Date().toISOString();

    const batch = writeBatch(db);
    batch.set(doc(db, 'auth_lookup', newCredHash), {
      user_id: user.id,
      pin_hash: newPinHash,
      role: user.role,
      created_at: nowIso,
    });
    if (stored?.credHash && stored.credHash !== newCredHash) {
      batch.delete(doc(db, 'auth_lookup', stored.credHash));
    }
    batch.update(doc(db, 'users', user.id), {
      pin_hash: newPinHash,
      must_change_pin: false,
      failed_pin_attempts: 0,
      updated_at: nowIso,
    });
    batch.set(doc(db, 'workspace_sessions', authUid), {
      auth_uid: authUid,
      user_id: user.id,
      cred_hash: newCredHash,
      updated_at: nowIso,
    });
    await batch.commit();

    saveStoredSession({ userId: user.id, credHash: newCredHash, loginAt: nowIso });
    await writeActivityLog({
      user_id: user.id,
      action: 'PIN_RESET',
      metadata: 'self_pin_setup',
    });

    const updatedUser: InternalUserRecord = {
      ...user,
      pin_hash: newPinHash,
      must_change_pin: false,
      failed_pin_attempts: 0,
    };

    await ensureDailyDripIST(updatedUser).catch(() => {});

    return {
      user: sanitizeUser(updatedUser),
      must_change_pin: false,
    };
  }

  throw new ApiError(`Unsupported auth endpoint: ${method} ${route}`, 404);
}

// ============================================================================
// CALLER HANDLERS
// ============================================================================
async function handleCaller(method: string, route: string, params: URLSearchParams, body: any) {
  const db = getFirestoreDb();
  const user = await requireAuthUser({ roles: ['CALLER'] });
  const todayIst = getIstDateString();
  const { startMs, endMs } = getIstDayBounds(todayIst);

  if (route === '/api/caller/dashboard' && method === 'GET') {
    await ensureDailyDripIST(user).catch((err) => {
      console.warn('[DRIP:CALLER-NONFATAL]', err?.message || err);
    });

    const currentMonthIst = todayIst.slice(0, 7);
    const todayDayNum = Math.min(31, Math.max(1, Number(todayIst.slice(8, 10)) || 1));
    const monthAttPromises = Array.from({ length: todayDayNum }, (_, idx) => {
      const dayStr = String(idx + 1).padStart(2, '0');
      return getDoc(doc(db, 'daily_attendance', `${user.id}_${currentMonthIst}-${dayStr}`));
    });
    const [leadsSnap, attSnap, msSnap, stmtSnap, ...monthAttSnaps] = await Promise.all([
      getDocs(query(collection(db, 'leads'), where('assigned_to', '==', user.id))),
      getDoc(doc(db, 'daily_attendance', `${user.id}_${todayIst}`)),
      getDocs(query(collection(db, 'payment_milestones'), where('caller_id', '==', user.id))),
      getDocs(query(collection(db, 'payout_statements'), where('caller_id', '==', user.id))),
      ...monthAttPromises,
    ]);

    const leads = leadsSnap.docs
      .map((d) => d.data() as WorkspaceLead)
      .filter((l) => l.released_date && toMs(l.released_date) <= endMs)
      .sort((a, b) => toMs(b.updated_at) - toMs(a.updated_at));

    const todaysLeads = leads.filter((l) => {
      const r = toMs(l.released_date);
      return r >= startMs && r <= endMs;
    });

    const calledToday = todaysLeads.filter((l) => l.status !== 'NEW').length;
    const untouchedNewToday = todaysLeads.filter((l) => l.status === 'NEW').length;
    const routedToday = leads.filter(
      (l) =>
        (l.status === 'INTERESTED_WA' || l.status === 'HIGH_TICKET_GROUP') &&
        toMs(l.updated_at) >= startMs &&
        toMs(l.updated_at) <= endMs
    ).length;
    const selfSourcedToday = todaysLeads.filter((l) => l.source === 'SELF_SOURCED').length;

    const milestones = msSnap.docs.map((d) => d.data() as PaymentMilestone);
    const clearedCommission = milestones.reduce((s, m) => s + m.commission_amount, 0);
    const paidCommission = milestones
      .filter((m) => m.payout_status === 'PAID')
      .reduce((s, m) => s + m.commission_amount, 0);
    const unpaidClearedCommission = milestones
      .filter((m) => m.payout_status === 'UNPAID')
      .reduce((s, m) => s + m.commission_amount, 0);
    const totalCollected = leads.reduce((s, l) => s + (l.collected_amount || 0), 0);
    const todayMilestones = milestones.filter((m) => {
      const t = toMs(m.cleared_at);
      return t >= startMs && t <= endMs;
    });
    const todayRevenueCleared = todayMilestones.reduce((s, m) => s + m.amount_cleared, 0);
    const todayCommissionCleared = todayMilestones.reduce((s, m) => s + m.commission_amount, 0);
    const todayDealsCleared = new Set(todayMilestones.filter((m) => m.amount_cleared > 0).map((m) => m.lead_id)).size;

    const monthAttRecords = monthAttSnaps
      .filter((s) => s.exists())
      .map((s) => s.data() as InternalAttendanceRecord)
      .filter((r) => r.is_working_day);
    const presentDays = monthAttRecords.filter((r) => r.status === 'PRESENT').length;
    const partialDays = monthAttRecords.filter((r) => r.status === 'PARTIAL').length;
    const absentDays = monthAttRecords.filter((r) => r.status === 'ABSENT').length;
    const workingDaysCount = monthAttRecords.length;
    const attendancePct = workingDaysCount > 0 ? Math.round((presentDays / workingDaysCount) * 100) : 100;

    const hasSalaryOverride = user.base_salary_override !== undefined && user.base_salary_override !== null;
    const effectiveSalary = hasSalaryOverride ? Number(user.base_salary_override) : 5000;

    let pendingPipelineCommission = 0;
    for (const l of leads) {
      if (!POSITIVE_PIPELINE_STATUSES.includes(l.status)) continue;
      if (l.deal_value >= MIN_DEAL_VALUE_FOR_COMMISSION) {
        const remaining = Math.max(0, l.deal_value - (l.collected_amount || 0));
        pendingPipelineCommission += Math.round(remaining * COMMISSION_RATE);
      } else if (l.deal_value === 0 && l.estimated_budget) {
        const nums = String(l.estimated_budget).replace(/,/g, '').match(/\d+/g);
        const est = nums ? Math.max(...nums.map((n) => Number(n) || 0)) : 0;
        if (est >= MIN_DEAL_VALUE_FOR_COMMISSION) {
          pendingPipelineCommission += Math.round(est * COMMISSION_RATE);
        }
      }
    }

    const att = attSnap.exists() ? (attSnap.data() as InternalAttendanceRecord) : null;

    return {
      date_ist: todayIst,
      quota: user.daily_quota,
      payout_cycle: user.payout_cycle,
      called_today: calledToday,
      total_today_assigned: todaysLeads.length,
      untouched_new_today: untouchedNewToday,
      routed_today: routedToday,
      self_sourced_today: selfSourcedToday,
      dials_count_today: att?.dials_count || calledToday,
      reveals_count_today: att?.reveals_count || 0,
      cleared_commission: clearedCommission,
      paid_commission: paidCommission,
      unpaid_cleared_commission: unpaidClearedCommission,
      pending_pipeline_commission: pendingPipelineCommission,
      total_collected: totalCollected,
      today_revenue_cleared: todayRevenueCleared,
      today_commission_cleared: todayCommissionCleared,
      today_deals_cleared: todayDealsCleared,
      daily_revenue_target: 10000,
      monthly_attendance: {
        month_ist: currentMonthIst,
        present_days: presentDays,
        partial_days: partialDays,
        absent_days: absentDays,
        working_days: workingDaysCount,
        attendance_pct: attendancePct,
      },
      salary: {
        effective_salary: effectiveSalary,
        base_salary_override: hasSalaryOverride ? Number(user.base_salary_override) : null,
        is_overridden: hasSalaryOverride,
      },
      total_monthly_earnings: effectiveSalary + paidCommission,
      recent_leads: leads.slice(0, 25).map((l) => ({
        id: l.id,
        reference_code: l.reference_code,
        business_name: l.business_name,
        status: l.status,
        deal_value: l.deal_value,
        collected_amount: l.collected_amount,
        updated_at: l.updated_at,
      })),
      milestone_history: milestones
        .slice()
        .sort((a, b) => toMs(b.cleared_at) - toMs(a.cleared_at)),
      payout_statements: stmtSnap.docs
        .map((d) => d.data() as { id: string; month: string; settled_at: string; total_commission_settled: number })
        .sort((a, b) => toMs(b.settled_at) - toMs(a.settled_at)),
    };
  }

  if (route === '/api/caller/leads' && method === 'GET') {
    const scope = params.get('scope') || 'today';
    const statusFilter = params.get('status');
    const validStatuses = new Set(STATUS_OPTIONS.map((s) => s.key));

    const snap = await getDocs(query(collection(db, 'leads'), where('assigned_to', '==', user.id)));
    const filtered = snap.docs
      .map((d) => d.data() as WorkspaceLead)
      .filter((l) => {
        const r = toMs(l.released_date);
        if (!l.released_date || r > endMs) return false;
        if (scope === 'today' && r < startMs) return false;
        if (statusFilter && validStatuses.has(statusFilter as LeadStatus) && l.status !== statusFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status.localeCompare(b.status);
        return toMs(b.released_date) - toMs(a.released_date);
      });

    return {
      leads: filtered.map((l) => stripCanaryAndMask(l, { mask: true })),
      high_ticket_variants: ['ENTERPRISE_GRID', 'SYNAPSE_B2B_SUITE'],
    };
  }

  if (route === '/api/caller/leads/self-source' && method === 'POST') {
    const businessName = String(body?.business_name || '').trim();
    const contactPerson = String(body?.contact_person || '').trim();
    const city = String(body?.city || '').trim();
    const category = String(body?.category || '').trim();
    const normalizedPhone = normalizePhone(body?.phone_number);

    if (businessName.length < 2 || contactPerson.length < 2 || city.length < 2 || category.length < 2) {
      throw new ApiError('Please fill Business Name, Contact Person, City, and Category.', 400);
    }
    if (!normalizedPhone) {
      throw new ApiError('Enter a valid 10-digit Indian mobile number (starting with 6-9).', 400);
    }

    const phoneIdxRef = doc(db, 'lead_phone_index', normalizedPhone);
    const dupSnap = await getDoc(phoneIdxRef);
    if (dupSnap.exists()) {
      const refCode = dupSnap.data()?.reference_code || 'existing record';
      throw new ApiError(
        `Phone number +91 ${normalizedPhone} is already registered under Ref ${refCode}. Self-sourcing duplicate rejected.`,
        409,
        'DUPLICATE_PHONE'
      );
    }

    const nextNum = await allocateReferenceCodes(1);
    const refCode = `DR-${nextNum}`;
    const leadId = generateId('lead');
    const nowIso = new Date().toISOString();

    const created: WorkspaceLead = {
      id: leadId,
      business_name: businessName,
      contact_person: contactPerson,
      phone_number: normalizedPhone,
      city,
      category,
      source: 'SELF_SOURCED',
      reference_code: refCode,
      assigned_to: user.id,
      released_date: nowIso,
      status: 'NEW',
      service_pitched: null,
      service_variant: null,
      mockup_agreed: false,
      whatsapp_consent: false,
      is_verified_handoff: true,
      mockup_direction: null,
      review_window: null,
      estimated_budget: body?.estimated_budget ? String(body.estimated_budget).trim() : null,
      notes: body?.notes ? String(body.notes).trim() : null,
      is_canary: false,
      deal_value: 0,
      collected_amount: 0,
      payout_status: 'UNPAID',
      updated_at: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'leads', leadId), { ...created, created_at: nowIso });
    batch.set(phoneIdxRef, {
      phone_number: normalizedPhone,
      lead_id: leadId,
      reference_code: refCode,
      created_at: nowIso,
    });
    await batch.commit();

    await writeActivityLog({
      user_id: user.id,
      lead_id: leadId,
      action: 'SELF_SOURCE_LEAD',
      metadata: `ref=${refCode}`,
    });

    return { lead: stripCanaryAndMask(created, { mask: true }) };
  }

  const revealMatch = /^\/api\/caller\/leads\/([^/]+)\/reveal$/.exec(route);
  if (revealMatch && method === 'POST') {
    const leadId = decodeURIComponent(revealMatch[1]);
    const leadSnap = await getDoc(doc(db, 'leads', leadId));
    if (!leadSnap.exists()) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }
    const lead = leadSnap.data() as WorkspaceLead;
    if (lead.assigned_to !== user.id || !lead.released_date || toMs(lead.released_date) > endMs) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }

    const oneHourAgoMs = Date.now() - 60 * 60 * 1000;
    const logsSnap = await getDocs(
      query(collection(db, 'activity_logs'), where('user_id', '==', user.id))
    );
    const revealLogs = logsSnap.docs
      .map((d) => d.data() as InternalActivityLog)
      .filter((l) => l.action === 'REVEAL_PHONE' && !l.id.startsWith('log_diag_'))
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));

    const revealsLastHour = revealLogs.filter((l) => toMs(l.timestamp) >= oneHourAgoMs).length;
    if (revealsLastHour >= MAX_REVEALS_PER_HOUR) {
      throw new ApiError(
        `Hourly safety cap reached (${MAX_REVEALS_PER_HOUR} number reveals/hour). Update active calls or wait shortly.`,
        429,
        'REVEAL_RATE_LIMIT'
      );
    }

    const latestReveal = revealLogs[0];
    if (latestReveal?.lead_id && latestReveal.lead_id !== lead.id) {
      try {
        const prevSnap = await getDoc(doc(db, 'leads', latestReveal.lead_id));
        if (prevSnap.exists()) {
          const prevLead = prevSnap.data() as WorkspaceLead;
          if (prevLead.assigned_to === user.id && prevLead.status === 'NEW') {
            throw new ApiError(
              `Update previous lead "${prevLead.business_name}" (${prevLead.reference_code}) from NEW before revealing the next number.`,
              409,
              'PREVIOUS_LEAD_UNUPDATED',
              prevLead.id
            );
          }
        }
      } catch (err) {
        if (err instanceof ApiError) throw err;
        // Ignore if the previously revealed lead was deleted or reassigned
      }
    }

    await writeActivityLog({
      user_id: user.id,
      lead_id: lead.id,
      action: 'REVEAL_PHONE',
    });
    await incrementAttendanceMetrics(user.id, { reveals: 1 }, new Date());

    return {
      id: lead.id,
      phone_number: lead.phone_number,
      dial_href: `tel:+91${lead.phone_number}`,
      reveals_used_last_hour: revealsLastHour + 1,
      reveals_limit_per_hour: MAX_REVEALS_PER_HOUR,
    };
  }

  const routeMatch = /^\/api\/caller\/leads\/([^/]+)\/route$/.exec(route);
  if (routeMatch && method === 'POST') {
    const leadId = decodeURIComponent(routeMatch[1]);
    const routeStatus = body?.route_status;
    const servicePitched = body?.service_pitched as ServicePillar;
    const serviceVariant = body?.service_variant as ServiceVariant;
    const mockupDirection = String(body?.mockup_direction || '').trim();
    const reviewWindow = String(body?.review_window || '').trim();
    const notes = String(body?.notes || '').trim();
    const estimatedBudget = body?.estimated_budget ? String(body.estimated_budget).trim() : '';

    if (routeStatus !== 'INTERESTED_WA' && routeStatus !== 'HIGH_TICKET_GROUP') {
      throw new ApiError('Route status must be INTERESTED_WA or HIGH_TICKET_GROUP.', 400);
    }
    const validPillar = PILLAR_OPTIONS.find((p) => p.key === servicePitched);
    const validVariant = VARIANT_OPTIONS.find((v) => v.key === serviceVariant);
    if (!validPillar || !validVariant || validVariant.pillar !== servicePitched) {
      throw new ApiError('Select a matching Service Pillar and Service Variant.', 400);
    }
    if (body?.mockup_agreed !== true) {
      throw new ApiError('Prospect must agree to review a mockup before routing to founder.', 400);
    }
    if (body?.whatsapp_consent !== true) {
      throw new ApiError('WhatsApp thread consent must be confirmed.', 400);
    }
    if (mockupDirection.length < 3 || reviewWindow.length < 2 || notes.length < 4) {
      throw new ApiError(
        'Provide Mockup Visual Direction (min 3 chars), Review Window, and 1-line Notes (min 4 chars).',
        400
      );
    }

    const leadRef = doc(db, 'leads', leadId);
    const leadSnap = await getDoc(leadRef);
    if (!leadSnap.exists()) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }
    const existing = leadSnap.data() as WorkspaceLead;
    if (existing.assigned_to !== user.id || !existing.released_date || toMs(existing.released_date) > endMs) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }

    const highTicketRecommended = isHighTicketHint(serviceVariant, estimatedBudget || existing.estimated_budget || '');
    const wasNew = existing.status === 'NEW';
    const nowIso = new Date().toISOString();

    const updatedFields: Partial<WorkspaceLead> = {
      status: routeStatus,
      service_pitched: servicePitched,
      service_variant: serviceVariant,
      mockup_agreed: true,
      whatsapp_consent: true,
      is_verified_handoff: true,
      mockup_direction: mockupDirection,
      review_window: reviewWindow,
      estimated_budget: estimatedBudget || existing.estimated_budget,
      notes,
      updated_at: nowIso,
    };

    await updateDoc(leadRef, updatedFields);
    const updated: WorkspaceLead = { ...existing, ...updatedFields };

    await writeActivityLog({
      user_id: user.id,
      lead_id: updated.id,
      action: 'ROUTE_TO_FOUNDER',
      metadata: `status=${updated.status};variant=${updated.service_variant};high_ticket_suggested=${highTicketRecommended}`,
    });
    await incrementAttendanceMetrics(user.id, { dials: wasNew ? 1 : 0, handoffs: 1 }, new Date());

    const templates = buildCopyTemplates(updated, user);
    const whatsapp_url = buildOutboundWhatsAppUrl(updated);
    const mailto_url = buildHandoffMailtoUrl(updated, user);

    // Optional serverless EmailJS / Web3Forms webhook alert (non-blocking after Firestore write)
    const webhookUrl = (import.meta.env.VITE_ALERT_WEBHOOK_URL || '').trim();
    let webhook_dispatched = false;
    if (webhookUrl) {
      webhook_dispatched = true;
      void fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: 'desk@docuready.space',
          subject: `[Hot Lead | ${updated.reference_code}] ${updated.business_name} — ${validVariant.label}`,
          reference_code: updated.reference_code,
          route_type: updated.status,
          caller_name: user.name,
          caller_mobile: user.mobile_number,
          business_name: updated.business_name,
          contact_person: updated.contact_person,
          phone: `+91 ${updated.phone_number}`,
          pillar: validPillar.label,
          variant: validVariant.label,
          mockup_direction: updated.mockup_direction,
          review_window: updated.review_window,
          estimated_budget: updated.estimated_budget || 'Unspecified',
          notes: updated.notes || '',
          whatsapp_url,
        }),
      }).catch((err) => console.warn('[WEBHOOK:NON-BLOCKING]', err));
    }

    return {
      lead: stripCanaryAndMask(updated, { mask: true }),
      high_ticket_recommended: highTicketRecommended,
      templates,
      whatsapp_url,
      mailto_url,
      webhook_dispatched,
    };
  }

  const patchMatch = /^\/api\/caller\/leads\/([^/]+)$/.exec(route);
  if (patchMatch && method === 'PATCH') {
    const leadId = decodeURIComponent(patchMatch[1]);
    const validStatuses = new Set(STATUS_OPTIONS.map((s) => s.key));
    const nextStatus = body?.status as LeadStatus;
    if (!validStatuses.has(nextStatus)) {
      throw new ApiError('Invalid lead status.', 400);
    }

    const leadRef = doc(db, 'leads', leadId);
    const snap = await getDoc(leadRef);
    if (!snap.exists()) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }
    const existing = snap.data() as WorkspaceLead;
    if (existing.assigned_to !== user.id || !existing.released_date || toMs(existing.released_date) > endMs) {
      throw new ApiError('Lead not found in your released queue.', 404);
    }

    const nextMockupAgreed =
      body?.mockup_agreed !== undefined ? Boolean(body.mockup_agreed) : existing.mockup_agreed;
    if ((nextStatus === 'INTERESTED_WA' || nextStatus === 'HIGH_TICKET_GROUP') && !nextMockupAgreed) {
      throw new ApiError(
        'Mockup-First agreement (mockup_agreed = true) is mandatory before routing INTERESTED_WA or HIGH_TICKET_GROUP.',
        400
      );
    }

    const nowIso = new Date().toISOString();
    const patch: Partial<WorkspaceLead> = {
      status: nextStatus,
      updated_at: nowIso,
      ...(body?.service_pitched !== undefined ? { service_pitched: body.service_pitched } : {}),
      ...(body?.service_variant !== undefined ? { service_variant: body.service_variant } : {}),
      ...(body?.mockup_agreed !== undefined ? { mockup_agreed: Boolean(body.mockup_agreed) } : {}),
      ...(body?.whatsapp_consent !== undefined ? { whatsapp_consent: Boolean(body.whatsapp_consent) } : {}),
      ...(body?.mockup_direction !== undefined ? { mockup_direction: body.mockup_direction } : {}),
      ...(body?.review_window !== undefined ? { review_window: body.review_window } : {}),
      ...(body?.estimated_budget !== undefined ? { estimated_budget: body.estimated_budget } : {}),
      ...(body?.notes !== undefined ? { notes: body.notes } : {}),
    };

    const wasNew = existing.status === 'NEW' && nextStatus !== 'NEW';
    await updateDoc(leadRef, patch);
    const updated: WorkspaceLead = { ...existing, ...patch };

    await writeActivityLog({
      user_id: user.id,
      lead_id: updated.id,
      action: 'STATUS_UPDATE',
      metadata: `from=${existing.status};to=${updated.status}`,
    });

    if (wasNew) {
      await incrementAttendanceMetrics(user.id, { dials: 1 }, new Date());
    }

    return {
      lead: stripCanaryAndMask(updated, { mask: true }),
      suggest_high_ticket: isHighTicketHint(updated.service_variant, updated.estimated_budget || ''),
    };
  }

  throw new ApiError(`Unsupported caller endpoint: ${method} ${route}`, 404);
}

// ============================================================================
// ADMIN HANDLERS (ADMIN + SUPERADMIN)
// ============================================================================
async function handleAdmin(method: string, route: string, params: URLSearchParams, body: any) {
  const db = getFirestoreDb();
  const user = await requireAuthUser({ roles: ['SUPERADMIN', 'ADMIN'] });
  const todayIst = getIstDateString();
  const { startMs, endMs } = getIstDayBounds(todayIst);

  if (route === '/api/admin/overview' && method === 'GET') {
    await ensureDailyDripIST(user).catch((err) => {
      console.warn('[DRIP:ADMIN-NONFATAL]', err?.message || err);
    });

    const [leadsSnap, usersSnap, msSnap, dripLogSnap] = await Promise.all([
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'payment_milestones')),
      getDoc(doc(db, 'drip_run_logs', todayIst)),
    ]);

    const leads = leadsSnap.docs.map((d) => d.data() as WorkspaceLead);
    const users = usersSnap.docs.map((d) => d.data() as InternalUserRecord);
    const milestones = msSnap.docs.map((d) => d.data() as PaymentMilestone);

    const unassignedPool = leads.filter((l) => l.assigned_to === null && l.released_date === null).length;
    const drippedToday = leads.filter((l) => {
      const r = toMs(l.released_date);
      return r >= startMs && r <= endMs;
    }).length;
    const hotHandoffsActive = leads.filter((l) => HANDOFF_STATUSES.includes(l.status)).length;
    const callerUsers = users.filter((u) => u.role === 'CALLER');
    const activeCallers = callerUsers.filter((u) => u.is_active).length;

    const totalRevenueCleared = milestones.reduce((s, m) => s + m.amount_cleared, 0);
    const totalCommissionAccrued = milestones.reduce((s, m) => s + m.commission_amount, 0);
    const unpaidCommission = milestones
      .filter((m) => m.payout_status === 'UNPAID')
      .reduce((s, m) => s + m.commission_amount, 0);

    const todayMilestones = milestones.filter((m) => {
      const t = toMs(m.cleared_at);
      return t >= startMs && t <= endMs;
    });
    const activeCallerList = callerUsers.filter((u) => u.is_active);
    const totalCompanyDailyTarget = activeCallerList.length * 10000;
    const totalRevenueToday = todayMilestones.reduce((s, m) => s + m.amount_cleared, 0);
    const perBdeFloor = activeCallerList.map((u) => {
      const uMs = todayMilestones.filter((m) => m.caller_id === u.id);
      const revToday = uMs.reduce((s, m) => s + m.amount_cleared, 0);
      const commToday = uMs.reduce((s, m) => s + m.commission_amount, 0);
      const dealsToday = new Set(uMs.filter((m) => m.amount_cleared > 0).map((m) => m.lead_id)).size;
      return {
        id: u.id,
        name: u.name,
        target: 10000,
        revenue_today: revToday,
        commission_today: commToday,
        deals_today: dealsToday,
      };
    });

    const dripLogToday = dripLogSnap.exists() ? dripLogSnap.data() : null;
    const poolRunway =
      user.role === 'SUPERADMIN'
        ? computePoolRunwayForecast({
            unassignedPoolCount: unassignedPool,
            activeCallers: callerUsers,
            todayDrippedAlready: Boolean(dripLogToday?.admin_full_sweep || drippedToday > 0),
            now: new Date(),
            ownerEmail: 'ashleyghose28@gmail.com',
          })
        : null;

    return {
      today_ist: todayIst,
      total_leads: leads.length,
      unassigned_pool: unassignedPool,
      dripped_today: drippedToday,
      drip_log_today: dripLogToday,
      hot_handoffs_active: hotHandoffsActive,
      active_callers: activeCallers,
      total_revenue_cleared: totalRevenueCleared,
      total_commission_accrued: totalCommissionAccrued,
      unpaid_commission: unpaidCommission,
      min_deal_floor: MIN_DEAL_VALUE_FOR_COMMISSION,
      daily_floor: {
        per_bde_target: 10000,
        active_bdes: activeCallerList.length,
        total_company_target: totalCompanyDailyTarget,
        total_revenue_today: totalRevenueToday,
        per_bde: perBdeFloor,
      },
      pool_runway: poolRunway,
    };
  }

  if (route === '/api/admin/team' && method === 'GET') {
    const oneHourAgoMs = Date.now() - 60 * 60 * 1000;
    const [usersSnap, logsSnap, attSnap, leadsSnap, msSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'activity_logs')),
      getDocs(query(collection(db, 'daily_attendance'), where('work_date_ist', '==', todayIst))),
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'payment_milestones')),
    ]);

    const users = usersSnap.docs
      .map((d) => d.data() as InternalUserRecord)
      .sort((a, b) => a.role.localeCompare(b.role) || toMs(b.created_at) - toMs(a.created_at));
    const logs = logsSnap.docs.map((d) => d.data() as InternalActivityLog);
    const attByUser = new Map(
      attSnap.docs.map((d) => {
        const a = d.data() as InternalAttendanceRecord;
        return [a.user_id, a];
      })
    );
    const leads = leadsSnap.docs.map((d) => d.data() as WorkspaceLead);
    const milestones = msSnap.docs.map((d) => d.data() as PaymentMilestone);

    return {
      users: users.map((u) => {
        const revealsLastHour = logs.filter(
          (l) => l.user_id === u.id && l.action === 'REVEAL_PHONE' && toMs(l.timestamp) >= oneHourAgoMs
        ).length;
        const att = attByUser.get(u.id);
        const assignedTotal = leads.filter((l) => l.assigned_to === u.id).length;
        const unpaidCommission = milestones
          .filter((m) => m.caller_id === u.id && m.payout_status === 'UNPAID')
          .reduce((s, m) => s + m.commission_amount, 0);

        return {
          ...sanitizeUser(u),
          reveals_last_hour: revealsLastHour,
          dials_today: att?.dials_count || 0,
          assigned_total: assignedTotal,
          unpaid_commission: unpaidCommission,
        };
      }),
    };
  }

  if (route === '/api/admin/users' && method === 'POST') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    const name = String(body?.name || '').trim();
    const mobile = normalizePhone(body?.mobile_number);
    const tempPin = String(body?.temp_pin || '').trim();
    const role = (body?.role || 'CALLER') as UserRole;
    const payoutCycle = (body?.payout_cycle || 'MONTHLY') as PayoutCycle;
    const dailyQuota = Math.max(1, Math.min(250, Math.round(Number(body?.daily_quota || 40))));

    if (name.length < 2) throw new ApiError('Staff name is required.', 400);
    if (!mobile) throw new ApiError('Invalid 10-digit Indian mobile number.', 400);
    if (!/^\d{6}$/.test(tempPin)) throw new ApiError('Temporary PIN must be 6 digits.', 400);
    if (!['CALLER', 'ADMIN', 'SUPERADMIN'].includes(role)) throw new ApiError('Invalid role.', 400);

    const dupMobile = await getDoc(doc(db, 'mobile_to_uid', mobile));
    if (dupMobile.exists()) {
      throw new ApiError(`Mobile +91 ${mobile} is already registered.`, 409);
    }

    const userId = generateId('user');
    const nowIso = new Date().toISOString();
    const [pinHash, credHash] = await Promise.all([
      sha256Hex(tempPin),
      sha256Hex(`${userId}:${tempPin}`),
    ]);

    const record: InternalUserRecord = {
      id: userId,
      name,
      mobile_number: mobile,
      pin_hash: pinHash,
      role,
      payout_cycle: payoutCycle,
      payout_destination_masked: body?.payout_destination_masked
        ? String(body.payout_destination_masked).trim()
        : null,
      daily_quota: dailyQuota,
      is_active: true,
      must_change_pin: true,
      failed_pin_attempts: 0,
      is_locked: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', userId), record);
    batch.set(doc(db, 'mobile_to_uid', mobile), { user_id: userId, updated_at: nowIso });
    batch.set(doc(db, 'auth_lookup', credHash), {
      user_id: userId,
      pin_hash: pinHash,
      role,
      created_at: nowIso,
    });
    batch.set(doc(db, 'login_guards', userId), {
      user_id: userId,
      failed_attempts: 0,
      is_locked: false,
      is_active: true,
      updated_at: nowIso,
    });
    await batch.commit();

    return {
      user: sanitizeUser(record),
      issued_temp_pin: tempPin,
    };
  }

  if (route === '/api/admin/leads' && method === 'GET') {
    const [leadsSnap, usersSnap, msSnap] = await Promise.all([
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'payment_milestones')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [u.id, { id: u.id, name: u.name, mobile_number: u.mobile_number }];
      })
    );
    const msByLead = new Map<string, PaymentMilestone[]>();
    for (const d of msSnap.docs) {
      const m = d.data() as PaymentMilestone;
      const list = msByLead.get(m.lead_id) || [];
      list.push(m);
      msByLead.set(m.lead_id, list);
    }

    const leads = leadsSnap.docs
      .map((d) => d.data() as WorkspaceLead)
      .sort((a, b) => toMs(b.updated_at) - toMs(a.updated_at))
      .slice(0, 250)
      .map((l) =>
        formatAdminLead(
          {
            ...l,
            assignee: l.assigned_to ? userMap.get(l.assigned_to) || null : null,
            milestones: (msByLead.get(l.id) || []).sort((a, b) => toMs(b.cleared_at) - toMs(a.cleared_at)),
          },
          user.role
        )
      );

    return { leads };
  }

  if (route === '/api/admin/leads/import-csv' && method === 'POST') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required to add leads.', 403, 'FORBIDDEN');
    }
    const csvText = String(body?.csv_text || '');
    const markCanary = Boolean(body?.mark_canary);
    if (!csvText.trim()) throw new ApiError('csv_text payload required.', 400);

    const records = parseCsvRecords(csvText);
    const allowCanary = user.role === 'SUPERADMIN';
    const existingLeadsSnap = await getDocs(collection(db, 'leads'));
    const existingPhones = new Set(
      existingLeadsSnap.docs.map((d) => String((d.data() as WorkspaceLead).phone_number || ''))
    );

    const validToCreate: any[] = [];
    let duplicateCount = 0;
    let invalidCount = 0;

    for (const row of records) {
      const rawPhone = row.phone_number || row.phone || row.mobile || '';
      const phone = normalizePhone(rawPhone);
      const businessName = (row.business_name || row.business || '').trim();
      const contactPerson = (row.contact_person || row.contact || 'Owner').trim();
      const city = (row.city || 'Mumbai').trim();
      const category = (row.category || 'Local Business').trim();

      if (!phone || !businessName) {
        invalidCount++;
        continue;
      }
      if (existingPhones.has(phone)) {
        duplicateCount++;
        continue;
      }

      existingPhones.add(phone);
      const rowCanary =
        allowCanary &&
        (markCanary ||
          String(row.is_canary || '').toLowerCase() === 'true' ||
          String(row.is_canary || '') === '1');

      validToCreate.push({
        business_name: businessName,
        contact_person: contactPerson,
        phone_number: phone,
        city,
        category,
        estimated_budget: row.estimated_budget || null,
        notes: row.notes || null,
        is_canary: rowCanary,
      });
    }

    const startRefNum = validToCreate.length > 0 ? await allocateReferenceCodes(validToCreate.length) : 1001;
    const nowIso = new Date().toISOString();
    const imported: WorkspaceLead[] = [];

    // Write in chunks of 200 leads (400 ops per batch, safely under Firestore's 500 write limit)
    for (let i = 0; i < validToCreate.length; i += 200) {
      const chunk = validToCreate.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((item, idx) => {
        const refNum = startRefNum + i + idx;
        const refCode = `DR-${refNum}`;
        const leadId = generateId('lead');
        const docObj: WorkspaceLead = {
          id: leadId,
          business_name: item.business_name,
          contact_person: item.contact_person,
          phone_number: item.phone_number,
          city: item.city,
          category: item.category,
          source: 'DRIP_POOL',
          reference_code: refCode,
          assigned_to: null,
          released_date: null,
          status: 'NEW',
          service_pitched: null,
          service_variant: null,
          mockup_agreed: false,
          whatsapp_consent: false,
          is_verified_handoff: true,
          mockup_direction: null,
          review_window: null,
          estimated_budget: item.estimated_budget,
          notes: item.notes,
          is_canary: item.is_canary,
          deal_value: 0,
          collected_amount: 0,
          payout_status: 'UNPAID',
          updated_at: nowIso,
        };
        batch.set(doc(db, 'leads', leadId), { ...docObj, created_at: nowIso });
        batch.set(doc(db, 'lead_phone_index', item.phone_number), {
          phone_number: item.phone_number,
          lead_id: leadId,
          reference_code: refCode,
          created_at: nowIso,
        });
        imported.push(formatAdminLead(docObj, user.role));
      });
      await batch.commit();
    }

    return {
      imported_count: imported.length,
      duplicate_count: duplicateCount,
      invalid_count: invalidCount,
      imported,
    };
  }

  if (route === '/api/admin/drip/run' && method === 'POST') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    return ensureDailyDripIST(user, {
      triggeredBy: 'MANUAL',
      now: new Date(),
      allowHolidayManual: Boolean(body?.allow_holiday_manual ?? true),
    });
  }

  if (route === '/api/admin/handoffs' && method === 'GET') {
    const [leadsSnap, usersSnap, msSnap] = await Promise.all([
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'payment_milestones')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [
          u.id,
          { id: u.id, name: u.name, mobile_number: u.mobile_number, payout_cycle: u.payout_cycle },
        ];
      })
    );

    const msByLead = new Map<string, PaymentMilestone[]>();
    for (const d of msSnap.docs) {
      const m = d.data() as PaymentMilestone;
      const list = msByLead.get(m.lead_id) || [];
      list.push(m);
      msByLead.set(m.lead_id, list);
    }

    const handoffStatuses = new Set<LeadStatus>([
      'INTERESTED_WA',
      'HIGH_TICKET_GROUP',
      'MEETING_BOOKED',
      'CLOSED_WON',
    ]);

    const handoffs = leadsSnap.docs
      .map((d) => d.data() as WorkspaceLead)
      .filter((l) => handoffStatuses.has(l.status))
      .sort((a, b) => toMs(b.updated_at) - toMs(a.updated_at))
      .map((l) => ({
        ...formatAdminLead(
          {
            ...l,
            assignee: l.assigned_to ? userMap.get(l.assigned_to) || null : null,
            milestones: (msByLead.get(l.id) || []).sort((a, b) => toMs(b.cleared_at) - toMs(a.cleared_at)),
          },
          user.role
        ),
        whatsapp_url: buildOutboundWhatsAppUrl(l),
        commission_eligible: (l.deal_value || 0) >= MIN_DEAL_VALUE_FOR_COMMISSION,
      }));

    return { handoffs };
  }

  const dealMatch = /^\/api\/admin\/leads\/([^/]+)\/deal$/.exec(route);
  if (dealMatch && method === 'PATCH') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    const leadId = decodeURIComponent(dealMatch[1]);
    const dealValue = Math.max(0, Math.round(Number(body?.deal_value || 0)));
    const leadRef = doc(db, 'leads', leadId);
    const snap = await getDoc(leadRef);
    if (!snap.exists()) throw new ApiError('Lead not found.', 404);
    const existing = snap.data() as WorkspaceLead;

    const patch: Partial<WorkspaceLead> = {
      deal_value: dealValue,
      updated_at: new Date().toISOString(),
      ...(body?.status ? { status: body.status } : {}),
    };
    await updateDoc(leadRef, patch);
    const updated = { ...existing, ...patch };

    return {
      lead: updated,
      commission_eligible: updated.deal_value >= MIN_DEAL_VALUE_FOR_COMMISSION,
      commission_floor_note:
        updated.deal_value < MIN_DEAL_VALUE_FOR_COMMISSION
          ? `Below Rs. ${MIN_DEAL_VALUE_FOR_COMMISSION} minimum floor — commission rate stays 0%.`
          : `20% commission active (up to ₹${Math.round(updated.deal_value * COMMISSION_RATE)} on full realization).`,
    };
  }

  const milestoneMatch = /^\/api\/admin\/leads\/([^/]+)\/milestones$/.exec(route);
  if (milestoneMatch && method === 'POST') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    const leadId = decodeURIComponent(milestoneMatch[1]);
    const stage = body?.stage as PaymentMilestone['stage'];
    const amountCleared = Math.round(Number(body?.amount_cleared || 0));
    const utrRef = String(body?.utr_ref || '').trim();
    const payoutStatus = (body?.payout_status || 'UNPAID') as 'UNPAID' | 'PAID';

    if (!['KICKOFF_50', 'DELIVERY_50', 'FULL_100', 'REFUND_CLAWBACK'].includes(stage)) {
      throw new ApiError('Invalid payment milestone stage.', 400);
    }
    if (amountCleared <= 0) throw new ApiError('Amount cleared must be positive.', 400);
    if (utrRef.length < 2) throw new ApiError('UTR / Bank reference required.', 400);

    const leadRef = doc(db, 'leads', leadId);
    const leadSnap = await getDoc(leadRef);
    if (!leadSnap.exists()) throw new ApiError('Lead not found.', 404);
    const lead = leadSnap.data() as WorkspaceLead;
    if (!lead.assigned_to) {
      throw new ApiError('Cannot record milestone on unassigned pool lead.', 400);
    }

    const calc = calculateMilestoneCommission({
      dealValue: lead.deal_value || 0,
      stage,
      amountCleared,
    });

    const msId = generateId('ms');
    const nowIso = new Date().toISOString();
    const milestone: PaymentMilestone = {
      id: msId,
      lead_id: lead.id,
      caller_id: lead.assigned_to,
      stage,
      amount_cleared: calc.amount_cleared,
      commission_rate: calc.commission_rate,
      commission_amount: calc.commission_amount,
      utr_ref: utrRef,
      cleared_at: nowIso,
      payout_status: payoutStatus,
      payout_statement_id: null,
    };

    const existingMsSnap = await getDocs(
      query(collection(db, 'payment_milestones'), where('lead_id', '==', lead.id))
    );
    const allMilestones = [...existingMsSnap.docs.map((d) => d.data() as PaymentMilestone), milestone];
    const totalCollected = allMilestones.reduce((s, m) => s + m.amount_cleared, 0);
    const allPaid = allMilestones.every((m) => m.payout_status === 'PAID');
    const anyPaid = allMilestones.some((m) => m.payout_status === 'PAID');
    const leadPayoutStatus = allPaid ? 'PAID' : anyPaid ? 'PARTIAL_PAID' : 'UNPAID';

    const batch = writeBatch(db);
    batch.set(doc(db, 'payment_milestones', msId), { ...milestone, created_at: nowIso });
    batch.update(leadRef, {
      collected_amount: Math.max(0, totalCollected),
      status: stage !== 'REFUND_CLAWBACK' ? 'CLOSED_WON' : lead.status,
      payout_status: leadPayoutStatus,
      updated_at: nowIso,
    });
    await batch.commit();

    return {
      milestone,
      floor_applied_zero_commission: !calc.eligible,
    };
  }

  const stmtMatch = /^\/api\/admin\/statements\/([^/]+)$/.exec(route);
  if (stmtMatch && method === 'GET') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    const callerId = decodeURIComponent(stmtMatch[1]);
    const monthStr = params.get('month') || todayIst.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthStr)) {
      throw new ApiError('month query parameter must be YYYY-MM.', 400);
    }
    return generateDoc6Statement(callerId, monthStr);
  }

  if (route === '/api/admin/payouts/settle' && method === 'POST') {
    if (user.role !== 'SUPERADMIN') {
      throw new ApiError('Superadmin role required.', 403, 'FORBIDDEN');
    }
    const callerId = String(body?.caller_id || '');
    const milestoneIds: string[] = Array.isArray(body?.milestone_ids) ? body.milestone_ids : [];
    if (!callerId || milestoneIds.length === 0) {
      throw new ApiError('caller_id and at least one milestone ID are required.', 400);
    }

    const statementId = `STMT-${todayIst.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();
    const snaps = await Promise.all(
      milestoneIds.map((id) => getDoc(doc(db, 'payment_milestones', id)))
    );

    const eligibleDocs = snaps.filter((s) => {
      if (!s.exists()) return false;
      const d = s.data() as PaymentMilestone;
      return d.caller_id === callerId && d.payout_status === 'UNPAID';
    });

    const totalCommissionSettled = eligibleDocs.reduce(
      (sum, s) => sum + ((s.data() as PaymentMilestone).commission_amount || 0),
      0
    );

    const batch = writeBatch(db);
    for (const s of eligibleDocs) {
      batch.update(s.ref, {
        payout_status: 'PAID',
        payout_statement_id: statementId,
      });
    }

    // Persist permanent Doc 6 settlement record in payout_statements collection
    const monthStr = todayIst.slice(0, 7);
    const snapshot = await generateDoc6Statement(callerId, monthStr).catch(() => null);
    batch.set(doc(db, 'payout_statements', statementId), {
      id: statementId,
      caller_id: callerId,
      month: monthStr,
      settled_by: user.id,
      settled_at: nowIso,
      milestone_ids: eligibleDocs.map((d) => d.id),
      total_commission_settled: totalCommissionSettled,
      statement_snapshot: snapshot,
    });

    await batch.commit();

    return {
      payout_statement_id: statementId,
      settled_count: eligibleDocs.length,
    };
  }

  if (route === '/api/admin/audit/spot-check' && method === 'GET') {
    const yesterdayIst = getYesterdayIstDateString();
    const { startMs: yStartMs, endMs: yEndMs } = getIstDayBounds(yesterdayIst);

    const [usersSnap, leadsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), where('role', '==', 'CALLER'))),
      getDocs(collection(db, 'leads')),
    ]);

    const callers = usersSnap.docs
      .map((d) => d.data() as InternalUserRecord)
      .filter((u) => u.is_active);
    const allLeads = leadsSnap.docs.map((d) => d.data() as WorkspaceLead);

    const samples = callers.map((caller) => {
      const candidates = allLeads.filter((l) => {
        const updMs = toMs(l.updated_at);
        return (
          l.assigned_to === caller.id &&
          (l.status === 'NOT_INTERESTED' || l.status === 'NO_ANSWER') &&
          updMs >= yStartMs &&
          updMs <= yEndMs
        );
      });
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      return {
        caller: { id: caller.id, name: caller.name, mobile_number: caller.mobile_number },
        audit_date_ist: yesterdayIst,
        total_eligible_yesterday: candidates.length,
        spot_check_leads: shuffled.slice(0, 2).map((l) => formatAdminLead(l, user.role)),
      };
    });

    return { audit_date_ist: yesterdayIst, samples };
  }

  if (route === '/api/admin/audit/logs' && method === 'GET') {
    const [logsSnap, usersSnap, leadsSnap] = await Promise.all([
      getDocs(collection(db, 'activity_logs')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'leads')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [u.id, { id: u.id, name: u.name, mobile_number: u.mobile_number, role: u.role }];
      })
    );
    const leadMap = new Map(
      leadsSnap.docs.map((d) => {
        const l = d.data() as WorkspaceLead;
        return [
          l.id,
          formatAdminLead(l, user.role),
        ];
      })
    );

    const logs = logsSnap.docs
      .map((d) => d.data() as InternalActivityLog)
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp))
      .slice(0, 100)
      .map((entry) => ({
        ...entry,
        user: userMap.get(entry.user_id) || null,
        lead: entry.lead_id ? leadMap.get(entry.lead_id) || null : null,
      }));

    return { logs };
  }

  throw new ApiError(`Unsupported admin endpoint: ${method} ${route}`, 404);
}

// ============================================================================
// SUPERADMIN OVERRIDE HANDLERS
// ============================================================================
async function handleSuperadmin(method: string, route: string, params: URLSearchParams, body: any) {
  const db = getFirestoreDb();
  const user = await requireAuthUser({ roles: ['SUPERADMIN'] });

  if (route === '/api/superadmin/leads' && method === 'POST') {
    const businessName = String(body?.business_name || '').trim();
    const contactPerson = String(body?.contact_person || 'Owner').trim();
    const cleanPhone = normalizePhone(body?.phone_number);
    const city = String(body?.city || 'Mumbai').trim();
    const category = String(body?.category || 'Local Business').trim();
    if (businessName.length < 2) throw new ApiError('Business name must be at least 2 characters.', 400);
    if (!cleanPhone) throw new ApiError('Enter a valid 10-digit mobile number.', 400);

    const dupSnap = await getDoc(doc(db, 'lead_phone_index', cleanPhone));
    if (dupSnap.exists()) {
      throw new ApiError(
        `Phone +91 ${cleanPhone} is already registered under ${dupSnap.data()?.reference_code || 'another lead'}.`,
        409,
        'DUPLICATE_PHONE'
      );
    }

    let targetAssignee: string | null = null;
    if (body?.assigned_to) {
      const targetSnap = await getDoc(doc(db, 'users', String(body.assigned_to)));
      if (!targetSnap.exists()) throw new ApiError('Target BDE not found.', 404);
      targetAssignee = targetSnap.id;
    }

    const nextNum = await allocateReferenceCodes(1);
    const refCode = `DR-${nextNum}`;
    const leadId = generateId('lead');
    const nowIso = new Date().toISOString();

    const created: WorkspaceLead = {
      id: leadId,
      business_name: businessName,
      contact_person: contactPerson,
      phone_number: cleanPhone,
      city,
      category,
      source: 'DRIP_POOL',
      reference_code: refCode,
      assigned_to: targetAssignee,
      released_date: targetAssignee ? nowIso : null,
      status: 'NEW',
      service_pitched: (body?.service_pitched as ServicePillar) || null,
      service_variant: (body?.service_variant as ServiceVariant) || null,
      mockup_agreed: false,
      whatsapp_consent: false,
      is_verified_handoff: true,
      mockup_direction: null,
      review_window: null,
      estimated_budget: body?.estimated_budget ? String(body.estimated_budget).trim() : null,
      notes: body?.notes ? String(body.notes).trim() : null,
      is_canary: Boolean(body?.is_canary),
      deal_value: 0,
      collected_amount: 0,
      payout_status: 'UNPAID',
      updated_at: nowIso,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'leads', leadId), { ...created, created_at: nowIso });
    batch.set(doc(db, 'lead_phone_index', cleanPhone), {
      phone_number: cleanPhone,
      lead_id: leadId,
      reference_code: refCode,
      created_at: nowIso,
    });
    await batch.commit();

    await writeActivityLog({
      user_id: user.id,
      lead_id: leadId,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=lead_create;ref=${refCode};pool=${!targetAssignee}`,
    });

    return { lead: created };
  }

  if (route === '/api/superadmin/leads/bulk-delete' && method === 'POST') {
    const leadIds: string[] = Array.isArray(body?.lead_ids) ? body.lead_ids : [];
    if (leadIds.length === 0) throw new ApiError('Select at least one lead to delete.', 400);

    const snaps = await Promise.all(leadIds.map((id) => getDoc(doc(db, 'leads', id))));
    const valid = snaps.filter((s) => s.exists()).map((s) => s.data() as WorkspaceLead);

    for (let i = 0; i < valid.length; i += 200) {
      const chunk = valid.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const l of chunk) {
        batch.delete(doc(db, 'leads', l.id));
        if (l.phone_number) batch.delete(doc(db, 'lead_phone_index', l.phone_number));
      }
      await batch.commit();
    }

    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=lead_bulk_delete;count=${valid.length}`,
    });

    return { deleted_count: valid.length };
  }

  if (route === '/api/superadmin/leads' && method === 'GET') {
    const search = (params.get('search') || '').trim().toLowerCase();
    const status = params.get('status');
    const callerId = params.get('caller_id');
    const source = params.get('source');
    const poolOnly = params.get('pool_only') === 'true';
    const from = params.get('from');
    const to = params.get('to');

    const [leadsSnap, usersSnap, msSnap] = await Promise.all([
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'payment_milestones')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [u.id, { id: u.id, name: u.name, mobile_number: u.mobile_number }];
      })
    );
    const msByLead = new Map<string, PaymentMilestone[]>();
    for (const d of msSnap.docs) {
      const m = d.data() as PaymentMilestone;
      const list = msByLead.get(m.lead_id) || [];
      list.push(m);
      msByLead.set(m.lead_id, list);
    }

    const fromMs = from ? getIstDayBounds(from).startMs : null;
    const toMsBound = to ? getIstDayBounds(to).endMs : null;

    const filtered = leadsSnap.docs
      .map((d) => d.data() as WorkspaceLead)
      .filter((l) => {
        if (status && l.status !== status) return false;
        if (poolOnly) {
          if (l.assigned_to !== null) return false;
        } else if (callerId && l.assigned_to !== callerId) {
          return false;
        }
        if (source && l.source !== source) return false;
        const updMs = toMs(l.updated_at);
        if (fromMs !== null && updMs < fromMs) return false;
        if (toMsBound !== null && updMs > toMsBound) return false;
        if (search) {
          const hit =
            (l.business_name || '').toLowerCase().includes(search) ||
            (l.contact_person || '').toLowerCase().includes(search) ||
            (l.phone_number || '').includes(search) ||
            (l.reference_code || '').toLowerCase().includes(search) ||
            (l.city || '').toLowerCase().includes(search) ||
            (l.category || '').toLowerCase().includes(search);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => toMs(b.updated_at) - toMs(a.updated_at))
      .map((l) => ({
        ...l,
        assignee: l.assigned_to ? userMap.get(l.assigned_to) || null : null,
        milestones: (msByLead.get(l.id) || []).sort((a, b) => toMs(b.cleared_at) - toMs(a.cleared_at)),
      }));

    return {
      leads: filtered.slice(0, 500),
      total_matched: filtered.length,
    };
  }

  if (route === '/api/superadmin/leads/bulk-reassign' && method === 'POST') {
    const leadIds: string[] = Array.isArray(body?.lead_ids) ? body.lead_ids : [];
    if (leadIds.length === 0) throw new ApiError('Select at least one lead.', 400);

    const returnToPool = Boolean(body?.return_to_pool) || !body?.assigned_to;
    let targetCaller: { id: string; name: string } | null = null;
    if (!returnToPool) {
      const targetSnap = await getDoc(doc(db, 'users', String(body.assigned_to)));
      if (!targetSnap.exists()) throw new ApiError('Target caller not found.', 404);
      const u = targetSnap.data() as InternalUserRecord;
      targetCaller = { id: u.id, name: u.name };
    }

    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (let i = 0; i < leadIds.length; i += 400) {
      const chunk = leadIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'leads', id), {
          assigned_to: returnToPool ? null : targetCaller!.id,
          released_date: returnToPool ? null : nowIso,
          updated_at: nowIso,
        });
        updatedCount++;
      }
      await batch.commit();
    }

    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: returnToPool
        ? `type=bulk_return_to_pool;count=${updatedCount}`
        : `type=bulk_reassign;target=${targetCaller!.id};count=${updatedCount}`,
    });

    return {
      updated_count: updatedCount,
      returned_to_pool: returnToPool,
      target_caller: targetCaller,
    };
  }

  const leadIdMatch = /^\/api\/superadmin\/leads\/([^/]+)$/.exec(route);
  if (leadIdMatch && method === 'PATCH') {
    const leadId = decodeURIComponent(leadIdMatch[1]);
    const leadRef = doc(db, 'leads', leadId);
    const existingSnap = await getDoc(leadRef);
    if (!existingSnap.exists()) throw new ApiError('Lead not found.', 404);
    const existing = existingSnap.data() as WorkspaceLead;

    const nowIso = new Date().toISOString();
    const patch: Partial<WorkspaceLead> = { updated_at: nowIso };
    const allowedFields = [
      'business_name',
      'contact_person',
      'city',
      'category',
      'status',
      'service_pitched',
      'service_variant',
      'mockup_agreed',
      'is_verified_handoff',
      'mockup_direction',
      'review_window',
      'estimated_budget',
      'notes',
      'is_canary',
      'deal_value',
    ] as const;

    for (const key of allowedFields) {
      if (body && body[key] !== undefined) {
        (patch as any)[key] = body[key];
      }
    }

    let oldPhoneToDelete: string | null = null;
    let newPhoneToCreate: string | null = null;

    if (body?.phone_number !== undefined) {
      const clean = normalizePhone(body.phone_number);
      if (!clean) throw new ApiError('Enter a valid 10-digit Indian phone number.', 400);
      if (clean !== existing.phone_number) {
        const dupSnap = await getDoc(doc(db, 'lead_phone_index', clean));
        if (dupSnap.exists() && dupSnap.data()?.lead_id !== existing.id) {
          throw new ApiError(
            `Phone +91 ${clean} already exists under ${dupSnap.data()?.reference_code || 'another lead'}.`,
            409
          );
        }
        oldPhoneToDelete = existing.phone_number;
        newPhoneToCreate = clean;
      }
      patch.phone_number = clean;
    }

    if (body?.assigned_to !== undefined) {
      if (!body.assigned_to) {
        patch.assigned_to = null;
        patch.released_date = null;
      } else {
        const targetSnap = await getDoc(doc(db, 'users', String(body.assigned_to)));
        if (!targetSnap.exists()) throw new ApiError('Target caller not found.', 404);
        patch.assigned_to = targetSnap.id;
        if (!existing.released_date) patch.released_date = nowIso;
      }
    }

    const batch = writeBatch(db);
    batch.update(leadRef, patch);
    if (oldPhoneToDelete && newPhoneToCreate) {
      batch.delete(doc(db, 'lead_phone_index', oldPhoneToDelete));
      batch.set(doc(db, 'lead_phone_index', newPhoneToCreate), {
        phone_number: newPhoneToCreate,
        lead_id: existing.id,
        reference_code: existing.reference_code,
        created_at: nowIso,
      });
    }
    await batch.commit();

    const updated = { ...existing, ...patch };
    await writeActivityLog({
      user_id: user.id,
      lead_id: updated.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=lead_edit;ref=${updated.reference_code};fields=${Object.keys(body || {}).join(',')}`,
    });

    return { lead: updated };
  }

  if (leadIdMatch && method === 'DELETE') {
    const leadId = decodeURIComponent(leadIdMatch[1]);
    const leadRef = doc(db, 'leads', leadId);
    const snap = await getDoc(leadRef);
    if (!snap.exists()) throw new ApiError('Lead not found.', 404);
    const existing = snap.data() as WorkspaceLead;

    await writeActivityLog({
      user_id: user.id,
      lead_id: existing.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=lead_delete;ref=${existing.reference_code};business=${existing.business_name};phone=${existing.phone_number}`,
    });

    const batch = writeBatch(db);
    batch.delete(leadRef);
    if (existing.phone_number) {
      batch.delete(doc(db, 'lead_phone_index', existing.phone_number));
    }
    await batch.commit();

    return {
      deleted: true,
      id: existing.id,
      reference_code: existing.reference_code,
    };
  }

  if (route === '/api/superadmin/attendance' && method === 'GET') {
    const userIdFilter = params.get('user_id');
    const monthFilter = params.get('month');

    const [attSnap, usersSnap] = await Promise.all([
      getDocs(collection(db, 'daily_attendance')),
      getDocs(collection(db, 'users')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [u.id, { id: u.id, name: u.name, mobile_number: u.mobile_number }];
      })
    );

    const attendance = attSnap.docs
      .map((d) => d.data() as InternalAttendanceRecord)
      .filter((a) => {
        if (userIdFilter && a.user_id !== userIdFilter) return false;
        if (monthFilter && !String(a.work_date_ist || '').startsWith(`${monthFilter}-`)) return false;
        return true;
      })
      .sort((a, b) => b.work_date_ist.localeCompare(a.work_date_ist))
      .map((a) => ({
        ...a,
        user: userMap.get(a.user_id) || null,
      }));

    return { attendance };
  }

  if (route === '/api/superadmin/attendance/override' && method === 'POST') {
    const targetUserId = String(body?.user_id || '');
    const workDateIst = String(body?.work_date_ist || '');
    const nextStatus = body?.status as InternalAttendanceRecord['status'];
    const reason = body?.reason ? String(body.reason).trim() : '';

    if (!targetUserId || !/^\d{4}-\d{2}-\d{2}$/.test(workDateIst)) {
      throw new ApiError('user_id and YYYY-MM-DD work_date_ist required.', 400);
    }
    if (!['PRESENT', 'PARTIAL', 'ABSENT', 'HOLIDAY'].includes(nextStatus)) {
      throw new ApiError('Invalid attendance status.', 400);
    }

    const userSnap = await getDoc(doc(db, 'users', targetUserId));
    if (!userSnap.exists()) throw new ApiError('User not found.', 404);

    const docId = `${targetUserId}_${workDateIst}`;
    const attRef = doc(db, 'daily_attendance', docId);
    const existingSnap = await getDoc(attRef);
    const nowIso = new Date().toISOString();

    let saved: InternalAttendanceRecord;
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as InternalAttendanceRecord;
      await updateDoc(attRef, { status: nextStatus, updated_at: nowIso });
      saved = { ...existing, status: nextStatus, updated_at: nowIso };
    } else {
      const dt = new Date(`${workDateIst}T12:00:00.000+05:30`);
      saved = {
        id: docId,
        user_id: targetUserId,
        work_date_ist: workDateIst,
        is_working_day: isWorkingDayIst(dt),
        first_login_at: null,
        status: nextStatus,
        dials_count: 0,
        reveals_count: 0,
        handoffs_count: 0,
        updated_at: nowIso,
      };
      await setDoc(attRef, saved);
    }

    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=attendance_upsert;target_user=${targetUserId};date=${workDateIst};status=${nextStatus}${reason ? `;reason=${reason}` : ''}`,
    });

    return { attendance: saved };
  }

  const attPatchMatch = /^\/api\/superadmin\/attendance\/([^/]+)$/.exec(route);
  if (attPatchMatch && method === 'PATCH') {
    const attId = decodeURIComponent(attPatchMatch[1]);
    const attRef = doc(db, 'daily_attendance', attId);
    const snap = await getDoc(attRef);
    if (!snap.exists()) throw new ApiError('Attendance record not found.', 404);
    const existing = snap.data() as InternalAttendanceRecord;

    const nextStatus = body?.status as InternalAttendanceRecord['status'];
    if (!['PRESENT', 'PARTIAL', 'ABSENT', 'HOLIDAY'].includes(nextStatus)) {
      throw new ApiError('Invalid attendance status.', 400);
    }

    const patch: Partial<InternalAttendanceRecord> = {
      status: nextStatus,
      updated_at: new Date().toISOString(),
      ...(body?.dials_count !== undefined ? { dials_count: Number(body.dials_count) } : {}),
      ...(body?.handoffs_count !== undefined ? { handoffs_count: Number(body.handoffs_count) } : {}),
    };
    await updateDoc(attRef, patch);
    const updated = { ...existing, ...patch };

    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=attendance_override;target_user=${existing.user_id};date=${existing.work_date_ist};from=${existing.status};to=${updated.status}${body?.reason ? `;reason=${body.reason}` : ''}`,
    });

    return { attendance: updated };
  }

  if (route === '/api/superadmin/audit-logs' && method === 'GET') {
    const userIdFilter = params.get('user_id');
    const actionFilter = params.get('action');
    const from = params.get('from');
    const to = params.get('to');
    const validActions = new Set<string>(AUDIT_ACTIONS);

    const [logsSnap, usersSnap, leadsSnap] = await Promise.all([
      getDocs(collection(db, 'activity_logs')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'leads')),
    ]);

    const userMap = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as InternalUserRecord;
        return [u.id, { id: u.id, name: u.name, mobile_number: u.mobile_number, role: u.role }];
      })
    );
    const leadMap = new Map(
      leadsSnap.docs.map((d) => {
        const l = d.data() as WorkspaceLead;
        return [
          l.id,
          { id: l.id, reference_code: l.reference_code, business_name: l.business_name, is_canary: l.is_canary },
        ];
      })
    );

    const fromMs = from ? getIstDayBounds(from).startMs : null;
    const toMsBound = to ? getIstDayBounds(to).endMs : null;

    const logs = logsSnap.docs
      .map((d) => d.data() as InternalActivityLog)
      .filter((entry) => {
        if (userIdFilter && entry.user_id !== userIdFilter) return false;
        if (actionFilter && validActions.has(actionFilter) && entry.action !== actionFilter) return false;
        const tsMs = toMs(entry.timestamp);
        if (fromMs !== null && tsMs < fromMs) return false;
        if (toMsBound !== null && tsMs > toMsBound) return false;
        return true;
      })
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp))
      .slice(0, 500)
      .map((entry) => ({
        ...entry,
        user: userMap.get(entry.user_id) || null,
        lead: entry.lead_id ? leadMap.get(entry.lead_id) || null : null,
      }));

    return { logs };
  }

  const userPatchMatch = /^\/api\/superadmin\/users\/([^/]+)$/.exec(route);
  if (userPatchMatch && method === 'PATCH') {
    const targetId = decodeURIComponent(userPatchMatch[1]);
    const targetRef = doc(db, 'users', targetId);
    const snap = await getDoc(targetRef);
    if (!snap.exists()) throw new ApiError('User not found.', 404);
    const target = snap.data() as InternalUserRecord;

    if (target.id === user.id && body?.is_active === false) {
      throw new ApiError('Cannot deactivate your own Superadmin session.', 400);
    }
    if (target.role === 'SUPERADMIN' && target.id !== user.id) {
      throw new ApiError('Cannot alter another Superadmin account.', 403);
    }
    if (target.role === 'SUPERADMIN' && body?.role) {
      throw new ApiError('Cannot change Superadmin role.', 403);
    }

    const nowIso = new Date().toISOString();
    const patch: Partial<InternalUserRecord> = { updated_at: nowIso };
    if (body?.name !== undefined) patch.name = String(body.name).trim();
    if (body?.daily_quota !== undefined) {
      patch.daily_quota = Math.max(1, Math.min(250, Math.round(Number(body.daily_quota))));
    }
    if (body?.payout_cycle !== undefined) patch.payout_cycle = body.payout_cycle;
    if (body?.payout_destination_masked !== undefined) {
      patch.payout_destination_masked = body.payout_destination_masked || null;
    }
    if (body?.is_active !== undefined) patch.is_active = Boolean(body.is_active);
    if (body?.role !== undefined && target.role !== 'SUPERADMIN') patch.role = body.role;
    if (body?.base_salary_override !== undefined) {
      patch.base_salary_override =
        body.base_salary_override === null || body.base_salary_override === ''
          ? null
          : Math.max(0, Math.min(1000000, Math.round(Number(body.base_salary_override))));
    }

    let oldMobileToDelete: string | null = null;
    let newMobileToCreate: string | null = null;
    if (body?.mobile_number !== undefined) {
      const cleanMobile = normalizePhone(body.mobile_number);
      if (!cleanMobile) throw new ApiError('Enter a valid 10-digit Indian mobile number.', 400);
      if (cleanMobile !== target.mobile_number) {
        const dup = await getDoc(doc(db, 'mobile_to_uid', cleanMobile));
        if (dup.exists() && dup.data()?.user_id !== target.id) {
          throw new ApiError(`Mobile +91 ${cleanMobile} already belongs to another account.`, 409);
        }
        oldMobileToDelete = target.mobile_number;
        newMobileToCreate = cleanMobile;
      }
      patch.mobile_number = cleanMobile;
    }

    if (body?.unlock) {
      patch.is_locked = false;
      patch.failed_pin_attempts = 0;
    }

    let newPinHash: string | null = null;
    let newCredHash: string | null = null;
    if (body?.reset_pin) {
      const resetPin = String(body.reset_pin).trim();
      if (!/^\d{6}$/.test(resetPin)) throw new ApiError('Reset PIN must be 6 digits.', 400);
      [newPinHash, newCredHash] = await Promise.all([
        sha256Hex(resetPin),
        sha256Hex(`${target.id}:${resetPin}`),
      ]);
      patch.pin_hash = newPinHash;
      patch.must_change_pin = true;
      patch.failed_pin_attempts = 0;
      patch.is_locked = false;
    }

    const batch = writeBatch(db);
    batch.update(targetRef, patch);
    batch.set(
      doc(db, 'login_guards', target.id),
      {
        user_id: target.id,
        failed_attempts: patch.failed_pin_attempts ?? target.failed_pin_attempts,
        is_locked: patch.is_locked ?? target.is_locked,
        is_active: patch.is_active ?? target.is_active,
        updated_at: nowIso,
      },
      { merge: true }
    );
    if (oldMobileToDelete && newMobileToCreate) {
      batch.delete(doc(db, 'mobile_to_uid', oldMobileToDelete));
      batch.set(doc(db, 'mobile_to_uid', newMobileToCreate), {
        user_id: target.id,
        updated_at: nowIso,
      });
    }
    if (newPinHash && newCredHash) {
      batch.set(doc(db, 'auth_lookup', newCredHash), {
        user_id: target.id,
        pin_hash: newPinHash,
        role: patch.role || target.role,
        created_at: nowIso,
      });
    }
    await batch.commit();

    await writeActivityLog({
      user_id: target.id,
      action: body?.reset_pin ? 'PIN_RESET' : 'ADMIN_OVERRIDE',
      metadata: `by_superadmin=${user.id};fields=${Object.keys(body || {}).join(',')}`,
    });

    return { user: sanitizeUser({ ...target, ...patch }) };
  }

  if (userPatchMatch && method === 'DELETE') {
    const targetId = decodeURIComponent(userPatchMatch[1]);
    const targetRef = doc(db, 'users', targetId);
    const snap = await getDoc(targetRef);
    if (!snap.exists()) throw new ApiError('Employee account not found.', 404);
    const target = snap.data() as InternalUserRecord;

    if (target.id === user.id || target.role === 'SUPERADMIN') {
      throw new ApiError('Cannot delete a Superadmin account.', 403);
    }

    // Return any untouched NEW leads assigned to this employee cleanly back to the master pool
    const assignedSnap = await getDocs(query(collection(db, 'leads'), where('assigned_to', '==', target.id)));
    const untouchedLeads = assignedSnap.docs
      .map((d) => d.data() as WorkspaceLead)
      .filter((l) => l.status === 'NEW');

    const nowIso = new Date().toISOString();
    for (let i = 0; i < untouchedLeads.length; i += 400) {
      const chunk = untouchedLeads.slice(i, i + 400);
      const releaseBatch = writeBatch(db);
      for (const l of chunk) {
        releaseBatch.update(doc(db, 'leads', l.id), {
          assigned_to: null,
          released_date: null,
          updated_at: nowIso,
        });
      }
      await releaseBatch.commit();
    }

    const delBatch = writeBatch(db);
    delBatch.delete(targetRef);
    delBatch.delete(doc(db, 'mobile_to_uid', target.mobile_number));
    delBatch.delete(doc(db, 'login_guards', target.id));
    await delBatch.commit();

    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=user_delete;target_id=${target.id};name=${target.name};returned_new_leads=${untouchedLeads.length}`,
    });

    return {
      deleted: true,
      id: target.id,
      returned_to_pool_count: untouchedLeads.length,
    };
  }

  if (route === '/api/superadmin/factory-reset' && method === 'POST') {
    const confirmPhrase = String(body.confirm_phrase || '').trim();
    const pin = String(body.pin || '').trim();

    if (confirmPhrase !== 'I confirm the reset') {
      throw new ApiError('Please type "I confirm the reset" exactly to proceed.', 400);
    }
    if (!/^\d{6}$/.test(pin)) {
      throw new ApiError('Enter your 6-digit Superadmin PIN.', 400);
    }

    const enteredPinHash = await sha256Hex(pin);
    if (enteredPinHash !== user.pin_hash) {
      throw new ApiError('Incorrect Superadmin PIN. Factory reset aborted.', 403);
    }

    const deleteRefsInChunks = async (refs: ReturnType<typeof doc>[]) => {
      for (let i = 0; i < refs.length; i += 400) {
        const chunk = refs.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const r of chunk) batch.delete(r);
        await batch.commit();
      }
    };

    // 1. Delete non-superadmin users & their auth/index docs (preserve ALL SUPERADMIN credentials)
    const allUsersSnap = await getDocs(collection(db, 'users'));
    const nonSuperUsers = allUsersSnap.docs
      .map((d) => d.data() as WorkspaceUser)
      .filter((u) => u.role !== 'SUPERADMIN');
    const nonSuperIds = new Set(nonSuperUsers.map((u) => u.id));

    const userRefsToDelete: ReturnType<typeof doc>[] = [];
    for (const u of nonSuperUsers) {
      userRefsToDelete.push(doc(db, 'users', u.id));
      if (u.mobile_number) userRefsToDelete.push(doc(db, 'mobile_to_uid', u.mobile_number));
      userRefsToDelete.push(doc(db, 'login_guards', u.id));
    }

    const authLookupSnap = await getDocs(collection(db, 'auth_lookup'));
    for (const d of authLookupSnap.docs) {
      const data = d.data() as { user_id?: string; role?: string };
      if ((data.user_id && nonSuperIds.has(data.user_id)) || (data.role && data.role !== 'SUPERADMIN')) {
        userRefsToDelete.push(d.ref);
      }
    }
    await deleteRefsInChunks(userRefsToDelete);

    // 2. Delete all operational collections
    const collectionsToWipe = [
      'leads',
      'lead_phone_index',
      'payment_milestones',
      'daily_attendance',
      'drip_run_logs',
      'payout_statements',
      'activity_logs',
    ];
    let wipedRecords = 0;
    for (const colName of collectionsToWipe) {
      const snap = await getDocs(collection(db, colName));
      wipedRecords += snap.size;
      await deleteRefsInChunks(snap.docs.map((d) => d.ref));
    }

    // 3. Delete pool calendar metadata & reset ref counter to DR-1001
    await deleteDoc(doc(db, 'system_meta', 'pool_calendar')).catch(() => {});
    const nowIso = new Date().toISOString();
    await setDoc(
      doc(db, 'system_meta', 'counters'),
      { next_ref_number: 1001, updated_at: nowIso },
      { merge: true }
    );

    // 4. Record clean reset audit entry
    await writeActivityLog({
      user_id: user.id,
      action: 'ADMIN_OVERRIDE',
      metadata: `type=factory_reset;removed_staff=${nonSuperUsers.length};wiped_records=${wipedRecords}`,
    });

    return {
      reset: true,
      removed_staff: nonSuperUsers.length,
      wiped_records: wipedRecords,
    };
  }

  throw new ApiError(`Unsupported superadmin endpoint: ${method} ${route}`, 404);
}

// ============================================================================
// PUBLIC API EXPORTS
// ============================================================================
export { isWorkspaceSeeded, seedStarterWorkspaceData };

export async function workspaceFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    const method = (init.method || 'GET').toUpperCase();
    const [route, queryStr = ''] = path.split('?');
    const params = new URLSearchParams(queryStr);
    const body =
      typeof init.body === 'string' && init.body.trim().length > 0 ? JSON.parse(init.body) : {};

    if (route.startsWith('/api/auth/')) {
      return (await handleAuth(method, route, body)) as T;
    }
    if (route.startsWith('/api/caller/')) {
      return (await handleCaller(method, route, params, body)) as T;
    }
    if (route.startsWith('/api/admin/')) {
      return (await handleAdmin(method, route, params, body)) as T;
    }
    if (route.startsWith('/api/superadmin/')) {
      return (await handleSuperadmin(method, route, params, body)) as T;
    }

    throw new ApiError(`Unknown workspace endpoint: ${route}`, 404);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const message = err instanceof Error ? err.message : 'Workspace request failed.';
    throw new ApiError(message, 500);
  }
}

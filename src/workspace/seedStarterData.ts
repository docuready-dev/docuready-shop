import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { ensureFirebaseAuth, getFirestoreDb } from './firebase';
import { sha256Hex } from './utils';

export async function isWorkspaceSeeded(): Promise<boolean> {
  await ensureFirebaseAuth();
  const db = getFirestoreDb();
  const snap = await getDoc(doc(db, 'system_meta', 'bootstrap'));
  return snap.exists();
}

/**
 * Clean workspace baseline:
 *  - Founder SUPERADMIN: Ashley Ghose (9004804043 / PIN 103124)
 *  - One Test BDE: BDE1 (1234567890 / PIN 000000 / WEEKLY payout)
 *  - Zero dummy leads, zero dummy milestones, zero dummy attendance
 */
export async function seedStarterWorkspaceData(): Promise<{
  alreadySeeded: boolean;
  superadminMobile: string;
  callerMobile: string;
  leadsSeeded: number;
}> {
  await ensureFirebaseAuth();
  const db = getFirestoreDb();

  const bootstrapRef = doc(db, 'system_meta', 'bootstrap');
  const existing = await getDoc(bootstrapRef);
  if (existing.exists()) {
    return {
      alreadySeeded: true,
      superadminMobile: '9004804043',
      callerMobile: '1234567890',
      leadsSeeded: 0,
    };
  }

  const nowIso = new Date().toISOString();

  const superId = 'user_super_1';
  const superMobile = '9004804043';
  const superPin = '103124';

  const bdeId = 'user_bde_1';
  const bdeMobile = '1234567890';
  const bdePin = '000000';

  const [superPinHash, bdePinHash, superCredHash, bdeCredHash] = await Promise.all([
    sha256Hex(superPin),
    sha256Hex(bdePin),
    sha256Hex(`${superId}:${superPin}`),
    sha256Hex(`${bdeId}:${bdePin}`),
  ]);

  const batch = writeBatch(db);

  // 1. Bootstrap & Lead Counter (starts at 1000 so first Superadmin-added lead is DR-1001)
  batch.set(bootstrapRef, {
    initialized: true,
    seeded_at: nowIso,
  });
  batch.set(doc(db, 'system_meta', 'counters'), {
    next_ref_number: 1000,
    updated_at: nowIso,
  });

  // 2. Superadmin account
  batch.set(doc(db, 'users', superId), {
    id: superId,
    name: 'Ashley Ghose (Founder)',
    mobile_number: superMobile,
    pin_hash: superPinHash,
    role: 'SUPERADMIN',
    payout_cycle: 'MONTHLY',
    payout_destination_masked: 'HDFC ••••9001',
    daily_quota: 0,
    is_active: true,
    must_change_pin: false,
    failed_pin_attempts: 0,
    is_locked: false,
    created_at: nowIso,
    updated_at: nowIso,
  });
  batch.set(doc(db, 'mobile_to_uid', superMobile), {
    user_id: superId,
    updated_at: nowIso,
  });
  batch.set(doc(db, 'auth_lookup', superCredHash), {
    user_id: superId,
    role: 'SUPERADMIN',
    pin_hash: superPinHash,
    created_at: nowIso,
  });
  batch.set(doc(db, 'login_guards', superId), {
    user_id: superId,
    failed_attempts: 0,
    is_locked: false,
    is_active: true,
    updated_at: nowIso,
  });

  // 3. Single Clean Test Caller: BDE1 / 1234567890 / PIN 000000 / WEEKLY payout
  batch.set(doc(db, 'users', bdeId), {
    id: bdeId,
    name: 'BDE1',
    mobile_number: bdeMobile,
    pin_hash: bdePinHash,
    role: 'CALLER',
    payout_cycle: 'WEEKLY',
    payout_destination_masked: null,
    daily_quota: 40,
    is_active: true,
    must_change_pin: false,
    failed_pin_attempts: 0,
    is_locked: false,
    created_at: nowIso,
    updated_at: nowIso,
  });
  batch.set(doc(db, 'mobile_to_uid', bdeMobile), {
    user_id: bdeId,
    updated_at: nowIso,
  });
  batch.set(doc(db, 'auth_lookup', bdeCredHash), {
    user_id: bdeId,
    role: 'CALLER',
    pin_hash: bdePinHash,
    created_at: nowIso,
  });
  batch.set(doc(db, 'login_guards', bdeId), {
    user_id: bdeId,
    failed_attempts: 0,
    is_locked: false,
    is_active: true,
    updated_at: nowIso,
  });

  await batch.commit();

  return {
    alreadySeeded: false,
    superadminMobile: superMobile,
    callerMobile: bdeMobile,
    leadsSeeded: 0,
  };
}

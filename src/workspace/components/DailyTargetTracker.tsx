import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellOff, RotateCcw, Trash2 } from 'lucide-react';
import { VARIANT_OPTIONS } from '../types';

interface FloorDealEntry {
  id: string;
  refCode: string;
  clientName: string;
  variant: string;
  dealValue: number;
  todayRevenue: number;
  commission: number;
  eligible: boolean;
  time: string;
}

interface DailyTargetTrackerProps {
  userId: string;
  userName: string;
  dateIst: string;
  defaultTarget?: number;
  firestoreRevenueToday?: number;
  firestoreCommissionToday?: number;
  firestoreDealsToday?: number;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 72; // 452.39

export default function DailyTargetTracker({
  userId,
  userName,
  dateIst,
  defaultTarget = 10000,
  firestoreRevenueToday = 0,
  firestoreCommissionToday = 0,
  firestoreDealsToday = 0,
}: DailyTargetTrackerProps) {
  const storageKey = `ws_daily_target_${userId}_${dateIst}`;
  const targetPrefKey = `ws_daily_target_goal_${userId}`;

  const [dailyTarget, setDailyTarget] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(targetPrefKey);
      return saved ? Math.max(1000, Number(saved)) : defaultTarget;
    } catch {
      return defaultTarget;
    }
  });
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(String(dailyTarget));

  const [deals, setDeals] = useState<FloorDealEntry[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as FloorDealEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bellRinging, setBellRinging] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Deal form state
  const [clientName, setClientName] = useState('');
  const [variantLabel, setVariantLabel] = useState('Business Website');
  const [dealValue, setDealValue] = useState(18000);
  const [todayRevenue, setTodayRevenue] = useState(9000);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(deals));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, deals]);

  useEffect(() => {
    try {
      localStorage.setItem(targetPrefKey, String(dailyTarget));
    } catch {
      // Ignore storage errors
    }
  }, [targetPrefKey, dailyTarget]);

  const variantAnchors: Record<string, number> = useMemo(
    () => ({
      'Logo Design': 1999,
      'Complete Brand Kit': 5499,
      'Packaging & Print Branding': 12499,
      'Business Website': 18000,
      'Multi-Page Portal & Store': 45000,
      'Custom Web Application': 85000,
      'Android App (Standard)': 3999,
      'Android App (Pro)': 9999,
      'Web App / PWA (Standard)': 3999,
      'Full-Stack App (Pro)': 9999,
    }),
    []
  );

  const playClosingBell = (isVictory = false) => {
    setBellRinging(true);
    setTimeout(() => setBellRinging(false), 650);
    if (!soundEnabled) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const strikes = isVictory ? [0, 0.16, 0.32] : [0, 0.18];
      strikes.forEach((offset, idx) => {
        const baseFreq = isVictory && idx === 2 ? 1318.5 : 1046.5;
        [1, 2.0, 2.76].forEach((mult, pIdx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = pIdx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(baseFreq * mult, now + offset);
          const peak = (pIdx === 0 ? 0.2 : 0.07) / (pIdx + 1);
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 1.0);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 1.05);
        });
      });
    } catch {
      // Ignore audio blocks
    }
  };

  const localRev = deals.reduce((s, d) => s + d.todayRevenue, 0);
  const localComm = deals.reduce((s, d) => s + d.commission, 0);

  const totalRevToday = firestoreRevenueToday + localRev;
  const totalCommToday = firestoreCommissionToday + localComm;
  const totalDealsCount = firestoreDealsToday + deals.length;
  const avgTicket = totalDealsCount > 0 ? Math.round(totalRevToday / totalDealsCount) : 0;

  const rawPct = dailyTarget > 0 ? (totalRevToday / dailyTarget) * 100 : 0;
  const displayPct = Math.round(rawPct);
  const clampedPct = Math.min(100, Math.max(0, rawPct));
  const ringOffset = RING_CIRCUMFERENCE - (clampedPct / 100) * RING_CIRCUMFERENCE;
  const remaining = Math.max(0, dailyTarget - totalRevToday);
  const overdrive = Math.max(0, totalRevToday - dailyTarget);
  const isQuotaHit = totalRevToday >= dailyTarget && dailyTarget > 0;
  const floorTickPos = Math.min(95, Math.max(5, (3000 / Math.max(1, dailyTarget)) * 100));

  const handleVariantChange = (nextLabel: string) => {
    setVariantLabel(nextLabel);
    const anchor = variantAnchors[nextLabel] || 10000;
    setDealValue(anchor);
    setTodayRevenue(anchor >= 18000 ? Math.round(anchor * 0.5) : anchor);
  };

  const handleLogDeal = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = clientName.trim();
    if (!cleanName || todayRevenue <= 0) return;

    const eligible = dealValue >= 3000;
    const commission = eligible ? Math.round(todayRevenue * 0.2) : 0;
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const entry: FloorDealEntry = {
      id: `deal_${Date.now()}`,
      refCode: `FL-${String(deals.length + 1).padStart(2, '0')}`,
      clientName: cleanName,
      variant: variantLabel,
      dealValue,
      todayRevenue,
      commission,
      eligible,
      time: timeStr,
    };

    const nextTotal = totalRevToday + todayRevenue;
    setDeals((prev) => [entry, ...prev]);
    setClientName('');
    playClosingBell(nextTotal >= dailyTarget);
  };

  const previewEligible = dealValue >= 3000;
  const previewComm = previewEligible ? Math.round(todayRevenue * 0.2) : 0;

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white border border-[#D8DDE6] rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#181818]">
              {userName} — Today-Only Sales Target
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EEF4FF] text-[#0176D3] border border-[#B0C4DF]">
              {dateIst} IST
            </span>
          </div>
          <p className="text-[11px] text-[#5C6773] mt-0.5">
            Default ₹10,000/day target (exceeding unlocks Overdrive mode). Combines cleared milestones &amp; today's floor tape.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editingTarget ? (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1000}
                step={500}
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="w-24 px-2 py-1 text-xs border border-[#0176D3] rounded tabular-nums"
              />
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(1000, Math.round(Number(targetInput) || 10000));
                  setDailyTarget(val);
                  setEditingTarget(false);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-[#0176D3] text-white rounded"
              >
                Save
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTargetInput(String(dailyTarget));
                setEditingTarget(true);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-[#444444] bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] rounded"
            >
              Target: ₹{dailyTarget.toLocaleString('en-IN')}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playClosingBell(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded ${
              soundEnabled
                ? 'bg-[#EEF4FF] text-[#0176D3] border-[#B0C4DF]'
                : 'bg-white text-[#5C6773] border-[#C9C7C5]'
            }`}
          >
            {soundEnabled ? <Bell className={`w-3.5 h-3.5 ${bellRinging ? 'animate-bounce' : ''}`} /> : <BellOff className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'Bell ON' : 'Muted'}</span>
          </button>

          {deals.length > 0 && (
            <button
              type="button"
              onClick={() => setDeals([])}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Tape</span>
            </button>
          )}
        </div>
      </div>

      {/* Overdrive / Quota Smashed Banner */}
      {isQuotaHit && (
        <div className="bg-emerald-50 border border-emerald-300 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              DAILY QUOTA SMASHED • {displayPct}%
            </span>
            <p className="text-xs font-medium text-emerald-950 mt-0.5">
              {overdrive > 0
                ? `${userName} exceeded today's ₹${dailyTarget.toLocaleString('en-IN')} target by +₹${overdrive.toLocaleString('en-IN')} (Overdrive active)!`
                : `${userName} hit today's ₹${dailyTarget.toLocaleString('en-IN')} target!`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => playClosingBell(true)}
            className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium"
          >
            Ring Floor Bell
          </button>
        </div>
      )}

      {/* Hero Progress Ring + Power Meter */}
      <div className="bg-white border border-[#D8DDE6] rounded p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-4 flex flex-col items-center justify-center">
          <div className="relative h-44 w-44 flex items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
              <circle cx="90" cy="90" r="72" stroke="#E5E7EB" strokeWidth="12" fill="transparent" />
              <circle
                cx="90"
                cy="90"
                r="72"
                stroke={isQuotaHit ? '#10B981' : '#0176D3'}
                strokeWidth="12"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
                strokeDashoffset={ringOffset.toFixed(2)}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6773]">TODAY</span>
              <span className="text-3xl font-bold text-[#181818] tabular-nums">{displayPct}%</span>
              <span
                className={`mt-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  displayPct >= 120
                    ? 'bg-amber-100 text-amber-800'
                    : isQuotaHit
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#EEF4FF] text-[#0176D3]'
                }`}
              >
                {displayPct >= 120 ? 'OVERDRIVE' : isQuotaHit ? 'QUOTA HIT' : displayPct >= 50 ? 'CLOSING IN' : 'ON THE HUNT'}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E5E7EB] pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6773]">
                Daily Revenue Scoreboard
              </p>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="text-3xl font-bold text-[#181818]">₹{totalRevToday.toLocaleString('en-IN')}</span>
                <span className="text-sm text-[#5C6773]">/ ₹{dailyTarget.toLocaleString('en-IN')}</span>
              </div>
            </div>
            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded px-3.5 py-2 text-right">
              <p className="text-[10px] font-medium uppercase text-[#5C6773]">
                {isQuotaHit ? (overdrive > 0 ? 'Overdrive Surplus' : 'Target Status') : 'Remaining to Quota'}
              </p>
              <p className={`text-lg font-bold tabular-nums ${isQuotaHit ? 'text-emerald-700' : 'text-amber-700'}`}>
                {isQuotaHit ? (overdrive > 0 ? `+₹${overdrive.toLocaleString('en-IN')}` : '100% Locked') : `₹${remaining.toLocaleString('en-IN')}`}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[#5C6773] tabular-nums">
              <span>₹0</span>
              <span className="text-[#0176D3]">₹3K Floor</span>
              <span>50%</span>
              <span className="font-semibold text-[#181818]">100% (₹{dailyTarget.toLocaleString('en-IN')})</span>
            </div>
            <div className="relative h-3.5 w-full rounded-full bg-[#EEF1F6] border border-[#D8DDE6] overflow-hidden">
              <div className="absolute top-0 bottom-0 w-px bg-[#0176D3]/50 z-10" style={{ left: `${floorTickPos}%` }} />
              <div className="absolute top-0 bottom-0 w-px bg-gray-400/50 z-10" style={{ left: '50%' }} />
              <div
                className={`h-full rounded-full transition-all duration-500 ${isQuotaHit ? 'bg-emerald-600' : 'bg-[#0176D3]'}`}
                style={{ width: `${clampedPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-3">
              <p className="text-[11px] text-[#5C6773]">Closed Today</p>
              <p className="mt-1 text-lg font-semibold text-[#181818] tabular-nums">{totalDealsCount}</p>
            </div>
            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-3">
              <p className="text-[11px] text-[#5C6773]">20% Comm. Today</p>
              <p className="mt-1 text-lg font-semibold text-emerald-700 tabular-nums">
                ₹{totalCommToday.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-3">
              <p className="text-[11px] text-[#5C6773]">Avg Deal Ticket</p>
              <p className="mt-1 text-lg font-semibold text-[#0176D3] tabular-nums">
                ₹{avgTicket.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Deal Logger + Today's Closed Tape */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form onSubmit={handleLogDeal} className="lg:col-span-5 bg-white border border-[#D8DDE6] rounded p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h3 className="text-xs font-semibold text-[#181818]">Log Closed Deal / Revenue (Today)</h3>
            <span className="text-[10px] font-semibold text-[#0176D3] bg-[#EEF4FF] px-2 py-0.5 rounded">+20% COMM</span>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Client / Business Name</label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g., Bloom Cafe / Smile Dental Clinic"
              className="w-full px-2.5 py-1.5 border border-[#C9C7C5] rounded text-xs text-[#181818]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Service Variant</label>
            <select
              value={variantLabel}
              onChange={(e) => handleVariantChange(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#C9C7C5] rounded text-xs text-[#181818]"
            >
              {VARIANT_OPTIONS.map((v) => (
                <option key={v.key} value={v.label}>
                  {v.label} ({v.priceRange})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Total Deal Value (₹)</label>
              <input
                type="number"
                min={500}
                value={dealValue}
                onChange={(e) => setDealValue(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 border border-[#C9C7C5] rounded text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Cash / Rev Today (₹)</label>
              <input
                type="number"
                min={500}
                value={todayRevenue}
                onChange={(e) => setTodayRevenue(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 border border-[#C9C7C5] rounded text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setTodayRevenue(Math.round(dealValue * 0.5))}
              className="px-2 py-1 rounded bg-[#F3F6FA] hover:bg-[#E5E7EB] border border-[#D8DDE6] text-[#181818]"
            >
              50% Kickoff
            </button>
            <button
              type="button"
              onClick={() => setTodayRevenue(dealValue)}
              className="px-2 py-1 rounded bg-[#F3F6FA] hover:bg-[#E5E7EB] border border-[#D8DDE6] text-[#181818]"
            >
              100% Full
            </button>
            <button
              type="button"
              onClick={() => {
                const rem = Math.max(1000, dailyTarget - totalRevToday);
                setTodayRevenue(rem);
                if (dealValue < rem) setDealValue(rem);
              }}
              className="ml-auto px-2 py-1 rounded bg-[#EEF4FF] hover:bg-[#D8E6FE] text-[#0176D3] font-medium"
            >
              Fill Remaining
            </button>
          </div>

          <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded p-2.5 flex items-center justify-between text-xs">
            <span className={previewEligible ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {previewEligible ? 'Clears ₹3,000 floor (20%)' : 'Below ₹3,000 floor (0%)'}
            </span>
            <span className="font-bold text-[#181818] tabular-nums">+₹{previewComm.toLocaleString('en-IN')}</span>
          </div>

          <button
            type="submit"
            className="w-full py-2 rounded bg-[#0176D3] hover:bg-[#014486] text-white text-xs font-semibold"
          >
            Ring the Bell • Log Deal
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#D8DDE6] rounded p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h3 className="text-xs font-semibold text-[#181818]">{userName}'s Closed Tape (Today)</h3>
            <span className="text-[11px] text-[#5C6773] tabular-nums">{deals.length} logged on floor</span>
          </div>

          {deals.length === 0 ? (
            <p className="text-xs text-[#5C6773] py-6 text-center">
              No floor deals logged yet today. Log a closed project on the left to move your progress ring toward ₹
              {dailyTarget.toLocaleString('en-IN')}.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {deals.map((d) => (
                <div
                  key={d.id}
                  className="p-2.5 bg-[#F9FAFB] border border-[#E5E7EB] rounded flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#181818]">
                      {d.refCode} • {d.clientName}{' '}
                      <span className="font-normal text-[#5C6773]">• {d.time}</span>
                    </div>
                    <div className="text-[11px] text-[#5C6773]">
                      {d.variant} • Scope ₹{d.dealValue.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="font-semibold text-[#181818]">+₹{d.todayRevenue.toLocaleString('en-IN')}</div>
                      <div className={`text-[11px] ${d.eligible ? 'text-emerald-700' : 'text-[#706E6B]'}`}>
                        {d.eligible ? `Comm +₹${d.commission.toLocaleString('en-IN')}` : 'Below ₹3k'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeals((prev) => prev.filter((item) => item.id !== d.id))}
                      className="text-[#706E6B] hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

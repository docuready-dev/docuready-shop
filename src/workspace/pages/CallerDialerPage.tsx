import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PhoneCall,
  Send,
  Plus,
  AlertTriangle,
  Copy,
  Check,
  Sparkles,
  IndianRupee,
  X,
  Lock,
  ExternalLink,
  Clock,
  StickyNote,
} from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceShell from '../components/WorkspaceShell';
import BdeDashboardWidgets from '../components/BdeDashboardWidgets';
import FloatingStickyNote from '../components/FloatingStickyNote';
import DailyTargetTracker from '../components/DailyTargetTracker';
import BdePlaybookPanel, {
  MOCKUP_DIRECTION_PRESETS,
  NOTES_PRESETS,
  PlaybookLang,
  REVIEW_WINDOW_PRESETS,
} from '../components/BdePlaybookPanel';
import { ApiError, workspaceFetch } from '../api';
import {
  LeadStatus,
  PILLAR_OPTIONS,
  STATUS_OPTIONS,
  ServicePillar,
  ServiceVariant,
  VARIANT_OPTIONS,
  WorkspaceLead,
  WorkspaceUser,
  isHighTicketHint,
} from '../types';
import { getIstParts, isWorkingDayIst } from '../utils';

interface DashboardMetrics {
  date_ist: string;
  quota: number;
  payout_cycle: string;
  called_today: number;
  total_today_assigned: number;
  untouched_new_today: number;
  routed_today: number;
  self_sourced_today: number;
  cleared_commission: number;
  paid_commission?: number;
  unpaid_cleared_commission?: number;
  pending_pipeline_commission: number;
  total_collected?: number;
  today_revenue_cleared?: number;
  today_commission_cleared?: number;
  today_deals_cleared?: number;
  daily_revenue_target?: number;
  monthly_attendance?: {
    month_ist: string;
    present_days: number;
    partial_days: number;
    absent_days: number;
    working_days: number;
    attendance_pct: number;
  };
  salary?: {
    effective_salary: number;
    base_salary_override: number | null;
    is_overridden: boolean;
  };
  total_monthly_earnings?: number;
  recent_leads?: {
    id: string;
    reference_code: string;
    business_name: string;
    status: string;
    deal_value: number;
    collected_amount: number;
    updated_at: string;
  }[];
  milestone_history?: {
    id: string;
    lead_id: string;
    stage: string;
    amount_cleared: number;
    commission_amount: number;
    utr_ref: string;
    cleared_at: string;
    payout_status: 'UNPAID' | 'PAID';
  }[];
  payout_statements?: {
    id: string;
    month: string;
    settled_at: string;
    total_commission_settled: number;
  }[];
}

export default function CallerDialerPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [leads, setLeads] = useState<WorkspaceLead[]>([]);
  const [allAssignedLeads, setAllAssignedLeads] = useState<WorkspaceLead[]>([]);
  const [scope, setScope] = useState<'today' | 'all'>('today');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'dialer' | 'revealed' | 'earnings' | 'docs'>('dashboard');
  const [quickFillLang, setQuickFillLang] = useState<PlaybookLang>('en');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  type RevealedContactEntry = {
    leadId: string;
    phoneNumber: string;
    revealedAt: string;
    lead: WorkspaceLead;
  };
  const [revealedContacts, setRevealedContacts] = useState<RevealedContactEntry[]>([]);

  // Per-lead revealed plain number stored strictly in session memory for dialing
  const [revealedPhones, setRevealedPhones] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, Partial<WorkspaceLead> & { whatsapp_consent?: boolean }>>({});
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  const [showIssueModal, setShowIssueModal] = useState(false);
  const [showStickyNote, setShowStickyNote] = useState(false);
  const [issueCategory, setIssueCategory] = useState('Commission / Payout Query');
  const [issueNote, setIssueNote] = useState('');

  // Interactive Earnings Calculator state
  const [calcDeals, setCalcDeals] = useState(4);
  const [calcAvgDeal, setCalcAvgDeal] = useState(8000);
  const [calcBaseSalary, setCalcBaseSalary] = useState<number | null>(null);

  // Self-source drawer modal
  const [showSelfSource, setShowSelfSource] = useState(false);
  const [ssForm, setSsForm] = useState({
    business_name: '',
    contact_person: '',
    phone_number: '',
    city: '',
    category: '',
    estimated_budget: '',
    notes: '',
  });
  const [ssError, setSsError] = useState<string | null>(null);
  const [ssBusy, setSsBusy] = useState(false);

  // Mockup-first copy template dialog after routing
  const [templateModal, setTemplateModal] = useState<{
    lead: WorkspaceLead;
    highTicketRecommended: boolean;
    dmTemplate: string;
    groupTemplate: string;
    whatsappUrl: string;
    mailtoUrl: string;
    webhookDispatched: boolean;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const me = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/me');
      if (me.must_change_pin || me.user.must_change_pin) {
        navigate('/workspace/login?setup=1', { replace: true });
        return;
      }
      if (me.user.role !== 'CALLER') {
        navigate('/workspace/admin', { replace: true });
        return;
      }
      setUser(me.user);
      try {
        const rawRev = localStorage.getItem(`ws_revealed_${me.user.id}`);
        if (rawRev) {
          const parsed = JSON.parse(rawRev) as RevealedContactEntry[];
          if (Array.isArray(parsed)) {
            setRevealedContacts(parsed);
            setRevealedPhones((prev) => {
              const merged = { ...prev };
              for (const item of parsed) {
                if (item.leadId && item.phoneNumber) merged[item.leadId] = item.phoneNumber;
              }
              return merged;
            });
          }
        }
      } catch {
        // Ignore storage errors
      }

      const [dashData, leadsData, allLeadsData] = await Promise.all([
        workspaceFetch<DashboardMetrics>('/api/caller/dashboard'),
        workspaceFetch<{ leads: WorkspaceLead[] }>(
          `/api/caller/leads?scope=${scope}${statusFilter !== 'ALL' ? `&status=${statusFilter}` : ''}`
        ),
        workspaceFetch<{ leads: WorkspaceLead[] }>('/api/caller/leads?scope=all'),
      ]);

      setMetrics(dashData);
      setLeads(leadsData.leads);
      setAllAssignedLeads(allLeadsData.leads);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const l of leadsData.leads) {
          if (!next[l.id]) {
            next[l.id] = {
              status: l.status,
              service_pitched: l.service_pitched,
              service_variant: l.service_variant,
              mockup_agreed: l.mockup_agreed,
              whatsapp_consent: Boolean(l.whatsapp_consent),
              mockup_direction: l.mockup_direction || '',
              review_window: l.review_window || '',
              estimated_budget: l.estimated_budget || '',
              notes: l.notes || '',
            };
          }
        }
        return next;
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        navigate('/workspace/login', { replace: true });
      } else {
        toast.error('Failed to refresh dialer workspace.');
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, scope, statusFilter]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Schedule automatic 8:30 AM IST queue refresh if tab is opened earlier on a working day
  useEffect(() => {
    const now = new Date();
    if (!isWorkingDayIst(now)) return;
    const { hour, minute, dateStr } = getIstParts(now);
    if (hour > 8 || (hour === 8 && minute >= 30)) return;
    const targetMs = new Date(`${dateStr}T08:30:02.000+05:30`).getTime();
    const delayMs = targetMs - now.getTime();
    if (delayMs <= 0) return;

    const timer = window.setTimeout(() => {
      toast.info('8:30 AM IST Auto-Drip active — refreshing your daily lead queue.');
      loadWorkspace();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [loadWorkspace]);

  const updateDraft = (leadId: string, patch: Record<string, any>) => {
    setDrafts((prev) => ({
      ...prev,
      [leadId]: { ...(prev[leadId] || {}), ...patch },
    }));
  };

  const handleReveal = async (lead: WorkspaceLead) => {
    setBusyLeadId(lead.id);
    try {
      const res = await workspaceFetch<{ id: string; phone_number: string; reveals_used_last_hour: number }>(
        `/api/caller/leads/${lead.id}/reveal`,
        { method: 'POST' }
      );
      setRevealedPhones((prev) => ({ ...prev, [lead.id]: res.phone_number }));
      setRevealedContacts((prev) => {
        const entry: RevealedContactEntry = {
          leadId: lead.id,
          phoneNumber: res.phone_number,
          revealedAt: new Date().toISOString(),
          lead,
        };
        const next = [entry, ...prev.filter((item) => item.leadId !== lead.id)];
        if (user?.id) {
          try {
            localStorage.setItem(`ws_revealed_${user.id}`, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
        }
        return next;
      });
      toast.success(`Number unlocked & added to Revealed Contacts (${res.reveals_used_last_hour}/15 hourly reveals used)`);
      loadWorkspace();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to reveal phone number.');
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleSaveStatus = async (lead: WorkspaceLead) => {
    const d = drafts[lead.id] || {};
    setBusyLeadId(lead.id);
    try {
      await workspaceFetch(`/api/caller/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: d.status || lead.status,
          service_pitched: d.service_pitched || null,
          service_variant: d.service_variant || null,
          mockup_agreed: Boolean(d.mockup_agreed),
          whatsapp_consent: Boolean(d.whatsapp_consent),
          mockup_direction: d.mockup_direction || null,
          review_window: d.review_window || null,
          estimated_budget: d.estimated_budget || null,
          notes: d.notes || null,
        }),
      });
      toast.success(`Updated ${lead.reference_code} (${d.status})`);
      await loadWorkspace();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save lead status.');
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleRouteToFounder = async (lead: WorkspaceLead) => {
    const d = drafts[lead.id] || {};
    const recommendedHigh = isHighTicketHint(
      (d.service_variant as ServiceVariant) || null,
      d.estimated_budget || ''
    );
    const chosenRouteStatus: 'INTERESTED_WA' | 'HIGH_TICKET_GROUP' =
      d.status === 'HIGH_TICKET_GROUP'
        ? 'HIGH_TICKET_GROUP'
        : d.status === 'INTERESTED_WA'
          ? 'INTERESTED_WA'
          : recommendedHigh
            ? 'HIGH_TICKET_GROUP'
            : 'INTERESTED_WA';

    setBusyLeadId(lead.id);
    try {
      const res = await workspaceFetch<{
        lead: WorkspaceLead;
        high_ticket_recommended: boolean;
        templates: { dmTemplate: string; groupTemplate: string };
        whatsapp_url: string;
        mailto_url: string;
        webhook_dispatched: boolean;
      }>(`/api/caller/leads/${lead.id}/route`, {
        method: 'POST',
        body: JSON.stringify({
          route_status: chosenRouteStatus,
          service_pitched: d.service_pitched,
          service_variant: d.service_variant,
          mockup_agreed: Boolean(d.mockup_agreed),
          whatsapp_consent: Boolean(d.whatsapp_consent),
          mockup_direction: d.mockup_direction || '',
          review_window: d.review_window || '',
          estimated_budget: d.estimated_budget || '',
          notes: d.notes || '',
        }),
      });

      toast.success(
        res.webhook_dispatched
          ? `Routed ${lead.reference_code} & dispatched webhook alert to desk@docuready.space`
          : `Routed ${lead.reference_code} to Founder queue (tap email/WhatsApp launcher below)`
      );
      setTemplateModal({
        lead: res.lead,
        highTicketRecommended: res.high_ticket_recommended,
        dmTemplate: res.templates.dmTemplate,
        groupTemplate: res.templates.groupTemplate,
        whatsappUrl: res.whatsapp_url,
        mailtoUrl: res.mailto_url,
        webhookDispatched: res.webhook_dispatched,
      });
      await loadWorkspace();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Complete all Mockup-First fields before routing.');
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleSelfSourceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSsError(null);
    setSsBusy(true);
    try {
      const res = await workspaceFetch<{ lead: WorkspaceLead }>('/api/caller/leads/self-source', {
        method: 'POST',
        body: JSON.stringify(ssForm),
      });
      toast.success(`Added self-sourced lead ${res.lead.reference_code}`);
      setSsForm({
        business_name: '',
        contact_person: '',
        phone_number: '',
        city: '',
        category: '',
        estimated_budget: '',
        notes: '',
      });
      setShowSelfSource(false);
      await loadWorkspace();
    } catch (err) {
      setSsError(err instanceof ApiError ? err.message : 'Failed to submit lead.');
    } finally {
      setSsBusy(false);
    }
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    toast.success('Copied WhatsApp template');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <WorkspaceShell
      user={user}
      title="Sales Workspace"
      subtitle="Customizable Dashboard, Dialer & Earnings"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search DR-1020, 1020, name, or phone..."
      searchResults={(() => {
        const raw = searchQuery.trim();
        if (!raw) return null;
        const q = raw.toLowerCase();
        const digits = raw.replace(/\D/g, '');
        const revMap = new Map(revealedContacts.map((r) => [r.leadId, r.phoneNumber]));
        const matched = allAssignedLeads
          .filter((l) => {
            const ref = (l.reference_code || '').toLowerCase();
            const unmasked = (revMap.get(l.id) || '').replace(/\D/g, '');
            const masked = (l.phone_number || '').replace(/\D/g, '');
            return (
              ref.includes(q) ||
              (digits.length >= 2 && ref.includes(digits)) ||
              (digits.length >= 3 && (unmasked.includes(digits) || masked.includes(digits))) ||
              (l.business_name || '').toLowerCase().includes(q) ||
              (l.contact_person || '').toLowerCase().includes(q) ||
              (l.city || '').toLowerCase().includes(q) ||
              (l.notes || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8);

        return (
          <div className="absolute left-0 right-0 top-9 z-50 bg-white border border-[#D8DDE6] rounded shadow-lg max-h-80 overflow-y-auto divide-y divide-[#E5E7EB]">
            {matched.length === 0 ? (
              <div className="p-3 text-xs text-[#5C6773]">No matching leads for "{raw}".</div>
            ) : (
              matched.map((l) => {
                const isRevealed = revMap.has(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setScope('all');
                      setStatusFilter('ALL');
                      setSearchQuery(l.reference_code);
                      setActiveTab(isRevealed ? 'revealed' : 'dialer');
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#F3F6FA] flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#0176D3] mr-1.5">{l.reference_code}</span>
                      <span className="font-medium text-[#181818]">{l.business_name}</span>
                      <p className="text-[11px] text-[#5C6773] truncate">
                        {l.contact_person} • {isRevealed ? `+91 ${revMap.get(l.id)}` : l.phone_number} • {l.city}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#0176D3] text-[10px] font-medium shrink-0">
                      {l.status}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        );
      })()}
      navBar={
        <nav className="flex items-center gap-1 text-xs font-medium">
          {[
            { id: 'dashboard', label: 'Home & Widgets' },
            { id: 'dialer', label: `Leads & Dialer (${leads.length})` },
            { id: 'revealed', label: `Revealed Contacts (${revealedContacts.length})` },
            { id: 'earnings', label: 'Earnings & Reports' },
            { id: 'docs', label: 'Training & Playbook' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as 'dashboard' | 'dialer' | 'revealed' | 'earnings' | 'docs')}
                className={`px-3.5 py-2.5 border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#0176D3] text-[#0176D3] font-semibold bg-[#EEF4FF]/40'
                    : 'border-transparent text-[#444444] hover:text-[#181818] hover:bg-[#F3F6FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      }
      bottomBar={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C6773]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowStickyNote((v) => !v)}
              className={`inline-flex items-center gap-1.5 font-medium px-2 py-0.5 rounded transition-colors ${
                showStickyNote
                  ? 'bg-[#FEF08A] text-[#854D0E] border border-[#EAB308]/50'
                  : 'hover:text-[#0176D3]'
              }`}
            >
              <StickyNote className="w-3 h-3" />
              <span>To Do &amp; Quick Notes</span>
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setActiveTab('dialer')}
              className="hover:text-[#0176D3] font-medium"
            >
              Dialer Queue ({metrics?.called_today ?? 0}/{metrics?.quota ?? 40})
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setActiveTab('earnings')}
              className="hover:text-[#0176D3] font-medium"
            >
              Earnings Calculator
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setActiveTab('docs')}
              className="hover:text-[#0176D3] font-medium"
            >
              Training &amp; Playbook
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowIssueModal(true)}
            className="text-[#0176D3] hover:underline font-medium"
          >
            Raise an Issue (WhatsApp)
          </button>
        </div>
      }
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowIssueModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] hover:text-[#181818] bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] rounded transition-colors"
          >
            <span>Raise an Issue</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSelfSource(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0176D3] hover:bg-[#014486] text-white rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Self-Sourced Lead</span>
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-[#0176D3] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-5">
          {activeTab === 'dashboard' && user && (
            <div className="space-y-6">
              {metrics && (
                <DailyTargetTracker
                  userId={user.id}
                  userName={user.name}
                  dateIst={metrics.date_ist}
                  defaultTarget={metrics.daily_revenue_target ?? 10000}
                  firestoreRevenueToday={metrics.today_revenue_cleared || 0}
                  firestoreCommissionToday={metrics.today_commission_cleared || 0}
                  firestoreDealsToday={metrics.today_deals_cleared || 0}
                />
              )}
              <BdeDashboardWidgets
              userId={user.id}
              leads={leads}
              metrics={metrics}
              searchQuery={searchQuery}
              onJumpToDialer={(nextStatus, nextScope) => {
                if (nextScope) setScope(nextScope);
                if (nextStatus) setStatusFilter(nextStatus);
                setActiveTab('dialer');
              }}
              onJumpToEarnings={(sectionId) => {
                setActiveTab('earnings');
                if (sectionId) {
                  setTimeout(() => {
                    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
                  }, 80);
                }
              }}
              onOpenSelfSource={() => setShowSelfSource(true)}
            />
            </div>
          )}

          {activeTab === 'earnings' && metrics && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('dialer')}
                  className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-4 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-gray-500">Total Collected</p>
                  <div className="mt-1.5 text-2xl font-semibold text-gray-900 tabular-nums">
                    ₹{(metrics.total_collected || 0).toLocaleString('en-IN')}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => document.getElementById('ws-commission-history')?.scrollIntoView({ behavior: 'smooth' })}
                  className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-4 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-gray-500">Earnings Status (20%)</p>
                  <div className="mt-1.5 space-y-1 text-xs tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Paid</span>
                      <span className="font-semibold text-emerald-700">
                        ₹{(metrics.paid_commission || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Pending Payout</span>
                      <span className="font-semibold text-amber-700">
                        ₹{(metrics.unpaid_cleared_commission || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Pipeline (20%)</span>
                      <span className="font-medium text-gray-700">
                        ₹{metrics.pending_pipeline_commission.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => document.getElementById('ws-work-history')?.scrollIntoView({ behavior: 'smooth' })}
                  className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-4 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-gray-500">
                    Monthly Attendance ({metrics.monthly_attendance?.month_ist || 'IST'})
                  </p>
                  <div className="mt-1.5 text-2xl font-semibold text-gray-900 tabular-nums">
                    {metrics.monthly_attendance?.present_days ?? 0} / {metrics.monthly_attendance?.working_days ?? 0}{' '}
                    <span className="text-xs font-normal text-gray-500">
                      ({metrics.monthly_attendance?.attendance_pct ?? 100}%)
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-gray-500 tabular-nums">
                    Partial: {metrics.monthly_attendance?.partial_days ?? 0} • Absent: {metrics.monthly_attendance?.absent_days ?? 0}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => document.getElementById('ws-earnings-calc')?.scrollIntoView({ behavior: 'smooth' })}
                  className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium text-gray-500">Monthly Salary</p>
                    {metrics.salary?.is_overridden && (
                      <span className="text-[10px] font-medium text-gray-600 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded">
                        Adjusted
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-2xl font-semibold text-gray-900 tabular-nums">
                    ₹{(metrics.salary?.effective_salary ?? 5000).toLocaleString('en-IN')}
                  </div>
                  <p className="mt-1 text-[11px] text-gray-500">
                    Payout cycle: {metrics.payout_cycle}
                  </p>
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium text-gray-500">
                    Monthly Payout Summary ({metrics.monthly_attendance?.month_ist || 'Current Month'})
                  </p>
                  <p className="mt-1 text-xl font-semibold text-gray-900 tabular-nums">
                    ₹{(metrics.total_monthly_earnings ?? (metrics.salary?.effective_salary ?? 5000)).toLocaleString('en-IN')}
                    <span className="ml-2 text-xs font-normal text-gray-500">
                      (Salary ₹{(metrics.salary?.effective_salary ?? 5000).toLocaleString('en-IN')} + Paid Commission ₹
                      {(metrics.paid_commission || 0).toLocaleString('en-IN')})
                    </span>
                  </p>
                </div>
                {metrics.payout_statements && metrics.payout_statements.length > 0 && (
                  <div className="text-xs text-gray-600 tabular-nums">
                    Latest Settlement: {metrics.payout_statements[0].month} • ₹
                    {metrics.payout_statements[0].total_commission_settled.toLocaleString('en-IN')} (
                    {new Date(metrics.payout_statements[0].settled_at).toLocaleDateString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })}
                    )
                  </div>
                )}
              </div>

              {/* Interactive Earnings Calculator */}
              <div id="ws-earnings-calc" className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                  <div>
                    <h3 className="text-xs font-semibold text-gray-900">Interactive Earnings Calculator</h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Estimate your monthly take-home (Base Salary + 20% commission on deals ≥ ₹3,000).
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-gray-900 tabular-nums">
                    Est. Total: ₹
                    {(
                      (calcBaseSalary ?? metrics.salary?.effective_salary ?? 5000) +
                      (calcAvgDeal >= 3000 ? Math.round(calcDeals * calcAvgDeal * 0.2) : 0)
                    ).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-gray-600 mb-1">
                      Deals Closed ({calcDeals})
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      value={calcDeals}
                      onChange={(e) => setCalcDeals(Number(e.target.value))}
                      className="w-full accent-gray-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-gray-600 mb-1">Avg. Deal Value (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={calcAvgDeal}
                      onChange={(e) => setCalcAvgDeal(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-white border border-gray-300 rounded-md px-2.5 py-1.5 text-xs text-gray-900 tabular-nums focus:outline-none focus:border-gray-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-gray-600 mb-1">Base Salary (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={calcBaseSalary ?? metrics.salary?.effective_salary ?? 5000}
                      onChange={(e) => setCalcBaseSalary(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-white border border-gray-300 rounded-md px-2.5 py-1.5 text-xs text-gray-900 tabular-nums focus:outline-none focus:border-gray-900"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 tabular-nums pt-1">
                  <span>
                    20% Commission:{' '}
                    <strong className="text-gray-900">
                      ₹{(calcAvgDeal >= 3000 ? Math.round(calcDeals * calcAvgDeal * 0.2) : 0).toLocaleString('en-IN')}
                    </strong>
                  </span>
                  {calcAvgDeal < 3000 && (
                    <span className="text-amber-700 font-medium">
                      Deals under ₹3,000 do not qualify for 20% commission.
                    </span>
                  )}
                </div>
              </div>

              {/* Earnings & Commission History */}
              <div id="ws-commission-history" className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-200">
                  <h3 className="text-xs font-semibold text-gray-900">Earnings &amp; Commission History</h3>
                </div>
                {!metrics.milestone_history || metrics.milestone_history.length === 0 ? (
                  <p className="p-4 text-xs text-gray-500">No commission milestones recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-2 font-medium">Date</th>
                          <th className="px-4 py-2 font-medium">Stage</th>
                          <th className="px-4 py-2 font-medium">Cleared</th>
                          <th className="px-4 py-2 font-medium">20% Cut</th>
                          <th className="px-4 py-2 font-medium">Status</th>
                          <th className="px-4 py-2 font-medium">UTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 tabular-nums">
                        {metrics.milestone_history.map((m) => (
                          <tr key={m.id}>
                            <td className="px-4 py-2.5 text-gray-600">
                              {new Date(m.cleared_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-gray-900">{m.stage}</td>
                            <td className="px-4 py-2.5 text-gray-700">₹{m.amount_cleared.toLocaleString('en-IN')}</td>
                            <td className="px-4 py-2.5 font-semibold text-gray-900">
                              ₹{m.commission_amount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  m.payout_status === 'PAID'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {m.payout_status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-gray-500">{m.utr_ref}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Lead & Work Done History */}
              <div id="ws-work-history" className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-200">
                  <h3 className="text-xs font-semibold text-gray-900">Lead &amp; Work Done History</h3>
                </div>
                {!metrics.recent_leads || metrics.recent_leads.length === 0 ? (
                  <p className="p-4 text-xs text-gray-500">No leads worked yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-2 font-medium">Ref</th>
                          <th className="px-4 py-2 font-medium">Business</th>
                          <th className="px-4 py-2 font-medium">Status</th>
                          <th className="px-4 py-2 font-medium">Deal / Collected</th>
                          <th className="px-4 py-2 font-medium">Updated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 tabular-nums">
                        {metrics.recent_leads.map((l) => (
                          <tr key={l.id}>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-gray-600">{l.reference_code}</td>
                            <td className="px-4 py-2.5 font-medium text-gray-900">{l.business_name}</td>
                            <td className="px-4 py-2.5 text-gray-700">{l.status}</td>
                            <td className="px-4 py-2.5 text-gray-700">
                              ₹{(l.deal_value || 0).toLocaleString('en-IN')} / ₹{(l.collected_amount || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-2.5 text-gray-500">
                              {new Date(l.updated_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">Need help with a lead, payout, or attendance?</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Route an internal issue directly to Ashley on WhatsApp (+91 9004804043).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIssueModal(true)}
                  className="px-3.5 py-2 text-xs font-medium bg-gray-900 hover:bg-gray-800 text-white rounded-md transition-colors"
                >
                  Raise an Issue
                </button>
              </div>
            </div>
          )}

          {activeTab === 'docs' && <BdePlaybookPanel showDocuments={false} />}

          {activeTab === 'revealed' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#D8DDE6] rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#181818]">Revealed Contacts ({revealedContacts.length})</h2>
                  <p className="text-[11px] text-[#5C6773]">
                    Contacts you have unlocked appear here automatically. Edit status, notes, service fit, or route to Founder anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('dialer')}
                  className="px-3 py-1.5 text-xs font-medium text-[#0176D3] bg-white hover:bg-[#EEF4FF] border border-[#0176D3] rounded"
                >
                  Back to Dialer Queue
                </button>
              </div>

              {(() => {
                const q = searchQuery.trim().toLowerCase();
                const visibleRevealed = revealedContacts.filter((item) => {
                  const liveLead = leads.find((l) => l.id === item.leadId) || item.lead;
                  if (!q) return true;
                  return (
                    liveLead.business_name.toLowerCase().includes(q) ||
                    liveLead.reference_code.toLowerCase().includes(q) ||
                    liveLead.contact_person.toLowerCase().includes(q) ||
                    item.phoneNumber.includes(q)
                  );
                });

                if (visibleRevealed.length === 0) {
                  return (
                    <div className="bg-white border border-[#D8DDE6] rounded p-10 text-center space-y-2">
                      <p className="text-sm font-medium text-[#181818]">No revealed contacts yet.</p>
                      <p className="text-xs text-[#5C6773]">
                        Click <strong>Reveal &amp; Dial</strong> on any lead in <strong>Leads &amp; Dialer</strong> and it will appear here for quick editing and follow-ups.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {visibleRevealed.map((item) => {
                      const liveLead = leads.find((l) => l.id === item.leadId) || item.lead;
                      const draft = drafts[liveLead.id] || {
                        status: liveLead.status,
                        service_pitched: liveLead.service_pitched,
                        service_variant: liveLead.service_variant,
                        mockup_agreed: liveLead.mockup_agreed,
                        whatsapp_consent: Boolean(liveLead.whatsapp_consent),
                        mockup_direction: liveLead.mockup_direction || '',
                        review_window: liveLead.review_window || '',
                        estimated_budget: liveLead.estimated_budget || '',
                        notes: liveLead.notes || '',
                      };
                      const availableVariants = draft.service_pitched
                        ? VARIANT_OPTIONS.filter((v) => v.pillar === draft.service_pitched)
                        : VARIANT_OPTIONS;

                      return (
                        <div key={item.leadId} className="bg-white border border-[#D8DDE6] rounded p-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#0176D3] bg-[#EEF4FF] border border-[#B0C4DF] px-2 py-0.5 rounded">
                                  {liveLead.reference_code}
                                </span>
                                <span className="text-sm font-semibold text-[#181818]">{liveLead.business_name}</span>
                                <span className="text-[11px] text-[#5C6773]">
                                  • Revealed {new Date(item.revealedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                                </span>
                              </div>
                              <p className="text-xs text-[#5C6773] mt-1">
                                {liveLead.contact_person} • {liveLead.city} • {liveLead.category}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <a
                                href={`tel:+91${item.phoneNumber}`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0176D3] hover:bg-[#014486] text-white text-xs font-medium tabular-nums select-none"
                              >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>+91 {item.phoneNumber}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(item.phoneNumber);
                                  toast.success('Copied phone number');
                                }}
                                className="px-2.5 py-1.5 rounded border border-[#C9C7C5] bg-white hover:bg-[#F3F6FA] text-xs font-medium text-[#444444]"
                              >
                                Copy
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Call Status</label>
                              <select
                                value={draft.status || liveLead.status}
                                onChange={(e) => updateDraft(liveLead.id, { status: e.target.value as LeadStatus })}
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              >
                                {STATUS_OPTIONS.filter((s) => s.key !== 'CLOSED_WON').map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Service Pillar</label>
                              <select
                                value={draft.service_pitched || ''}
                                onChange={(e) =>
                                  updateDraft(liveLead.id, {
                                    service_pitched: (e.target.value || null) as ServicePillar | null,
                                    service_variant: null,
                                  })
                                }
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              >
                                <option value="">Select Pillar...</option>
                                {PILLAR_OPTIONS.map((p) => (
                                  <option key={p.key} value={p.key}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Service Variant</label>
                              <select
                                value={draft.service_variant || ''}
                                onChange={(e) =>
                                  updateDraft(liveLead.id, {
                                    service_variant: (e.target.value || null) as ServiceVariant | null,
                                  })
                                }
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              >
                                <option value="">Select Variant...</option>
                                {availableVariants.map((v) => (
                                  <option key={v.key} value={v.key}>
                                    {v.label} ({v.priceRange})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Est. Budget (₹)</label>
                              <input
                                type="text"
                                value={draft.estimated_budget || ''}
                                onChange={(e) => updateDraft(liveLead.id, { estimated_budget: e.target.value })}
                                placeholder="e.g., 18000"
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Mockup Direction</label>
                              <input
                                type="text"
                                value={draft.mockup_direction || ''}
                                onChange={(e) => updateDraft(liveLead.id, { mockup_direction: e.target.value })}
                                placeholder="Style / focus screen..."
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Review Window</label>
                              <input
                                type="text"
                                value={draft.review_window || ''}
                                onChange={(e) => updateDraft(liveLead.id, { review_window: e.target.value })}
                                placeholder="e.g., Today 5:30 PM"
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C6773] mb-1">Notes</label>
                              <input
                                type="text"
                                value={draft.notes || ''}
                                onChange={(e) => updateDraft(liveLead.id, { notes: e.target.value })}
                                placeholder="Call notes / observations..."
                                className="w-full bg-white border border-[#C9C7C5] rounded px-2.5 py-1.5 text-xs text-[#181818]"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E7EB]">
                            <div className="flex flex-wrap items-center gap-4 text-xs text-[#444444]">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(draft.mockup_agreed)}
                                  onChange={(e) => updateDraft(liveLead.id, { mockup_agreed: e.target.checked })}
                                  className="rounded border-[#C9C7C5]"
                                />
                                <span>Mockup agreed</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(draft.whatsapp_consent)}
                                  onChange={(e) => updateDraft(liveLead.id, { whatsapp_consent: e.target.checked })}
                                  className="rounded border-[#C9C7C5]"
                                />
                                <span>WhatsApp consent</span>
                              </label>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyLeadId === liveLead.id}
                                onClick={async () => {
                                  await handleSaveStatus(liveLead);
                                  setRevealedContacts((prev) => {
                                    const next = prev.map((r) =>
                                      r.leadId === liveLead.id
                                        ? { ...r, lead: { ...liveLead, ...draft } as WorkspaceLead }
                                        : r
                                    );
                                    if (user?.id) {
                                      try {
                                        localStorage.setItem(`ws_revealed_${user.id}`, JSON.stringify(next));
                                      } catch {
                                        // Ignore storage errors
                                      }
                                    }
                                    return next;
                                  });
                                }}
                                className="px-3.5 py-1.5 rounded bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] text-xs font-medium text-[#181818]"
                              >
                                Save Edit
                              </button>
                              <button
                                type="button"
                                disabled={busyLeadId === liveLead.id}
                                onClick={() => handleRouteToFounder(liveLead)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#0176D3] hover:bg-[#014486] text-white text-xs font-medium"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Route to Founder</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'dialer' && (
          <div className="space-y-6">
          {/* End-of-Day Reconciliation Warning */}
          {metrics && metrics.untouched_new_today > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900">
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <b>EOD Reconciliation Reminder:</b> You still have{' '}
                  <span className="font-bold text-amber-800 tabular-nums">{metrics.untouched_new_today}</span> untouched{' '}
                  <code className="bg-amber-100 px-1.5 py-0.5 rounded text-amber-900">NEW</code> lead(s) today.{' '}
                  {(() => {
                    const istNow = new Date(Date.now() + 330 * 60 * 1000);
                    const istMins = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
                    return istMins >= 18 * 60 + 30
                      ? 'The 6:30 PM IST closing log has passed — wrap up or carry over remaining calls.'
                      : 'Clear all calls before the 6:30 PM IST closing log.';
                  })()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScope('today');
                  setStatusFilter('NEW');
                }}
                className="px-3 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-200 text-amber-950 font-semibold shrink-0"
              >
                Filter NEW ({metrics.untouched_new_today})
              </button>
            </div>
          )}

          {/* KPI Strip */}
          {metrics && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <button
                type="button"
                onClick={() => {
                  setScope('today');
                  setStatusFilter('ALL');
                }}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Today's Progress</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-gray-900 tabular-nums">{metrics.called_today}</span>
                  <span className="text-xs text-gray-500 tabular-nums">/ {metrics.quota} quota</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setStatusFilter('INTERESTED_WA');
                }}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Routed Today</p>
                <div className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">{metrics.routed_today}</div>
              </button>

              <button
                type="button"
                onClick={() => setShowSelfSource(true)}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Self-Sourced Today</p>
                <div className="mt-2 text-2xl font-bold text-blue-600 tabular-nums">{metrics.self_sourced_today}</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Cleared 20% Commission</p>
                <div className="mt-2 flex items-center gap-1 text-2xl font-bold text-emerald-700 tabular-nums">
                  <IndianRupee className="w-5 h-5" />
                  <span>{metrics.cleared_commission.toLocaleString('en-IN')}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left col-span-2 lg:col-span-1 bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Pending Pipeline (20%)</p>
                <div className="mt-2 flex items-center gap-1 text-2xl font-bold text-amber-600 tabular-nums">
                  <IndianRupee className="w-5 h-5" />
                  <span>{metrics.pending_pipeline_commission.toLocaleString('en-IN')}</span>
                </div>
              </button>
            </div>
          )}

          {/* Earnings, Attendance & Salary Strip */}
          {metrics && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-3.5 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-medium text-gray-500">Total Collected</p>
                <div className="mt-1 text-lg font-semibold text-gray-900 tabular-nums">
                  ₹{(metrics.total_collected || 0).toLocaleString('en-IN')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-3.5 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-medium text-gray-500">Earnings Status (20%)</p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
                  <span className="font-semibold text-emerald-700">
                    Paid ₹{(metrics.paid_commission || 0).toLocaleString('en-IN')}
                  </span>
                  <span className="text-gray-400">•</span>
                  <span className="font-medium text-amber-700">
                    Pending ₹{(metrics.unpaid_cleared_commission || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-3.5 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-medium text-gray-500">
                  Monthly Attendance ({metrics.monthly_attendance?.month_ist || 'IST'})
                </p>
                <div className="mt-1 text-lg font-semibold text-gray-900 tabular-nums">
                  {metrics.monthly_attendance?.present_days ?? 0} / {metrics.monthly_attendance?.working_days ?? 0}{' '}
                  <span className="text-xs font-normal text-gray-500">
                    ({metrics.monthly_attendance?.attendance_pct ?? 100}%)
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="text-left bg-white hover:bg-gray-50 border border-gray-200 rounded-lg p-3.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-gray-500">Monthly Salary</p>
                  {metrics.salary?.is_overridden && (
                    <span className="text-[10px] font-medium text-gray-600 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded">
                      Adjusted
                    </span>
                  )}
                </div>
                <div className="mt-1 text-lg font-semibold text-gray-900 tabular-nums">
                  ₹{(metrics.salary?.effective_salary ?? 5000).toLocaleString('en-IN')}
                </div>
              </button>
            </div>
          )}

          {/* Filter & Scope Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-200 rounded-xl p-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScope('today')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  scope === 'today'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-gray-900'
                }`}
              >
                Today's Released Queue
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  scope === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-gray-900'
                }`}
              >
                All Released History
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-gray-50 border border-gray-200 text-xs text-slate-800 rounded-lg px-3 py-1.5 focus:outline-none focus:border-emerald-600"
              >
                <option value="ALL">All Statuses</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sequential Lead Cards */}
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const visibleLeads = q
              ? leads.filter(
                  (l) =>
                    l.business_name.toLowerCase().includes(q) ||
                    l.reference_code.toLowerCase().includes(q) ||
                    l.contact_person.toLowerCase().includes(q) ||
                    l.city.toLowerCase().includes(q)
                )
              : leads;
            return visibleLeads.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-10 text-center  space-y-2">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-gray-500">
                <Clock className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">No leads matching this filter right now.</p>
              <p className="text-xs text-gray-500 max-w-lg mx-auto">
                Your daily quota drips automatically at <b>8:30 AM IST</b> on working days (Mon–Sat, excluding Sundays and 2nd/4th Saturdays) once Superadmin stocks the pool — or add researched prospects via "Add Self-Sourced Lead".
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleLeads.map((lead) => {
                const draft = drafts[lead.id] || {};
                const plainPhone = revealedPhones[lead.id];
                const pillar = (draft.service_pitched as ServicePillar) || null;
                const variantsForPillar = pillar
                  ? VARIANT_OPTIONS.filter((v) => v.pillar === pillar)
                  : VARIANT_OPTIONS;
                const highTicketSuggested = isHighTicketHint(
                  (draft.service_variant as ServiceVariant) || null,
                  draft.estimated_budget || ''
                );

                return (
                  <div
                    key={lead.id}
                    className="bg-white border border-gray-200 rounded-lg p-5 space-y-5 "
                  >
                    {/* Header Row */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-200 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            {lead.reference_code}
                          </span>
                          <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 border border-gray-200 text-slate-700 font-medium">
                            {lead.source === 'SELF_SOURCED' ? 'Self-Sourced' : 'Drip Pool'}
                          </span>
                          <span
                            className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded border ${
                              lead.status === 'HIGH_TICKET_GROUP' || lead.status === 'INTERESTED_WA'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : lead.status === 'CLOSED_WON'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border-gray-200'
                            }`}
                          >
                            {lead.status}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 mt-2">{lead.business_name}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {lead.contact_person} • {lead.city} • {lead.category}
                        </p>
                      </div>

                      {/* Anti-Theft Masked Phone + Reveal & Dial */}
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="select-none bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 flex items-center gap-2.5">
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-mono text-sm font-bold text-gray-900 tabular-nums">
                            {plainPhone ? `+91 ${plainPhone}` : lead.phone_masked || lead.phone_number}
                          </span>
                        </div>

                        {plainPhone ? (
                          <a
                            href={`tel:+91${plainPhone}`}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold transition-colors "
                          >
                            <PhoneCall className="w-4 h-4" />
                            <span>Dial +91 {plainPhone}</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={busyLeadId === lead.id}
                            onClick={() => handleReveal(lead)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition-colors "
                          >
                            <PhoneCall className="w-4 h-4" />
                            <span>{busyLeadId === lead.id ? 'Unlocking...' : 'Reveal & Dial'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Pitch & Mockup-First Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Call Status
                        </label>
                        <select
                          value={(draft.status as LeadStatus) || lead.status}
                          onChange={(e) => updateDraft(lead.id, { status: e.target.value as LeadStatus })}
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 focus:outline-none"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Service Pillar
                        </label>
                        <select
                          value={(draft.service_pitched as string) || ''}
                          onChange={(e) => {
                            const nextPillar = (e.target.value || null) as ServicePillar | null;
                            const firstVariant = nextPillar
                              ? VARIANT_OPTIONS.find((v) => v.pillar === nextPillar)?.key || null
                              : null;
                            updateDraft(lead.id, {
                              service_pitched: nextPillar,
                              service_variant: firstVariant,
                            });
                          }}
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 focus:outline-none"
                        >
                          <option value="">Select Pillar...</option>
                          {PILLAR_OPTIONS.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Package Variant (10 Tiers)
                        </label>
                        <select
                          value={(draft.service_variant as string) || ''}
                          onChange={(e) => {
                            const nextVar = (e.target.value || null) as ServiceVariant | null;
                            const meta = VARIANT_OPTIONS.find((v) => v.key === nextVar);
                            updateDraft(lead.id, {
                              service_variant: nextVar,
                              ...(meta ? { service_pitched: meta.pillar } : {}),
                            });
                          }}
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 focus:outline-none"
                        >
                          <option value="">Select Variant...</option>
                          {variantsForPillar.map((v) => (
                            <option key={v.key} value={v.key}>
                              {v.label} ({v.priceRange})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Estimated Budget (₹)
                        </label>
                        <input
                          type="text"
                          value={draft.estimated_budget || ''}
                          onChange={(e) => updateDraft(lead.id, { estimated_budget: e.target.value })}
                          placeholder="e.g. ₹25,000 or ₹50,000+"
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    {highTicketSuggested && (
                      <div className="flex items-center gap-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5">
                        <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          <b>High-Ticket Scope Detected:</b> Recommended to route this prospect via{' '}
                          <code className="bg-amber-100 px-1.5 py-0.5 rounded text-amber-950">HIGH_TICKET_GROUP</code> (3-way WhatsApp group intro with Founder).
                        </span>
                      </div>
                    )}

                    {/* Mockup-First Handoff Checklist */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Mockup Direction (Style / Focus Screen)
                        </label>
                        <input
                          type="text"
                          value={draft.mockup_direction || ''}
                          onChange={(e) => updateDraft(lead.id, { mockup_direction: e.target.value })}
                          placeholder="e.g. Modern industrial fleet page + RFQ drawer"
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {MOCKUP_DIRECTION_PRESETS[(draft.service_pitched as ServicePillar) || 'ALL'].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => updateDraft(lead.id, { mockup_direction: p.value })}
                              className="px-2 py-0.5 rounded bg-[#EEF4FF] hover:bg-[#D8E6FE] text-[#0176D3] text-[10px] font-medium"
                            >
                              + {p.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                          Agreed Review Window
                        </label>
                        <input
                          type="text"
                          value={draft.review_window || ''}
                          onChange={(e) => updateDraft(lead.id, { review_window: e.target.value })}
                          placeholder="e.g. Today 6:00 PM IST"
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {REVIEW_WINDOW_PRESETS.map((win) => (
                            <button
                              key={win}
                              type="button"
                              onClick={() => updateDraft(lead.id, { review_window: win })}
                              className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-medium"
                            >
                              + {win}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                            1-Line Pre-Call Observation
                          </label>
                          <div className="inline-flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setQuickFillLang('en')}
                              className={quickFillLang === 'en' ? 'font-bold text-[#0176D3]' : 'text-gray-400'}
                            >
                              EN
                            </button>
                            <span className="text-gray-300">/</span>
                            <button
                              type="button"
                              onClick={() => setQuickFillLang('hi')}
                              className={quickFillLang === 'hi' ? 'font-bold text-[#0176D3]' : 'text-gray-400'}
                            >
                              Hinglish
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={draft.notes || ''}
                          onChange={(e) => updateDraft(lead.id, { notes: e.target.value })}
                          placeholder="Owner decision-maker confirmed on call"
                          className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {NOTES_PRESETS[quickFillLang].slice(0, 2).map((noteTxt, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => updateDraft(lead.id, { notes: noteTxt })}
                              className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-medium truncate max-w-[200px]"
                              title={noteTxt}
                            >
                              + {noteTxt.slice(0, 32)}...
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Checkboxes & Action Buttons */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-gray-200">
                      <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.mockup_agreed)}
                            onChange={(e) => updateDraft(lead.id, { mockup_agreed: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 accent-emerald-600"
                          />
                          <span>Prospect agreed to review Mockup on WhatsApp</span>
                        </label>

                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.whatsapp_consent)}
                            onChange={(e) => updateDraft(lead.id, { whatsapp_consent: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 accent-emerald-600"
                          />
                          <span>WhatsApp official thread consent confirmed</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyLeadId === lead.id}
                          onClick={() => handleSaveStatus(lead)}
                          className="px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-xs font-semibold text-slate-800 transition-colors shadow-2xs"
                        >
                          Save Update
                        </button>
                        <button
                          type="button"
                          disabled={busyLeadId === lead.id}
                          onClick={() => handleRouteToFounder(lead)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold transition-colors "
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Route to Founder</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
          })()}
          </div>
          )}
        </div>
      )}

      {/* Self-Sourced Lead Slide-Over Modal */}
      {showSelfSource && (
        <div className="fixed inset-0 z-50 bg-slate-900/40  flex items-center justify-end">
          <div className="w-full max-w-md h-full bg-white border-l border-gray-200 p-6 overflow-y-auto flex flex-col justify-between shadow-lg">
            <div>
              <div className="flex items-center justify-between border-b border-gray-200 pb-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Add Self-Sourced Lead</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    5:00 PM – 6:30 PM Google Maps / Instagram sourcing block
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelfSource(false)}
                  className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {ssError && (
                <div className="mt-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                  {ssError}
                </div>
              )}

              <form id="self-source-form" onSubmit={handleSelfSourceSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name *</label>
                  <input
                    required
                    value={ssForm.business_name}
                    onChange={(e) => setSsForm((s) => ({ ...s, business_name: e.target.value }))}
                    placeholder="e.g. Royal Bakery & Cafe"
                    className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person *</label>
                  <input
                    required
                    value={ssForm.contact_person}
                    onChange={(e) => setSsForm((s) => ({ ...s, contact_person: e.target.value }))}
                    placeholder="e.g. Suresh Shetty"
                    className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">10-Digit Mobile Number *</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={14}
                    value={ssForm.phone_number}
                    onChange={(e) => setSsForm((s) => ({ ...s, phone_number: e.target.value }))}
                    placeholder="98XXXXXXXX"
                    className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                    <input
                      required
                      value={ssForm.city}
                      onChange={(e) => setSsForm((s) => ({ ...s, city: e.target.value }))}
                      placeholder="Thane"
                      className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                    <input
                      required
                      value={ssForm.category}
                      onChange={(e) => setSsForm((s) => ({ ...s, category: e.target.value }))}
                      placeholder="Bakery"
                      className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Budget</label>
                  <input
                    value={ssForm.estimated_budget}
                    onChange={(e) => setSsForm((s) => ({ ...s, estimated_budget: e.target.value }))}
                    placeholder="e.g. ₹18,000"
                    className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source Note</label>
                  <textarea
                    rows={3}
                    value={ssForm.notes}
                    onChange={(e) => setSsForm((s) => ({ ...s, notes: e.target.value }))}
                    placeholder="Found via Instagram / Google Maps with outdated branding"
                    className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none"
                  />
                </div>
              </form>
            </div>

            <div className="pt-4 border-t border-gray-200 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowSelfSource(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="self-source-form"
                disabled={ssBusy}
                className="flex-1 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
              >
                {ssBusy ? 'Checking & Saving...' : 'Add to My Queue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mockup-First Founder Brief Modal */}
      {templateModal && (() => {
        const l = templateModal.lead;
        const founderBriefText = [
          `*HOT LEAD HANDOFF • ${l.reference_code}*`,
          `BDE: ${user?.name || 'BDE'}`,
          `Business: ${l.business_name}${l.city || l.category ? ` (${[l.city, l.category].filter(Boolean).join(' • ')})` : ''}`,
          `Contact: ${l.contact_person || '—'}${l.phone_number ? ` (+91 ${l.phone_number})` : ''}`,
          `Service: ${l.service_pitched || '—'} — ${l.service_variant || '—'}`,
          `Est. Budget: ${l.estimated_budget || '—'}`,
          `Mockup Direction: ${l.mockup_direction || '—'}`,
          `Review Window: ${l.review_window || '—'}`,
          `Notes: ${l.notes || '—'}`,
          `Route: ${l.status}`,
          '',
          'Reply to client on WhatsApp:',
          templateModal.whatsappUrl,
        ].join('\n');
        const founderWaUrl = `https://wa.me/919004804043?text=${encodeURIComponent(founderBriefText)}`;

        return (
        <div className="fixed inset-0 z-50 bg-slate-900/45  flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-emerald-200 rounded-lg p-6 space-y-5 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="font-mono text-xs font-bold text-emerald-700">
                  FOUNDER HANDOFF SAVED • {l.reference_code}
                </span>
                <h2 className="text-lg font-bold text-gray-900 mt-1">
                  Send Lead Brief to Founder (WhatsApp)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Sends client details &amp; a 1-tap client WhatsApp reply link directly to Ashley (+91 9004804043).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModal(null)}
                className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={founderWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-xs font-bold text-white transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Send Brief to Founder (WhatsApp)</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('brief', founderBriefText)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-gray-200 text-xs font-bold text-slate-700 transition-colors"
              >
                {copiedKey === 'brief' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'brief' ? 'Copied Brief' : 'Copy Founder Brief'}</span>
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Founder Brief + Client Reply Link ({l.reference_code})
                  </span>
                </div>
                <pre className="whitespace-pre-wrap break-all font-sans text-xs text-slate-700 leading-relaxed">
                  {founderBriefText}
                </pre>
              </div>

              {(l.status === 'HIGH_TICKET_GROUP' || templateModal.highTicketRecommended) && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                      High-Ticket 3-Way Group Intro ({l.reference_code})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('group', templateModal.groupTemplate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold"
                    >
                      {copiedKey === 'group' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'group' ? 'Copied' : 'Copy 3-Way Group'}</span>
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                    {templateModal.groupTemplate}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* Raise an Issue (Internal WhatsApp) Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 bg-gray-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-gray-200 rounded-lg p-5 space-y-4 shadow-lg">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Raise an Issue</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Routes internally via WhatsApp to Ashley (+91 9004804043).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="p-1 text-gray-400 hover:text-gray-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                <select
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-gray-900"
                >
                  <option value="Commission / Payout Query">Commission / Payout Query</option>
                  <option value="Lead / Phone Number Issue">Lead / Phone Number Issue</option>
                  <option value="Attendance / Quota">Attendance / Quota</option>
                  <option value="Technical Bug">Technical Bug</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Details</label>
                <textarea
                  rows={3}
                  value={issueNote}
                  onChange={(e) => setIssueNote(e.target.value)}
                  placeholder="Describe the issue briefly (include Ref ID like DR-1001 if applicable)..."
                  className="w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-gray-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-200 rounded-md"
              >
                Cancel
              </button>
              <a
                href={`https://wa.me/919004804043?text=${encodeURIComponent(
                  `*INTERNAL ISSUE • ${issueCategory}*\nFrom: ${user?.name || 'BDE'} (+91 ${user?.mobile_number || ''})\nDetails: ${issueNote.trim() || 'Need assistance'}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowIssueModal(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-gray-900 hover:bg-gray-800 text-white rounded-md"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Send via WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
      <FloatingStickyNote
        userId={user?.id || 'guest'}
        isOpen={showStickyNote}
        onClose={() => setShowStickyNote(false)}
      />
    </WorkspaceShell>
  );
}

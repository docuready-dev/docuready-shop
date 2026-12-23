import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Upload,
  Zap,
  ShieldAlert,
  ExternalLink,
  IndianRupee,
  FileSpreadsheet,
  KeyRound,
  Unlock,
  CheckCircle2,
  Printer,
  Eye,
  X,
  Play,
  Activity,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  CalendarClock,
  ShieldCheck,
  ShieldX,
  Calendar,
  Download,
  Plus,
  FileText,
  StickyNote,
  RotateCcw,
  UserCheck,
  Award,
} from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceShell from '../components/WorkspaceShell';
import BdePlaybookPanel from '../components/BdePlaybookPanel';
import BdeApplicationsPanel from '../components/BdeApplicationsPanel';
import BdeAssessmentsPanel from '../components/BdeAssessmentsPanel';
import FloatingStickyNote from '../components/FloatingStickyNote';
import { Doc6StatementType, printDoc6Statement } from '../utils/printDoc6Statement';
import { ApiError, workspaceFetch } from '../api';
import {
  LeadStatus,
  PaymentMilestone,
  STATUS_OPTIONS,
  ServicePillar,
  ServiceVariant,
  VARIANT_OPTIONS,
  WorkspaceLead,
  WorkspaceUser,
} from '../types';
import { PoolRunwayForecast, getIstParts, isWorkingDayIst } from '../utils';
import {
  downloadRunwayIcsFile,
  getGoogleCalendarClientId,
  isGoogleCalendarConnected,
  syncRunwayReminderToGoogleCalendar,
} from '../calendar';

interface OverviewData {
  today_ist: string;
  total_leads: number;
  unassigned_pool: number;
  dripped_today: number;
  hot_handoffs_active: number;
  active_callers: number;
  total_revenue_cleared: number;
  total_commission_accrued: number;
  unpaid_commission: number;
  min_deal_floor: number;
  daily_floor?: {
    per_bde_target: number;
    active_bdes: number;
    total_company_target: number;
    total_revenue_today: number;
    per_bde: {
      id: string;
      name: string;
      target: number;
      revenue_today: number;
      commission_today: number;
      deals_today: number;
    }[];
  };
  pool_runway?: PoolRunwayForecast | null;
}

interface Doc6Statement {
  document_title: string;
  month: string;
  generated_at_ist: string;
  caller: {
    id: string;
    name: string;
    mobile_number: string;
    payout_cycle: string;
    payout_destination_masked: string;
    daily_quota: number;
  };
  attendance_metrics: {
    working_days_in_month: number;
    working_days_elapsed: number;
    days_logged: number;
    full_present_days: number;
    attendance_pct: number;
    total_dials: number;
    total_reveals: number;
    avg_daily_dials: number;
    daily_dial_target: number;
    verified_handoffs: number;
  };
  compensation: {
    base_salary_slab: number;
    base_tier_label: string;
    total_cleared_revenue: number;
    total_earned_commission: number;
    prior_settled_commission_deducted: number;
    unpaid_commission_due: number;
    net_total_payable: number;
    is_fifth_of_month?: boolean;
  };
  milestones: (PaymentMilestone & {
    reference_code: string;
    business_name: string;
    deal_value: number;
  })[];
}

interface AttendanceRecord {
  id: string;
  user_id: string;
  work_date_ist: string;
  is_working_day: boolean;
  dials_count: number;
  reveals_count: number;
  handoffs_count: number;
  status: 'PRESENT' | 'PARTIAL' | 'ABSENT' | 'HOLIDAY';
}

const AUDIT_ACTION_OPTIONS = [
  'ALL',
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'PIN_RESET',
  'REVEAL_PHONE',
  'STATUS_UPDATE',
  'SELF_SOURCE_LEAD',
  'ROUTE_TO_FOUNDER',
  'ADMIN_OVERRIDE',
];

export default function AdminCommandPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [team, setTeam] = useState<WorkspaceUser[]>([]);
  const [handoffs, setHandoffs] = useState<WorkspaceLead[]>([]);
  const [allLeads, setAllLeads] = useState<WorkspaceLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'handoffs' | 'pool' | 'ledger' | 'team' | 'audit' | 'applications' | 'assessments' | 'docs'>('handoffs');
  const [adminSearch, setAdminSearch] = useState('');
  const [showStickyNote, setShowStickyNote] = useState(false);
  const [showFactoryResetModal, setShowFactoryResetModal] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetPin, setResetPin] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [tab]);
  const [showRunwayDetails, setShowRunwayDetails] = useState(false);
  const [calendarSyncBusy, setCalendarSyncBusy] = useState(false);

  // Spot check audit modal
  const [spotCheckData, setSpotCheckData] = useState<{ audit_date_ist: string; samples: any[] } | null>(null);

  // Deal & Milestone Modal (SUPERADMIN)
  const [dealModalLead, setDealModalLead] = useState<WorkspaceLead | null>(null);
  const [dealValueInput, setDealValueInput] = useState('');
  const [msStage, setMsStage] = useState<'KICKOFF_50' | 'DELIVERY_50' | 'FULL_100' | 'REFUND_CLAWBACK'>('KICKOFF_50');
  const [msAmount, setMsAmount] = useState('');
  const [msUtr, setMsUtr] = useState('');
  const [msStatus, setMsStatus] = useState<'UNPAID' | 'PAID'>('UNPAID');

  // Doc 6 Statement + Attendance Overrides State (SUPERADMIN)
  const [selectedCallerId, setSelectedCallerId] = useState('');
  const [statementMonth, setStatementMonth] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' })
      .format(new Date())
      .slice(0, 7)
  );
  const [statement, setStatement] = useState<Doc6Statement | null>(null);
  const [selectedMilestones, setSelectedMilestones] = useState<string[]>([]);
  const [statementType, setStatementType] = useState<Doc6StatementType>('WEEKLY');
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);
  const [overrideDate, setOverrideDate] = useState('');
  const [overrideStatus, setOverrideStatus] = useState<'PRESENT' | 'PARTIAL' | 'ABSENT' | 'HOLIDAY'>('HOLIDAY');
  const [overrideReason, setOverrideReason] = useState('');

  // Register Team User State (SUPERADMIN)
  const [newUser, setNewUser] = useState({
    name: '',
    mobile_number: '',
    role: 'CALLER' as 'CALLER' | 'ADMIN',
    temp_pin: '',
    payout_cycle: 'WEEKLY' as 'WEEKLY' | 'MONTHLY',
    payout_destination_masked: '',
    daily_quota: 40,
  });

  // Edit Team Profile Modal (SUPERADMIN)
  const [editUserModal, setEditUserModal] = useState<{
    id: string;
    name: string;
    mobile_number: string;
    role: 'CALLER' | 'ADMIN';
    daily_quota: number;
    payout_cycle: 'WEEKLY' | 'MONTHLY';
    payout_destination_masked: string;
  } | null>(null);

  // Add Single Lead State (SUPERADMIN)
  const [newLead, setNewLead] = useState({
    business_name: '',
    contact_person: '',
    phone_number: '',
    city: 'Mumbai',
    category: 'Local Business',
    estimated_budget: '',
    notes: '',
    assigned_to: '',
    is_canary: false,
  });

  // Global Lead Manager Filters & Reassignment (SUPERADMIN)
  const [leadSearch, setLeadSearch] = useState('');
  const [leadFilterStatus, setLeadFilterStatus] = useState('ALL');
  const [leadFilterCaller, setLeadFilterCaller] = useState('ALL');
  const [leadFilterSource, setLeadFilterSource] = useState('ALL');
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkTargetCaller, setBulkTargetCaller] = useState('');
  const [editLeadModal, setEditLeadModal] = useState<WorkspaceLead | null>(null);

  // CSV Importer State (SUPERADMIN)
  const [csvText, setCsvText] = useState('');
  const [markCanary, setMarkCanary] = useState(false);

  // Audit Log Viewer Filters & Results (SUPERADMIN)
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditUserId, setAuditUserId] = useState('');
  const [auditAction, setAuditAction] = useState('ALL');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');

  const isSuperadmin = user?.role === 'SUPERADMIN';
  const gcalClientConfigured = Boolean(getGoogleCalendarClientId());

  const loadGlobalLeads = useCallback(async (superRole: boolean) => {
    if (!superRole) {
      const leadsRes = await workspaceFetch<{ leads: WorkspaceLead[] }>('/api/admin/leads');
      setAllLeads(leadsRes.leads);
      return;
    }
    const qs = new URLSearchParams();
    if (leadSearch.trim()) qs.set('search', leadSearch.trim());
    if (leadFilterStatus !== 'ALL') qs.set('status', leadFilterStatus);
    if (leadFilterCaller === 'POOL') qs.set('pool_only', 'true');
    else if (leadFilterCaller !== 'ALL') qs.set('caller_id', leadFilterCaller);
    if (leadFilterSource !== 'ALL') qs.set('source', leadFilterSource);

    const res = await workspaceFetch<{ leads: WorkspaceLead[] }>(`/api/superadmin/leads?${qs.toString()}`);
    setAllLeads(res.leads);
  }, [leadSearch, leadFilterStatus, leadFilterCaller, leadFilterSource]);

  const loadAuditLogs = useCallback(async (superRole: boolean) => {
    if (!superRole) return;
    const qs = new URLSearchParams();
    if (auditUserId) qs.set('user_id', auditUserId);
    if (auditAction !== 'ALL') qs.set('action', auditAction);
    if (auditFrom) qs.set('from', auditFrom);
    if (auditTo) qs.set('to', auditTo);

    const res = await workspaceFetch<{ logs: any[] }>(`/api/superadmin/audit-logs?${qs.toString()}`);
    setAuditLogs(res.logs);
  }, [auditUserId, auditAction, auditFrom, auditTo]);

  const loadAll = useCallback(async () => {
    try {
      const me = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/me');
      if (me.must_change_pin || me.user.must_change_pin) {
        navigate('/workspace/login?setup=1&next=/workspace/admin', { replace: true });
        return;
      }
      if (me.user.role === 'CALLER') {
        navigate('/workspace/dialer', { replace: true });
        return;
      }
      setUser(me.user);
      const superRole = me.user.role === 'SUPERADMIN';

      const [ovRes, teamRes, handoffRes] = await Promise.all([
        workspaceFetch<OverviewData>('/api/admin/overview'),
        workspaceFetch<{ users: WorkspaceUser[] }>('/api/admin/team'),
        workspaceFetch<{ handoffs: WorkspaceLead[] }>('/api/admin/handoffs'),
      ]);

      setOverview(ovRes);
      setTeam(teamRes.users);
      setHandoffs(handoffRes.handoffs);

      // Background auto-sync to Google Calendar if already connected cleanly via OAuth session
      if (superRole && ovRes.pool_runway && isGoogleCalendarConnected()) {
        void syncRunwayReminderToGoogleCalendar(ovRes.pool_runway, { interactive: false }).catch(() => {});
      }

      await Promise.all([loadGlobalLeads(superRole), loadAuditLogs(superRole)]);

      const callers = teamRes.users.filter((u) => u.role === 'CALLER');
      if (callers.length > 0 && !selectedCallerId) {
        setSelectedCallerId(callers[0].id);
      }
      if (callers.length > 0 && !bulkTargetCaller) {
        setBulkTargetCaller(callers[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        navigate('/workspace/login?next=/workspace/admin', { replace: true });
      } else {
        toast.error('Failed to load workspace command data.');
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, selectedCallerId, bulkTargetCaller, loadGlobalLeads, loadAuditLogs]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Trigger automatic 8:30 AM IST drip check if Command Center stays open across 8:30 AM
  useEffect(() => {
    const now = new Date();
    if (!isWorkingDayIst(now)) return;
    const { hour, minute, dateStr } = getIstParts(now);
    if (hour > 8 || (hour === 8 && minute >= 30)) return;
    const targetMs = new Date(`${dateStr}T08:30:02.000+05:30`).getTime();
    const delayMs = targetMs - now.getTime();
    if (delayMs <= 0) return;

    const timer = window.setTimeout(() => {
      toast.info('8:30 AM IST reached — triggering automated daily lead drip.');
      loadAll();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const loadStatementAndAttendance = useCallback(async () => {
    if (!isSuperadmin || !selectedCallerId || !statementMonth) return;
    try {
      const [stmtData, attData] = await Promise.all([
        workspaceFetch<Doc6Statement>(
          `/api/admin/statements/${selectedCallerId}?month=${statementMonth}`
        ),
        workspaceFetch<{ attendance: AttendanceRecord[] }>(
          `/api/superadmin/attendance?user_id=${selectedCallerId}&month=${statementMonth}`
        ),
      ]);
      setStatement(stmtData);
      setSelectedMilestones(stmtData.milestones.filter((m) => m.payout_status === 'UNPAID').map((m) => m.id));
      setStatementType(
        stmtData.compensation.is_fifth_of_month
          ? 'SALARY_PLUS_COMMISSION'
          : stmtData.caller.payout_cycle === 'MONTHLY'
          ? 'MONTHLY'
          : 'WEEKLY'
      );
      setAttendanceRows(attData.attendance);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to generate Doc 6 statement.');
    }
  }, [isSuperadmin, selectedCallerId, statementMonth]);

  useEffect(() => {
    if (tab === 'ledger' && isSuperadmin) {
      loadStatementAndAttendance();
    }
  }, [tab, isSuperadmin, loadStatementAndAttendance]);

  const handleSyncGoogleCalendar = async () => {
    if (!overview?.pool_runway) return;
    setCalendarSyncBusy(true);
    try {
      const res = await syncRunwayReminderToGoogleCalendar(overview.pool_runway, {
        interactive: true,
        ownerEmail: 'ashleyghose28@gmail.com',
      });
      if (res.synced) {
        toast.success(`Synced pool refill reminder (${overview.pool_runway.refillReminderDateIst}) to ashleyghose28@gmail.com Calendar.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google Calendar sync failed.');
    } finally {
      setCalendarSyncBusy(false);
    }
  };

  const handleManualDrip = async () => {
    try {
      const res = await workspaceFetch<{ leadsAssignedCount: number; runDateIst: string }>(
        '/api/admin/drip/run',
        { method: 'POST', body: JSON.stringify({ allow_holiday_manual: true }) }
      );
      toast.success(`Manual drip complete (${res.runDateIst}): assigned ${res.leadsAssignedCount} leads.`);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Manual drip failed.');
    }
  };

  const handleSpotCheck = async () => {
    try {
      const res = await workspaceFetch<{ audit_date_ist: string; samples: any[] }>('/api/admin/audit/spot-check');
      setSpotCheckData(res);
    } catch {
      toast.error('Unable to run Spot-Check Audit.');
    }
  };

  const handleToggleVerifiedHandoff = async (lead: WorkspaceLead) => {
    try {
      const nextVal = lead.is_verified_handoff === false;
      await workspaceFetch(`/api/superadmin/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified_handoff: nextVal }),
      });
      toast.success(nextVal ? `Verified ${lead.reference_code} handoff` : `Disqualified ${lead.reference_code} from base slab count`);
      loadAll();
      if (tab === 'ledger') loadStatementAndAttendance();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Override failed.');
    }
  };

  const handleSaveDealValue = async (e: FormEvent) => {
    e.preventDefault();
    if (!dealModalLead) return;
    try {
      const res = await workspaceFetch<{ commission_floor_note: string }>(
        `/api/admin/leads/${dealModalLead.id}/deal`,
        {
          method: 'PATCH',
          body: JSON.stringify({ deal_value: Number(dealValueInput) || 0 }),
        }
      );
      toast.success(res.commission_floor_note);
      await loadAll();
      setDealModalLead((prev) => (prev ? { ...prev, deal_value: Number(dealValueInput) || 0 } : null));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed updating deal value.');
    }
  };

  const handleRecordMilestone = async (e: FormEvent) => {
    e.preventDefault();
    if (!dealModalLead) return;
    try {
      const res = await workspaceFetch<{ floor_applied_zero_commission: boolean }>(
        `/api/admin/leads/${dealModalLead.id}/milestones`,
        {
          method: 'POST',
          body: JSON.stringify({
            stage: msStage,
            amount_cleared: Number(msAmount),
            utr_ref: msUtr,
            payout_status: msStatus,
          }),
        }
      );
      toast.success(
        res.floor_applied_zero_commission
          ? 'Milestone recorded (0% commission applied: deal below ₹3,000 floor).'
          : 'Milestone cleared & 20% commission accrued.'
      );
      setMsAmount('');
      setMsUtr('');
      await loadAll();
      setDealModalLead(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed recording milestone.');
    }
  };

  const handleSettlePayouts = async () => {
    if (!statement || selectedMilestones.length === 0) return;
    try {
      const res = await workspaceFetch<{ payout_statement_id: string; settled_count: number }>(
        '/api/admin/payouts/settle',
        {
          method: 'POST',
          body: JSON.stringify({
            caller_id: statement.caller.id,
            milestone_ids: selectedMilestones,
          }),
        }
      );
      toast.success(`Settled ${res.settled_count} milestone(s) under ${res.payout_statement_id}`);
      loadStatementAndAttendance();
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed settling milestones.');
    }
  };

  const handleAttendanceStatusChange = async (attId: string, nextStatus: AttendanceRecord['status']) => {
    try {
      await workspaceFetch(`/api/superadmin/attendance/${attId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, reason: 'Superadmin override' }),
      });
      toast.success(`Updated attendance to ${nextStatus}`);
      loadStatementAndAttendance();
      loadAuditLogs(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Attendance override failed.');
    }
  };

  const handleUpsertAttendance = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCallerId || !overrideDate) return;
    try {
      await workspaceFetch('/api/superadmin/attendance/override', {
        method: 'POST',
        body: JSON.stringify({
          user_id: selectedCallerId,
          work_date_ist: overrideDate,
          status: overrideStatus,
          reason: overrideReason || 'Approved leave / technical outage adjustment',
        }),
      });
      toast.success(`Attendance set to ${overrideStatus} for ${overrideDate}`);
      setOverrideDate('');
      setOverrideReason('');
      loadStatementAndAttendance();
      loadAuditLogs(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed setting date attendance.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await workspaceFetch<{ user: WorkspaceUser; issued_temp_pin: string }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          ...newUser,
          daily_quota: Number(newUser.daily_quota) || 40,
        }),
      });
      toast.success(
        `Registered ${res.user.name}. Temp PIN: ${res.issued_temp_pin} (forced change on first login)`
      );
      setNewUser({
        name: '',
        mobile_number: '',
        role: 'CALLER',
        temp_pin: '',
        payout_cycle: 'WEEKLY',
        payout_destination_masked: '',
        daily_quota: 40,
      });
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed creating user.');
    }
  };

  const handlePatchUser = async (target: WorkspaceUser, payload: Record<string, any>, successMsg: string) => {
    try {
      await workspaceFetch(`/api/superadmin/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast.success(successMsg);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed updating user.');
    }
  };

  const handleDeleteUser = async (member: WorkspaceUser) => {
    if (
      !window.confirm(
        `Permanently remove "${member.name}" (+91 ${member.mobile_number})? Untouched NEW leads assigned to them will return to the Master Pool.`
      )
    ) {
      return;
    }
    try {
      const res = await workspaceFetch<{ deleted: boolean; returned_to_pool_count: number }>(
        `/api/superadmin/users/${member.id}`,
        { method: 'DELETE' }
      );
      toast.success(
        res.returned_to_pool_count > 0
          ? `Removed ${member.name}; returned ${res.returned_to_pool_count} untouched lead(s) to Master Pool.`
          : `Removed ${member.name}`
      );
      if (selectedCallerId === member.id) setSelectedCallerId('');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed removing employee.');
    }
  };

  const handleSaveEditedUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUserModal) return;
    try {
      await workspaceFetch(`/api/superadmin/users/${editUserModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editUserModal.name,
          mobile_number: editUserModal.mobile_number,
          role: editUserModal.role,
          daily_quota: Number(editUserModal.daily_quota) || 40,
          payout_cycle: editUserModal.payout_cycle,
          payout_destination_masked: editUserModal.payout_destination_masked || null,
        }),
      });
      toast.success(`Updated profile for ${editUserModal.name}`);
      setEditUserModal(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed saving user profile.');
    }
  };

  const handleAddSingleLead = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await workspaceFetch<{ lead: WorkspaceLead }>('/api/superadmin/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...newLead,
          assigned_to: newLead.assigned_to || null,
        }),
      });
      toast.success(`Added ${res.lead.reference_code} (${res.lead.business_name})`);
      setNewLead({
        business_name: '',
        contact_person: '',
        phone_number: '',
        city: 'Mumbai',
        category: 'Local Business',
        estimated_budget: '',
        notes: '',
        assigned_to: '',
        is_canary: false,
      });
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed adding lead.');
    }
  };

  const handleSaveEditedLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!editLeadModal) return;
    try {
      await workspaceFetch(`/api/superadmin/leads/${editLeadModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          business_name: editLeadModal.business_name,
          contact_person: editLeadModal.contact_person,
          phone_number: editLeadModal.phone_number,
          city: editLeadModal.city,
          category: editLeadModal.category,
          status: editLeadModal.status,
          service_pitched: editLeadModal.service_pitched,
          service_variant: editLeadModal.service_variant,
          notes: editLeadModal.notes,
          assigned_to: editLeadModal.assigned_to || null,
          is_verified_handoff: editLeadModal.is_verified_handoff !== false,
          is_canary: Boolean(editLeadModal.is_canary),
        }),
      });
      toast.success(`Override saved for ${editLeadModal.reference_code}`);
      setEditLeadModal(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed saving lead override.');
    }
  };

  const handleDeleteLead = async (lead: WorkspaceLead) => {
    if (!window.confirm(`Permanently delete ${lead.reference_code} (${lead.business_name})?`)) return;
    try {
      await workspaceFetch(`/api/superadmin/leads/${lead.id}`, { method: 'DELETE' });
      toast.success(`Deleted ${lead.reference_code}`);
      setEditLeadModal(null);
      setSelectedLeadIds((prev) => prev.filter((id) => id !== lead.id));
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Delete failed.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedLeadIds.length === 0) return;
    if (!window.confirm(`Permanently delete ${selectedLeadIds.length} selected lead(s)?`)) return;
    try {
      const res = await workspaceFetch<{ deleted_count: number }>('/api/superadmin/leads/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ lead_ids: selectedLeadIds }),
      });
      toast.success(`Deleted ${res.deleted_count} lead(s) permanently`);
      setSelectedLeadIds([]);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Bulk delete failed.');
    }
  };

  const handleBulkReassign = async (returnToPool: boolean) => {
    if (selectedLeadIds.length === 0) return;
    try {
      const res = await workspaceFetch<{ updated_count: number; returned_to_pool: boolean }>(
        '/api/superadmin/leads/bulk-reassign',
        {
          method: 'POST',
          body: JSON.stringify({
            lead_ids: selectedLeadIds,
            return_to_pool: returnToPool,
            assigned_to: returnToPool ? null : bulkTargetCaller || null,
          }),
        }
      );
      toast.success(
        res.returned_to_pool
          ? `Returned ${res.updated_count} lead(s) to unassigned pool`
          : `Reassigned ${res.updated_count} lead(s) successfully`
      );
      setSelectedLeadIds([]);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Bulk reassignment failed.');
    }
  };

  const handleImportCsv = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await workspaceFetch<{
        imported_count: number;
        duplicate_count: number;
        invalid_count: number;
      }>('/api/admin/leads/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csv_text: csvText, mark_canary: isSuperadmin ? markCanary : false }),
      });
      toast.success(
        `Imported ${res.imported_count} lead(s) into Master Pool (${res.duplicate_count} duplicate(s), ${res.invalid_count} invalid skipped).`
      );
      setCsvText('');
      setMarkCanary(false);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'CSV import failed.');
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  // Strict anti-flash guard: never render any admin DOM until auth verifies SUPERADMIN or ADMIN
  if (loading || !user) {
    return (
      <WorkspaceShell title="Verifying Access">
        <div className="min-h-[75vh] flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      user={user}
      title={isSuperadmin ? 'Superadmin Command Center' : 'Operations Admin View'}
      subtitle="DocuReady Dev CRM • Global Lead Controls, 8:30 AM Drip Engine & Payout Ledger"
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
              onClick={() => setTab('handoffs')}
              className="hover:text-[#0176D3] font-medium"
            >
              Hot Handoffs
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setTab('pool')}
              className="hover:text-[#0176D3] font-medium"
            >
              Lead Pool
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setTab('docs')}
              className="hover:text-[#0176D3] font-medium"
            >
              Documents
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-[#706E6B]">Superadmin Private Console</span>
            {isSuperadmin && (
              <>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => {
                    setResetPhrase('');
                    setResetPin('');
                    setShowFactoryResetModal(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Workspace</span>
                </button>
              </>
            )}
          </div>
        </div>
      }
      searchValue={adminSearch}
      onSearchChange={setAdminSearch}
      popOutSearch={true}
      searchPlaceholder="Search DR-1020, 1020, name, or phone..."
      searchResults={(() => {
        const raw = adminSearch.trim();
        if (!raw) return null;
        const q = raw.toLowerCase();
        const digits = raw.replace(/\D/g, '');
        const matchedLeads = allLeads
          .filter((l) => {
            const ref = (l.reference_code || '').toLowerCase();
            const phone = (l.phone_number || '').replace(/\D/g, '');
            return (
              ref.includes(q) ||
              (digits.length >= 2 && ref.includes(digits)) ||
              (digits.length >= 3 && phone.includes(digits)) ||
              (l.business_name || '').toLowerCase().includes(q) ||
              (l.contact_person || '').toLowerCase().includes(q) ||
              (l.city || '').toLowerCase().includes(q) ||
              (l.notes || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8);
        const matchedTeam = team
          .filter((u) => {
            const mob = (u.mobile_number || '').replace(/\D/g, '');
            return (
              u.name.toLowerCase().includes(q) ||
              (digits.length >= 3 && mob.includes(digits))
            );
          })
          .slice(0, 4);

        return (
          <div className="bg-white max-h-[60vh] overflow-y-auto divide-y divide-[#E5E7EB]">
            {matchedLeads.length === 0 && matchedTeam.length === 0 ? (
              <div className="p-3 text-xs text-[#5C6773]">No matching leads or employees for "{raw}".</div>
            ) : (
              <>
                {matchedLeads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setAdminSearch('');
                      if (isSuperadmin) {
                        setLeadSearch(l.reference_code);
                        setTab('pool');
                        setEditLeadModal(l);
                      } else {
                        setTab('handoffs');
                      }
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#F3F6FA] flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#0176D3] mr-1.5">{l.reference_code}</span>
                      <span className="font-medium text-[#181818]">{l.business_name}</span>
                      <p className="text-[11px] text-[#5C6773] truncate">
                        {l.contact_person} • +91 {l.phone_number} • {l.city}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#0176D3] text-[10px] font-medium shrink-0">
                      {l.status}
                    </span>
                  </button>
                ))}
                {matchedTeam.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setAdminSearch('');
                      setTab('team');
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#F3F6FA] flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div>
                      <span className="font-medium text-[#181818]">{u.name}</span>
                      <span className="text-[11px] text-[#5C6773] ml-2">+91 {u.mobile_number}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-medium">
                      {u.role}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        );
      })()}
      navBar={
        <nav className="flex items-center gap-1 text-xs font-medium print:hidden">
          {[
            { id: 'handoffs', label: 'Hot Handoffs Feed', icon: Zap, show: true },
            { id: 'pool', label: 'Master Lead Pool & Importer', icon: Upload, show: isSuperadmin },
            { id: 'ledger', label: 'Ledger, Attendance & Doc 6', icon: FileSpreadsheet, show: isSuperadmin },
            { id: 'team', label: isSuperadmin ? 'Employees, Quotas & PINs' : 'Team Directory', icon: Users, show: true },
            { id: 'audit', label: 'Searchable Audit Trail', icon: Activity, show: isSuperadmin },
            { id: 'applications', label: 'Applications', icon: UserCheck, show: isSuperadmin },
            { id: 'assessments', label: 'Assessments', icon: Award, show: isSuperadmin },
            { id: 'docs', label: 'Documents', icon: FileText, show: isSuperadmin },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#0176D3] text-[#0176D3] font-semibold bg-[#EEF4FF]/40'
                      : 'border-transparent text-[#444444] hover:text-[#181818] hover:bg-[#F3F6FA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </nav>
      }
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSpotCheck}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] text-xs font-medium text-[#444444] transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-amber-600" />
            <span>Spot-Check Audit</span>
          </button>
          {isSuperadmin && (
            <button
              type="button"
              onClick={handleManualDrip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0176D3] hover:bg-[#014486] text-white text-xs font-medium transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Manual Drip Now</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Clickable Overview KPI Bar */}
        {overview && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 print:hidden">
            <button
              type="button"
              onClick={() => isSuperadmin && setTab('pool')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Master Pool Free</p>
              <p className="mt-1 text-2xl font-semibold text-[#181818] tabular-nums">{overview.unassigned_pool}</p>
            </button>
            <button
              type="button"
              onClick={() => isSuperadmin && setTab('pool')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Dripped Today</p>
              <p className="mt-1 text-2xl font-semibold text-[#0176D3] tabular-nums">{overview.dripped_today}</p>
            </button>
            <button
              type="button"
              onClick={() => setTab('handoffs')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Hot Handoffs</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">{overview.hot_handoffs_active}</p>
            </button>
            <button
              type="button"
              onClick={() => setTab('team')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Active BDEs</p>
              <p className="mt-1 text-2xl font-semibold text-[#181818] tabular-nums">{overview.active_callers}</p>
            </button>
            <button
              type="button"
              onClick={() => isSuperadmin && setTab('ledger')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Cleared Revenue</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                ₹{overview.total_revenue_cleared.toLocaleString('en-IN')}
              </p>
            </button>
            <button
              type="button"
              onClick={() => isSuperadmin && setTab('ledger')}
              className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-medium text-[#5C6773]">Unpaid Comm.</p>
              <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
                ₹{overview.unpaid_commission.toLocaleString('en-IN')}
              </p>
            </button>
          </div>
        )}

        {/* Company Daily Floor Target (N BDEs × ₹10,000) */}
        {overview?.daily_floor && (() => {
          const df = overview.daily_floor;
          const pct = df.total_company_target > 0 ? Math.round((df.total_revenue_today / df.total_company_target) * 100) : 0;
          const clamped = Math.min(100, Math.max(0, pct));
          const overdrive = Math.max(0, df.total_revenue_today - df.total_company_target);
          return (
            <div className="bg-white border border-[#D8DDE6] rounded p-4 space-y-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#181818]">
                      Company Daily Sales Target ({df.active_bdes} Active BDE{df.active_bdes === 1 ? '' : 's'} &times; ₹10,000)
                    </h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EEF4FF] text-[#0176D3] border border-[#B0C4DF]">
                      {pct}% TODAY
                    </span>
                    {overdrive > 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        OVERDRIVE +₹{overdrive.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#5C6773] mt-0.5 tabular-nums">
                    Total Cleared Today: <strong className="text-[#181818]">₹{df.total_revenue_today.toLocaleString('en-IN')}</strong> /{' '}
                    <strong>₹{df.total_company_target.toLocaleString('en-IN')}</strong> company target
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => isSuperadmin && setTab('ledger')}
                  className="px-3 py-1.5 rounded bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] text-xs font-medium text-[#0176D3]"
                >
                  Record Client Milestone
                </button>
              </div>

              <div className="h-2.5 w-full rounded-full bg-[#EEF1F6] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${pct >= 100 ? 'bg-emerald-600' : 'bg-[#0176D3]'}`}
                  style={{ width: `${clamped}%` }}
                />
              </div>

              {df.per_bde.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                  {df.per_bde.map((b) => {
                    const bPct = Math.round((b.revenue_today / b.target) * 100);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setTab('team')}
                        className="text-left p-2.5 bg-[#F9FAFB] hover:bg-[#EEF4FF] border border-[#E5E7EB] rounded transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-[#181818]">
                          <span>{b.name}</span>
                          <span className="tabular-nums text-[#0176D3]">{bPct}%</span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#5C6773] tabular-nums">
                          ₹{b.revenue_today.toLocaleString('en-IN')} / ₹{b.target.toLocaleString('en-IN')} ({b.deals_today} deal{b.deals_today === 1 ? '' : 's'})
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Superadmin-Only Pool Runway & Google Calendar Refill Alert Card */}
        {isSuperadmin && overview?.pool_runway && (
          <div className="bg-white border border-gray-200 rounded-lg p-5  space-y-4 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-gray-900">
                      8:30 AM IST Auto-Drip Runway &amp; Google Calendar Refill Alert
                    </h2>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 border border-gray-200 text-slate-700">
                      ashleyghose28@gmail.com
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {overview.pool_runway.unassignedPoolCount} pool leads ÷ ({overview.pool_runway.activeBdeCount} active BDE ×{' '}
                    {overview.pool_runway.totalDailyQuota} leads/day capacity) ={' '}
                    <span className="font-bold text-gray-900">
                      {overview.pool_runway.daysRemaining} working day{overview.pool_runway.daysRemaining === 1 ? '' : 's'} remaining
                    </span>
                    {overview.pool_runway.depletionDateIst ? (
                      <>
                        {' '}• Pool finishes after <span className="font-bold text-amber-700">{overview.pool_runway.depletionDateIst}</span> (8:30 AM IST drip, zero shared numbers across BDEs).
                      </>
                    ) : (
                      <> • Master pool is currently empty — add leads or upload a CSV to start the 8:30 AM IST auto-drip.</>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={overview.pool_runway.googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-2xs"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Add Reminder in Google Calendar</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => overview.pool_runway && downloadRunwayIcsFile(overview.pool_runway)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-xs font-semibold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.ics Alert</span>
                </button>
                {gcalClientConfigured && (
                  <button
                    type="button"
                    disabled={calendarSyncBusy}
                    onClick={handleSyncGoogleCalendar}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${calendarSyncBusy ? 'animate-spin' : ''}`} />
                    <span>{isGoogleCalendarConnected() ? 'Synced with Calendar API' : 'Auto-Sync Calendar API'}</span>
                  </button>
                )}
              </div>
            </div>

            {overview.pool_runway.perDaySchedule.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowRunwayDetails((v) => !v)}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  {showRunwayDetails
                    ? 'Hide Day-by-Day 8:30 AM Drip Forecast'
                    : `View Day-by-Day 8:30 AM Drip Forecast (${overview.pool_runway.perDaySchedule.length} days)`}
                </button>
                {showRunwayDetails && (
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 text-xs">
                    {overview.pool_runway.perDaySchedule.slice(0, 12).map((day, idx) => (
                      <div key={day.dateIst} className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                        <div className="font-semibold text-slate-800">
                          Day {idx + 1} • {day.dateIst}
                        </div>
                        <div className="text-gray-500 mt-0.5 tabular-nums">
                          -{day.assignedCount} dripped → {day.remainingAfter} left
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1: HOT HANDOFFS LIVE FEED + HANDOFF VERIFICATION TOGGLE       */}
        {/* ================================================================= */}
        {tab === 'handoffs' && (
          <div className="space-y-4">
            {(() => {
              const q = adminSearch.trim().toLowerCase();
              const visibleHandoffs = q
                ? handoffs.filter(
                    (h) =>
                      h.business_name.toLowerCase().includes(q) ||
                      h.reference_code.toLowerCase().includes(q) ||
                      (h.contact_person || '').toLowerCase().includes(q) ||
                      (h.assignee?.name || '').toLowerCase().includes(q)
                  )
                : handoffs;
              return visibleHandoffs.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-lg p-10 text-center text-sm text-gray-500 shadow-2xs">
                No hot handoffs routed yet.
              </div>
            ) : (
              visibleHandoffs.map((h) => {
                const vMeta = VARIANT_OPTIONS.find((v) => v.key === h.service_variant);
                const verified = h.is_verified_handoff !== false;
                return (
                  <div
                    key={h.id}
                    className="bg-white border border-gray-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 "
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          {h.reference_code}
                        </span>
                        <span
                          className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded border ${
                            h.status === 'HIGH_TICKET_GROUP'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : h.status === 'CLOSED_WON'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          {h.status}
                        </span>
                        {vMeta && (
                          <span className="text-[11px] font-semibold bg-slate-100 border border-gray-200 text-slate-800 px-2.5 py-0.5 rounded">
                            {vMeta.label} ({vMeta.priceRange})
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            verified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {verified ? 'VERIFIED FOR SLAB' : 'DISQUALIFIED HANDOFF'}
                        </span>
                        {isSuperadmin && h.is_canary && (
                          <span className="text-[11px] font-bold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded">
                            CANARY TRAP
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-gray-900">{h.business_name}</h3>
                      <p className="text-xs text-gray-500">
                        {h.contact_person} (+91 {h.phone_number}) • {h.city} • Caller:{' '}
                        <span className="text-gray-900 font-semibold">{h.assignee?.name || 'Unassigned'}</span>
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 text-xs">
                        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                          <span className="text-gray-500 block text-[10px] uppercase font-semibold">Mockup Direction</span>
                          <span className="text-slate-800">{h.mockup_direction || 'Unspecified'}</span>
                        </div>
                        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                          <span className="text-gray-500 block text-[10px] uppercase font-semibold">Review Window</span>
                          <span className="text-slate-800">{h.review_window || 'Pending'}</span>
                        </div>
                        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                          <span className="text-gray-500 block text-[10px] uppercase font-semibold">Pre-Call Notes</span>
                          <span className="text-slate-800">{h.notes || 'None'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                      <div className="text-left lg:text-right bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">Deal / Collected</div>
                        <div className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">
                          ₹{h.deal_value.toLocaleString('en-IN')} /{' '}
                          <span className="text-emerald-700">₹{h.collected_amount.toLocaleString('en-IN')}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {h.whatsapp_url && (
                          <a
                            href={h.whatsapp_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold shadow-2xs"
                          >
                            <span>WhatsApp</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {isSuperadmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleVerifiedHandoff(h)}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold ${
                                verified
                                  ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {verified ? <ShieldX className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                              <span>{verified ? 'Disqualify' : 'Re-Verify'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setDealModalLead(h);
                                setDealValueInput(String(h.deal_value || ''));
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-xs font-semibold text-slate-800 shadow-2xs"
                            >
                              <IndianRupee className="w-3.5 h-3.5 text-amber-600" />
                              <span>Deal</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            );
            })()}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: SUPERADMIN MASTER POOL, ADD LEAD & CSV IMPORTER            */}
        {/* ================================================================= */}
        {tab === 'pool' && isSuperadmin && (
          <div className="space-y-6">
            {/* Add Single Lead Form (Superadmin Only) */}
            <form
              onSubmit={handleAddSingleLead}
              className="bg-white border border-gray-200 rounded-lg p-5 space-y-4 "
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-gray-900">Add Single Lead to Pool / BDE</h3>
                </div>
                <span className="text-xs text-gray-500">Duplicates automatically rejected across all stored numbers</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  required
                  value={newLead.business_name}
                  onChange={(e) => setNewLead((l) => ({ ...l, business_name: e.target.value }))}
                  placeholder="Business Name *"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                />
                <input
                  required
                  value={newLead.contact_person}
                  onChange={(e) => setNewLead((l) => ({ ...l, contact_person: e.target.value }))}
                  placeholder="Contact Person *"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                />
                <input
                  required
                  maxLength={14}
                  value={newLead.phone_number}
                  onChange={(e) => setNewLead((l) => ({ ...l, phone_number: e.target.value }))}
                  placeholder="10-Digit Phone *"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums focus:outline-none"
                />
                <input
                  value={newLead.city}
                  onChange={(e) => setNewLead((l) => ({ ...l, city: e.target.value }))}
                  placeholder="City"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                />
                <input
                  value={newLead.category}
                  onChange={(e) => setNewLead((l) => ({ ...l, category: e.target.value }))}
                  placeholder="Category"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                />
                <input
                  value={newLead.estimated_budget}
                  onChange={(e) => setNewLead((l) => ({ ...l, estimated_budget: e.target.value }))}
                  placeholder="Est. Budget (e.g. ₹18,000)"
                  className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                />
                <select
                  value={newLead.assigned_to}
                  onChange={(e) => setNewLead((l) => ({ ...l, assigned_to: e.target.value }))}
                  className="bg-gray-50 border border-gray-200 focus:bg-white rounded-xl px-3 py-2 text-xs text-gray-900"
                >
                  <option value="">Store in Master Pool (8:30 AM Auto-Drip)</option>
                  {team
                    .filter((u) => u.role === 'CALLER')
                    .map((c) => (
                      <option key={c.id} value={c.id}>Assign Now → {c.name}</option>
                    ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold transition-colors"
                >
                  Add Lead
                </button>
              </div>
            </form>

            {/* Bulk CSV Importer */}
            <form
              onSubmit={handleImportCsv}
              className="bg-white border border-gray-200 rounded-lg p-5 space-y-4 "
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Bulk CSV Lead Importer (Into Master Pool)</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Headers: <code className="bg-slate-100 px-1 py-0.5 rounded">business_name,contact_person,phone_number,city,category,estimated_budget</code>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCsvText(
                        'business_name,contact_person,phone_number,city,category,estimated_budget\n' +
                          'Shree Krupa Packers,Manoj Verma,9821004411,Thane,Logistics,₹45,000\n' +
                          'Nectar Crust Bakery,Neha Shah,9821004412,Bandra,Bakery,₹5,499'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Load Sample CSV
                  </button>
                  <label className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-slate-800 cursor-pointer hover:bg-gray-50">
                    <span>Upload .CSV</span>
                    <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <textarea
                rows={4}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV lines here..."
                className="w-full bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl p-3 font-mono text-xs text-slate-800 focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-amber-800 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={markCanary}
                    onChange={(e) => setMarkCanary(e.target.checked)}
                    className="accent-amber-600"
                  />
                  <span>Flag imported numbers as hidden anti-theft Canary Trap (Superadmin only)</span>
                </label>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold "
                >
                  Import Into Master Pool
                </button>
              </div>
            </form>

            {/* Unmasked Global Lead Manager */}
            <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4 ">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-gray-900">
                  Unmasked Global Lead Manager ({allLeads.length} shown)
                </h3>
                <button
                  type="button"
                  onClick={() => loadGlobalLeads(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-slate-100 border border-gray-200 text-xs font-semibold text-slate-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Apply Search &amp; Filters</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex items-center bg-gray-50 border border-gray-200 focus-within:bg-white focus-within:border-emerald-600 rounded-xl px-3">
                  <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                  <input
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Search business, DR-code, phone..."
                    className="w-full bg-transparent py-2 text-xs text-gray-900 placeholder-slate-400 focus:outline-none"
                  />
                </div>
                <select
                  value={leadFilterStatus}
                  onChange={(e) => setLeadFilterStatus(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                >
                  <option value="ALL">All Statuses</option>
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
                <select
                  value={leadFilterCaller}
                  onChange={(e) => setLeadFilterCaller(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                >
                  <option value="ALL">All Assignees + Pool</option>
                  <option value="POOL">Unassigned Pool Only</option>
                  {team
                    .filter((u) => u.role === 'CALLER')
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
                <select
                  value={leadFilterSource}
                  onChange={(e) => setLeadFilterSource(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                >
                  <option value="ALL">All Sources</option>
                  <option value="DRIP_POOL">DRIP_POOL</option>
                  <option value="SELF_SOURCED">SELF_SOURCED</option>
                </select>
              </div>

              {/* Bulk Reassign / Delete Bar */}
              {selectedLeadIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs">
                  <span className="font-bold text-emerald-900">{selectedLeadIds.length} lead(s) selected</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bulkTargetCaller}
                      onChange={(e) => setBulkTargetCaller(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-900"
                    >
                      {team
                        .filter((u) => u.role === 'CALLER')
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleBulkReassign(false)}
                      className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white font-bold"
                    >
                      Reassign to Caller
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkReassign(true)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-amber-800 font-semibold hover:bg-gray-50"
                    >
                      Return to Master Pool
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDelete}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold"
                    >
                      Delete Selected
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                      <th className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={allLeads.length > 0 && selectedLeadIds.length === allLeads.length}
                          onChange={(e) =>
                            setSelectedLeadIds(e.target.checked ? allLeads.map((l) => l.id) : [])
                          }
                          className="accent-emerald-600"
                        />
                      </th>
                      <th className="py-2.5 pr-4">Ref</th>
                      <th className="py-2.5 pr-4">Business</th>
                      <th className="py-2.5 pr-4">Unmasked Phone</th>
                      <th className="py-2.5 pr-4">Assignee</th>
                      <th className="py-2.5 pr-4">Status / Variant</th>
                      <th className="py-2.5">Overrides</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {allLeads.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-gray-500">
                          Master Pool and workspace have no leads yet. Add a single lead above or upload a CSV batch.
                        </td>
                      </tr>
                    ) : (
                      allLeads.map((l) => (
                        <tr key={l.id} className="hover:bg-gray-50/80">
                          <td className="py-2.5 pr-3">
                            <input
                              type="checkbox"
                              checked={selectedLeadIds.includes(l.id)}
                              onChange={(e) =>
                                setSelectedLeadIds((prev) =>
                                  e.target.checked ? [...prev, l.id] : prev.filter((id) => id !== l.id)
                                )
                              }
                              className="accent-emerald-600"
                            />
                          </td>
                          <td className="py-2.5 pr-4 font-mono font-semibold text-emerald-700">
                            {l.reference_code}
                            {l.is_canary && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold">
                                <ShieldAlert className="w-3 h-3" />
                                CANARY
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-4">
                            <div className="font-semibold text-gray-900">{l.business_name}</div>
                            <div className="text-gray-500">
                              {l.contact_person} • {l.city} ({l.source})
                            </div>
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-slate-800">+91 {l.phone_number}</td>
                          <td className="py-2.5 pr-4 text-slate-700">{l.assignee?.name || 'Master Pool'}</td>
                          <td className="py-2.5 pr-4">
                            <span className="font-mono text-slate-800">{l.status}</span>
                            {l.service_variant && (
                              <span className="block text-[10px] text-gray-500">{l.service_variant}</span>
                            )}
                          </td>
                          <td className="py-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditLeadModal(l)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-gray-200 text-slate-700 hover:text-slate-950 hover:bg-gray-50 text-[11px] font-semibold"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(l)}
                              aria-label={`Delete ${l.reference_code}`}
                              className="p-1.5 rounded bg-red-50 border border-red-200 text-red-600 hover:bg-red-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: LEDGER, ATTENDANCE OVERRIDES & DOC 6 STATEMENT (SUPERADMIN) */}
        {/* ================================================================= */}
        {tab === 'ledger' && isSuperadmin && (
          <div className="space-y-6">
            <div className="bg-white border border-gray-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4  print:hidden">
              <div className="flex flex-wrap items-end gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                    Select Caller / BDE
                  </label>
                  <select
                    value={selectedCallerId}
                    onChange={(e) => setSelectedCallerId(e.target.value)}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-xs text-gray-900"
                  >
                    {team
                      .filter((u) => u.role === 'CALLER')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.payout_cycle})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                    Statement Month (IST)
                  </label>
                  <input
                    type="month"
                    value={statementMonth}
                    onChange={(e) => setStatementMonth(e.target.value)}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={selectedMilestones.length === 0}
                  onClick={handleSettlePayouts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 disabled:opacity-40 text-white text-xs font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark Selected Settled ({selectedMilestones.length})</span>
                </button>
                <button
                  type="button"
                  disabled={!statement}
                  onClick={() =>
                    statement &&
                    printDoc6Statement(statement, allLeads, {
                      statementType,
                      selectedMilestoneIds: selectedMilestones,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-gray-50 disabled:opacity-50 border border-gray-200 text-xs font-semibold text-slate-800"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Doc 6 Statement</span>
                </button>
              </div>
            </div>

            {statement && (() => {
              const includeBaseSalary =
                statementType === 'SALARY_ONLY' || statementType === 'SALARY_PLUS_COMMISSION';
              const includeCommission = statementType !== 'SALARY_ONLY';
              const unpaidPool = statement.milestones.filter((m) => m.payout_status === 'UNPAID');
              const selectedCommissionTotal = includeCommission
                ? statement.milestones
                    .filter((m) => selectedMilestones.includes(m.id))
                    .reduce((s, m) => s + Number(m.commission_amount || 0), 0)
                : 0;
              const includedBaseAmount = includeBaseSalary
                ? statement.compensation.base_salary_slab
                : 0;
              const liveNetPayable = Math.max(0, includedBaseAmount + selectedCommissionTotal);

              return (
              <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6 ">
                {/* Statement Type & Commission Pool Controls */}
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      Statement Type {!statement.compensation.is_fifth_of_month ? '• Non-5th Day (Commission-Only Default)' : '• 5th of Month (Salary Day)'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'WEEKLY', label: 'Weekly Commission' },
                          { id: 'MONTHLY', label: 'Monthly Commission' },
                          { id: 'SALARY_ONLY', label: 'Salary Only (5th)' },
                          { id: 'SALARY_PLUS_COMMISSION', label: 'Salary + Commission (5th)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStatementType(opt.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                            statementType === opt.id
                              ? 'bg-gray-900 text-white border-gray-900'
                              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {includeCommission && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-gray-500">
                        Pool: <strong>{selectedMilestones.length}</strong>/{unpaidPool.length} unpaid selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedMilestones(unpaidPool.map((m) => m.id))}
                        className="px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-medium text-gray-800"
                      >
                        Select All Unpaid
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedMilestones([])}
                        className="px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-medium text-gray-600"
                      >
                        Clear Pool
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">
                      {statement.document_title}
                    </p>
                    <h2 className="text-xl font-bold text-gray-900 mt-1">
                      {statement.caller.name} (+91 {statement.caller.mobile_number})
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Cycle: {statement.caller.payout_cycle} • Destination:{' '}
                      <span className="text-gray-900 font-medium">{statement.caller.payout_destination_masked}</span>
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-[11px] uppercase tracking-wider text-gray-500 block font-semibold">Net Total Payable</span>
                    <span className="text-3xl font-extrabold text-emerald-700 tabular-nums">
                      ₹{liveNetPayable.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <span className="text-[11px] uppercase text-gray-500 block font-semibold">Attendance %</span>
                    <span className="text-xl font-bold text-gray-900 tabular-nums">
                      {statement.attendance_metrics.attendance_pct}%
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-1">
                      {statement.attendance_metrics.days_logged} / {statement.attendance_metrics.working_days_elapsed} working days
                    </span>
                  </div>
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <span className="text-[11px] uppercase text-gray-500 block font-semibold">Dial Avg / Verified Handoffs</span>
                    <span className="text-xl font-bold text-blue-700 tabular-nums">
                      {statement.attendance_metrics.avg_daily_dials} / {statement.attendance_metrics.verified_handoffs}
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-1">
                      40/day target • Unverified handoffs excluded
                    </span>
                  </div>
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <span className="text-[11px] uppercase text-gray-500 block font-semibold">Base Salary Slab</span>
                    <span className="text-xl font-bold text-amber-700 tabular-nums">
                      ₹{statement.compensation.base_salary_slab.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-1">
                      {includeBaseSalary
                        ? `${statement.compensation.base_tier_label} (Included)`
                        : 'Paid on 5th of next month (₹0 today)'}
                    </span>
                  </div>
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <span className="text-[11px] uppercase text-gray-500 block font-semibold">
                      {includeCommission ? 'Selected Commission Due' : 'Commission (Excluded)'}
                    </span>
                    <span className="text-xl font-bold text-emerald-700 tabular-nums">
                      ₹{selectedCommissionTotal.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-1">
                      Total unpaid pool: ₹{statement.compensation.unpaid_commission_due.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                        <th className="py-2.5 pr-3 print:hidden">Pay</th>
                        <th className="py-2.5 pr-4">Ref / Client</th>
                        <th className="py-2.5 pr-4">Deal Value</th>
                        <th className="py-2.5 pr-4">Stage</th>
                        <th className="py-2.5 pr-4">Cleared</th>
                        <th className="py-2.5 pr-4">20% Comm.</th>
                        <th className="py-2.5 pr-4">UTR Ref</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {statement.milestones.map((m) => (
                        <tr key={m.id}>
                          <td className="py-3 pr-3 print:hidden">
                            <input
                              type="checkbox"
                              disabled={m.payout_status === 'PAID'}
                              checked={selectedMilestones.includes(m.id)}
                              onChange={(e) =>
                                setSelectedMilestones((prev) =>
                                  e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                                )
                              }
                              className="accent-emerald-600"
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <span className="font-mono text-emerald-700 font-semibold mr-1.5">{m.reference_code}</span>
                            <span className="font-medium text-gray-900">{m.business_name}</span>
                          </td>
                          <td className="py-3 pr-4 tabular-nums text-slate-700">
                            ₹{m.deal_value.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 pr-4 font-mono text-slate-700">{m.stage}</td>
                          <td className="py-3 pr-4 tabular-nums text-gray-900 font-semibold">₹{m.amount_cleared.toLocaleString('en-IN')}</td>
                          <td className="py-3 pr-4 tabular-nums font-bold text-emerald-700">
                            ₹{m.commission_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 pr-4 font-mono text-gray-500">{m.utr_ref || '-'}</td>
                          <td className="py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                m.payout_status === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {m.payout_status} {m.payout_statement_id ? `(${m.payout_statement_id})` : ''}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              );
            })()}

            {/* Attendance Overrides Panel */}
            <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4  print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-gray-900">Superadmin Attendance Override (Leaves / Outages)</h3>
                </div>
                <form onSubmit={handleUpsertAttendance} className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    required
                    value={overrideDate}
                    onChange={(e) => setOverrideDate(e.target.value)}
                    className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-gray-900"
                  />
                  <select
                    value={overrideStatus}
                    onChange={(e) => setOverrideStatus(e.target.value as any)}
                    className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-gray-900"
                  >
                    <option value="PRESENT">PRESENT</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="ABSENT">ABSENT</option>
                    <option value="HOLIDAY">HOLIDAY (Approved Leave)</option>
                  </select>
                  <input
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Reason (optional)"
                    className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs text-gray-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                  >
                    Set Date Status
                  </button>
                </form>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                      <th className="py-2 pr-4">Date (IST)</th>
                      <th className="py-2 pr-4">Working Day</th>
                      <th className="py-2 pr-4">Dials / Reveals</th>
                      <th className="py-2 pr-4">Current Status</th>
                      <th className="py-2">Manual Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attendanceRows.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-4 font-mono text-gray-900">{a.work_date_ist}</td>
                        <td className="py-2.5 pr-4 text-gray-500">{a.is_working_day ? 'Working Day' : 'Week Off / Holiday'}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-slate-700">
                          {a.dials_count} dials / {a.reveals_count} reveals
                        </td>
                        <td className="py-2.5 pr-4 font-mono font-bold text-emerald-700">{a.status}</td>
                        <td className="py-2.5 flex flex-wrap gap-1.5">
                          {(['PRESENT', 'PARTIAL', 'ABSENT', 'HOLIDAY'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={a.status === st}
                              onClick={() => handleAttendanceStatusChange(a.id, st)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                a.status === st
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-white border-gray-200 text-slate-600 hover:text-gray-900 hover:bg-gray-50'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: EMPLOYEES, QUOTAS & PIN SECURITY                           */}
        {/* ================================================================= */}
        {tab === 'team' && (
          <div className="space-y-6">
            {isSuperadmin && (
              <form
                onSubmit={handleCreateUser}
                className="bg-white border border-gray-200 rounded-lg p-5 space-y-4 "
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-gray-900">Add Employee &amp; Temporary 6-Digit PIN</h3>
                  <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded">
                    Forces private PIN change on first login
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
                  <input
                    required
                    value={newUser.name}
                    onChange={(e) => setNewUser((u) => ({ ...u, name: e.target.value }))}
                    placeholder="Employee Name (e.g. BDE2)"
                    className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none"
                  />
                  <input
                    required
                    maxLength={10}
                    value={newUser.mobile_number}
                    onChange={(e) =>
                      setNewUser((u) => ({ ...u, mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                    }
                    placeholder="10-Digit Mobile"
                    className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums focus:outline-none"
                  />
                  <input
                    required
                    maxLength={6}
                    value={newUser.temp_pin}
                    onChange={(e) =>
                      setNewUser((u) => ({ ...u, temp_pin: e.target.value.replace(/\D/g, '').slice(0, 6) }))
                    }
                    placeholder="Temp 6-Digit PIN"
                    className="bg-gray-50 border border-gray-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums focus:outline-none"
                  />
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value as 'CALLER' | 'ADMIN' }))}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="CALLER">CALLER (BDE)</option>
                    <option value="ADMIN">ADMIN (View Only)</option>
                  </select>
                  <select
                    value={newUser.payout_cycle}
                    onChange={(e) =>
                      setNewUser((u) => ({ ...u, payout_cycle: e.target.value as 'WEEKLY' | 'MONTHLY' }))
                    }
                    className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="WEEKLY">WEEKLY Payout</option>
                    <option value="MONTHLY">MONTHLY Payout</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={newUser.daily_quota}
                    onChange={(e) => setNewUser((u) => ({ ...u, daily_quota: Number(e.target.value) }))}
                    placeholder="Daily Quota (40)"
                    title="Daily Leads at 8:30 AM IST"
                    className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums"
                  />
                  <button
                    type="submit"
                    className="bg-gray-900 hover:bg-gray-800 text-white font-bold text-xs rounded-xl px-4 py-2 shadow-2xs"
                  >
                    Add Employee
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-gray-200 rounded-lg p-5 overflow-x-auto ">
              <h3 className="text-sm font-bold text-gray-900 mb-4">Registered Workspace Team &amp; Override Controls</h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                    <th className="py-2.5 pr-4">Member</th>
                    <th className="py-2.5 pr-4">Role / Cycle / Quota</th>
                    <th className="py-2.5 pr-4">Velocity (1h)</th>
                    <th className="py-2.5 pr-4">Security Status</th>
                    {isSuperadmin && <th className="py-2.5">Superadmin Controls</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {team.map((member) => (
                    <tr key={member.id} className="hover:bg-gray-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-gray-900">{member.name}</div>
                        <div className="text-gray-500 tabular-nums">+91 {member.mobile_number}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="font-mono text-[11px] font-bold text-slate-800">{member.role}</span>
                        <div className="text-slate-600">
                          {member.payout_cycle} • Quota {member.daily_quota}/d
                        </div>
                        {member.payout_destination_masked && (
                          <div className="text-[11px] text-gray-500">{member.payout_destination_masked}</div>
                        )}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        <span className={(member.reveals_last_hour || 0) >= 12 ? 'text-amber-700 font-bold' : 'text-slate-700'}>
                          {member.reveals_last_hour || 0} / 15 reveals
                        </span>
                      </td>
                      <td className="py-3 pr-4 space-x-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                            member.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {member.is_active ? 'ACTIVE' : 'DISABLED'}
                        </span>
                        {member.is_locked && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-50 border border-red-200 text-red-700">
                            LOCKED ({member.failed_pin_attempts}/5)
                          </span>
                        )}
                        {member.must_change_pin && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 border border-amber-200 text-amber-800">
                            TEMP PIN
                          </span>
                        )}
                      </td>
                      {isSuperadmin && (
                        <td className="py-3 flex flex-wrap items-center gap-2">
                          {member.role !== 'SUPERADMIN' && (
                            <>
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-50 border border-gray-200 text-[11px]">
                                <span className="text-gray-500">Sal:</span>
                                <span className="font-semibold text-gray-900 tabular-nums">
                                  ₹{(member.base_salary_override ?? 5000).toLocaleString('en-IN')}
                                </span>
                                <button
                                  type="button"
                                  title="Decrease salary by ₹500"
                                  onClick={() => {
                                    const next = Math.max(0, (member.base_salary_override ?? 5000) - 500);
                                    handlePatchUser(
                                      member,
                                      { base_salary_override: next },
                                      `Updated ${member.name} salary to ₹${next.toLocaleString('en-IN')}`
                                    );
                                  }}
                                  className="px-1 text-gray-600 hover:text-gray-900 font-semibold"
                                >
                                  -
                                </button>
                                <button
                                  type="button"
                                  title="Increase salary by ₹500"
                                  onClick={() => {
                                    const next = (member.base_salary_override ?? 5000) + 500;
                                    handlePatchUser(
                                      member,
                                      { base_salary_override: next },
                                      `Updated ${member.name} salary to ₹${next.toLocaleString('en-IN')}`
                                    );
                                  }}
                                  className="px-1 text-gray-600 hover:text-gray-900 font-semibold"
                                >
                                  +
                                </button>
                                <button
                                  type="button"
                                  title="Set exact salary or leave blank to reset"
                                  onClick={() => {
                                    const raw = window.prompt(
                                      `Set monthly salary (₹) for ${member.name} (leave blank to reset to default ₹5,000):`,
                                      String(member.base_salary_override ?? 5000)
                                    );
                                    if (raw === null) return;
                                    const trimmed = raw.trim();
                                    const next = trimmed === '' ? null : Math.max(0, Math.round(Number(trimmed)));
                                    if (next !== null && Number.isNaN(next)) return;
                                    handlePatchUser(
                                      member,
                                      { base_salary_override: next },
                                      next === null
                                        ? `Reset ${member.name} salary to default`
                                        : `Updated ${member.name} salary to ₹${next.toLocaleString('en-IN')}`
                                    );
                                  }}
                                  className="px-1 text-gray-500 hover:text-gray-900 underline"
                                >
                                  Set
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditUserModal({
                                    id: member.id,
                                    name: member.name,
                                    mobile_number: member.mobile_number,
                                    role: member.role === 'ADMIN' ? 'ADMIN' : 'CALLER',
                                    daily_quota: member.daily_quota,
                                    payout_cycle: member.payout_cycle,
                                    payout_destination_masked: member.payout_destination_masked || '',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-gray-50 border border-gray-200 text-slate-700 text-[11px] font-semibold"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              {member.is_locked && (
                                <button
                                  type="button"
                                  onClick={() => handlePatchUser(member, { unlock: true }, `Unlocked ${member.name}`)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold"
                                >
                                  <Unlock className="w-3 h-3" />
                                  Unlock
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const pin = String(Math.floor(100000 + Math.random() * 900000));
                                  handlePatchUser(
                                    member,
                                    { reset_pin: pin },
                                    `Temporary PIN for ${member.name}: ${pin}`
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-gray-50 border border-gray-200 text-slate-700 text-[11px] font-semibold"
                              >
                                <KeyRound className="w-3 h-3" />
                                Reset PIN
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePatchUser(
                                    member,
                                    { is_active: !member.is_active },
                                    `${member.is_active ? 'Disabled' : 'Activated'} ${member.name}`
                                  )
                                }
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                                  member.is_active
                                    ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                {member.is_active ? 'Disable' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-semibold"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: FULL SEARCHABLE AUDIT TRAIL VIEWER (SUPERADMIN)            */}
        {/* ================================================================= */}
        {tab === 'audit' && isSuperadmin && (
          <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4 ">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-gray-900">Full Searchable Security &amp; Override Audit Trail</h3>
              </div>
              <button
                type="button"
                onClick={() => loadAuditLogs(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-slate-100 border border-gray-200 text-xs font-semibold text-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Logs</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={auditUserId}
                onChange={(e) => setAuditUserId(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
              >
                <option value="">All Users</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                ))}
              </select>

              <select
                value={auditAction}
                onChange={(e) => setAuditAction(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
              >
                {AUDIT_ACTION_OPTIONS.map((a) => (
                  <option key={a} value={a}>{a === 'ALL' ? 'All Audit Actions' : a}</option>
                ))}
              </select>

              <input
                type="date"
                value={auditFrom}
                onChange={(e) => setAuditFrom(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                title="From Date (IST)"
              />

              <input
                type="date"
                value={auditTo}
                onChange={(e) => setAuditTo(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                title="To Date (IST)"
              />
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-200 text-xs">
              {auditLogs.length === 0 ? (
                <div className="py-8 text-center text-gray-500">No audit entries match these filters.</div>
              ) : (
                auditLogs.map((entry) => (
                  <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className={`font-mono font-bold mr-2 px-2 py-0.5 rounded text-[11px] border ${
                          entry.action === 'ADMIN_OVERRIDE'
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : entry.action === 'LOGIN_FAILED'
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-slate-100 border-gray-200 text-slate-800'
                        }`}
                      >
                        {entry.action}
                      </span>
                      <span className="text-gray-900 font-semibold">{entry.user?.name}</span>
                      {entry.lead && (
                        <span className="ml-2 text-emerald-700 font-mono">
                          [{entry.lead.reference_code} • {entry.lead.business_name}]
                        </span>
                      )}
                      {entry.metadata && <span className="ml-2 text-gray-500">({entry.metadata})</span>}
                    </div>
                    <div className="text-gray-500 font-mono text-[11px]">
                      {new Date(entry.timestamp).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: BDE APPLICATIONS (/apply)                                  */}
        {/* ================================================================= */}
        {tab === 'applications' && isSuperadmin && <BdeApplicationsPanel />}

        {/* ================================================================= */}
        {/* TAB 7: BDE ASSESSMENTS LEADERBOARD (/test)                        */}
        {/* ================================================================= */}
        {tab === 'assessments' && isSuperadmin && <BdeAssessmentsPanel />}

        {/* ================================================================= */}
        {/* TAB 7: SUPERADMIN DOCUMENTS & BILINGUAL PLAYBOOK                  */}
        {/* ================================================================= */}
        {tab === 'docs' && isSuperadmin && (
          <div className="space-y-6">
            <div className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#181818]">
                    DocuReady Dev Onboarding &amp; Operations Kit (Letterhead PDFs)
                  </h3>
                  <p className="text-[11px] text-[#5C6773]">
                    6 separate documents in English and everyday Hinglish (with DocuReady letterhead, zero page numbers).
                  </p>
                </div>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {[
                  {
                    slug: 'Doc-01-Offer-and-Commission-Agreement',
                    title: 'Doc 01 — Offer of Engagement & Commission Agreement',
                    desc: 'Schedule, Tier 1–4 base slabs (₹5k–₹10k), 20% commission, ₹3,000 floor, Weekly/Monthly payout & non-poaching rules.',
                  },
                  {
                    slug: 'Doc-02-Day1-Welcome-and-Workspace-Guide',
                    title: 'Doc 02 — Day-1 Welcome & Private Workspace Access Sheet',
                    desc: 'Unlisted URL access, PIN setup, 8:30 AM drip, calling blocks, 5:00 PM self-sourcing & reveal guardrails.',
                  },
                  {
                    slug: 'Doc-03-One-Page-Calling-Script-and-Playbook',
                    title: 'Doc 03 — 1-Page Calling Script & Field Playbook',
                    desc: '3 Golden Rules, openers, compliment-first hooks, and two-line objection pivots.',
                  },
                  {
                    slug: 'Doc-04-Services-and-Ballpark-Cheat-Sheet',
                    title: 'Doc 04 — What We Build & Ballpark Anchor Cheat Sheet',
                    desc: '3 Pillars, 10 service variants, price ranges, deliverables, and high-ticket triggers.',
                  },
                  {
                    slug: 'Doc-05-Mockup-First-Funnel-Playbook',
                    title: 'Doc 05 — Mockup-First Pitch & Funnel Playbook',
                    desc: 'Why we pitch tailored mockups, 3 real-world client scenarios, and DR-XXXX WhatsApp follow-up text.',
                  },
                  {
                    slug: 'Doc-06-Payout-and-Commission-Statement',
                    title: 'Doc 06 — Payout & Commission Statement Template',
                    desc: 'Monthly base evaluation, 20% collected-cash ledger, net payout formula, and ₹10,000/day run-rate math.',
                  },
                ].map((docItem) => (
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

            <BdePlaybookPanel showDocuments={false} />
          </div>
        )}
      </div>

      {/* Edit Any Lead Override Modal (SUPERADMIN) */}
      {editLeadModal && isSuperadmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/45  flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-gray-200 rounded-lg p-6 space-y-5 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-emerald-700">SUPERADMIN OVERRIDE • {editLeadModal.reference_code}</span>
                <h3 className="text-lg font-bold text-gray-900">Edit &amp; Reassign Lead</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditLeadModal(null)}
                className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedLead} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Business Name</label>
                  <input
                    required
                    value={editLeadModal.business_name}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, business_name: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 focus:bg-white rounded-xl px-3 py-2 text-xs text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Contact Person</label>
                  <input
                    required
                    value={editLeadModal.contact_person}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, contact_person: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 focus:bg-white rounded-xl px-3 py-2 text-xs text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Phone (10 Digits)</label>
                  <input
                    required
                    value={editLeadModal.phone_number}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, phone_number: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 focus:bg-white rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Reassign Caller / Pool</label>
                  <select
                    value={editLeadModal.assigned_to || ''}
                    onChange={(e) =>
                      setEditLeadModal({ ...editLeadModal, assigned_to: e.target.value || null })
                    }
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="">Master Pool (Unassigned)</option>
                    {team
                      .filter((u) => u.role === 'CALLER')
                      .map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Status</label>
                  <select
                    value={editLeadModal.status}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, status: e.target.value as LeadStatus })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Service Variant</label>
                  <select
                    value={editLeadModal.service_variant || ''}
                    onChange={(e) => {
                      const val = (e.target.value || null) as ServiceVariant | null;
                      const meta = VARIANT_OPTIONS.find((v) => v.key === val);
                      setEditLeadModal({
                        ...editLeadModal,
                        service_variant: val,
                        service_pitched: (meta?.pillar || null) as ServicePillar | null,
                      });
                    }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="">None</option>
                    {VARIANT_OPTIONS.map((v) => (
                      <option key={v.key} value={v.key}>{v.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-500 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editLeadModal.notes || ''}
                  onChange={(e) => setEditLeadModal({ ...editLeadModal, notes: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-200 focus:bg-white rounded-xl px-3 py-2 text-xs text-gray-900"
                />
              </div>

              <div className="flex flex-wrap gap-5 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editLeadModal.is_verified_handoff !== false}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, is_verified_handoff: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  <span>Verified Handoff (Counts toward Base Slab)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editLeadModal.is_canary)}
                    onChange={(e) => setEditLeadModal({ ...editLeadModal, is_canary: e.target.checked })}
                    className="accent-amber-600"
                  />
                  <span>Canary Anti-Theft Trap</span>
                </label>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => handleDeleteLead(editLeadModal)}
                  className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold"
                >
                  Delete Lead
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
                >
                  Save Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Profile & Role Modal (SUPERADMIN) */}
      {editUserModal && isSuperadmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/45  flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-gray-200 rounded-lg p-6 space-y-4 shadow-lg">
            <div className="flex items-start justify-between">
              <h3 className="text-base font-bold text-gray-900">Edit Employee Profile &amp; Payout Config</h3>
              <button
                type="button"
                onClick={() => setEditUserModal(null)}
                className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedUser} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-gray-500 mb-1">Name</label>
                <input
                  required
                  value={editUserModal.name}
                  onChange={(e) => setEditUserModal({ ...editUserModal, name: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-500 mb-1">10-Digit Mobile Number</label>
                <input
                  required
                  maxLength={10}
                  value={editUserModal.mobile_number}
                  onChange={(e) =>
                    setEditUserModal({
                      ...editUserModal,
                      mobile_number: e.target.value.replace(/\D/g, '').slice(0, 10),
                    })
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Role</label>
                  <select
                    value={editUserModal.role}
                    onChange={(e) => setEditUserModal({ ...editUserModal, role: e.target.value as 'CALLER' | 'ADMIN' })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="CALLER">CALLER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Daily Drip Quota</label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={editUserModal.daily_quota}
                    onChange={(e) => setEditUserModal({ ...editUserModal, daily_quota: Number(e.target.value) })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Payout Cycle</label>
                  <select
                    value={editUserModal.payout_cycle}
                    onChange={(e) =>
                      setEditUserModal({ ...editUserModal, payout_cycle: e.target.value as 'WEEKLY' | 'MONTHLY' })
                    }
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="WEEKLY">WEEKLY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Masked Bank / UPI Ref</label>
                  <input
                    value={editUserModal.payout_destination_masked}
                    onChange={(e) =>
                      setEditUserModal({ ...editUserModal, payout_destination_masked: e.target.value })
                    }
                    placeholder="HDFC ••••4821"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
              >
                Save Employee Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Deal & Milestone Recording Modal (SUPERADMIN) */}
      {dealModalLead && isSuperadmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/45  flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-gray-200 rounded-lg p-6 space-y-5 shadow-lg">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-emerald-700">{dealModalLead.reference_code}</span>
                <h3 className="text-lg font-bold text-gray-900">{dealModalLead.business_name}</h3>
                <p className="text-xs text-gray-500">
                  Minimum deal floor for 20% commission eligibility: ₹3,000
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDealModalLead(null)}
                className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDealValue} className="space-y-3 border-b border-gray-200 pb-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Locked Deal Value (₹)
              </label>
              <div className="flex gap-2.5">
                <input
                  type="number"
                  min={0}
                  required
                  value={dealValueInput}
                  onChange={(e) => setDealValueInput(e.target.value)}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-sm text-gray-900 tabular-nums focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Save Deal Value
                </button>
              </div>
            </form>

            <form onSubmit={handleRecordMilestone} className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Record Payment Milestone / Clawback
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Stage</label>
                  <select
                    value={msStage}
                    onChange={(e) => setMsStage(e.target.value as any)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="KICKOFF_50">KICKOFF_50</option>
                    <option value="DELIVERY_50">DELIVERY_50</option>
                    <option value="FULL_100">FULL_100</option>
                    <option value="REFUND_CLAWBACK">REFUND_CLAWBACK</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Amount Cleared (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={msAmount}
                    onChange={(e) => setMsAmount(e.target.value)}
                    placeholder="12000"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">UTR / Txn Reference *</label>
                  <input
                    required
                    value={msUtr}
                    onChange={(e) => setMsUtr(e.target.value)}
                    placeholder="UTR432198..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Commission Settlement</label>
                  <select
                    value={msStatus}
                    onChange={(e) => setMsStatus(e.target.value as any)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900"
                  >
                    <option value="UNPAID">UNPAID (Accrue to Statement)</option>
                    <option value="PAID">PAID Immediately</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
              >
                Post Milestone Entry
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Spot-Check Audit Modal */}
      {spotCheckData && (
        <div className="fixed inset-0 z-50 bg-slate-900/45  flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-amber-300 rounded-lg p-6 space-y-5 shadow-lg max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-amber-700">
                  YESTERDAY IST VERIFICATION • {spotCheckData.audit_date_ist}
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">
                  Random Spot-Check Audit (NOT_INTERESTED / NO_ANSWER)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSpotCheckData(null)}
                className="p-1.5 text-slate-400 hover:text-gray-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {spotCheckData.samples.map((group) => (
              <div key={group.caller.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-900">{group.caller.name}</span>
                  <span className="text-gray-500">
                    {group.spot_check_leads.length} picked from {group.total_eligible_yesterday} eligible yesterday
                  </span>
                </div>
                {group.spot_check_leads.length === 0 ? (
                  <p className="text-xs text-gray-500">No NOT_INTERESTED or NO_ANSWER calls logged yesterday.</p>
                ) : (
                  <div className="space-y-2">
                    {group.spot_check_leads.map((l: WorkspaceLead) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-emerald-700 mr-2">{l.reference_code}</span>
                          <span className="font-semibold text-gray-900">{l.business_name}</span>
                          <span className="ml-2 text-gray-500">({l.contact_person})</span>
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 border border-gray-200 text-[10px] text-slate-700 font-medium">
                            {l.status}
                          </span>
                        </div>
                        <a
                          href={`tel:+91${l.phone_number}`}
                          className="font-mono font-bold text-blue-700 hover:text-blue-800 tabular-nums"
                        >
                          Call +91 {l.phone_number}
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showFactoryResetModal && isSuperadmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (resetPhrase.trim() !== 'I confirm the reset') {
                toast.error('Please type "I confirm the reset" exactly.');
                return;
              }
              if (!/^\d{6}$/.test(resetPin.trim())) {
                toast.error('Enter your 6-digit Superadmin PIN.');
                return;
              }
              setResetBusy(true);
              try {
                const res = await workspaceFetch<{
                  reset: boolean;
                  removed_staff: number;
                  wiped_records: number;
                }>('/api/superadmin/factory-reset', {
                  method: 'POST',
                  body: JSON.stringify({
                    confirm_phrase: resetPhrase.trim(),
                    pin: resetPin.trim(),
                  }),
                });
                setShowFactoryResetModal(false);
                setResetPhrase('');
                setResetPin('');
                toast.success(
                  `Workspace reset complete: removed ${res.removed_staff} staff account(s) & ${res.wiped_records} record(s). Superadmin credentials preserved.`
                );
                await loadAll();
              } catch (err) {
                toast.error(err instanceof ApiError ? err.message : 'Factory reset failed.');
              } finally {
                setResetBusy(false);
              }
            }}
            className="max-w-md w-full bg-white border border-rose-200 rounded-xl shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Factory Reset Workspace</h3>
                  <p className="text-xs text-gray-500">Permanent wipe • Superadmin login preserved</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFactoryResetModal(false)}
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-rose-50/70 border border-rose-200 p-3 text-xs text-rose-900 space-y-1">
              <p className="font-semibold">This will permanently delete:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-rose-800">
                <li>All BDE &amp; Admin accounts (non-Superadmin)</li>
                <li>All client leads, revealed contacts &amp; handoffs</li>
                <li>All payment milestones, earnings &amp; payout statements</li>
                <li>All attendance logs, drip history &amp; audit logs</li>
              </ul>
              <p className="pt-1 font-medium text-emerald-800">
                Your Superadmin mobile number &amp; PIN will NOT be deleted.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Type <code className="px-1.5 py-0.5 bg-gray-100 rounded text-rose-700 font-semibold">I confirm the reset</code> to continue
                </label>
                <input
                  type="text"
                  required
                  value={resetPhrase}
                  onChange={(e) => setResetPhrase(e.target.value)}
                  placeholder="I confirm the reset"
                  className="w-full px-3 py-2 text-xs border border-gray-300 rounded-md focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Enter Superadmin 6-Digit PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={resetPin}
                  onChange={(e) => setResetPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full px-3 py-2 text-xs font-mono tracking-widest border border-gray-300 rounded-md focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowFactoryResetModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetBusy || resetPhrase.trim() !== 'I confirm the reset' || resetPin.length !== 6}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{resetBusy ? 'Resetting...' : 'Confirm Factory Reset'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <FloatingStickyNote
        userId={user?.id || 'superadmin'}
        isOpen={showStickyNote}
        onClose={() => setShowStickyNote(false)}
        defaultTodos={[
          { id: 'sa1', text: 'Review Hot Handoffs & WhatsApp mockups', done: false },
          { id: 'sa2', text: 'Run 2-lead random Spot-Check Audit', done: false },
        ]}
      />
    </WorkspaceShell>
  );
}

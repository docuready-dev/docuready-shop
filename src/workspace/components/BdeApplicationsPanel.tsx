import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BdeApplication,
  BdeApplicationStatus,
  fetchBdeApplications,
  updateBdeApplicationStatus,
} from '@/services/bdeApplicationService';

const STATUS_BADGE: Record<BdeApplicationStatus, string> = {
  NEW: 'bg-blue-50 text-blue-700 border-blue-200',
  SHORTLISTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INTERVIEWED: 'bg-amber-50 text-amber-700 border-amber-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function BdeApplicationsPanel() {
  const [applications, setApplications] = useState<BdeApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BdeApplicationStatus>('ALL');
  const [fitFilter, setFitFilter] = useState<'ALL' | 'STRONG_FIT' | 'FLAGGED_MISMATCH'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchBdeApplications();
      setApplications(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch {
      toast.error('Failed to load BDE applications.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
      if (fitFilter !== 'ALL' && app.fit_flag !== fitFilter) return false;
      if (!q) return true;
      return (
        app.full_name.toLowerCase().includes(q) ||
        app.age_and_city.toLowerCase().includes(q) ||
        app.whatsapp.includes(q)
      );
    });
  }, [applications, searchQuery, statusFilter, fitFilter]);

  const selected = useMemo(
    () => filtered.find((a) => a.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const handleStatusChange = async (app: BdeApplication, status: BdeApplicationStatus) => {
    setUpdatingId(app.id);
    try {
      await updateBdeApplicationStatus(app, status);
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? { ...item, status } : item))
      );
      toast.success(`Marked ${app.full_name} as ${status}`);
    } catch {
      toast.error('Could not update application status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = useMemo(() => {
    return {
      total: applications.length,
      strong: applications.filter((a) => a.fit_flag === 'STRONG_FIT').length,
      flagged: applications.filter((a) => a.fit_flag === 'FLAGGED_MISMATCH').length,
      shortlisted: applications.filter((a) => a.status === 'SHORTLISTED').length,
    };
  }, [applications]);

  return (
    <div className="space-y-4">
      {/* Header & Stats */}
      <div className="bg-white border border-[#DDDBDA] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#181818] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#0176D3]" />
            BDE Applications (/apply)
          </h2>
          <p className="text-xs text-[#5C6773] mt-0.5">
            Review incoming cold-calling &amp; lead-gen applicants, spot disqualifying flags, and
            shortlist candidates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded bg-gray-100 text-[#181818] font-medium">
            Total: {counts.total}
          </span>
          <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-medium">
            Strong Fit: {counts.strong}
          </span>
          <span className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-medium">
            Flagged: {counts.flagged}
          </span>
          <span className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 font-medium">
            Shortlisted: {counts.shortlisted}
          </span>
          <button
            type="button"
            onClick={loadApplications}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#DDDBDA] bg-white hover:bg-[#F3F6FA] text-[#181818] font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#DDDBDA] rounded-md p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#5C6773] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, city, or WhatsApp..."
            className="w-full h-8 pl-8 pr-3 text-xs border border-[#DDDBDA] rounded focus:outline-none focus:border-[#0176D3]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BdeApplicationStatus)}
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New</option>
          <option value="SHORTLISTED">Shortlisted</option>
          <option value="INTERVIEWED">Interviewed</option>
          <option value="REJECTED">Rejected</option>
        </select>

        <select
          value={fitFilter}
          onChange={(e) =>
            setFitFilter(e.target.value as 'ALL' | 'STRONG_FIT' | 'FLAGGED_MISMATCH')
          }
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white"
        >
          <option value="ALL">All Fit Flags</option>
          <option value="STRONG_FIT">Strong Fit Only</option>
          <option value="FLAGGED_MISMATCH">Flagged Mismatch Only</option>
        </select>
      </div>

      {/* Split Master-Detail View */}
      {loading && applications.length === 0 ? (
        <div className="bg-white border border-[#DDDBDA] rounded-md p-8 text-center text-xs text-[#5C6773]">
          Loading applications...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DDDBDA] rounded-md p-8 text-center text-xs text-[#5C6773]">
          No applications match the current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Candidate List */}
          <div className="lg:col-span-4 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
            {filtered.map((app) => {
              const isSelected = selected?.id === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedId(app.id)}
                  className={`w-full text-left p-3 rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EEF4FF]/60 border-[#0176D3]'
                      : 'bg-white border-[#DDDBDA] hover:bg-[#F3F6FA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#181818]">{app.full_name}</div>
                      <div className="text-[11px] text-[#5C6773]">{app.age_and_city}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                        STATUS_BADGE[app.status]
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="text-[#5C6773]">+91 {app.whatsapp}</span>
                    {app.fit_flag === 'FLAGGED_MISMATCH' ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                        <AlertTriangle className="w-3 h-3" />
                        Flagged
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        Strong Fit
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Candidate Detail */}
          {selected && (
            <div className="lg:col-span-8 bg-white border border-[#DDDBDA] rounded-md p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#DDDBDA]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-[#181818]">{selected.full_name}</h3>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                        STATUS_BADGE[selected.status]
                      }`}
                    >
                      {selected.status}
                    </span>
                    {selected.fit_flag === 'FLAGGED_MISMATCH' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        Disqualifying Flag
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Aligned on Q5–Q7
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#5C6773] mt-1">
                    {selected.age_and_city} &bull; +91 {selected.whatsapp} &bull; Applied{' '}
                    {new Date(selected.created_at).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://wa.me/91${selected.whatsapp}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                  >
                    WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    disabled={updatingId === selected.id}
                    onClick={() => handleStatusChange(selected, 'SHORTLISTED')}
                    className="px-2.5 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    Shortlist
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selected.id}
                    onClick={() => handleStatusChange(selected, 'INTERVIEWED')}
                    className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    Interviewed
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selected.id}
                    onClick={() => handleStatusChange(selected, 'REJECTED')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle className="w-3 h-3" />
                    Reject
                  </button>
                </div>
              </div>

              {selected.fit_reasons.length > 0 && (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                  <div className="font-semibold">Flagged Alignment Mismatches:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {selected.fit_reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-4 text-xs">
                <AnswerBlock
                  label="4. Languages & Setup"
                  value={selected.languages_and_setup.join(' • ')}
                />
                <AnswerBlock
                  label="5. Solo Founder-Led Stage Alignment"
                  value={selected.q5_founder_stage_alignment}
                />
                <AnswerBlock
                  label="6. Schedule & Mumbai Meets Fit"
                  value={selected.q6_schedule_and_meets_fit}
                />
                <AnswerBlock
                  label="7. Pay Structure Alignment"
                  value={selected.q7_compensation_fit}
                />
                <AnswerBlock
                  label="8. Graphic Design vs Free Logo App Pitch"
                  value={selected.q8_graphic_design_pitch}
                />
                <AnswerBlock
                  label="9. Website vs Instagram Explanation"
                  value={selected.q9_website_vs_instagram}
                />
                <AnswerBlock
                  label="10. Mobile App Everyday Example"
                  value={selected.q10_mobile_app_example}
                />
                <AnswerBlock
                  label="11. Wholesale Portal Service Match"
                  value={selected.q11_wholesale_portal_match}
                />
                <AnswerBlock
                  label="12. Outdated Website Cold-Call Opener"
                  value={selected.q12_outdated_site_opener}
                />
                <AnswerBlock
                  label="13. Why DocuReady Dev Now"
                  value={selected.q13_why_docuready_now}
                />
                <AnswerBlock
                  label="14. 6–12 Month Global Growth Vision"
                  value={selected.q14_global_growth_vision}
                />
                <AnswerBlock
                  label="15. Discipline & Self-Drive"
                  value={selected.q15_discipline_and_drive}
                />
                <AnswerBlock
                  label="16. Handling 15 Rejections Reset"
                  value={selected.q16_rejection_reset}
                />
                <AnswerBlock
                  label="17. Direct Founder Feedback Style"
                  value={selected.q17_direct_feedback_style}
                />
                <AnswerBlock
                  label="18. Monthly Income & Call Goal"
                  value={selected.q18_income_and_call_goal}
                />
                <AnswerBlock
                  label="19. Candidate Questions"
                  value={selected.q19_candidate_questions || '— None —'}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AnswerBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
      <div className="font-semibold text-[#181818] mb-1">{label}</div>
      <div className="text-[#3F3F46] whitespace-pre-wrap leading-relaxed">{value}</div>
    </div>
  );
}

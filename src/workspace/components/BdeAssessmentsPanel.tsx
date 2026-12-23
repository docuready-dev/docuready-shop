import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AssessmentOutcome,
  AssessmentReviewStatus,
  BDE_TEST_QUESTIONS,
  BdeAssessmentRecord,
  fetchBdeAssessments,
  updateBdeAssessmentReviewStatus,
} from '@/services/bdeTestService';

const OUTCOME_BADGE: Record<AssessmentOutcome, string> = {
  PASS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  HOLD: 'bg-amber-50 text-amber-700 border-amber-200',
  FAIL: 'bg-rose-50 text-rose-700 border-rose-200',
};

const REVIEW_BADGE: Record<AssessmentReviewStatus, string> = {
  NEW: 'bg-blue-50 text-blue-700 border-blue-200',
  SHORTLISTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INTERVIEWED: 'bg-amber-50 text-amber-700 border-amber-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function BdeAssessmentsPanel() {
  const [items, setItems] = useState<BdeAssessmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | AssessmentOutcome>('ALL');
  const [aiFilter, setAiFilter] = useState<'ALL' | 'CLEAN' | 'FLAGGED'>('ALL');
  const [submissionFilter, setSubmissionFilter] = useState<'ALL' | 'SUBMITTED' | 'UNSUBMITTED'>('ALL');
  const [sortBy, setSortBy] = useState<'SCORE' | 'NEWEST'>('SCORE');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchBdeAssessments();
      setItems(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch {
      toast.error('Failed to load BDE assessments.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (outcomeFilter !== 'ALL' && item.outcome !== outcomeFilter) return false;
      const isUnsubmitted = item.submission_status === 'INCOMPLETE_UNSUBMITTED';
      if (submissionFilter === 'SUBMITTED' && isUnsubmitted) return false;
      if (submissionFilter === 'UNSUBMITTED' && !isUnsubmitted) return false;
      const isClean = item.ai_check_status === 'CLEAN';
      if (aiFilter === 'CLEAN' && !isClean) return false;
      if (aiFilter === 'FLAGGED' && isClean) return false;
      if (!q) return true;
      return (
        item.full_name.toLowerCase().includes(q) ||
        item.whatsapp.includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'SCORE') {
      sorted.sort((a, b) => {
        const aClean = a.ai_check_status === 'CLEAN' ? 1 : 0;
        const bClean = b.ai_check_status === 'CLEAN' ? 1 : 0;
        if (aClean !== bClean) return bClean - aClean;
        return (b.percentage || 0) - (a.percentage || 0);
      });
    } else {
      sorted.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    }
    return sorted;
  }, [items, searchQuery, outcomeFilter, aiFilter, submissionFilter, sortBy]);

  const selected = useMemo(
    () => filtered.find((i) => i.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const handleReviewChange = async (
    item: BdeAssessmentRecord,
    status: AssessmentReviewStatus
  ) => {
    setUpdatingId(item.id);
    try {
      await updateBdeAssessmentReviewStatus(item, status);
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, review_status: status } : entry
        )
      );
      toast.success(`Marked ${item.full_name} as ${status}`);
    } catch {
      toast.error('Could not update assessment status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = useMemo(() => {
    return {
      total: items.length,
      pass: items.filter((i) => i.outcome === 'PASS').length,
      hold: items.filter((i) => i.outcome === 'HOLD').length,
      fail: items.filter((i) => i.outcome === 'FAIL').length,
      clean: items.filter((i) => i.ai_check_status === 'CLEAN').length,
    };
  }, [items]);

  return (
    <div className="space-y-4">
      {/* Header & Summary Stats */}
      <div className="bg-white border border-[#DDDBDA] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#181818] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#0176D3]" />
            BDE Scenario Assessments Leaderboard (/test)
          </h2>
          <p className="text-xs text-[#5C6773] mt-0.5">
            Ranked by clean AI status and scenario alignment score so you can pick the Top 3 from 15+ applicants.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded bg-gray-100 text-[#181818] font-medium">
            Total: {counts.total}
          </span>
          <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-medium">
            PASS: {counts.pass}
          </span>
          <span className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 font-medium">
            HOLD: {counts.hold}
          </span>
          <span className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-medium">
            FAIL: {counts.fail}
          </span>
          <span className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 font-medium">
            Clean AI: {counts.clean}
          </span>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#DDDBDA] bg-white hover:bg-[#F3F6FA] text-[#181818] font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters & One-Click Sort */}
      <div className="bg-white border border-[#DDDBDA] rounded-md p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#5C6773] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by candidate name or WhatsApp..."
            className="w-full h-8 pl-8 pr-3 text-xs border border-[#DDDBDA] rounded focus:outline-none focus:border-[#0176D3]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'SCORE' | 'NEWEST')}
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white font-medium"
        >
          <option value="SCORE">Sort: Clean Top Score</option>
          <option value="NEWEST">Sort: Newest First</option>
        </select>

        <select
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value as 'ALL' | AssessmentOutcome)}
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white"
        >
          <option value="ALL">All Outcomes</option>
          <option value="PASS">PASS Only</option>
          <option value="HOLD">HOLD Only</option>
          <option value="FAIL">FAIL Only</option>
        </select>

        <select
          value={submissionFilter}
          onChange={(e) => setSubmissionFilter(e.target.value as 'ALL' | 'SUBMITTED' | 'UNSUBMITTED')}
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white"
        >
          <option value="ALL">All (Submitted + Drafts)</option>
          <option value="SUBMITTED">Submitted Only</option>
          <option value="UNSUBMITTED">Unsubmitted Drafts Only</option>
        </select>

        <select
          value={aiFilter}
          onChange={(e) => setAiFilter(e.target.value as 'ALL' | 'CLEAN' | 'FLAGGED')}
          className="h-8 px-2.5 text-xs border border-[#DDDBDA] rounded bg-white"
        >
          <option value="ALL">All Integrity Status</option>
          <option value="CLEAN">Clean AI Only</option>
          <option value="FLAGGED">Integrity Flagged Only</option>
        </select>
      </div>

      {/* Master-Detail Leaderboard */}
      {loading && items.length === 0 ? (
        <div className="bg-white border border-[#DDDBDA] rounded-md p-8 text-center text-xs text-[#5C6773]">
          Loading assessments...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DDDBDA] rounded-md p-8 text-center text-xs text-[#5C6773]">
          No assessments match the current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Leaderboard List */}
          <div className="lg:col-span-4 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
            {filtered.map((item, idx) => {
              const isSelected = selected?.id === item.id;
              const isClean = item.ai_check_status === 'CLEAN';
              const isTop3 = sortBy === 'SCORE' && idx < 3 && isClean && item.outcome === 'PASS';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3 rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EEF4FF]/60 border-[#0176D3]'
                      : 'bg-white border-[#DDDBDA] hover:bg-[#F3F6FA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                          isTop3
                            ? 'bg-emerald-600 text-white'
                            : 'bg-gray-100 text-[#5C6773]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-[#181818] flex items-center gap-1.5 flex-wrap">
                          <span>{item.full_name}</span>
                          {item.submission_status === 'INCOMPLETE_UNSUBMITTED' ? (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-800 text-[9px] font-semibold">
                              Unsubmitted ({item.answered_count ?? 0}/{item.total_questions ?? 8})
                            </span>
                          ) : item.is_incomplete ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-semibold">
                              Incomplete ({item.answered_count ?? 0}/{item.total_questions ?? 8})
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-[#5C6773]">
                          +91 {item.whatsapp} &bull; {item.percentage}% ({item.score}/{item.max_score})
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                        OUTCOME_BADGE[item.outcome]
                      }`}
                    >
                      {item.outcome}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                        REVIEW_BADGE[item.review_status || 'NEW']
                      }`}
                    >
                      {item.review_status || 'NEW'}
                    </span>
                    {isClean ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        Clean AI
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                        <AlertTriangle className="w-3 h-3" />
                        Integrity Flag
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail View */}
          {selected && (
            <div className="lg:col-span-8 bg-white border border-[#DDDBDA] rounded-md p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#DDDBDA]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-[#181818]">
                      {selected.full_name}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                        OUTCOME_BADGE[selected.outcome]
                      }`}
                    >
                      {selected.outcome} ({selected.percentage}%)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                        REVIEW_BADGE[selected.review_status || 'NEW']
                      }`}
                    >
                      {selected.review_status || 'NEW'}
                    </span>
                  </div>
                  <div className="text-xs text-[#5C6773] mt-1">
                    +91 {selected.whatsapp} &bull; {selected.salary_bracket} &bull; Completed{' '}
                    {selected.answered_count ?? 8}/{selected.total_questions ?? 8} &bull;{' '}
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
                    onClick={() => handleReviewChange(selected, 'SHORTLISTED')}
                    className="px-2.5 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    Shortlist
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selected.id}
                    onClick={() => handleReviewChange(selected, 'INTERVIEWED')}
                    className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    Interviewed
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selected.id}
                    onClick={() => handleReviewChange(selected, 'REJECTED')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle className="w-3 h-3" />
                    Reject
                  </button>
                </div>
              </div>

              {/* Proctoring Telemetry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="text-[10px] text-[#5C6773] uppercase">Time Taken</div>
                  <div className="font-semibold text-[#181818]">{selected.elapsed_seconds}s</div>
                </div>
                <div className="p-2.5 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="text-[10px] text-[#5C6773] uppercase">Tab Switches</div>
                  <div className="font-semibold text-[#181818]">{selected.tab_switches ?? 0}</div>
                </div>
                <div className="p-2.5 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="text-[10px] text-[#5C6773] uppercase">Paste Attempts</div>
                  <div className="font-semibold text-[#181818]">{selected.paste_attempts ?? 0}</div>
                </div>
                <div className="p-2.5 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
                  <div className="text-[10px] text-[#5C6773] uppercase">Keystroke Ratio</div>
                  <div className="font-semibold text-[#181818]">{selected.keystroke_ratio ?? 1}</div>
                </div>
              </div>

              {selected.ai_check_status !== 'CLEAN' && selected.ai_check_reasons.length > 0 ? (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Integrity Flags Detected:
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {selected.ai_check_reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Integrity Check: CLEAN (No tab-switching, paste, or AI phrasing flags).</span>
                </div>
              )}

              {/* Scenario Answers */}
              <div className="space-y-3 text-xs">
                {BDE_TEST_QUESTIONS.map((q) => {
                  const answerText =
                    selected.readable_answers?.[q.id] || selected.answers?.[q.id] || 'No answer';
                  return (
                    <div key={q.id} className="p-3 rounded bg-[#FAFAFA] border border-[#E4E4E7]">
                      <div className="font-semibold text-[#181818] mb-1">{q.scenario.en}</div>
                      <div className="text-[#3F3F46] whitespace-pre-wrap leading-relaxed">
                        {answerText}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

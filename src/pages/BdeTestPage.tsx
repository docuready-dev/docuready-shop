import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Globe,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import AmbientBackground from '@/components/home/AmbientBackground';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  BDE_TEST_QUESTIONS,
  BdeTestEvaluation,
  TEST_DURATION_SECONDS,
  TestLang,
  evaluateBdeTest,
  saveBdeTestDraft,
  sendUnsubmittedDraftBeacon,
  submitBdeTestResult,
} from '@/services/bdeTestService';

export default function BdeTestPage() {
  const [lang, setLang] = useState<TestLang>('en');
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pasteAttempts, setPasteAttempts] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TEST_DURATION_SECONDS);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    firstName: string;
    evaluation: BdeTestEvaluation;
    emailSent: boolean;
  } | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const lastTabWarnRef = useRef<number>(0);
  const beaconSentRef = useRef<boolean>(false);
  const isHi = lang === 'hi';

  // Auto-save live draft so unsubmitted tests still appear in /workspace/admin
  useEffect(() => {
    if (result) return;
    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (!fullName.trim() || cleanPhone.length !== 10) return;

    const timer = window.setTimeout(() => {
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      saveBdeTestDraft({
        full_name: fullName.trim(),
        whatsapp: cleanPhone,
        language: lang,
        answers,
        elapsedSeconds,
        pasteAttempts,
        tabSwitches,
        totalKeystrokes,
      });
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [result, fullName, whatsapp, lang, answers, pasteAttempts, tabSwitches, totalKeystrokes]);

  // Send unsubmitted draft to Formspree if candidate closes tab without submitting
  useEffect(() => {
    if (result) return;
    const onPageHide = () => {
      if (beaconSentRef.current) return;
      const cleanPhone = whatsapp.replace(/\D/g, '');
      if (!fullName.trim() || cleanPhone.length !== 10) return;
      beaconSentRef.current = true;
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      sendUnsubmittedDraftBeacon({
        full_name: fullName.trim(),
        whatsapp: cleanPhone,
        language: lang,
        answers,
        elapsedSeconds,
        pasteAttempts,
        tabSwitches,
        totalKeystrokes,
      });
    };

    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [result, fullName, whatsapp, lang, answers, pasteAttempts, tabSwitches, totalKeystrokes]);

  // Live 12-minute countdown timer
  useEffect(() => {
    if (result) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result]);

  // Strict tab-switch / window-blur detection
  useEffect(() => {
    if (result) return;

    const recordSwitch = () => {
      const now = Date.now();
      if (now - lastTabWarnRef.current < 1500) return;
      lastTabWarnRef.current = now;
      setTabSwitches((prev) => prev + 1);
      toast.warning(
        isHi
          ? 'Integrity Alert: Test ke dauraan tab/window switch karna logged ho raha hai.'
          : 'Integrity Alert: Switching tabs or windows during the test is logged.'
      );
    };

    const onVisibilityChange = () => {
      if (document.hidden) recordSwitch();
    };
    const onWindowBlur = () => {
      recordSwitch();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [result, isHi]);

  const setAnswer = (id: string, val: string) => {
    setAnswers((prev) => ({ ...prev, [id]: val }));
    setErrors((prev) => {
      if (!prev[id]) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleBlockedPasteOrDrop = useCallback(
    (e: React.ClipboardEvent | React.DragEvent) => {
      e.preventDefault();
      setPasteAttempts((c) => c + 1);
      toast.error(
        isHi
          ? 'Copy-paste allowed nahi hai! Please khud type karein.'
          : 'Copy-paste is disabled! Please type your answer in your own words.'
      );
    },
    [isHi]
  );

  const handleKeystroke = useCallback(() => {
    setTotalKeystrokes((k) => k + 1);
  }, []);

  const answeredCount = BDE_TEST_QUESTIONS.filter(
    (q) => (answers[q.id] || '').trim().length > 0
  ).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!fullName.trim()) {
      nextErrors.fullName = isHi ? 'Apna poora naam likhein.' : 'Please enter your full name.';
    }
    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      nextErrors.whatsapp = isHi
        ? 'Valid 10-digit WhatsApp number daalein.'
        : 'Please enter a valid 10-digit WhatsApp number.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error(
        isHi
          ? 'Kripya apna naam aur 10-digit WhatsApp number daalein.'
          : 'Please enter your name and 10-digit WhatsApp number.'
      );
      return;
    }

    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 1000)
    );
    const evaluation = evaluateBdeTest({
      answers,
      elapsedSeconds,
      pasteAttempts,
      tabSwitches,
      totalKeystrokes,
    });

    setSubmitting(true);
    try {
      const res = await submitBdeTestResult({
        full_name: fullName.trim(),
        whatsapp: cleanPhone,
        language: lang,
        answers,
        evaluation,
        elapsedSeconds,
      });
      const firstName = fullName.trim().split(/\s+/)[0] || 'there';
      setResult({
        firstName,
        evaluation,
        emailSent: res.emailSent,
      });
      toast.success(
        isHi
          ? 'Assessment submit ho gaya!'
          : 'Assessment submitted!'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      toast.error(
        isHi
          ? 'Submit karne mein issue aaya. Dubara try karein.'
          : 'Could not submit right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const timeExpired = secondsLeft === 0;

  return (
    <div className="relative min-h-screen pt-28 pb-24 bg-[#FAFAFA] text-neutral-900 selection:bg-neutral-900 selection:text-white">
      <AmbientBackground />

      <div className="container mx-auto px-4 sm:px-8 max-w-4xl relative z-10">
        {result ? (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="bg-white border border-neutral-200/90 rounded-3xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.08)] overflow-hidden font-['Plus_Jakarta_Sans',sans-serif]"
          >
            {/* Top Dossier Header Bar */}
            <div className="px-6 sm:px-10 py-5 border-b border-neutral-200 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src="/icon.webp" alt="DocuReady Dev" className="w-6 h-6 object-contain" />
                <div>
                  <div className="font-['JetBrains_Mono',monospace] text-[10px] uppercase tracking-[0.22em] text-neutral-500">
                    DocuReady Dev &bull; Executive Screening Dossier
                  </div>
                  <div className="text-xs font-semibold text-neutral-900">
                    {fullName.trim()} &bull; +91 {whatsapp.replace(/\D/g, '')}
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-['JetBrains_Mono',monospace] text-[11px] font-semibold tracking-wider uppercase ${
                  result.evaluation.outcome === 'PASS'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : result.evaluation.outcome === 'HOLD'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {result.evaluation.outcome === 'PASS' ? (
                  <Award className="w-3.5 h-3.5" />
                ) : result.evaluation.outcome === 'HOLD' ? (
                  <Clock className="w-3.5 h-3.5" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                {result.evaluation.outcome} &bull; {result.evaluation.percentage}%
              </span>
            </div>

            {/* Editorial Serif Headline */}
            <div className="px-6 sm:px-10 pt-9 pb-7 border-b border-neutral-100">
              <p className="font-['JetBrains_Mono',monospace] text-[11px] uppercase tracking-[0.18em] text-neutral-400 mb-2">
                {isHi ? 'Candidate Evaluation Summary' : 'Candidate Evaluation Summary'}
              </p>
              <h1 className="font-['Cormorant_Garamond',Georgia,serif] text-3xl sm:text-5xl font-bold tracking-tight text-neutral-950 leading-[1.08]">
                {result.evaluation.outcomeTitle[lang]}
              </h1>
              <p className="text-sm sm:text-base text-neutral-600 max-w-2xl leading-relaxed mt-3">
                {result.evaluation.outcomeMessage[lang]}
              </p>
            </div>

            {/* 2-Column Executive Split: Bracket Card + Telemetry Scorecard */}
            <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white">
              {/* Left: Dark Obsidian Bracket Card */}
              <div className="lg:col-span-7 rounded-2xl bg-gradient-to-br from-[#141519] via-[#1B1D24] to-[#23202E] text-white p-6 sm:p-8 flex flex-col justify-between border border-neutral-800 shadow-xl">
                <div>
                  <div className="font-['JetBrains_Mono',monospace] text-[10px] uppercase tracking-[0.2em] text-neutral-400 mb-3">
                    {isHi ? 'Compensation & Track Placement' : 'Compensation & Track Placement'}
                  </div>
                  <div
                    className={`font-['Cormorant_Garamond',Georgia,serif] text-2xl sm:text-3xl font-bold leading-snug ${
                      result.evaluation.outcome === 'PASS'
                        ? 'text-emerald-300'
                        : result.evaluation.outcome === 'HOLD'
                        ? 'text-amber-200'
                        : 'text-rose-300'
                    }`}
                  >
                    {result.evaluation.salaryBracket}
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-300">
                  <span>
                    {isHi ? 'Batch Cap: Top 3 Selected' : 'Batch Cap: Top 3 Selected'}
                  </span>
                  <span className="font-['JetBrains_Mono',monospace] text-[11px] text-neutral-400">
                    docuready.space
                  </span>
                </div>
              </div>

              {/* Right: Architectural Scorecard */}
              <div className="lg:col-span-5 rounded-2xl bg-[#FAFAFA] border border-neutral-200 p-5 sm:p-6 flex flex-col justify-between space-y-4">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                  {isHi ? 'Assessment Telemetry' : 'Assessment Telemetry'}
                </div>

                <div className="divide-y divide-neutral-200 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-500">Questions Completed</span>
                    <span
                      className={`font-['JetBrains_Mono',monospace] font-semibold ${
                        result.evaluation.isIncomplete ? 'text-amber-700' : 'text-neutral-900'
                      }`}
                    >
                      {result.evaluation.answeredCount} / {result.evaluation.totalQuestions}
                      {result.evaluation.isIncomplete ? ' (Incomplete)' : ''}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-500">Scenario Alignment</span>
                    <span className="font-['JetBrains_Mono',monospace] font-semibold text-neutral-900">
                      {result.evaluation.score} / {result.evaluation.maxScore} ({result.evaluation.percentage}%)
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-500">AI &amp; Integrity</span>
                    <span
                      className={`font-['JetBrains_Mono',monospace] font-semibold ${
                        result.evaluation.aiCheck.status === 'CLEAN'
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {result.evaluation.aiCheck.status}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-500">Tab Switches</span>
                    <span className="font-['JetBrains_Mono',monospace] font-semibold text-neutral-900">
                      {result.evaluation.aiCheck.tabSwitches}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-neutral-500">Paste Attempts</span>
                    <span className="font-['JetBrains_Mono',monospace] font-semibold text-neutral-900">
                      {result.evaluation.aiCheck.pasteAttempts}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Integrity Notice Strip */}
            <div className="px-6 sm:px-10 pb-8">
              {result.evaluation.aiCheck.status === 'INTEGRITY_FAIL' ? (
                <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-4 flex items-start gap-3 text-xs text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">
                      {isHi ? 'Integrity Check Flagged' : 'Integrity Check Flagged'}
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {result.evaluation.aiCheck.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 flex items-start gap-3 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">
                      {isHi ? 'Verified Genuine Submission:' : 'Verified Genuine Submission:'}
                    </span>{' '}
                    {isHi
                      ? 'Zero copy-paste ya AI flags. Aapka dossier founder ko bhej diya gaya hai.'
                      : 'Zero copy-paste or AI flags detected. Your dossier has been sent directly to the founder.'}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <>
            {/* Header Card */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="glass-card rounded-3xl p-6 sm:p-10 mb-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/icon.webp"
                    alt="DocuReady Dev"
                    className="w-6 h-6 object-contain"
                  />
                  <span className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                    DocuReady Dev &bull; Strict BDE Screening (Top 3 Selection)
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Live 12-Min Timer */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-mono font-semibold ${
                      secondsLeft <= 120
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-neutral-100 border-neutral-200 text-neutral-800'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {mins}:{secs}
                    </span>
                  </div>

                  {/* Language Selector */}
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-neutral-500" />
                    <select
                      id="test-lang"
                      value={lang}
                      onChange={(e) => setLang(e.target.value as TestLang)}
                      className="h-8 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 cursor-pointer"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hinglish (Day-to-Day)</option>
                    </select>
                  </div>
                </div>
              </div>

              <h1 className="text-2xl sm:text-4xl font-delight-black text-neutral-950 tracking-tight leading-tight mb-3">
                {isHi
                  ? 'Real-World BDE Scenario Assessment (Top 3 Selection)'
                  : 'Real-World BDE Scenario Assessment (Top 3 Selection)'}
              </h1>
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed mb-5">
                {isHi
                  ? 'Is batch mein 15+ candidates mein se sirf Top 3 shortlist honge. 8 realistic scenarios ko 12 minute ke andar apne natural calling style mein answer karein.'
                  : 'Only the top 3 candidates from this 15+ applicant pool will be shortlisted. Complete all 8 realistic scenarios within 12 minutes using your own natural calling instincts.'}
              </p>

              {/* Ultra-Strict AI & Tab-Switch Warning Banner */}
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    {isHi ? 'Strict AI & Tab-Switch Proctoring Active:' : 'Strict AI & Tab-Switch Proctoring Active:'}
                  </span>{' '}
                  {isHi
                    ? 'Copy-paste disabled hai. Tab/window switch karna, AI tools (ChatGPT/Gemini) use karna, ya 45 seconds se kam mein submit karna automatic INTEGRITY_FAIL trigger karega.'
                    : 'Copy-paste is disabled. Switching tabs/windows, using AI tools (ChatGPT/Gemini), or submitting unrealistically fast will automatically trigger an INTEGRITY_FAIL flag.'}
                </div>
              </div>
            </motion.section>

            {/* Test Form */}
            <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-6 sm:p-10 space-y-7">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-neutral-200">
                <div className="space-y-2">
                  <Label htmlFor="test_name" className="text-sm font-semibold text-neutral-900">
                    {isHi ? 'Aapka Poora Naam' : 'Your Full Name'}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="test_name"
                    placeholder="e.g., Rahul Sharma"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) setErrors((p) => ({ ...p, fullName: '' }));
                    }}
                  />
                  {errors.fullName && (
                    <p className="text-xs text-destructive">{errors.fullName}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="test_wa" className="text-sm font-semibold text-neutral-900">
                    10-Digit WhatsApp Number <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="h-10 px-3 rounded-xl border border-input bg-neutral-100 text-sm font-medium text-neutral-700 inline-flex items-center">
                      +91
                    </span>
                    <Input
                      id="test_wa"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9876543210"
                      value={whatsapp}
                      onChange={(e) => {
                        setWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10));
                        if (errors.whatsapp) setErrors((p) => ({ ...p, whatsapp: '' }));
                      }}
                    />
                  </div>
                  {errors.whatsapp && (
                    <p className="text-xs text-destructive">{errors.whatsapp}</p>
                  )}
                </div>
              </div>

              {BDE_TEST_QUESTIONS.map((q) => (
                <div key={q.id} className="space-y-2.5">
                  <Label className="text-sm font-semibold text-neutral-900 block leading-snug">
                    {q.scenario[lang]} <span className="text-destructive">*</span>
                  </Label>

                  {q.type === 'mcq' ? (
                    <div className="space-y-2">
                      {q.options.map((opt) => {
                        const selected = answers[q.id] === opt.id;
                        return (
                          <label
                            key={opt.id}
                            className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                              selected
                                ? 'bg-neutral-900/5 border-neutral-900'
                                : 'bg-white border-neutral-200 hover:border-neutral-400'
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              value={opt.id}
                              checked={selected}
                              onChange={() => setAnswer(q.id, opt.id)}
                              className="mt-0.5 h-4 w-4 border-neutral-300 text-neutral-900 focus:ring-neutral-900"
                            />
                            <span className="text-sm text-neutral-800 leading-relaxed">
                              {opt.label[lang]}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <Textarea
                      rows={3}
                      placeholder={q.placeholder[lang]}
                      value={answers[q.id] || ''}
                      onPaste={handleBlockedPasteOrDrop}
                      onDrop={handleBlockedPasteOrDrop}
                      onKeyDown={handleKeystroke}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                    />
                  )}

                  {errors[q.id] && <p className="text-xs text-destructive">{errors[q.id]}</p>}
                </div>
              ))}

              <div className="pt-6 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-4">
                <div className="inline-flex items-center gap-2 text-xs text-neutral-500">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {answeredCount} / {BDE_TEST_QUESTIONS.length} Answered &bull; Tab Switches:{' '}
                    {tabSwitches} &bull; Paste Attempts: {pasteAttempts}
                  </span>
                </div>
                <Button type="submit" size="lg" disabled={submitting}>
                  {submitting
                    ? isHi
                      ? 'Evaluating...'
                      : 'Evaluating...'
                    : timeExpired
                    ? isHi
                      ? 'Submit Incomplete Test'
                      : 'Submit Incomplete Test'
                    : isHi
                    ? 'Submit Assessment'
                    : 'Submit Assessment'}
                  <Send className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Globe,
  Send,
  ShieldCheck,
  Sparkles,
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
  TestLang,
  evaluateBdeTest,
  submitBdeTestResult,
} from '@/services/bdeTestService';

export default function BdeTestPage() {
  const [lang, setLang] = useState<TestLang>('en');
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pasteCount, setPasteCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    firstName: string;
    evaluation: BdeTestEvaluation;
    emailSent: boolean;
  } | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const isHi = lang === 'hi';

  const setAnswer = (id: string, val: string) => {
    setAnswers((prev) => ({ ...prev, [id]: val }));
    setErrors((prev) => {
      if (!prev[id]) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handlePasteDetected = () => {
    setPasteCount((c) => c + 1);
    toast.warning(
      isHi
        ? 'Friendly reminder: please apne khud ke words likhein (AI/copy-paste avoid karein).'
        : 'Friendly reminder: please type in your own words rather than pasting.'
    );
  };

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

    for (const q of BDE_TEST_QUESTIONS) {
      if (!(answers[q.id] || '').trim()) {
        nextErrors[q.id] = isHi
          ? 'Is scenario ka jawaab dein.'
          : 'Please answer this scenario.';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error(
        isHi
          ? 'Kripya apni details aur saare 8 scenarios complete karein.'
          : 'Please complete your details and all 8 scenarios.'
      );
      return;
    }

    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 1000)
    );
    const evaluation = evaluateBdeTest(answers, elapsedSeconds, pasteCount);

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
          ? 'Test complete! Aapka result aur bracket analysis ready hai.'
          : 'Assessment complete! Your result is ready.'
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

  return (
    <div className="relative min-h-screen pt-28 pb-24 bg-[#FAFAFA] text-neutral-900 selection:bg-neutral-900 selection:text-white">
      <AmbientBackground />

      <div className="container mx-auto px-4 sm:px-8 max-w-4xl relative z-10">
        {result ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="glass-card rounded-3xl p-8 sm:p-12 space-y-6"
          >
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                <Award className="w-7 h-7 text-emerald-600" />
              </div>
              <p className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                {isHi ? 'Scenario Assessment Result' : 'Scenario Assessment Result'}
              </p>
              <h1 className="text-3xl sm:text-4xl font-delight-black text-neutral-950">
                {isHi ? `Well done, ${result.firstName}!` : `Well done, ${result.firstName}!`}
              </h1>
            </div>

            {/* Encouraging Salary Bracket Card */}
            <div className="rounded-2xl bg-neutral-950 text-white p-6 sm:p-8 text-center space-y-3 border border-neutral-800 shadow-lg">
              <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                {isHi
                  ? 'Aapka Estimated Base Salary Bracket'
                  : 'Your Estimated Base Salary Bracket'}
              </div>
              <div className="text-2xl sm:text-3xl font-delight-black text-emerald-400">
                {result.evaluation.salaryBracket}
              </div>
              <div className="inline-block px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-neutral-200">
                {result.evaluation.bracketTitle[lang]} ({result.evaluation.percentage}%{' '}
                {isHi ? 'Scenario Alignment' : 'Scenario Alignment'})
              </div>
              <p className="text-sm text-neutral-300 max-w-xl mx-auto leading-relaxed pt-2">
                {result.evaluation.encouragement[lang]}
              </p>
            </div>

            {/* Candidate-side AI Check Notice */}
            {result.evaluation.aiCheck.status === 'WARNING' ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold mb-0.5">
                    {isHi ? 'AI / Authenticity Check Note' : 'AI / Authenticity Check Note'}
                  </div>
                  <p className="leading-relaxed">
                    {isHi
                      ? 'System ne note kiya ki kuch responses copy-paste ya bahut fast submit hue hain. Koi tension nahi, par founder ke saath live call mein hum aapke natural baat karne ke style par focus karenge.'
                      : 'Our system flagged copy-paste or unusually rapid completion on this attempt. No worries at all, though during the live call the founder will focus on your natural, unscripted speaking style.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 flex items-start gap-3 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    {isHi ? 'AI Check Passed:' : 'AI Check Passed:'}
                  </span>{' '}
                  {isHi
                    ? 'Aapke answers genuine aur natural lage. Aapka result founder ko bhej diya gaya hai!'
                    : 'Your responses came across as genuine and natural. Your results have been sent directly to the founder!'}
                </div>
              </div>
            )}

            <p className="text-center text-xs text-neutral-500">
              {isHi
                ? 'Founder aapke answers review karke jaldi WhatsApp par connect karenge.'
                : 'The founder will review your responses and reach out on WhatsApp if shortlisted.'}
            </p>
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
                    DocuReady Dev &bull; Practical BDE Assessment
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

              <h1 className="text-2xl sm:text-4xl font-delight-black text-neutral-950 tracking-tight leading-tight mb-3">
                {isHi
                  ? 'Real-World BDE Scenario Check (8 Quick Situations)'
                  : 'Real-World BDE Scenario Check (8 Quick Situations)'}
              </h1>
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed mb-5">
                {isHi
                  ? 'Ye koi school exam nahi hai. Hum bas ye dekhna chahte hain ki aap real clients ke saath call par kaise baat karte ho. Complete karne par aapko aapka estimated ₹5,000 se ₹10,000 base salary bracket turant dikh jayega.'
                  : 'This is not a strict exam. We simply want to see how you naturally handle everyday client situations on a call. Once finished, you will immediately see your estimated ₹5,000 to ₹10,000 base salary bracket.'}
              </p>

              {/* AI Check Warning Banner */}
              <div className="rounded-2xl bg-neutral-100 border border-neutral-200 p-4 flex items-start gap-3 text-xs text-neutral-700">
                <ShieldCheck className="w-4 h-4 text-neutral-900 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-neutral-900">
                    {isHi ? 'AI & Authenticity Check Active:' : 'AI & Authenticity Check Active:'}
                  </span>{' '}
                  {isHi
                    ? 'Please apne khud ke instincts se answer karein aur ChatGPT/AI copy-paste na karein. Har bracket positive aur growth-focused hai, aur genuine answers aapko best mentorship dilate hain.'
                    : 'Please answer from your own instincts and avoid pasting from AI/ChatGPT. Every bracket is supportive and growth-focused, and genuine answers help us mentor you properly.'}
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
                    placeholder={isHi ? 'e.g., Rahul Sharma' : 'e.g., Rahul Sharma'}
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
                    {isHi ? '10-Digit WhatsApp Number' : '10-Digit WhatsApp Number'}{' '}
                    <span className="text-destructive">*</span>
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
                      onPaste={handlePasteDetected}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                    />
                  )}

                  {errors[q.id] && <p className="text-xs text-destructive">{errors[q.id]}</p>}
                </div>
              ))}

              <div className="pt-6 border-t border-neutral-200 flex items-center justify-between gap-4">
                <div className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
                  <Sparkles className="w-3.5 h-3.5" />
                  {isHi ? '8 / 8 Scenarios' : '8 / 8 Scenarios'}
                </div>
                <Button type="submit" size="lg" disabled={submitting}>
                  {submitting
                    ? isHi
                      ? 'Analyze ho raha hai...'
                      : 'Analyzing...'
                    : isHi
                    ? 'Submit & See Salary Bracket'
                    : 'Submit & See Salary Bracket'}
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

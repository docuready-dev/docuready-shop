import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  IndianRupee,
  Laptop,
  Mail,
  Send,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import AmbientBackground from '@/components/home/AmbientBackground';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  BdeApplicationInput,
  submitBdeApplication,
} from '@/services/bdeApplicationService';

const Q4_OPTIONS = [
  'I speak fluent English',
  'I speak fluent Hindi',
  'I speak Marathi',
  'I have a reliable smartphone/laptop and steady internet for daily calling',
];

const Q5_OPTIONS = [
  "Yes, I read it and I'm excited to grow alongside a founder-led studio",
  "Honestly, I'm only looking for a large, already-established corporate company",
];

const Q6_OPTIONS = [
  'Yes, that works smoothly for me',
  "No, I won't be able to do 6 days a week or attend in-person meets",
];

const Q7_OPTIONS = [
  'Sounds fair, I like earning through performance and 20% incentives',
  "No, I'm only looking for a higher fixed salary regardless of sales",
];

const Q11_OPTIONS = [
  'Graphic Design (Logo & Brand Identity)',
  'Web Design / Custom Web Application',
  'Visiting Card & Flyer Printing Only',
  'Not sure',
];

const INITIAL_FORM: BdeApplicationInput = {
  full_name: '',
  age_and_city: '',
  whatsapp: '',
  languages_and_setup: [],
  q5_founder_stage_alignment: '',
  q6_schedule_and_meets_fit: '',
  q7_compensation_fit: '',
  q8_graphic_design_pitch: '',
  q9_website_vs_instagram: '',
  q10_mobile_app_example: '',
  q11_wholesale_portal_match: '',
  q12_outdated_site_opener: '',
  q13_why_docuready_now: '',
  q14_global_growth_vision: '',
  q15_discipline_and_drive: '',
  q16_rejection_reset: '',
  q17_direct_feedback_style: '',
  q18_income_and_call_goal: '',
  q19_candidate_questions: '',
};

const STEPS = [
  { id: 1, title: 'Getting to Know You & Basic Alignment' },
  { id: 2, title: 'Quick Real-World Service Check' },
  { id: 3, title: 'Mindset, Vision & Mutual Fit' },
];

export default function ApplyPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [dailyTargetSale, setDailyTargetSale] = useState<number>(10000);
  const [workingDaysPerMonth, setWorkingDaysPerMonth] = useState<number>(22);
  const [form, setForm] = useState<BdeApplicationInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    firstName: string;
    savedTo: 'firestore' | 'local_fallback';
    emailSent: boolean;
    mailtoUrl: string;
  } | null>(null);

  const updateField = <K extends keyof BdeApplicationInput>(
    key: K,
    value: BdeApplicationInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const toggleQ4Option = (option: string) => {
    const exists = form.languages_and_setup.includes(option);
    const next = exists
      ? form.languages_and_setup.filter((item) => item !== option)
      : [...form.languages_and_setup, option];
    updateField('languages_and_setup', next);
  };

  const validateStep = (currentStep: 1 | 2 | 3): boolean => {
    const nextErrors: Record<string, string> = {};

    if (currentStep === 1) {
      if (!form.full_name.trim()) nextErrors.full_name = 'Please enter your full name.';
      if (!form.age_and_city.trim())
        nextErrors.age_and_city = 'Please share your age and current city/area.';
      const cleanDigits = form.whatsapp.replace(/\D/g, '');
      if (cleanDigits.length !== 10) {
        nextErrors.whatsapp = 'Please enter a valid 10-digit WhatsApp number.';
      }
      if (form.languages_and_setup.length === 0) {
        nextErrors.languages_and_setup = 'Please select at least one option.';
      }
      if (!form.q5_founder_stage_alignment) {
        nextErrors.q5_founder_stage_alignment = 'Please choose an option.';
      }
      if (!form.q6_schedule_and_meets_fit) {
        nextErrors.q6_schedule_and_meets_fit = 'Please choose an option.';
      }
      if (!form.q7_compensation_fit) {
        nextErrors.q7_compensation_fit = 'Please choose an option.';
      }
    }

    if (currentStep === 2) {
      if (!form.q8_graphic_design_pitch.trim()) {
        nextErrors.q8_graphic_design_pitch = 'Please write your 2-sentence response.';
      }
      if (!form.q9_website_vs_instagram.trim()) {
        nextErrors.q9_website_vs_instagram = 'Please share how you would explain this.';
      }
      if (!form.q10_mobile_app_example.trim()) {
        nextErrors.q10_mobile_app_example = 'Please share 1 simple everyday example.';
      }
      if (!form.q11_wholesale_portal_match) {
        nextErrors.q11_wholesale_portal_match = 'Please select a service.';
      }
      if (!form.q12_outdated_site_opener.trim()) {
        nextErrors.q12_outdated_site_opener = 'Please write your 2–3 line opening.';
      }
    }

    if (currentStep === 3) {
      if (!form.q13_why_docuready_now.trim()) {
        nextErrors.q13_why_docuready_now = 'Please share what made you apply.';
      }
      if (!form.q14_global_growth_vision.trim()) {
        nextErrors.q14_global_growth_vision = 'Please share your perspective.';
      }
      if (!form.q15_discipline_and_drive.trim()) {
        nextErrors.q15_discipline_and_drive = 'Please share what keeps you going.';
      }
      if (!form.q16_rejection_reset.trim()) {
        nextErrors.q16_rejection_reset = 'Please describe how you reset.';
      }
      if (!form.q17_direct_feedback_style.trim()) {
        nextErrors.q17_direct_feedback_style = 'Please share how you take feedback.';
      }
      if (!form.q18_income_and_call_goal.trim()) {
        nextErrors.q18_income_and_call_goal = 'Please share your monthly goal and effort.';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Please complete all required questions in this section.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(3)) return;

    setSubmitting(true);
    try {
      const normalized: BdeApplicationInput = {
        ...form,
        full_name: form.full_name.trim(),
        age_and_city: form.age_and_city.trim(),
        whatsapp: form.whatsapp.replace(/\D/g, ''),
      };
      const res = await submitBdeApplication(normalized);
      const firstName = normalized.full_name.split(/\s+/)[0] || 'there';
      setSubmittedResult({
        firstName,
        savedTo: res.savedTo,
        emailSent: res.emailSent,
        mailtoUrl: res.mailtoUrl,
      });
      toast.success('Application submitted successfully!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      toast.error('Could not submit right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen pt-28 pb-24 bg-[#FAFAFA] text-neutral-900 selection:bg-neutral-900 selection:text-white">
      <AmbientBackground />

      <div className="container mx-auto px-4 sm:px-8 max-w-4xl relative z-10">
        {submittedResult ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="glass-card rounded-3xl p-8 sm:p-12 text-center"
          >
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-7 h-7 text-emerald-600" />
            </div>

            <p className="text-xs font-mono uppercase tracking-widest text-neutral-500 mb-2">
              Application Received
            </p>
            <h1 className="text-3xl sm:text-4xl font-delight-black text-neutral-950 mb-4">
              Thank you, {submittedResult.firstName}!
            </h1>
            <p className="text-base text-neutral-600 max-w-xl mx-auto leading-relaxed mb-8">
              We&apos;ve received your BDE application for DocuReady Dev. The founder reviews every
              application personally and will reach out to you directly on WhatsApp if you are
              shortlisted for a quick intro call.
            </p>

            {!submittedResult.emailSent && submittedResult.savedTo === 'local_fallback' && (
              <div className="max-w-lg mx-auto mb-8 p-4 rounded-2xl bg-neutral-100 border border-neutral-200 text-left text-xs text-neutral-700 space-y-3">
                <p>
                  <strong>Note:</strong> Your application has been saved locally in this browser.
                  You can also send a direct email copy to the founder in one click:
                </p>
                <a
                  href={submittedResult.mailtoUrl}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 text-white font-semibold hover:bg-neutral-800 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email Application Copy to desk@docuready.space
                </a>
              </div>
            )}

            <div className="text-xs text-neutral-500">
              Questions? Reach us at{' '}
              <a
                href="mailto:desk@docuready.space"
                className="text-neutral-900 font-semibold underline"
              >
                desk@docuready.space
              </a>
            </div>
          </motion.div>
        ) : (
          <>
            {/* ========================================================= */}
            {/* 1. PAGE HEADER & HONEST FOUNDER INTRO                     */}
            {/* ========================================================= */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="glass-card rounded-3xl p-6 sm:p-10 mb-8"
            >
              <div className="flex items-center gap-3 mb-4">
                <img
                  src="/icon.webp"
                  alt="DocuReady Dev"
                  className="w-6 h-6 object-contain"
                />
                <span className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                  DocuReady Dev &bull; BDE Screening &amp; Application
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-delight-black text-neutral-950 tracking-tight leading-tight mb-5">
                DocuReady Dev: Business Development Executive (Cold Calling &amp; Lead Generation)
              </h1>

              <div className="space-y-3 text-sm sm:text-base text-neutral-700 leading-relaxed mb-7">
                <p className="font-semibold text-neutral-900">
                  Welcome to DocuReady Dev (docuready.space).
                </p>
                <p>
                  Before you jump into the questions, here is a quick, honest look at how we work:
                </p>
                <p>
                  DocuReady Dev is currently run solo by the founder and is actively expanding into a
                  structured, corporate level digital studio serving clients across India and around
                  the world. Because we are in this growth phase, you will work directly alongside
                  the founder rather than sitting inside a slow, multi-layered corporate department.
                  We are looking for grounded, open minded people who enjoy ownership, value direct
                  mentorship, and want their income and career growth to scale directly with the
                  clients they help bring in.
                </p>
              </div>

              {/* Role Snapshot Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-6 border-t border-neutral-200">
                <div className="rounded-2xl bg-neutral-50 border border-neutral-200/80 p-4 flex items-start gap-3">
                  <Briefcase className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-0.5">
                      Core Services We Sell
                    </div>
                    <div className="text-sm font-medium text-neutral-900">
                      Graphic Design, Web Design, and Mobile App Development
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-neutral-50 border border-neutral-200/80 p-4 flex items-start gap-3">
                  <Laptop className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-0.5">
                      Work Mode
                    </div>
                    <div className="text-sm font-medium text-neutral-900">
                      Work From Home (Initially) + 2 to 4 in-person team meets per month at WeWork
                      or a designated Mumbai venue
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-neutral-50 border border-neutral-200/80 p-4 flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-0.5">
                      Schedule
                    </div>
                    <div className="text-sm font-medium text-neutral-900">
                      6 days a week (Monday to Saturday). Sundays + 2nd and 4th Saturdays of every
                      month are official holidays.
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-neutral-50 border border-neutral-200/80 p-4 flex items-start gap-3">
                  <IndianRupee className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-0.5">
                      Compensation
                    </div>
                    <div className="text-sm font-medium text-neutral-900">
                      ₹5,000 to ₹10,000 per month (performance based) + Flat 20% Commission on every
                      paid client conversion (₹3,000+ minimum project floor)
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>

            {/* ========================================================= */}
            {/* 2. 3-STEP PROGRESS BAR                                    */}
            {/* ========================================================= */}
            <div className="mb-6">
              <div className="grid grid-cols-3 gap-2.5">
                {STEPS.map((s) => {
                  const isActive = step === s.id;
                  const isCompleted = step > s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if (s.id < step) setStep(s.id as 1 | 2 | 3);
                      }}
                      disabled={s.id > step}
                      className={`text-left rounded-2xl border p-3.5 transition-all ${
                        isActive
                          ? 'bg-neutral-900 text-white border-neutral-900 shadow-md'
                          : isCompleted
                          ? 'bg-white text-neutral-900 border-neutral-300 hover:border-neutral-900 cursor-pointer'
                          : 'bg-white/60 text-neutral-400 border-neutral-200 cursor-not-allowed'
                      }`}
                    >
                      <div className="text-[10px] font-mono uppercase tracking-wider opacity-75 mb-1">
                        Section {s.id} of 3
                      </div>
                      <div className="text-xs sm:text-sm font-semibold leading-snug">
                        {s.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ========================================================= */}
            {/* 3. APPLICATION FORM                                       */}
            {/* ========================================================= */}
            <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-6 sm:p-10">
              {step === 1 && (
                <div className="space-y-7">
                  <div className="border-b border-neutral-200 pb-4">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-500 mb-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Section 1 of 3
                    </div>
                    <h2 className="text-xl sm:text-2xl font-delight-bold text-neutral-950">
                      Getting to Know You &amp; Basic Alignment
                    </h2>
                  </div>

                  {/* Interactive Real-Time Earning Calculator */}
                  {(() => {
                    const monthlySales = dailyTargetSale * workingDaysPerMonth;
                    const commission = Math.round(monthlySales * 0.2);
                    const totalMin = commission + 5000;
                    const totalMax = commission + 10000;
                    const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`;
                    return (
                      <div className="rounded-2xl bg-neutral-950 text-white p-5 sm:p-6 border border-neutral-800 shadow-lg space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                              Interactive Estimator
                            </div>
                            <h3 className="text-lg font-delight-bold text-white">
                              Your Potential Earning
                            </h3>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-neutral-200">
                            Flat 20% Commission + ₹5k–₹10k Base
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="daily_target_slider" className="text-neutral-300 font-medium">
                                Single Day&apos;s Target Sale
                              </label>
                              <span className="font-mono font-bold text-white">
                                {fmt(dailyTargetSale)} / day
                              </span>
                            </div>
                            <input
                              id="daily_target_slider"
                              type="range"
                              min={10000}
                              max={50000}
                              step={1000}
                              value={dailyTargetSale}
                              onChange={(e) => setDailyTargetSale(Number(e.target.value))}
                              className="w-full accent-white cursor-pointer"
                            />
                            <div className="flex justify-between text-[10px] font-mono text-neutral-400">
                              <span>Min ₹10,000</span>
                              <span>₹50,000</span>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="working_days_slider" className="text-neutral-300 font-medium">
                                Working Days / Month
                              </label>
                              <span className="font-mono font-bold text-white">
                                {workingDaysPerMonth} days
                              </span>
                            </div>
                            <input
                              id="working_days_slider"
                              type="range"
                              min={20}
                              max={26}
                              step={1}
                              value={workingDaysPerMonth}
                              onChange={(e) => setWorkingDaysPerMonth(Number(e.target.value))}
                              className="w-full accent-white cursor-pointer"
                            />
                            <div className="flex justify-between text-[10px] font-mono text-neutral-400">
                              <span>Min 20 days</span>
                              <span>26 days</span>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/10">
                          <div className="rounded-xl bg-white/5 p-3">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                              Monthly Sales
                            </div>
                            <div className="text-base font-bold text-white mt-0.5">
                              {fmt(monthlySales)}
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/5 p-3">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                              20% Commission
                            </div>
                            <div className="text-base font-bold text-emerald-400 mt-0.5">
                              {fmt(commission)}
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/10 border border-white/15 p-3">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-300">
                              Total Monthly Earning
                            </div>
                            <div className="text-base font-bold text-white mt-0.5">
                              {fmt(totalMin)} – {fmt(totalMax)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Q1 */}
                  <div className="space-y-2">
                    <Label htmlFor="full_name" className="text-sm font-semibold text-neutral-900">
                      1. What&apos;s your full name? <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="full_name"
                      placeholder="Your full name"
                      value={form.full_name}
                      onChange={(e) => updateField('full_name', e.target.value)}
                    />
                    {errors.full_name && (
                      <p className="text-xs text-destructive">{errors.full_name}</p>
                    )}
                  </div>

                  {/* Q2 */}
                  <div className="space-y-2">
                    <Label htmlFor="age_and_city" className="text-sm font-semibold text-neutral-900">
                      2. How old are you, and which city or area are you currently based in?{' '}
                      <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="age_and_city"
                      placeholder="e.g., 24, Andheri West, Mumbai"
                      value={form.age_and_city}
                      onChange={(e) => updateField('age_and_city', e.target.value)}
                    />
                    {errors.age_and_city && (
                      <p className="text-xs text-destructive">{errors.age_and_city}</p>
                    )}
                  </div>

                  {/* Q3 */}
                  <div className="space-y-2">
                    <Label htmlFor="whatsapp" className="text-sm font-semibold text-neutral-900">
                      3. What&apos;s the best 10-digit WhatsApp number to reach you on?{' '}
                      <span className="text-destructive">*</span>
                    </Label>
                    <div className="flex items-center gap-2">
                      <span className="h-10 px-3 rounded-xl border border-input bg-neutral-100 text-sm font-medium text-neutral-700 inline-flex items-center">
                        +91
                      </span>
                      <Input
                        id="whatsapp"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="9876543210"
                        value={form.whatsapp}
                        onChange={(e) =>
                          updateField('whatsapp', e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                      />
                    </div>
                    {errors.whatsapp && (
                      <p className="text-xs text-destructive">{errors.whatsapp}</p>
                    )}
                  </div>

                  {/* Q4 */}
                  <div className="space-y-2.5">
                    <Label className="text-sm font-semibold text-neutral-900 block">
                      4. Which languages are you comfortable speaking on calls, and is your work
                      setup ready? <span className="text-destructive">*</span>
                    </Label>
                    <div className="space-y-2">
                      {Q4_OPTIONS.map((option) => {
                        const checked = form.languages_and_setup.includes(option);
                        return (
                          <label
                            key={option}
                            className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                              checked
                                ? 'bg-neutral-900/5 border-neutral-900'
                                : 'bg-white border-neutral-200 hover:border-neutral-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleQ4Option(option)}
                              className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
                            />
                            <span className="text-sm text-neutral-800">{option}</span>
                          </label>
                        );
                      })}
                    </div>
                    {errors.languages_and_setup && (
                      <p className="text-xs text-destructive">{errors.languages_and_setup}</p>
                    )}
                  </div>

                  {/* Q5 */}
                  <RadioQuestion
                    number={5}
                    question="Just to be on the same page: did you read the note above and understand that DocuReady Dev is currently a solo founder-run studio scaling toward a corporate and global operation?"
                    name="q5_founder_stage_alignment"
                    options={Q5_OPTIONS}
                    value={form.q5_founder_stage_alignment}
                    onChange={(val) => updateField('q5_founder_stage_alignment', val)}
                    error={errors.q5_founder_stage_alignment}
                  />

                  {/* Q6 */}
                  <RadioQuestion
                    number={6}
                    question="Does our work schedule and hybrid meet setup work for you? (6 days a week, Mon to Sat, with Sundays + 2nd & 4th Saturdays off, plus 2 to 4 in-person meets a month in Mumbai)"
                    name="q6_schedule_and_meets_fit"
                    options={Q6_OPTIONS}
                    value={form.q6_schedule_and_meets_fit}
                    onChange={(val) => updateField('q6_schedule_and_meets_fit', val)}
                    error={errors.q6_schedule_and_meets_fit}
                  />

                  {/* Q7 */}
                  <RadioQuestion
                    number={7}
                    question="How do you feel about the pay structure: ₹5,000 to ₹10,000/month performance-linked base pay plus a flat 20% commission on every paid client conversion?"
                    name="q7_compensation_fit"
                    options={Q7_OPTIONS}
                    value={form.q7_compensation_fit}
                    onChange={(val) => updateField('q7_compensation_fit', val)}
                    error={errors.q7_compensation_fit}
                  />
                </div>
              )}

              {step === 2 && (
                <div className="space-y-7">
                  <div className="border-b border-neutral-200 pb-4">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-500 mb-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Section 2 of 3
                    </div>
                    <h2 className="text-xl sm:text-2xl font-delight-bold text-neutral-950">
                      Quick Real-World Service Check
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Plain English, no tech jargon—just how you&apos;d talk to a real business owner.
                    </p>
                  </div>

                  <TextareaQuestion
                    id="q8"
                    number={8}
                    question='Suppose a new cafe or clinic owner asks you, "Why should I pay for Graphic Design when I can just make a quick logo myself on a free app?" How would you explain the difference in 2 simple sentences?'
                    value={form.q8_graphic_design_pitch}
                    onChange={(val) => updateField('q8_graphic_design_pitch', val)}
                    error={errors.q8_graphic_design_pitch}
                  />

                  <TextareaQuestion
                    id="q9"
                    number={9}
                    question='Imagine a local shop owner says, "I already have an Instagram page, why do I need a website?" In everyday words, how would you explain why having their own website still matters?'
                    value={form.q9_website_vs_instagram}
                    onChange={(val) => updateField('q9_website_vs_instagram', val)}
                    error={errors.q9_website_vs_instagram}
                  />

                  <TextareaQuestion
                    id="q10"
                    number={10}
                    question="In your own words, when does a business actually benefit from having a Mobile App instead of just a website? Share 1 simple everyday example."
                    value={form.q10_mobile_app_example}
                    onChange={(val) => updateField('q10_mobile_app_example', val)}
                    error={errors.q10_mobile_app_example}
                  />

                  <RadioQuestion
                    number={11}
                    question="Quick match: A wholesale distributor tells you they want a portal where their regular buyers can log in, check live stock prices, and place bulk orders online. Which DocuReady Dev service would you pitch them?"
                    name="q11_wholesale_portal_match"
                    options={Q11_OPTIONS}
                    value={form.q11_wholesale_portal_match}
                    onChange={(val) => updateField('q11_wholesale_portal_match', val)}
                    error={errors.q11_wholesale_portal_match}
                  />

                  <TextareaQuestion
                    id="q12"
                    number={12}
                    question="Imagine you're calling a business owner whose current website looks outdated and slow on mobile. Write the exact 2 to 3 lines you'd say to start the conversation naturally without sounding like a pushy telemarketer."
                    value={form.q12_outdated_site_opener}
                    onChange={(val) => updateField('q12_outdated_site_opener', val)}
                    error={errors.q12_outdated_site_opener}
                  />
                </div>
              )}

              {step === 3 && (
                <div className="space-y-7">
                  <div className="border-b border-neutral-200 pb-4">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-500 mb-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Section 3 of 3
                    </div>
                    <h2 className="text-xl sm:text-2xl font-delight-bold text-neutral-950">
                      Mindset, Vision &amp; Mutual Fit
                    </h2>
                  </div>

                  <TextareaQuestion
                    id="q13"
                    number={13}
                    question="What made you apply to DocuReady Dev right now instead of applying only to big, established companies?"
                    value={form.q13_why_docuready_now}
                    onChange={(val) => updateField('q13_why_docuready_now', val)}
                    error={errors.q13_why_docuready_now}
                  />

                  <TextareaQuestion
                    id="q14"
                    number={14}
                    question="How do you look at a solo-run studio expanding into a corporate-level agency with clients around the world? Where do you see yourself fitting into that growth over the next 6 to 12 months?"
                    value={form.q14_global_growth_vision}
                    onChange={(val) => updateField('q14_global_growth_vision', val)}
                    error={errors.q14_global_growth_vision}
                  />

                  <TextareaQuestion
                    id="q15"
                    number={15}
                    question="Growing an early-stage company takes daily discipline, resilience, and self-drive without someone watching over your shoulder. Are you genuinely ready to put your all into this every working day, and what keeps you going when results take a few days to show?"
                    value={form.q15_discipline_and_drive}
                    onChange={(val) => updateField('q15_discipline_and_drive', val)}
                    error={errors.q15_discipline_and_drive}
                  />

                  <TextareaQuestion
                    id="q16"
                    number={16}
                    question='Picture this: you make 15 calls in the morning and hear "not interested" or get hung up on every time. How do you reset your head before dialing the 16th number?'
                    value={form.q16_rejection_reset}
                    onChange={(val) => updateField('q16_rejection_reset', val)}
                    error={errors.q16_rejection_reset}
                  />

                  <TextareaQuestion
                    id="q17"
                    number={17}
                    question="Because you'll be working directly with the founder, feedback will be direct, honest, and fast. How do you usually take it when someone points out what needs fixing in your pitch or approach?"
                    value={form.q17_direct_feedback_style}
                    onChange={(val) => updateField('q17_direct_feedback_style', val)}
                    error={errors.q17_direct_feedback_style}
                  />

                  <TextareaQuestion
                    id="q18"
                    number={18}
                    question="With a flat 20% commission on closed projects, what monthly income are you personally aiming for, and how many daily calls or hours are you willing to put in to get there?"
                    value={form.q18_income_and_call_goal}
                    onChange={(val) => updateField('q18_income_and_call_goal', val)}
                    error={errors.q18_income_and_call_goal}
                  />

                  <TextareaQuestion
                    id="q19"
                    number={19}
                    required={false}
                    question="Your turn to ask: After reading about the role and answering these questions, do you have any questions, doubts, or thoughts about the company, targets, work mode, or payouts before we chat?"
                    placeholder="Optional — share any questions or thoughts you have..."
                    value={form.q19_candidate_questions}
                    onChange={(val) => updateField('q19_candidate_questions', val)}
                  />
                </div>
              )}

              {/* Form Navigation */}
              <div className="mt-10 pt-6 border-t border-neutral-200 flex items-center justify-between gap-4">
                {step > 1 ? (
                  <Button type="button" variant="outline" onClick={handleBack} disabled={submitting}>
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back
                  </Button>
                ) : (
                  <div className="text-xs text-neutral-400">Step 1 of 3</div>
                )}

                {step < 3 ? (
                  <Button key="btn-next" type="button" size="lg" onClick={handleNext}>
                    Continue
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                ) : (
                  <Button key="btn-submit" type="submit" size="lg" disabled={submitting}>
                    {submitting ? 'Submitting...' : 'Submit Application'}
                    <Send className="w-4 h-4 ml-2" />
                  </Button>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

function RadioQuestion({
  number,
  question,
  name,
  options,
  value,
  onChange,
  error,
}: {
  number: number;
  question: string;
  name: string;
  options: string[];
  value: string;
  onChange: (val: string) => void;
  error?: string;
}) {
  return (
    <div className="space-y-2.5">
      <Label className="text-sm font-semibold text-neutral-900 block leading-snug">
        {number}. {question} <span className="text-destructive">*</span>
      </Label>
      <div className="space-y-2">
        {options.map((option) => {
          const selected = value === option;
          return (
            <label
              key={option}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                selected
                  ? 'bg-neutral-900/5 border-neutral-900'
                  : 'bg-white border-neutral-200 hover:border-neutral-400'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
                className="mt-0.5 h-4 w-4 border-neutral-300 text-neutral-900 focus:ring-neutral-900"
              />
              <span className="text-sm text-neutral-800">{option}</span>
            </label>
          );
        })}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function TextareaQuestion({
  id,
  number,
  question,
  value,
  onChange,
  error,
  required = true,
  placeholder = 'Write your answer here...',
}: {
  id: string;
  number: number;
  question: string;
  value: string;
  onChange: (val: string) => void;
  error?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-semibold text-neutral-900 block leading-snug">
        {number}. {question}{' '}
        {required ? (
          <span className="text-destructive">*</span>
        ) : (
          <span className="text-xs font-normal text-neutral-400">(Optional)</span>
        )}
      </Label>
      <Textarea
        id={id}
        rows={3}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

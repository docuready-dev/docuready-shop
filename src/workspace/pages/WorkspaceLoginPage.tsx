import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Phone,
  ShieldAlert,
  KeyRound,
  ArrowRight,
  Delete,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceShell from '../components/WorkspaceShell';
import {
  ApiError,
  isWorkspaceSeeded,
  seedStarterWorkspaceData,
  workspaceFetch,
} from '../api';
import { isFirebaseConfigured } from '../firebase';
import { WorkspaceUser } from '../types';
import logoBlackImg from '../../assets/logo-black.webp';

export default function WorkspaceLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawNext = searchParams.get('next') || '';
  const safeNextForRole = (role: WorkspaceUser['role']) => {
    if (role === 'CALLER') return '/workspace/dialer';
    if (rawNext.startsWith('/workspace/')) return rawNext;
    return '/workspace/admin';
  };

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [firebaseMissing] = useState(() => !isFirebaseConfigured());
  const [needsSeed, setNeedsSeed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedSuccessNote, setSeedSuccessNote] = useState<string | null>(null);

  // Forced first-login PIN change modal state
  const [forcePinSetupUser, setForcePinSetupUser] = useState<WorkspaceUser | null>(null);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseMissing) return;
    let mounted = true;
    (async () => {
      try {
        const seeded = await isWorkspaceSeeded();
        if (mounted && !seeded) {
          setNeedsSeed(true);
        }
      } catch (err) {
        if (mounted && err instanceof Error && err.message.includes('Anonymous')) {
          setErrorMsg(err.message);
        }
      }

      try {
        const res = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/me');
        if (!mounted) return;
        if (res.must_change_pin || res.user.must_change_pin) {
          setForcePinSetupUser(res.user);
        } else {
          navigate(safeNextForRole(res.user.role), { replace: true });
        }
      } catch {
        // Stay on login page
      }
    })();
    return () => {
      mounted = false;
    };
  }, [firebaseMissing, navigate, searchParams]);

  const handleSeedStarterData = async () => {
    setSeeding(true);
    setErrorMsg(null);
    try {
      const res = await seedStarterWorkspaceData();
      setNeedsSeed(false);
      if (res.alreadySeeded) {
        toast.info('Workspace baseline is already initialized.');
      } else {
        setSeedSuccessNote(
          `Workspace initialized with clean baseline. Founder: ${res.superadminMobile} (PIN 103124) • Test BDE1: ${res.callerMobile} (PIN 000000 • Weekly Payout).`
        );
        toast.success('Clean workspace baseline initialized.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize Firestore workspace.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSeeding(false);
    }
  };

  const handleDigitClick = (digit: string) => {
    if (pin.length < 6) {
      setPin((prev) => `${prev}${digit}`);
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (!/^\d{10}$/.test(cleanMobile)) {
      setErrorMsg('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('Enter your 6-digit numeric security PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: cleanMobile, pin }),
      });

      if (res.must_change_pin || res.user.must_change_pin) {
        setForcePinSetupUser(res.user);
        toast.info('Temporary PIN verified. Please set your private 6-digit PIN.');
        return;
      }

      toast.success(`Signed in as ${res.user.name}`);
      navigate(safeNextForRole(res.user.role), { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to authenticate with Firebase Firestore.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (!/^\d{6}$/.test(newPin)) {
      setSetupError('New PIN must be exactly 6 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setSetupError('PIN confirmation does not match.');
      return;
    }

    setSetupBusy(true);
    try {
      const res = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/change-pin', {
        method: 'POST',
        body: JSON.stringify({ new_pin: newPin }),
      });
      toast.success('Private 6-digit PIN activated.');
      navigate(safeNextForRole(res.user.role), { replace: true });
    } catch (err) {
      setSetupError(err instanceof ApiError ? err.message : 'Failed to update PIN.');
    } finally {
      setSetupBusy(false);
    }
  };

  return (
    <WorkspaceShell title="Sign In">
      <div className="min-h-[88vh] flex items-center justify-center py-8">
        <div className="w-full max-w-md bg-white border border-gray-200 rounded-lg p-7">
          <div className="flex items-center justify-between mb-6">
            <img src={logoBlackImg} alt="DocuReady Dev" className="h-8 w-auto object-contain" />
            <span className="text-[11px] font-medium text-gray-600 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded">
              Internal Staff
            </span>
          </div>

          <h1 className="text-lg font-semibold text-gray-900 tracking-tight">DocuReady Workspace Access</h1>
          <p className="text-xs text-gray-500 mt-1">
            Restricted access. Only Superadmin-registered mobile numbers can authenticate.
          </p>

          {firebaseMissing && (
            <div className="mt-5 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl p-3.5 space-y-1">
              <p className="font-bold text-amber-800">Firebase Configuration Required</p>
              <p>
                Add <code className="bg-amber-100 px-1 rounded">VITE_FIREBASE_*</code> keys in{' '}
                <code className="bg-amber-100 px-1 rounded">.env</code> (see{' '}
                <code className="bg-amber-100 px-1 rounded">WORKSPACE_SETUP.md</code>) and rebuild.
              </p>
            </div>
          )}

          {needsSeed && !firebaseMissing && (
            <div className="mt-5 bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Database className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950">
                  <p className="font-bold text-emerald-900">Fresh Workspace Detected</p>
                  <p className="text-emerald-800 mt-0.5">
                    Initialize Founder Superadmin access and single test BDE (<code className="bg-emerald-100 px-1 rounded">BDE1</code> • <code className="bg-emerald-100 px-1 rounded">1234567890</code> • PIN <code className="bg-emerald-100 px-1 rounded">000000</code> • Weekly payout) with clean zero-lead storage.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSeedStarterData}
                disabled={seeding}
                className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs transition-colors"
              >
                {seeding ? 'Initializing Cloud Firestore...' : 'Seed Starter Data'}
              </button>
            </div>
          )}

          {seedSuccessNote && (
            <div className="mt-5 flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-xl p-3.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{seedSuccessNote}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mt-5 flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
                10-Digit Mobile Number
              </label>
              <div className="flex items-center bg-white border border-gray-300 focus-within:border-gray-900 rounded-md overflow-hidden transition-colors">
                <span className="px-3 py-2.5 text-sm font-medium text-gray-600 border-r border-gray-200 bg-gray-50 flex items-center gap-1.5 select-none">
                  <Phone className="w-3.5 h-3.5 text-gray-500" />
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="98XXXXXXXX"
                  className="w-full bg-transparent px-3.5 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none tabular-nums tracking-wide"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  6-Digit Security PIN
                </label>
                <button
                  type="button"
                  onClick={() => setShowKeypad((v) => !v)}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  {showKeypad ? 'Hide Keypad' : 'Touch Keypad'}
                </button>
              </div>
              <div className="flex items-center bg-slate-50 border border-slate-200 focus-within:border-emerald-600 focus-within:bg-white rounded-xl overflow-hidden transition-colors">
                <span className="pl-3.5 text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full bg-transparent px-3 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none tracking-[0.45em] tabular-nums"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="px-3.5 py-3 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {showKeypad && (
                <div className="grid grid-cols-3 gap-2 mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDigitClick(d)}
                      className="py-2.5 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors tabular-nums shadow-2xs"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPin('')}
                    className="py-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 bg-white border border-slate-200 rounded-lg"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigitClick('0')}
                    className="py-2.5 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg tabular-nums shadow-2xs"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Backspace"
                    className="py-2.5 flex items-center justify-center text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <span>{submitting ? 'Authenticating...' : 'Access Workspace'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-[11px] text-slate-500 text-center">
            5 failed PIN attempts lock account automatically. Contact Superadmin to unlock.
          </p>
        </div>
      </div>

      {/* Forced First-Login Private PIN Setup Modal */}
      {forcePinSetupUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-amber-300 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-700 mb-3">
              <KeyRound className="w-5 h-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Mandatory First-Login Security Setup</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">Set Your Private 6-Digit PIN</h2>
            <p className="text-xs text-slate-600 mt-1">
              Hi <span className="text-slate-900 font-semibold">{forcePinSetupUser.name}</span>, choose a private 6-digit PIN different from your temporary PIN before entering.
            </p>

            {setupError && (
              <div className="mt-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3">
                {setupError}
              </div>
            )}

            <form onSubmit={handlePinSetupSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">New 6-Digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-base text-slate-900 tracking-[0.45em] tabular-nums focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm 6-Digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-base text-slate-900 tracking-[0.45em] tabular-nums focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={setupBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm transition-colors"
              >
                {setupBusy ? 'Updating PIN...' : 'Activate Private PIN & Enter'}
              </button>
            </form>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

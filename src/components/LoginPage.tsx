import React, { useEffect, useRef, useState } from 'react';
import {
  Mail,
  Lock,
  Phone,
  KeyRound,
  User as UserIcon,
  Eye,
  EyeOff,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  readRememberedEmail,
  readRememberedPhone,
  useAuth,
} from '../context/AuthContext';
import {
  CircuitBackground,
  HudPanel,
  NavyRadarHud,
  HudCursorReticle,
} from './VisualEffects';

type AuthMode = 'signin' | 'signup' | 'phone' | 'reset';

const LOGO_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-10_at_12.11.31_AM_9ac23b12.jpeg';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+971', label: 'AE +971' },
  { code: '+65', label: 'SG +65' },
  { code: '+49', label: 'DE +49' },
  { code: '+81', label: 'JP +81' },
  { code: '+33', label: 'FR +33' },
];

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

function parseInitialPhone(saved: string): { countryCode: string; localNumber: string } {
  const trimmed = saved.trim();
  if (!trimmed) {
    return { countryCode: '+91', localNumber: '' };
  }
  const sortedCodes = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const item of sortedCodes) {
    if (trimmed.startsWith(item.code)) {
      return {
        countryCode: item.code,
        localNumber: trimmed.slice(item.code.length),
      };
    }
  }
  return { countryCode: '+91', localNumber: trimmed };
}

function buildE164Phone(countryCode: string, rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  return `${countryCode}${digits}`;
}

function formatAuthError(err: unknown, mode: AuthMode): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email address or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email address. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid phone number with country code (for example, +91 98765 43210).';
    case 'auth/missing-phone-number':
      return 'Please enter your mobile number to receive a verification code.';
    case 'auth/invalid-verification-code':
      return 'That verification code is incorrect. Please check the 6-digit SMS code and try again.';
    case 'auth/code-expired':
      return 'This verification code has expired. Please request a new code.';
    case 'auth/quota-exceeded':
      return 'SMS verification quota was reached for this project. Please try again later or sign in with Google.';
    case 'auth/captcha-check-failed':
    case 'auth/missing-recaptcha-token':
      return 'Security verification could not be completed. Please try sending the code again.';
    case 'auth/billing-not-enabled':
      return 'Live SMS delivery requires the Firebase Blaze plan, or you can use test phone numbers configured under Firebase Console > Authentication > Sign-in method > Phone.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/operation-not-allowed':
      return mode === 'phone'
        ? 'Phone sign-in is not yet enabled in your Firebase project. Enable it under Firebase Console > Authentication > Sign-in method > Phone.'
        : 'Email & Password sign-in is not yet enabled in your Firebase project. Enable it under Firebase Console > Authentication > Sign-in method, or use Continue with Google.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Unable to complete authentication. Please try again.';
  }
}

export default function LoginPage({ onBackToLanding }: { onBackToLanding: () => void }) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    clearPhoneRecaptcha,
    sendResetEmail,
  } = useAuth();

  const initialPhone = parseInitialPhone(readRememberedPhone());

  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => readRememberedEmail());
  const [password, setPassword] = useState('');
  const [countryCode, setCountryCode] = useState(initialPhone.countryCode);
  const [phoneInput, setPhoneInput] = useState(initialPhone.localNumber);
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [sentPhoneDisplay, setSentPhoneDisplay] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const clearRecaptchaRef = useRef(clearPhoneRecaptcha);
  clearRecaptchaRef.current = clearPhoneRecaptcha;

  useEffect(() => {
    return () => {
      clearRecaptchaRef.current();
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const resetPhoneFlow = () => {
    setConfirmationResult(null);
    setOtpCode('');
    setSentPhoneDisplay('');
    setResendCooldown(0);
    clearPhoneRecaptcha();
  };

  const switchMode = (nextMode: AuthMode) => {
    if (mode === 'phone' && nextMode !== 'phone') {
      resetPhoneFlow();
    }
    setMode(nextMode);
    setError(null);
    setNotice(null);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle(rememberMe);
    } catch (err) {
      setError(formatAuthError(err, mode));
    } finally {
      setGoogleLoading(false);
    }
  };

  const requestPhoneCode = async (targetE164: string) => {
    if (!recaptchaContainerRef.current) {
      setError('Verification service is initializing. Please try again.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const confirmation = await sendPhoneOtp(
        targetE164,
        recaptchaContainerRef.current,
        rememberMe
      );
      setConfirmationResult(confirmation);
      setSentPhoneDisplay(targetE164);
      setOtpCode('');
      setResendCooldown(30);
      setNotice(`Verification code sent to ${targetE164}. Enter the 6-digit SMS code below.`);
    } catch (err) {
      setError(formatAuthError(err, 'phone'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!confirmationResult) {
      const e164 = buildE164Phone(countryCode, phoneInput);
      if (!E164_PHONE_REGEX.test(e164)) {
        setError('Please enter a valid mobile number (7 to 15 digits including country code).');
        return;
      }
      await requestPhoneCode(e164);
      return;
    }

    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your phone.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyPhoneOtp(confirmationResult, cleanedOtp, rememberMe);
    } catch (err) {
      setError(formatAuthError(err, 'phone'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !sentPhoneDisplay || submitting) return;
    await requestPhoneCode(sentPhoneDisplay);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email ID.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await sendResetEmail(trimmedEmail);
        setNotice(
          'Password reset link sent. Check your inbox (and spam folder) to reset your password.'
        );
      } catch (err) {
        setError(formatAuthError(err, mode));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(trimmedEmail, password, rememberMe);
      } else {
        await signUpWithEmail(trimmedEmail, password, fullName, rememberMe);
      }
    } catch (err) {
      setError(formatAuthError(err, mode));
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = submitting || googleLoading;
  const isPrimaryAuthMode = mode === 'signin' || mode === 'signup';

  return (
    <div className="min-h-screen bg-[#FAF8F2] text-[#0A1628] selection:bg-[#16468A]/20 selection:text-[#0A1628] relative overflow-x-hidden flex flex-col">
      <CircuitBackground animated />
      <HudCursorReticle enabled />
      <div ref={recaptchaContainerRef} />

      {/* Top Navigation Bar */}
      <header className="relative z-30 h-20 liquid-chrome border-b border-[#16468A]/20">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-full flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToLanding}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border border-[#16468A]/55 bg-white shadow-[0_0_16px_rgba(22,70,138,0.22)] shrink-0">
              <img
                src={LOGO_SRC}
                alt="Vastav AI Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.03]"
              />
            </div>
            <span className="text-xl font-heading font-bold tracking-[0.12em] uppercase text-[#0A1628] group-hover:text-[#123A73] transition-colors">
              Vastav AI
            </span>
          </button>

          <button
            type="button"
            onClick={onBackToLanding}
            className="liquid-btn-glass rounded-xl px-4 py-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#0A1628] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft size={14} className="text-[#123A73]" />
            Platform Overview
          </button>
        </div>
      </header>

      {/* Centered Split Login Viewport */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 lg:px-10 py-12">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Identity & Assurance Column */}
          <div className="lg:col-span-5 hidden lg:flex">
            <HudPanel
              withScanLine
              entrance="bottom-left"
              delay={0}
              className="w-full p-8 flex flex-col justify-between gap-8"
            >
              <div className="space-y-3">
                <p className="text-xs font-mono font-semibold uppercase tracking-[0.2em] text-[#123A73]">
                  <span className="font-heading">Vastav AI</span> · Shield of Truth
                </p>
                <h1
                  className="text-3xl font-heading font-bold tracking-tight text-[#0A1628] leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Forensic Access to Digital Verification
                </h1>
                <p className="text-sm text-[#2B3E58] leading-relaxed">
                  Detailed AI-powered forensic analysis and downloadable verification reports
                </p>
              </div>

              <div className="flex-1 flex items-center justify-center py-4">
                <NavyRadarHud size={240} scanning>
                  <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#16468A] bg-white shadow-[0_0_28px_rgba(22,70,138,0.3)]">
                    <img
                      src={LOGO_SRC}
                      alt="Vastav AI Shield of Truth Emblem"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.03]"
                    />
                  </div>
                </NavyRadarHud>
              </div>
            </HudPanel>
          </div>

          {/* Right Liquid-Glass Login Card */}
          <div className="lg:col-span-7 flex">
            <HudPanel
              entrance="bottom-right"
              delay={0.09}
              className="w-full p-7 sm:p-10 flex flex-col justify-center"
            >
              <div className="w-full max-w-md mx-auto space-y-6">
                {/* Mobile Emblem Header */}
                <div className="flex lg:hidden items-center gap-3 pb-2">
                  <div className="w-12 h-12 rounded-full overflow-hidden border border-[#16468A]/60 bg-white shadow-[0_0_16px_rgba(22,70,138,0.22)] shrink-0">
                    <img
                      src={LOGO_SRC}
                      alt="Vastav AI"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.03]"
                    />
                  </div>
                  <div>
                    <p className="text-base font-heading font-bold uppercase tracking-[0.12em] text-[#0A1628]">
                      Vastav AI
                    </p>
                    <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#123A73]">
                      Shield of Truth
                    </p>
                  </div>
                </div>

                {/* Heading */}
                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-3xl font-heading font-bold tracking-tight text-[#0A1628]">
                    {mode === 'signin'
                      ? 'Sign In to Vastav AI'
                      : mode === 'signup'
                      ? 'Create Analyst Account'
                      : mode === 'phone'
                      ? 'Sign In with Phone'
                      : 'Reset Your Password'}
                  </h2>
                  <p className="text-sm text-[#536884]">
                    {mode === 'signin'
                      ? 'Continue with Google, your phone number, or email ID and password.'
                      : mode === 'signup'
                      ? 'Register with your email ID, or continue with Google or your phone number.'
                      : mode === 'phone'
                      ? confirmationResult
                        ? `Enter the 6-digit SMS code sent to ${sentPhoneDisplay}.`
                        : 'Enter your mobile number to receive a one-time SMS verification code.'
                      : 'Enter your registered email ID and we will send a password reset link.'}
                  </p>
                </div>

                {/* Sign In / Create Account Mode Switch */}
                {isPrimaryAuthMode && (
                  <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl liquid-glass-inset">
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className={`relative py-2.5 rounded-xl text-sm font-semibold tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                        mode === 'signin'
                          ? 'text-white'
                          : 'text-[#2B3E58] hover:text-[#0A1628]'
                      }`}
                    >
                      {mode === 'signin' && (
                        <motion.span
                          layoutId="login-mode-slider"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
                        />
                      )}
                      <span className="relative z-10">Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className={`relative py-2.5 rounded-xl text-sm font-semibold tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                        mode === 'signup'
                          ? 'text-white'
                          : 'text-[#2B3E58] hover:text-[#0A1628]'
                      }`}
                    >
                      {mode === 'signup' && (
                        <motion.span
                          layoutId="login-mode-slider"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-xl liquid-btn-primary pointer-events-none"
                        />
                      )}
                      <span className="relative z-10">Create Account</span>
                    </button>
                  </div>
                )}

                {/* Quick Sign-In Options: Google & Phone Number */}
                {isPrimaryAuthMode && (
                  <>
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={isBusy}
                        className="w-full h-12 px-5 rounded-2xl liquid-btn-glass flex items-center justify-center gap-3 text-sm font-semibold text-[#0A1628] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {googleLoading ? (
                          <Loader2 size={18} className="animate-spin text-[#123A73]" />
                        ) : (
                          <GoogleMark />
                        )}
                        <span>
                          {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode('phone')}
                        disabled={isBusy}
                        className="w-full h-12 px-5 rounded-2xl liquid-btn-glass flex items-center justify-center gap-3 text-sm font-semibold text-[#0A1628] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <Phone size={17} className="text-[#123A73]" />
                        <span>Continue with Phone Number</span>
                      </button>
                    </div>

                    {/* Divider */}
                    <div className="flex items-center gap-4">
                      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#16468A]/30 to-[#16468A]/40" />
                      <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#536884] whitespace-nowrap">
                        or continue with email
                      </span>
                      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#16468A]/30 to-[#16468A]/40" />
                    </div>
                  </>
                )}

                {/* Error & Notice Banners */}
                {error && (
                  <div
                    role="alert"
                    className="p-4 rounded-2xl liquid-glass-alert flex items-start gap-3 text-xs text-[#0A1628] leading-relaxed"
                  >
                    <AlertTriangle size={16} className="text-[#123A73] shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {notice && (
                  <div
                    role="status"
                    className="p-4 rounded-2xl liquid-glass-inset border-[#16468A]/50 flex items-start gap-3 text-xs text-[#0A1628] leading-relaxed"
                  >
                    <CheckCircle2 size={16} className="text-[#123A73] shrink-0 mt-0.5" />
                    <span>{notice}</span>
                  </div>
                )}

                {/* Phone Number + OTP Form */}
                {mode === 'phone' ? (
                  <form onSubmit={handlePhoneSubmit} className="space-y-4" noValidate>
                    {!confirmationResult ? (
                      <>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-phone"
                            className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#2B3E58]"
                          >
                            Mobile Number
                          </label>
                          <div className="flex items-center gap-2.5">
                            <select
                              aria-label="Country dialing code"
                              value={countryCode}
                              onChange={(e) => setCountryCode(e.target.value)}
                              className="h-12 px-3 rounded-xl liquid-input text-xs font-mono font-semibold text-[#0A1628] shrink-0 cursor-pointer"
                            >
                              {COUNTRY_CODES.map((item) => (
                                <option key={item.code} value={item.code}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                            <div className="relative flex-1">
                              <Phone
                                size={16}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-[#536884] pointer-events-none"
                              />
                              <input
                                id="auth-phone"
                                type="tel"
                                autoComplete="tel-national"
                                maxLength={20}
                                required
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="98765 43210"
                                className="w-full h-12 pl-10 pr-4 rounded-xl liquid-input text-sm text-[#0A1628] placeholder:text-[#7A8FA8]"
                              />
                            </div>
                          </div>
                          <p className="text-[11px] text-[#536884]">
                            Select your country code or type a full international number starting with +.
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rememberMe}
                            onClick={() => setRememberMe((prev) => !prev)}
                            className="flex items-center gap-3 text-left cursor-pointer select-none group"
                          >
                            <span
                              className={`w-11 h-6 rounded-full border transition-colors relative shrink-0 flex items-center px-0.5 ${
                                rememberMe
                                  ? 'bg-[#16468A]/25 border-[#16468A] shadow-[0_0_12px_rgba(22,70,138,0.28)]'
                                  : 'bg-[#E4EAF2] border-[#A3B4CA]'
                              }`}
                            >
                              <motion.span
                                layout
                                transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                                className={`block w-4 h-4 rounded-full shadow-sm ${
                                  rememberMe
                                    ? 'ml-auto bg-[#123A73]'
                                    : 'mr-auto bg-[#536884]'
                                }`}
                              />
                            </span>
                            <span className="text-xs text-[#2B3E58] group-hover:text-[#0A1628] transition-colors">
                              Keep me signed in on this device · Your scans stay saved in your cloud vault
                            </span>
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={isBusy}
                          className="w-full h-12 mt-2 rounded-2xl liquid-btn-primary text-sm font-bold tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {submitting ? (
                            <>
                              <Loader2 size={16} className="animate-spin" />
                              Sending Code...
                            </>
                          ) : (
                            <>
                              Send Verification Code
                              <ChevronRight size={16} />
                            </>
                          )}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="px-4 py-3 rounded-xl liquid-glass-inset flex items-center justify-between gap-3 text-xs">
                          <span className="font-mono font-semibold text-[#0A1628] truncate">
                            {sentPhoneDisplay}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              resetPhoneFlow();
                              setError(null);
                              setNotice(null);
                            }}
                            className="text-xs font-semibold text-[#123A73] hover:text-[#0A1628] whitespace-nowrap cursor-pointer"
                          >
                            Change Number
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-otp"
                            className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#2B3E58]"
                          >
                            6-Digit Verification Code
                          </label>
                          <div className="relative">
                            <KeyRound
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-[#536884] pointer-events-none"
                            />
                            <input
                              id="auth-otp"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              required
                              autoFocus
                              value={otpCode}
                              onChange={(e) =>
                                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                              }
                              placeholder="000000"
                              className="w-full h-12 pl-10 pr-4 rounded-xl liquid-input text-base font-mono font-semibold tracking-[0.28em] text-[#0A1628] placeholder:text-[#7A8FA8]"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isBusy || otpCode.length < 6}
                          className="w-full h-12 mt-2 rounded-2xl liquid-btn-primary text-sm font-bold tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {submitting ? (
                            <>
                              <Loader2 size={16} className="animate-spin" />
                              Verifying Code...
                            </>
                          ) : (
                            <>
                              Verify & Sign In
                              <ChevronRight size={16} />
                            </>
                          )}
                        </button>

                        <div className="flex items-center justify-center pt-1">
                          <button
                            type="button"
                            onClick={handleResendOtp}
                            disabled={resendCooldown > 0 || submitting}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#123A73] hover:text-[#0A1628] disabled:text-[#7A8FA8] disabled:cursor-not-allowed cursor-pointer"
                          >
                            <RotateCcw size={13} />
                            {resendCooldown > 0
                              ? `Resend code in ${resendCooldown}s`
                              : 'Resend verification code'}
                          </button>
                        </div>
                      </>
                    )}
                  </form>
                ) : (
                  /* Email & Password / Reset Form */
                  <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    {mode === 'signup' && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-fullname"
                          className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#2B3E58]"
                        >
                          Full Name
                        </label>
                        <div className="relative">
                          <UserIcon
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536884] pointer-events-none"
                          />
                          <input
                            id="auth-fullname"
                            type="text"
                            autoComplete="name"
                            maxLength={120}
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Enter your full name"
                            className="w-full h-12 pl-10 pr-4 rounded-xl liquid-input text-sm text-[#0A1628] placeholder:text-[#7A8FA8]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#2B3E58]"
                      >
                        Email ID
                      </label>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536884] pointer-events-none"
                        />
                        <input
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          maxLength={256}
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full h-12 pl-10 pr-4 rounded-xl liquid-input text-sm text-[#0A1628] placeholder:text-[#7A8FA8]"
                        />
                      </div>
                    </div>

                    {mode !== 'reset' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="auth-password"
                            className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#2B3E58]"
                          >
                            Password
                          </label>
                          {mode === 'signin' && (
                            <button
                              type="button"
                              onClick={() => switchMode('reset')}
                              className="text-xs font-medium text-[#123A73] hover:text-[#0A1628] transition-colors cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Lock
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536884] pointer-events-none"
                          />
                          <input
                            id="auth-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete={
                              mode === 'signin' ? 'current-password' : 'new-password'
                            }
                            minLength={6}
                            maxLength={128}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={
                              mode === 'signin'
                                ? 'Enter your password'
                                : 'Minimum 6 characters'
                            }
                            className="w-full h-12 pl-10 pr-11 rounded-xl liquid-input text-sm text-[#0A1628] placeholder:text-[#7A8FA8]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#536884] hover:text-[#0A1628] cursor-pointer"
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>
                    )}

                    {mode !== 'reset' && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rememberMe}
                          onClick={() => setRememberMe((prev) => !prev)}
                          className="flex items-center gap-3 text-left cursor-pointer select-none group"
                        >
                          <span
                            className={`w-11 h-6 rounded-full border transition-colors relative shrink-0 flex items-center px-0.5 ${
                              rememberMe
                                ? 'bg-[#16468A]/25 border-[#16468A] shadow-[0_0_12px_rgba(22,70,138,0.28)]'
                                : 'bg-[#E4EAF2] border-[#A3B4CA]'
                            }`}
                          >
                            <motion.span
                              layout
                              transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                              className={`block w-4 h-4 rounded-full shadow-sm ${
                                rememberMe
                                  ? 'ml-auto bg-[#123A73]'
                                  : 'mr-auto bg-[#536884]'
                              }`}
                            />
                          </span>
                          <span className="text-xs text-[#2B3E58] group-hover:text-[#0A1628] transition-colors">
                            Keep me signed in on this device · Your scans stay saved in your cloud vault
                          </span>
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full h-12 mt-2 rounded-2xl liquid-btn-primary text-sm font-bold tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          {mode === 'signin'
                            ? 'Signing In...'
                            : mode === 'signup'
                            ? 'Creating Account...'
                            : 'Sending Link...'}
                        </>
                      ) : (
                        <>
                          {mode === 'signin'
                            ? 'Sign In with Email'
                            : mode === 'signup'
                            ? 'Create Account'
                            : 'Send Reset Link'}
                          <ChevronRight size={16} />
                        </>
                      )}
                    </button>
                  </form>
                )}

                {(mode === 'reset' || mode === 'phone') && (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="w-full py-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#123A73] hover:text-[#0A1628] transition-colors cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                )}
              </div>
            </HudPanel>
          </div>
        </div>
      </main>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

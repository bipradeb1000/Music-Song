import React, { useState, useEffect, useRef } from "react";
import {
  Music,
  Mail,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  X,
  UserCheck,
} from "lucide-react";
import {
  ApiError,
  StoredAccountSession,
  UserAccount,
  requestEmailLoginOtp,
  verifyEmailLoginOtp,
  startGoogleOAuth,
} from "../utils/authApi";

interface LoginScreenProps {
  onAuthenticated: (token: string, account: UserAccount, isNewAccount: boolean) => void;
  savedSessions?: StoredAccountSession[];
  onSelectSavedSession?: (session: StoredAccountSession) => void;
  initialError?: string | null;
  isSwitchMode?: boolean;
  onCancelSwitch?: () => void;
}

const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.5-5.5 3.5-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 2.9 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"
    />
    <path
      fill="#4285F4"
      d="M21.4 10.5H12v3.6h5.5c-.3 1.4-1.1 2.6-2.3 3.4l3.5 2.7c2-1.9 3.2-4.6 3.2-7.9 0-.7-.1-1.3-.2-1.8z"
      opacity="0"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onAuthenticated,
  savedSessions = [],
  onSelectSavedSession,
  initialError = null,
  isSwitchMode = false,
  onCancelSwitch,
}) => {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [challengeId, setChallengeId] = useState("");
  const [targetEmail, setTargetEmail] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (step === "otp") {
      setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
    }
  }, [step]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setErrorCode(null);
    setInfoNotice(null);

    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await requestEmailLoginOtp(normalized);
      setChallengeId(res.challengeId);
      setTargetEmail(res.email);
      setOtpDigits(["", "", "", "", "", ""]);
      setResendCooldown(res.resendAfterSeconds || 45);
      setDevOtpHint(res.mode === "dev_preview" && res.devOtp ? res.devOtp : null);
      setStep("otp");
      setInfoNotice(
        res.mode === "email"
          ? `Real 6-digit OTP sent to ${res.email}. Check your inbox or spam folder.`
          : `Local dev test OTP generated for ${res.email}.`
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Failed to send Email OTP.");
      setErrorCode(apiErr?.code || null);
      if (apiErr?.retryAfterSeconds) {
        setResendCooldown(apiErr.retryAfterSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setErrorCode(null);
    setInfoNotice(null);
    setOauthLoading(true);
    try {
      const { url } = await startGoogleOAuth("login");
      window.location.href = url;
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Could not start Google OAuth.");
      setErrorCode(apiErr?.code || null);
      setOauthLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }
    setError(null);
    setErrorCode(null);
    setLoading(true);
    try {
      const res = await verifyEmailLoginOtp(challengeId, code);
      onAuthenticated(res.token, res.account, res.isNewAccount);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Incorrect OTP. Please try again.");
      setErrorCode(apiErr?.code || null);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        next[i] = clean[i] || "";
      }
      setOtpDigits(next);
      otpInputRefs.current[Math.min(5, clean.length - 1)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const fullOtpEntered = otpDigits.join("").length === 6;

  return (
    <div
      id="login-screen-overlay"
      className="fixed inset-0 z-[10050] bg-slate-950 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[620px] h-[340px] rounded-full bg-blue-600/15 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[260px] rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md bg-slate-900/95 border border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 flex flex-col gap-5 my-auto">
        {isSwitchMode && onCancelSwitch && (
          <button
            type="button"
            onClick={onCancelSwitch}
            aria-label="Cancel switch account"
            className="absolute top-4 right-4 p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        )}

        {/* Branding Header */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-900/40 ring-1 ring-white/20">
            <Music size={26} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black tracking-wider text-white">
              MUSIC &amp; SONG EDITOR
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {isSwitchMode
                ? "Switch or sign in using Email OTP or Google OAuth"
                : "Sign in with Email OTP or Google OAuth to sync your music & songs across any device"}
            </p>
          </div>
        </div>

        {/* Status Alerts */}
        {error && (
          <div
            id="login-error-banner"
            className="bg-rose-950/60 border border-rose-500/50 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-rose-200"
          >
            <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span>
                {errorCode === "EMAIL_NOT_CONFIGURED"
                  ? "Email OTP is not configured on this server yet."
                  : errorCode === "GOOGLE_OAUTH_NOT_CONFIGURED"
                    ? "Google OAuth is not configured on this server yet."
                    : error}
              </span>
              {errorCode === "EMAIL_NOT_CONFIGURED" && (
                <span className="text-[11px] font-mono text-rose-300/90 leading-snug">
                  Set <code className="bg-slate-950/70 px-1 rounded">RESEND_API_KEY</code> +{" "}
                  <code className="bg-slate-950/70 px-1 rounded">EMAIL_FROM</code> (or SMTP vars{" "}
                  <code className="bg-slate-950/70 px-1 rounded">SMTP_HOST</code>,{" "}
                  <code className="bg-slate-950/70 px-1 rounded">SMTP_USER</code>,{" "}
                  <code className="bg-slate-950/70 px-1 rounded">SMTP_PASS</code>) in{" "}
                  <code className="bg-slate-950/70 px-1 rounded">.env</code>.
                </span>
              )}
              {errorCode === "GOOGLE_OAUTH_NOT_CONFIGURED" && (
                <span className="text-[11px] font-mono text-rose-300/90 leading-snug">
                  Set <code className="bg-slate-950/70 px-1 rounded">GOOGLE_CLIENT_ID</code> and{" "}
                  <code className="bg-slate-950/70 px-1 rounded">GOOGLE_CLIENT_SECRET</code> in{" "}
                  <code className="bg-slate-950/70 px-1 rounded">.env</code>.
                </span>
              )}
            </div>
          </div>
        )}

        {infoNotice && !error && (
          <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-2xl p-3 flex items-center gap-2 text-xs text-emerald-200">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{infoNotice}</span>
          </div>
        )}

        {devOtpHint && step === "otp" && (
          <div className="bg-amber-950/50 border border-amber-500/50 rounded-2xl p-3 flex flex-col gap-1 text-xs text-amber-200">
            <span className="font-bold uppercase tracking-wider text-[10px] text-amber-300">
              Local Dev Test OTP (Email Keys Not Set)
            </span>
            <div className="flex items-center justify-between">
              <span className="font-mono text-lg font-black tracking-[0.28em] text-white">
                {devOtpHint}
              </span>
              <button
                type="button"
                onClick={() => setOtpDigits(devOtpHint.split(""))}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Fill OTP
              </button>
            </div>
          </div>
        )}

        {step === "email" ? (
          <div className="flex flex-col gap-4">
            <form onSubmit={handleRequestOtp} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="login-email-input"
                  className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                  <input
                    id="login-email-input"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-12 pl-10 pr-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 text-white text-sm placeholder:text-slate-600 focus:outline-none"
                  />
                </div>
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Mail size={12} className="text-blue-400" />
                  <span>A real 6-digit OTP will be sent to this email address.</span>
                </span>
              </div>

              <button
                id="login-send-otp-btn"
                type="submit"
                disabled={loading || oauthLoading || !email.trim().includes("@")}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-500 hover:from-blue-500 hover:to-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-blue-950/50 cursor-pointer transition-all"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Sending Email OTP...</span>
                  </>
                ) : (
                  <>
                    <Mail size={16} />
                    <span>Login with Email OTP</span>
                  </>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-800" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">OR</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            {/* Google OAuth Button */}
            <button
              id="login-google-oauth-btn"
              type="button"
              disabled={loading || oauthLoading}
              onClick={handleGoogleLogin}
              className="w-full h-12 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-md cursor-pointer transition-all"
            >
              {oauthLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin text-slate-700" />
                  <span>Connecting to Google...</span>
                </>
              ) : (
                <>
                  <GoogleIcon />
                  <span>Continue with Google (OAuth)</span>
                </>
              )}
            </button>

            {savedSessions.length > 0 && onSelectSavedSession && (
              <div className="pt-3 border-t border-slate-800 flex flex-col gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 font-mono">
                  Saved Accounts on This Device
                </span>
                <div className="flex flex-col gap-1.5">
                  {savedSessions.map((sess) => (
                    <button
                      key={sess.account.id}
                      type="button"
                      onClick={() => onSelectSavedSession(sess)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                          <UserCheck size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {sess.account.email}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            ID: {sess.account.id}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-blue-400 shrink-0">Open</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
            <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Mail size={15} className="text-blue-400 shrink-0" />
                <span className="text-xs font-mono font-bold text-white truncate">
                  {targetEmail}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setError(null);
                  setInfoNotice(null);
                  setDevOtpHint(null);
                }}
                className="text-[11px] text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft size={12} />
                <span>Change</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono text-center">
                Enter 6-Digit Email OTP
              </label>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    id={`login-otp-digit-${idx}`}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="h-12 text-center text-lg font-black font-mono rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                ))}
              </div>
            </div>

            <button
              id="login-verify-otp-btn"
              type="submit"
              disabled={loading || !fullOtpEntered}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer transition-all"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Verifying OTP...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Verify &amp; Enter Studio</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={() => handleRequestOtp()}
                className="text-xs font-semibold text-slate-400 hover:text-blue-300 disabled:text-slate-600 flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw size={12} />
                <span>
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend Email OTP"}
                </span>
              </button>
            </div>

            <div
              id="login-otp-spam-highlight"
              className="rounded-2xl bg-amber-500/15 border border-amber-400/60 px-3.5 py-3 text-center flex flex-col gap-1.5 shadow-inner"
            >
              <p className="text-[11px] font-extrabold leading-relaxed text-amber-200 tracking-wide uppercase">
                IF YOU ARE NOT RECIVE &apos;OTP&apos; then
                <br />
                CHECK THIS &quot;<span className="text-white underline decoration-amber-400/80 break-all">{targetEmail}</span>&quot; EMAIL&apos;S SPAM SECTION. SOMETIME &apos;OTP&apos; GOES THERE FOR MISS UNDERSTANDING.
              </p>
              <p className="text-[11px] font-black text-emerald-300 tracking-wider uppercase">
                IT IS SAFE VERIFIED BY *AVAST.*
              </p>
            </div>
          </form>
        )}

        <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-slate-500 pt-1">
          <ShieldCheck size={12} className="text-emerald-500" />
          <span>Unique 10-digit ID • Cloud-synced songs across all devices</span>
        </div>
      </div>
    </div>
  );
};

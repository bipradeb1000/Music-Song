import React, { useState, useEffect } from "react";
import {
  Settings,
  X,
  User,
  Copy,
  Check,
  Mail,
  LogOut,
  Trash2,
  Repeat,
  RefreshCw,
  ChevronRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Keyboard,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";
import {
  ApiError,
  StoredAccountSession,
  UserAccount,
  requestChangeEmailOtp,
  verifyChangeEmailOtp,
  startGoogleOAuth,
} from "../utils/authApi";

interface AccountSettingsModalProps {
  account: UserAccount;
  syncStatus: "idle" | "syncing" | "synced" | "offline" | "error";
  syncedTrackCount: number;
  lastSyncError: string | null;
  savedSessions: StoredAccountSession[];
  onSyncNow: () => Promise<void>;
  onAccountUpdated: (updated: UserAccount) => void;
  onSwitchAccountRequest: () => void;
  onSelectSavedSession: (session: StoredAccountSession) => void;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onOpenShortcuts: () => void;
  onOpenTutorial: () => void;
  onClose: () => void;
}

const GoogleMiniIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.5-5.5 3.5-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 2.9 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"
    />
  </svg>
);

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  account,
  syncStatus,
  syncedTrackCount,
  lastSyncError,
  savedSessions,
  onSyncNow,
  onAccountUpdated,
  onSwitchAccountRequest,
  onSelectSavedSession,
  onLogout,
  onDeleteAccount,
  onOpenShortcuts,
  onOpenTutorial,
  onClose,
}) => {
  const [view, setView] = useState<"menu" | "account">("menu");
  const [copiedId, setCopiedId] = useState(false);

  // Change Email / Google Account flow
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [changeStep, setChangeStep] = useState<"email" | "otp">("email");
  const [challengeId, setChallengeId] = useState("");
  const [targetEmail, setTargetEmail] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Delete confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((v) => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const copyAccountId = async () => {
    try {
      await navigator.clipboard.writeText(account.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {}
  };

  const handleSendChangeEmailOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setNotice(null);
    const cleaned = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setError("Please enter a valid new email address.");
      return;
    }
    setBusy(true);
    try {
      const res = await requestChangeEmailOtp(cleaned);
      setChallengeId(res.challengeId);
      setTargetEmail(res.email);
      setOtpInput("");
      setResendCooldown(res.resendAfterSeconds || 45);
      setDevOtpHint(res.mode === "dev_preview" && res.devOtp ? res.devOtp : null);
      setChangeStep("otp");
      setNotice(
        res.mode === "email"
          ? `OTP sent to ${res.email}. Check your inbox.`
          : `Local dev test OTP generated for ${res.email}.`
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Failed to send OTP to new email.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyChangeEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleanOtp = otpInput.replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      setError("Enter the 6-digit OTP sent to your new email.");
      return;
    }
    setBusy(true);
    try {
      const res = await verifyChangeEmailOtp(challengeId, cleanOtp);
      onAccountUpdated(res.account);
      setShowChangeEmail(false);
      setChangeStep("email");
      setNewEmail("");
      setOtpInput("");
      setDevOtpHint(null);
      setNotice(`Email updated to ${res.account.email}!`);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Incorrect OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleChangeWithGoogleOAuth = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const { url } = await startGoogleOAuth("change_email");
      window.location.href = url;
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Could not start Google OAuth.");
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") return;
    setError(null);
    setBusy(true);
    try {
      await onDeleteAccount();
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Failed deleting account.");
      setBusy(false);
    }
  };

  const handleLogoutClick = async () => {
    setBusy(true);
    try {
      await onLogout();
    } finally {
      setBusy(false);
    }
  };

  const otherSessions = savedSessions.filter((s) => s.account.id !== account.id);

  return (
    <div
      id="settings-modal-overlay"
      className="fixed inset-0 z-[9995] bg-slate-950/85 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5">
            {view === "account" ? (
              <button
                type="button"
                onClick={() => {
                  setView("menu");
                  setShowChangeEmail(false);
                  setShowDeleteConfirm(false);
                  setError(null);
                  setNotice(null);
                }}
                aria-label="Back to settings"
                className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              >
                <ArrowLeft size={15} />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Settings size={16} />
              </div>
            )}
            <h2 className="text-sm font-black tracking-wider text-white uppercase">
              {view === "menu" ? "SETTINGS" : "ACCOUNT DETAILS"}
            </h2>
          </div>

          <button
            id="settings-close-btn"
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-3">
          {error && (
            <div className="bg-rose-950/60 border border-rose-500/50 rounded-xl p-2.5 flex items-start gap-2 text-xs text-rose-200">
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-2.5 flex items-center gap-2 text-xs text-emerald-200">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {view === "menu" ? (
            <>
              <button
                id="settings-account-details-btn"
                type="button"
                onClick={() => setView("account")}
                className="w-full p-3.5 rounded-2xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
                    <User size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">Account details</div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      ID: {account.id} • {account.email}
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} className="text-slate-500 shrink-0" />
              </button>

              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-950/70 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                    <Cloud size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-200">Cloud Music Sync</div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {syncStatus === "syncing"
                        ? "Syncing tracks..."
                        : syncStatus === "offline"
                          ? "Offline cache mode"
                          : syncStatus === "error"
                            ? lastSyncError || "Sync error"
                            : `${syncedTrackCount} track${syncedTrackCount === 1 ? "" : "s"} synced`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={syncStatus === "syncing"}
                  onClick={() => onSyncNow()}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-blue-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={11} className={syncStatus === "syncing" ? "animate-spin" : ""} />
                  <span>Sync</span>
                </button>
              </div>

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Keyboard size={14} className="text-slate-400" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <ChevronRight size={14} className="text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTutorial();
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <PlayCircle size={14} className="text-blue-400" />
                    <span>Studio Video Guide</span>
                  </span>
                  <ChevronRight size={14} className="text-slate-600" />
                </button>
              </div>
            </>
          ) : (
            <>
              {/* ID & Email Card */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                      Account ID (10 Digits)
                    </div>
                    <div
                      id="account-details-id-value"
                      className="text-lg font-black font-mono tracking-widest text-blue-400 mt-0.5"
                    >
                      {account.id}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copyAccountId}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    <span>{copiedId ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                      <span>Email / Account</span>
                      {account.googleSub && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 text-[9px] font-bold">
                          <ShieldCheck size={9} /> Google
                        </span>
                      )}
                    </div>
                    <div
                      id="account-details-email-value"
                      className="text-sm font-bold text-white mt-0.5 flex items-center gap-1.5 truncate"
                    >
                      <Mail size={13} className="text-blue-400 shrink-0" />
                      <span className="truncate">{account.email}</span>
                    </div>
                  </div>
                  <button
                    id="account-change-email-toggle-btn"
                    type="button"
                    onClick={() => {
                      setShowChangeEmail((v) => !v);
                      setShowDeleteConfirm(false);
                      setChangeStep("email");
                      setError(null);
                      setNotice(null);
                      setDevOtpHint(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-[11px] font-bold text-blue-300 cursor-pointer shrink-0"
                  >
                    {showChangeEmail ? "Cancel" : "Change"}
                  </button>
                </div>
              </div>

              {/* Change Email / Google Account Flow */}
              {showChangeEmail && (
                <div className="bg-slate-950/90 border border-blue-500/40 rounded-2xl p-3.5 flex flex-col gap-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-300 font-mono">
                    Change Email or Google Account
                  </div>

                  {devOtpHint && changeStep === "otp" && (
                    <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-2 flex items-center justify-between text-xs text-amber-200">
                      <span className="font-mono font-bold">DEV OTP: {devOtpHint}</span>
                      <button
                        type="button"
                        onClick={() => setOtpInput(devOtpHint)}
                        className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold cursor-pointer"
                      >
                        Fill
                      </button>
                    </div>
                  )}

                  {changeStep === "email" ? (
                    <>
                      <form onSubmit={handleSendChangeEmailOtp} className="flex flex-col gap-2.5">
                        <input
                          id="change-email-input"
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="Enter new email address"
                          className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-blue-500 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={busy || !newEmail.trim().includes("@")}
                          className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}
                          <span>Send Email OTP</span>
                        </button>
                      </form>

                      <div className="flex items-center gap-2">
                        <div className="h-px flex-1 bg-slate-800" />
                        <span className="text-[9px] font-mono text-slate-500 uppercase">OR</span>
                        <div className="h-px flex-1 bg-slate-800" />
                      </div>

                      <button
                        id="account-change-google-oauth-btn"
                        type="button"
                        disabled={busy}
                        onClick={handleChangeWithGoogleOAuth}
                        className="w-full h-9 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <GoogleMiniIcon />
                        <span>Change via Google OAuth</span>
                      </button>
                    </>
                  ) : (
                    <form onSubmit={handleVerifyChangeEmailOtp} className="flex flex-col gap-2.5">
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        OTP sent to <span className="text-white font-bold">{targetEmail}</span>
                      </div>
                      <input
                        id="change-email-otp-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-blue-500 text-center text-sm font-black font-mono tracking-[0.35em] text-white focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={busy || otpInput.length !== 6}
                          className="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          <span>Verify &amp; Update</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || resendCooldown > 0}
                          onClick={() => handleSendChangeEmailOtp()}
                          className="px-3 h-9 rounded-xl bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          {resendCooldown > 0 ? `${resendCooldown}s` : "Resend"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Saved other accounts quick switch */}
              {otherSessions.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                    Quick Switch Saved Accounts
                  </span>
                  {otherSessions.map((sess) => (
                    <button
                      key={sess.account.id}
                      type="button"
                      onClick={() => onSelectSavedSession(sess)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="text-white truncate">
                        {sess.account.email}{" "}
                        <span className="font-mono text-slate-500">({sess.account.id})</span>
                      </span>
                      <span className="text-[10px] font-bold text-blue-400 shrink-0">Switch</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Account Actions */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  id="account-switch-btn"
                  type="button"
                  disabled={busy}
                  onClick={onSwitchAccountRequest}
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Repeat size={14} className="text-blue-400" />
                  <span>Switch Account</span>
                </button>

                <button
                  id="account-logout-btn"
                  type="button"
                  disabled={busy}
                  onClick={handleLogoutClick}
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-950 hover:bg-amber-950/40 border border-slate-700 hover:border-amber-500/50 text-amber-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <LogOut size={14} />
                  <span>Log Out</span>
                </button>

                <button
                  id="account-delete-toggle-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowDeleteConfirm((v) => !v);
                    setDeleteConfirmText("");
                    setError(null);
                  }}
                  className="w-full h-10 px-3.5 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  <span>Delete Account</span>
                </button>
              </div>

              {showDeleteConfirm && (
                <div className="bg-rose-950/50 border border-rose-500/60 rounded-2xl p-3.5 flex flex-col gap-2.5">
                  <p className="text-[11px] text-rose-200 leading-snug">
                    This permanently deletes account <strong>{account.id}</strong> ({account.email})
                    and all synced music &amp; songs across every device. Type <strong>DELETE</strong>{" "}
                    to confirm.
                  </p>
                  <input
                    id="account-delete-confirm-input"
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="h-9 px-3 rounded-xl bg-slate-950 border border-rose-500/50 text-xs font-mono text-white focus:outline-none"
                  />
                  <button
                    id="account-delete-confirm-btn"
                    type="button"
                    disabled={busy || deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                    onClick={handleConfirmDelete}
                    className="w-full h-9 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    <span>Permanently Delete Account</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

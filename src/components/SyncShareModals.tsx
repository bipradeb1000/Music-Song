import React, { useState } from "react";
import {
  X,
  RefreshCw,
  Share2,
  Link2,
  Unlink,
  Check,
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldCheck,
  Loader2,
  Mail,
  Hash,
  Music,
} from "lucide-react";
import {
  ApiError,
  SyncOverviewDto,
  ShareOverviewDto,
  SyncRequestDto,
  ShareRequestDto,
  sendSyncRequestApi,
  unsyncLibraryApi,
  shareTracksApi,
  setSenderApprovalApi,
} from "../utils/authApi";

interface SyncLibraryModalProps {
  syncOverview: SyncOverviewDto | null;
  onRefreshSync: () => Promise<void>;
  onClose: () => void;
}

export const SyncLibraryModal: React.FC<SyncLibraryModalProps> = ({
  syncOverview,
  onRefreshSync,
  onClose,
}) => {
  const [mode, setMode] = useState<"id" | "email">("id");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleaned = target.trim();
    if (mode === "id" && !/^\d{10}$/.test(cleaned)) {
      setError("Invalid ID. Enter a valid 10-digit Account ID.");
      return;
    }
    if (mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned.toLowerCase())) {
      setError("Invalid email address format.");
      return;
    }

    setBusy(true);
    try {
      const res = await sendSyncRequestApi(mode, cleaned);
      setTarget("");
      setNotice(
        `Sync request sent to ${res.request.toEmail} (ID: ${res.request.toAccountId}). Waiting for acceptance.`
      );
      await onRefreshSync();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid ID or Email.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnsync = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await unsyncLibraryApi();
      setConfirmUnsync(false);
      setNotice("Library unsynced. Each account keeps its current songs independently.");
      await onRefreshSync();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to unsync library.");
    } finally {
      setBusy(false);
    }
  };

  const outgoing = syncOverview?.outgoing || [];
  const peers = syncOverview?.peers || [];

  return (
    <div
      id="sync-modal-overlay"
      className="fixed inset-0 z-[10010] bg-slate-950/85 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <RefreshCw size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wider text-white uppercase">
                SYNC LIBRARY
              </h3>
              <p className="text-[10px] font-mono text-slate-400">
                Keep two accounts&apos; libraries identical
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync modal"
            className="p-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {error && (
            <div
              id="sync-modal-error"
              className="bg-rose-950/60 border border-rose-500/50 rounded-xl p-2.5 flex items-start gap-2 text-xs text-rose-200"
            >
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-2.5 flex items-start gap-2 text-xs text-emerald-200">
              <CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {/* Active Synced Peers + Unsync */}
          {syncOverview?.isSynced && (
            <div className="bg-cyan-950/35 border border-cyan-500/40 rounded-2xl p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 font-mono flex items-center gap-1.5">
                  <Link2 size={13} /> Active Sync Period
                </span>
                {!confirmUnsync ? (
                  <button
                    id="sync-unsync-trigger-btn"
                    type="button"
                    onClick={() => setConfirmUnsync(true)}
                    className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/50 text-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Unlink size={11} />
                    <span>Unsync</span>
                  </button>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                {peers.map((p) => (
                  <div
                    key={p.id}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-200 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{p.email}</span>
                    <span className="text-cyan-400 shrink-0">ID: {p.id}</span>
                  </div>
                ))}
              </div>

              {confirmUnsync && (
                <div className="pt-2 border-t border-cyan-500/30 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-rose-200">
                    Stop syncing? Existing songs remain in both accounts.
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmUnsync(false)}
                      className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      id="sync-unsync-confirm-btn"
                      type="button"
                      disabled={busy}
                      onClick={handleUnsync}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Confirm Unsync
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Request Sync Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                id="sync-mode-id-btn"
                type="button"
                onClick={() => {
                  setMode("id");
                  setTarget("");
                  setError(null);
                }}
                className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === "id" ? "bg-cyan-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <Hash size={13} />
                <span>ID</span>
              </button>
              <button
                id="sync-mode-email-btn"
                type="button"
                onClick={() => {
                  setMode("email");
                  setTarget("");
                  setError(null);
                }}
                className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === "email" ? "bg-cyan-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <Mail size={13} />
                <span>Email</span>
              </button>
            </div>

            <input
              id="sync-target-input"
              type={mode === "email" ? "email" : "text"}
              inputMode={mode === "id" ? "numeric" : "email"}
              value={target}
              onChange={(e) =>
                setTarget(
                  mode === "id"
                    ? e.target.value.replace(/\D/g, "").slice(0, 10)
                    : e.target.value
                )
              }
              placeholder={mode === "id" ? "Enter 10-digit Account ID" : "Enter Account Email"}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 text-sm font-mono text-white focus:outline-none"
            />

            <button
              id="sync-send-request-btn"
              type="submit"
              disabled={busy || !target.trim()}
              className="w-full h-10 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              <span>Sync</span>
            </button>
          </form>

          {/* Outgoing Sync Request Status */}
          {outgoing.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                Sent Sync Requests
              </span>
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                {outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 font-semibold truncate">{req.toEmail}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        ID: {req.toAccountId}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0 ${
                        req.status === "accepted"
                          ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                          : req.status === "rejected"
                            ? "bg-rose-950 text-rose-300 border border-rose-700/60"
                            : "bg-amber-950 text-amber-300 border border-amber-700/60"
                      }`}
                    >
                      {req.status === "accepted" ? (
                        <Check size={10} />
                      ) : req.status === "rejected" ? (
                        <XCircle size={10} />
                      ) : (
                        <Clock size={10} />
                      )}
                      <span className="capitalize">{req.status}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ShareSongsModalProps {
  tracksToShare: Array<{ id: string; name: string }>;
  shareOverview: ShareOverviewDto | null;
  onEnsureTracksUploaded?: (trackIds: string[]) => Promise<void>;
  onRefreshShare: () => Promise<void>;
  onClose: () => void;
}

export const ShareSongsModal: React.FC<ShareSongsModalProps> = ({
  tracksToShare,
  shareOverview,
  onEnsureTracksUploaded,
  onRefreshShare,
  onClose,
}) => {
  const [mode, setMode] = useState<"id" | "email">("id");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [togglingSenderId, setTogglingSenderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleaned = target.trim();
    if (mode === "id" && !/^\d{10}$/.test(cleaned)) {
      setError("Invalid ID. Enter a valid 10-digit Account ID.");
      return;
    }
    if (mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned.toLowerCase())) {
      setError("Invalid email address format.");
      return;
    }

    setBusy(true);
    try {
      const ids = tracksToShare.map((t) => t.id);
      if (onEnsureTracksUploaded) {
        await onEnsureTracksUploaded(ids);
      }
      const res = await shareTracksApi(mode, cleaned, ids);
      setTarget("");
      setNotice(
        res.status === "pending_approval"
          ? `Sent ${res.count} song(s) as an approval request to ${res.toAccount.email} (ID: ${res.toAccount.id}).`
          : `Shared ${res.count} song(s) directly to ${res.toAccount.email} (ID: ${res.toAccount.id})!`
      );
      await onRefreshShare();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Invalid ID or Email.");
    } finally {
      setBusy(false);
    }
  };

  const toggleApproval = async (senderId: string, nextVal: boolean) => {
    setTogglingSenderId(senderId);
    try {
      await setSenderApprovalApi(senderId, nextVal);
      await onRefreshShare();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update approval setting.");
    } finally {
      setTogglingSenderId(null);
    }
  };

  const senders = shareOverview?.receivedSenders || [];

  return (
    <div
      id="share-modal-overlay"
      className="fixed inset-0 z-[10010] bg-slate-950/85 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300">
              <Share2 size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wider text-white uppercase">
                SHARE SONGS ({tracksToShare.length})
              </h3>
              <p className="text-[10px] font-mono text-slate-400">
                Send music straight to another account&apos;s Library
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {error && (
            <div
              id="share-modal-error"
              className="bg-rose-950/60 border border-rose-500/50 rounded-xl p-2.5 flex items-start gap-2 text-xs text-rose-200"
            >
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-2.5 flex items-start gap-2 text-xs text-emerald-200">
              <CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {tracksToShare.length > 0 && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex flex-col gap-1 max-h-24 overflow-y-auto">
              {tracksToShare.map((t) => (
                <div key={t.id} className="flex items-center gap-2 text-[11px] text-slate-200 truncate">
                  <Music size={11} className="text-violet-400 shrink-0" />
                  <span className="truncate">{t.name}</span>
                </div>
              ))}
            </div>
          )}

          {tracksToShare.length > 0 && (
            <form onSubmit={handleShare} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  id="share-mode-id-btn"
                  type="button"
                  onClick={() => {
                    setMode("id");
                    setTarget("");
                    setError(null);
                  }}
                  className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === "id" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Hash size={13} />
                  <span>ID</span>
                </button>
                <button
                  id="share-mode-email-btn"
                  type="button"
                  onClick={() => {
                    setMode("email");
                    setTarget("");
                    setError(null);
                  }}
                  className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === "email" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Mail size={13} />
                  <span>Email</span>
                </button>
              </div>

              <input
                id="share-target-input"
                type={mode === "email" ? "email" : "text"}
                inputMode={mode === "id" ? "numeric" : "email"}
                value={target}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (mode === "id" && raw.includes("@")) {
                    setMode("email");
                    setTarget(raw.trim());
                    setError(null);
                    return;
                  }
                  setTarget(mode === "id" ? raw.replace(/\D/g, "").slice(0, 10) : raw);
                }}
                placeholder={mode === "id" ? "Enter 10-digit Account ID" : "Enter Account Email"}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-violet-400 text-sm font-mono text-white focus:outline-none"
              />

              <button
                id="share-send-btn"
                type="submit"
                disabled={busy || !target.trim()}
                className="w-full h-10 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
                <span>Share</span>
              </button>
            </form>
          )}

          {/* Received Song Senders & Require Approval Toggle */}
          {senders.length > 0 && (
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                Received From Accounts (Ask Approval Toggle)
              </span>
              {senders.map((s) => (
                <div
                  key={s.id}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-100 truncate">{s.email}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      ID: {s.id} • {s.trackCount} shared song{s.trackCount === 1 ? "" : "s"}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={togglingSenderId === s.id}
                    onClick={() => toggleApproval(s.id, !s.requireApproval)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                      s.requireApproval
                        ? "bg-amber-500/20 border-amber-400/60 text-amber-300"
                        : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                    }`}
                  >
                    <ShieldCheck size={11} />
                    <span>{s.requireApproval ? "Approval ON" : "Auto-Add"}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Outgoing Share History */}
          {(shareOverview?.outgoing || []).length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                Sent Share Requests
              </span>
              <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto">
                {(shareOverview?.outgoing || []).map((req) => (
                  <div
                    key={req.id}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 font-semibold truncate">{req.toEmail}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {req.tracks.length} song{req.tracks.length === 1 ? "" : "s"} • ID: {req.toAccountId}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 ${
                        req.status === "accepted"
                          ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                          : req.status === "rejected"
                            ? "bg-rose-950 text-rose-300 border border-rose-700/60"
                            : "bg-amber-950 text-amber-300 border border-amber-700/60"
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface IncomingRequestsPopupProps {
  syncRequests: SyncRequestDto[];
  shareRequests: ShareRequestDto[];
  onRespondSync: (requestId: string, action: "accept" | "reject") => Promise<void>;
  onRespondShare: (requestId: string, action: "accept" | "reject") => Promise<void>;
}

export const IncomingRequestsPopup: React.FC<IncomingRequestsPopupProps> = ({
  syncRequests,
  shareRequests,
  onRespondSync,
  onRespondShare,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const firstSync = syncRequests[0];
  const firstShare = !firstSync ? shareRequests[0] : undefined;

  if (!firstSync && !firstShare) return null;

  const handleSync = async (action: "accept" | "reject") => {
    if (!firstSync) return;
    setBusyId(firstSync.id);
    try {
      await onRespondSync(firstSync.id, action);
    } finally {
      setBusyId(null);
    }
  };

  const handleShare = async (action: "accept" | "reject") => {
    if (!firstShare) return;
    setBusyId(firstShare.id);
    try {
      await onRespondShare(firstShare.id, action);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      id="incoming-request-popup-overlay"
      className="fixed inset-0 z-[10020] bg-slate-950/88 flex items-center justify-center p-4 animate-fade-in"
    >
      <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-5 shadow-2xl flex flex-col gap-4">
        {firstSync ? (
          <>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                <RefreshCw size={18} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  Sync Request
                </h3>
                <p className="text-[11px] text-slate-400">
                  Accept to merge &amp; sync both Music Libraries
                </p>
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs">
              <div className="font-bold text-white truncate">{firstSync.fromEmail}</div>
              <div className="font-mono text-cyan-400 mt-0.5">ID: {firstSync.fromAccountId}</div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                id="incoming-sync-reject-btn"
                type="button"
                disabled={busyId === firstSync.id}
                onClick={() => handleSync("reject")}
                className="h-10 rounded-xl bg-slate-950 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Reject
              </button>
              <button
                id="incoming-sync-accept-btn"
                type="button"
                disabled={busyId === firstSync.id}
                onClick={() => handleSync("accept")}
                className="h-10 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Accept
              </button>
            </div>
          </>
        ) : firstShare ? (
          <>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300 shrink-0">
                <Share2 size={18} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  Song Share Request
                </h3>
                <p className="text-[11px] text-slate-400">
                  {firstShare.tracks.length} song{firstShare.tracks.length === 1 ? "" : "s"} shared with you
                </p>
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs flex flex-col gap-2">
              <div>
                <div className="font-bold text-white truncate">{firstShare.fromEmail}</div>
                <div className="font-mono text-violet-400">ID: {firstShare.fromAccountId}</div>
              </div>
              <div className="pt-2 border-t border-slate-800 flex flex-col gap-1 max-h-28 overflow-y-auto">
                {firstShare.tracks.map((tr) => (
                  <div key={tr.id} className="flex items-center gap-1.5 text-[11px] text-slate-200 truncate">
                    <Music size={11} className="text-violet-400 shrink-0" />
                    <span className="truncate">{tr.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                id="incoming-share-reject-btn"
                type="button"
                disabled={busyId === firstShare.id}
                onClick={() => handleShare("reject")}
                className="h-10 rounded-xl bg-slate-950 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Reject
              </button>
              <button
                id="incoming-share-accept-btn"
                type="button"
                disabled={busyId === firstShare.id}
                onClick={() => handleShare("accept")}
                className="h-10 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Accept
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

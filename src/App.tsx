import React, { useState, useRef, useEffect, useCallback } from "react";
import { Music, Activity, Keyboard, X, Library, Settings, Loader2 } from "lucide-react";
import { MobileFrame } from "./components/MobileFrame";
import { EditorView } from "./components/EditorView";
import { PlayerView } from "./components/PlayerView";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { StudioTutorialModal } from "./components/StudioTutorialModal";
import { LibraryModal } from "./components/LibraryModal";
import { LoginScreen } from "./components/LoginScreen";
import { AccountSettingsModal } from "./components/AccountSettingsModal";
import {
  SyncLibraryModal,
  ShareSongsModal,
  IncomingRequestsPopup,
} from "./components/SyncShareModals";
import { AudioEngine } from "./utils/audioEngine";
import {
  UserAccount,
  StoredAccountSession,
  SyncOverviewDto,
  ShareOverviewDto,
  getActiveSessionToken,
  setActiveSessionToken,
  getSavedSessions,
  upsertSavedSession,
  removeSavedSession,
  updateSavedSessionAccount,
  fetchCurrentAccount,
  logoutAccountApi,
  deleteAccountApi,
  exchangeGoogleOAuthTicket,
  listCloudTracksApi,
  uploadTrackToCloud,
  downloadCloudTrackBlob,
  renameCloudTrackApi,
  reorderCloudTracksApi,
  deleteCloudTrackApi,
  getSyncOverviewApi,
  getShareOverviewApi,
  respondSyncRequestApi,
  respondShareRequestApi,
} from "./utils/authApi";
import {
  LibraryTrackMeta,
  LibraryTrackRecord,
  listLibraryTracks,
  saveLibraryTrack,
  getLibraryTrack,
  renameLibraryTrack,
  deleteLibraryTrack,
  updateLibraryTrackMeta,
  getLibraryObjectUrl,
  updateLibraryTrackOrders,
  setActiveLibraryAccount,
  deleteAccountLibraryDatabase,
  listLegacyLibraryTracks,
  clearLegacyLibraryDatabase,
  encodeAudioBufferToWavBlobAsync,
  readFileArrayBufferWithProgress,
  sliceAudioBufferForClip,
  inferAudioExtension,
} from "./utils/libraryStore";
import { AudioClip, EqualizerSettings, DynamicAudioSettings, VoiceSettings } from "./types";

interface HistorySnapshot {
  clips: AudioClip[];
  equalizer: EqualizerSettings;
  dynamicAudio: DynamicAudioSettings;
  voiceSettings: VoiceSettings;
}

function cloneClip(clip: AudioClip): AudioClip {
  return {
    ...clip,
    // Keep the AudioBuffer reference intact; cloning metadata avoids JSON.stringify destroying buffers
    buffer: clip.buffer,
    waveformPeaks: clip.waveformPeaks ? [...clip.waveformPeaks] : undefined,
    equalizer: clip.equalizer ? { ...clip.equalizer } : undefined,
    dynamicAudio: clip.dynamicAudio ? { ...clip.dynamicAudio } : undefined,
    voiceSettings: clip.voiceSettings ? { ...clip.voiceSettings } : undefined,
  };
}

function cloneClips(clips: AudioClip[]): AudioClip[] {
  return clips.map(cloneClip);
}

function snapshotSignature(s: HistorySnapshot): string {
  return JSON.stringify({
    clips: s.clips.map((c) => ({
      id: c.id,
      name: c.name,
      trackId: c.trackId,
      duration: c.duration,
      startOffset: c.startOffset,
      startInCut: c.startInCut,
      durationInCut: c.durationInCut,
      speed: c.speed,
      pitchCents: c.pitchCents,
      reversed: c.reversed,
      volume: c.volume,
      pan: c.pan,
      muted: c.muted,
      solo: c.solo,
      fadeIn: c.fadeIn,
      fadeOut: c.fadeOut,
      equalizer: c.equalizer,
      dynamicAudio: c.dynamicAudio,
      voiceSettings: c.voiceSettings,
    })),
    equalizer: s.equalizer,
    dynamicAudio: s.dynamicAudio,
    voiceSettings: s.voiceSettings,
  });
}

const STUDIO_TITLE_STORAGE_KEY = "music_song_editor_studio_title";

export default function App() {
  const engineRef = useRef(new AudioEngine());

  // Track Project / Studio Title persisted across sessions until user changes it
  const [projectTitle, setProjectTitle] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STUDIO_TITLE_STORAGE_KEY);
      if (saved !== null && saved.trim() !== "") return saved;
    } catch {}
    return "Untitled Studio Mix";
  });

  const handleProjectTitleChange = (nextTitle: string) => {
    setProjectTitle(nextTitle);
    try {
      localStorage.setItem(STUDIO_TITLE_STORAGE_KEY, nextTitle);
    } catch {}
  };

  const [clips, setClips] = useState<AudioClip[]>([]);
  const [authChecking, setAuthChecking] = useState(true);
  const [currentAccount, setCurrentAccount] = useState<UserAccount | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<StoredAccountSession[]>(() => getSavedSessions());
  const [showSwitchAccountModal, setShowSwitchAccountModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "offline" | "error">("idle");
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [syncOverview, setSyncOverview] = useState<SyncOverviewDto | null>(null);
  const [shareOverview, setShareOverview] = useState<ShareOverviewDto | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [shareModalTracks, setShareModalTracks] = useState<Array<{ id: string; name: string }> | null>(null);
  const syncInFlightRef = useRef(false);
  const pendingResyncRef = useRef(false);

  const pendingUploadsKey = (accountId: string) => `mse_pending_uploads_${accountId}`;
  const getPendingUploadIds = (accountId: string): Set<string> => {
    try {
      const raw = localStorage.getItem(pendingUploadsKey(accountId));
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  };
  const addPendingUploadId = (accountId: string, trackId: string) => {
    try {
      const set = getPendingUploadIds(accountId);
      set.add(trackId);
      localStorage.setItem(pendingUploadsKey(accountId), JSON.stringify(Array.from(set)));
    } catch {}
  };
  const removePendingUploadId = (accountId: string, trackId: string) => {
    try {
      const set = getPendingUploadIds(accountId);
      if (set.delete(trackId)) {
        localStorage.setItem(pendingUploadsKey(accountId), JSON.stringify(Array.from(set)));
      }
    } catch {}
  };

  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [libraryTracks, setLibraryTracks] = useState<LibraryTrackMeta[]>([]);
  const [libraryProgress, setLibraryProgress] = useState<{ percent: number; label: string } | null>(null);
  const [timelineUploadProgress, setTimelineUploadProgress] = useState<{ percent: number; label: string } | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const progressClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timelineProgressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Instant streaming HTMLAudioElement queue for zero-delay single, serial & loop Library playback
  const libAudioRef = useRef<HTMLAudioElement | null>(null);
  const libQueueRef = useRef<string[]>([]);
  const libQueueIdxRef = useRef<number>(0);
  const libQueueModeRef = useRef<"single" | "all_loop" | "selected_loop" | null>(null);
  const [libPlayingTrackId, setLibPlayingTrackId] = useState<string | null>(null);
  const [libQueueMode, setLibQueueMode] = useState<"single" | "all_loop" | "selected_loop" | null>(null);

  const stopLibraryPlayback = () => {
    const audio = libAudioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
    }
    libQueueRef.current = [];
    libQueueIdxRef.current = 0;
    libQueueModeRef.current = null;
    setLibPlayingTrackId(null);
    setLibQueueMode(null);
  };

  const startQueueItem = async (idx: number) => {
    const queue = libQueueRef.current;
    if (queue.length === 0) {
      stopLibraryPlayback();
      return;
    }
    const safeIdx = idx % queue.length;
    libQueueIdxRef.current = safeIdx;
    const trackId = queue[safeIdx];
    const url = await getLibraryObjectUrl(trackId);
    if (!url) {
      stopLibraryPlayback();
      return;
    }
    if (!libAudioRef.current) {
      libAudioRef.current = new Audio();
      libAudioRef.current.preload = "auto";
    }
    const audio = libAudioRef.current;
    audio.onended = () => {
      const mode = libQueueModeRef.current;
      if (mode === "all_loop" || mode === "selected_loop") {
        startQueueItem((libQueueIdxRef.current + 1) % libQueueRef.current.length);
      } else {
        stopLibraryPlayback();
      }
    };
    audio.onerror = () => {
      const mode = libQueueModeRef.current;
      if ((mode === "all_loop" || mode === "selected_loop") && libQueueRef.current.length > 1) {
        startQueueItem((libQueueIdxRef.current + 1) % libQueueRef.current.length);
      } else {
        stopLibraryPlayback();
      }
    };
    if (audio.src !== url) {
      audio.src = url;
    } else {
      audio.currentTime = 0;
    }
    setLibPlayingTrackId(trackId);
    try {
      await audio.play();
    } catch {
      stopLibraryPlayback();
    }
  };

  const playLibraryTrackInstant = (trackId: string) => {
    if (libPlayingTrackId === trackId && libQueueModeRef.current === "single") {
      stopLibraryPlayback();
      return;
    }
    stopLibraryPlayback();
    libQueueRef.current = [trackId];
    libQueueModeRef.current = "single";
    setLibQueueMode("single");
    startQueueItem(0);
  };

  const playLibraryQueue = (trackIds: string[], mode: "all_loop" | "selected_loop") => {
    if (trackIds.length === 0) return;
    if (libQueueModeRef.current === mode) {
      stopLibraryPlayback();
      return;
    }
    stopLibraryPlayback();
    libQueueRef.current = [...trackIds];
    libQueueModeRef.current = mode;
    setLibQueueMode(mode);
    startQueueItem(0);
  };

  const refreshLibraryTracks = async (): Promise<LibraryTrackMeta[]> => {
    const list = await listLibraryTracks();
    setLibraryTracks(list);
    return list;
  };

  const setProgressClamped = (percent: number, label: string) => {
    if (progressClearTimerRef.current) {
      clearTimeout(progressClearTimerRef.current);
      progressClearTimerRef.current = null;
    }
    setLibraryProgress({ percent: Math.max(0, Math.min(100, Math.round(percent))), label });
  };

  const finishLibraryProgress = () => {
    setProgressClamped(100, "Saved");
    progressClearTimerRef.current = setTimeout(() => {
      setLibraryProgress(null);
      progressClearTimerRef.current = null;
    }, 550);
  };

  const updateTimelineUploadProgress = (progress: { percent: number; label: string } | null) => {
    if (timelineProgressTimerRef.current) {
      clearTimeout(timelineProgressTimerRef.current);
      timelineProgressTimerRef.current = null;
    }
    if (!progress) {
      setTimelineUploadProgress(null);
      return;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(progress.percent)));
    setTimelineUploadProgress({ percent: clamped, label: progress.label });
    if (clamped >= 100) {
      timelineProgressTimerRef.current = setTimeout(() => {
        setTimelineUploadProgress(null);
        timelineProgressTimerRef.current = null;
      }, 500);
    }
  };

  const handleReorderLibraryTracks = async (orderedIds: string[]) => {
    const byId = new Map<string, LibraryTrackMeta>(libraryTracks.map((t) => [t.id, t]));
    const reordered: LibraryTrackMeta[] = [];
    orderedIds.forEach((id, idx) => {
      const meta = byId.get(id);
      if (meta) reordered.push({ ...meta, order: idx });
    });
    if (reordered.length > 0) {
      setLibraryTracks(reordered);
    }
    await updateLibraryTrackOrders(orderedIds);
    if (currentAccount) {
      try {
        await reorderCloudTracksApi(orderedIds);
      } catch (err) {
        console.warn("Could not sync track order to cloud:", err);
      }
    }
  };

  const handleRenameLibraryTrack = async (trackId: string, nextName: string) => {
    await renameLibraryTrack(trackId, nextName);
    await refreshLibraryTracks();
    if (currentAccount) {
      try {
        await renameCloudTrackApi(trackId, nextName);
      } catch (err) {
        console.warn("Could not sync track rename to cloud:", err);
      }
    }
  };

  const handleDeleteLibraryTracks = async (trackIds: string[]) => {
    for (const id of trackIds) {
      await deleteLibraryTrack(id);
      if (currentAccount) {
        removePendingUploadId(currentAccount.id, id);
        try {
          await deleteCloudTrackApi(id);
        } catch (err) {
          console.warn("Could not sync track delete to cloud:", err);
        }
      }
    }
    await refreshLibraryTracks();
  };

  const syncAccountLibrary = useCallback(async (account: UserAccount, opts?: { silent?: boolean }) => {
    if (syncInFlightRef.current) {
      // Queue another pass so NO realtime event from a peer/share is ever dropped
      pendingResyncRef.current = true;
      return;
    }
    syncInFlightRef.current = true;
    const silent = Boolean(opts?.silent);
    if (!silent) setSyncStatus("syncing");
    setLastSyncError(null);
    setActiveLibraryAccount(account.id);

    try {
      // One-time safe migration of pre-login local tracks into the first signed-in account
      const legacyRecords = await listLegacyLibraryTracks();
      if (legacyRecords.length > 0) {
        for (const leg of legacyRecords) {
          await saveLibraryTrack(leg);
          addPendingUploadId(account.id, leg.id);
        }
        await clearLegacyLibraryDatabase();
      }

      const localList = await listLibraryTracks();
      const { tracks: remoteList } = await listCloudTracksApi();
      const localMap = new Map(localList.map((t) => [t.id, t]));
      const remoteMap = new Map(remoteList.map((t) => [t.id, t]));
      const pendingIds = getPendingUploadIds(account.id);

      let didMutateLocal = false;

      // 1. Delete local tracks removed on server (unless still pending upload)
      const toDeleteLocally = localList.filter((l) => !remoteMap.has(l.id) && !pendingIds.has(l.id));
      for (const stale of toDeleteLocally) {
        if (libPlayingTrackId === stale.id) stopLibraryPlayback();
        await deleteLibraryTrack(stale.id);
        didMutateLocal = true;
      }

      // 2. Update metadata (name, order, sharedFrom) for existing tracks that changed remotely
      for (const remote of remoteList) {
        const local = localMap.get(remote.id);
        if (!local) continue;
        const nameChanged = local.name !== remote.name;
        const orderChanged = local.order !== remote.order;
        const sharedChanged =
          (local.sharedFrom?.accountId || "") !== (remote.sharedFrom?.accountId || "") ||
          (local.sharedFrom?.email || "") !== (remote.sharedFrom?.email || "");
        if (nameChanged || orderChanged || sharedChanged) {
          await updateLibraryTrackMeta(remote.id, {
            name: remote.name,
            order: remote.order,
            sharedFrom: remote.sharedFrom,
          });
          didMutateLocal = true;
        }
      }

      // 3. Download remote tracks missing locally
      const toDownload = remoteList.filter((r) => !localMap.has(r.id));
      for (let i = 0; i < toDownload.length; i++) {
        const remote = toDownload[i];
        const base = (i / Math.max(1, toDownload.length)) * 85;
        setProgressClamped(base + 5, "Syncing");
        const blob = await downloadCloudTrackBlob(
          remote.id,
          remote.mimeType,
          remote.sizeBytes,
          (ratio) => setProgressClamped(base + ratio * (85 / Math.max(1, toDownload.length)), "Syncing")
        );
        await saveLibraryTrack({
          id: remote.id,
          name: remote.name,
          trackId: remote.trackId,
          source: remote.source,
          mimeType: remote.mimeType,
          fileExt: remote.fileExt,
          sizeBytes: blob.size || remote.sizeBytes,
          duration: remote.duration,
          sampleRate: remote.sampleRate,
          channels: remote.channels,
          createdAt: remote.createdAt,
          order: remote.order,
          waveformPeaks: remote.waveformPeaks || [],
          sharedFrom: remote.sharedFrom,
          blob,
        });
        didMutateLocal = true;
      }

      // 4. Upload local tracks explicitly marked pending upload (never resurrect deleted remote tracks!)
      const toUpload = localList.filter((l) => !remoteMap.has(l.id) && pendingIds.has(l.id));
      for (let i = 0; i < toUpload.length; i++) {
        const meta = toUpload[i];
        const record = await getLibraryTrack(meta.id);
        if (!record) {
          removePendingUploadId(account.id, meta.id);
          continue;
        }
        const base = (i / Math.max(1, toUpload.length)) * 90;
        setProgressClamped(base + 5, "Uploading");
        await uploadTrackToCloud(record, (ratio) =>
          setProgressClamped(base + ratio * (90 / Math.max(1, toUpload.length)), "Uploading")
        );
        removePendingUploadId(account.id, meta.id);
      }

      // Clear any pending flag for IDs already present remotely
      for (const remote of remoteList) {
        if (pendingIds.has(remote.id)) {
          removePendingUploadId(account.id, remote.id);
        }
      }

      if (toDownload.length > 0 || toUpload.length > 0) {
        finishLibraryProgress();
      }

      // Refresh final list sorted strictly to match server order
      if (didMutateLocal || !silent || toUpload.length > 0 || toDeleteLocally.length > 0) {
        const merged = await listLibraryTracks();
        merged.sort((a, b) => {
          const ao = typeof a.order === "number" ? a.order : Number.MAX_SAFE_INTEGER;
          const bo = typeof b.order === "number" ? b.order : Number.MAX_SAFE_INTEGER;
          if (ao !== bo) return ao - bo;
          return b.createdAt - a.createdAt;
        });
        setLibraryTracks(merged);
      }
      setSyncStatus("synced");
    } catch (err) {
      console.warn("Cloud sync error:", err);
      if (!silent) setLibraryProgress(null);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSyncStatus("offline");
        setLastSyncError("Offline — showing cached device tracks.");
      } else {
        setSyncStatus("error");
        setLastSyncError(err instanceof Error ? err.message : "Cloud sync failed.");
      }
    } finally {
      syncInFlightRef.current = false;
      if (pendingResyncRef.current) {
        pendingResyncRef.current = false;
        syncAccountLibrary(account, { silent: true }).catch(() => {});
      }
    }
  }, [libPlayingTrackId]);

  const handleEnsureTracksUploaded = async (trackIds: string[]): Promise<void> => {
    if (!currentAccount || trackIds.length === 0) return;
    const { tracks: remoteList } = await listCloudTracksApi();
    const remoteSet = new Set(remoteList.map((r) => r.id));
    for (const id of trackIds) {
      if (remoteSet.has(id)) continue;
      const record = await getLibraryTrack(id);
      if (!record) continue;
      setProgressClamped(10, "Uploading");
      await uploadTrackToCloud(record, (ratio) => setProgressClamped(10 + ratio * 85, "Uploading"));
      removePendingUploadId(currentAccount.id, id);
    }
    finishLibraryProgress();
  };

  const handleUploadLibraryTracksToTimeline = async (trackIds: string[]): Promise<number> => {
    if (trackIds.length === 0) return 0;
    const ctx = engineRef.current.getContext();
    const total = trackIds.length;
    const addedClips: AudioClip[] = [];
    try {
      for (let i = 0; i < total; i++) {
        const id = trackIds[i];
        const base = (i / total) * 100;
        const span = 100 / total;
        updateTimelineUploadProgress({ percent: base + 5, label: "Loading" });
        const record = await getLibraryTrack(id);
        if (!record) continue;
        updateTimelineUploadProgress({ percent: base + span * 0.4, label: "Loading" });
        const arr = await record.blob.arrayBuffer();
        updateTimelineUploadProgress({ percent: base + span * 0.72, label: "Decoding" });
        const decoded = await ctx.decodeAudioData(arr);
        updateTimelineUploadProgress({ percent: base + span * 0.92, label: "Adding" });
        addedClips.push({
          id: `lib-clip-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: record.name,
          trackId: record.trackId || "user",
          buffer: decoded,
          duration: decoded.duration,
          startOffset: 0,
          startInCut: 0,
          durationInCut: decoded.duration,
          speed: 1.0,
          volume: 1.0,
          pan: 0,
          waveformPeaks: engineRef.current.computeWaveformPeaks(decoded),
          equalizer: {
            isEnabled: true,
            hz60: 0,
            hz230: 0,
            hz910: 0,
            hz3600: 0,
            hz14000: 0,
            isBassBoost: false,
            isSurroundSound: false,
          },
          dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
        });
      }
      if (addedClips.length > 0) {
        updateClipsWithHistory((prev) => [...prev, ...addedClips]);
        if (isFinalized) {
          setIsFinalized(false);
          if (window.history.state?.view === "player") {
            window.history.back();
          }
        }
      }
      updateTimelineUploadProgress({ percent: 100, label: "Added" });
      return addedClips.length;
    } catch (err) {
      updateTimelineUploadProgress(null);
      throw err;
    }
  };

  const refreshSyncAndShare = useCallback(async () => {
    try {
      const [sy, sh] = await Promise.all([getSyncOverviewApi(), getShareOverviewApi()]);
      setSyncOverview(sy);
      setShareOverview(sh);
    } catch {}
  }, []);

  useEffect(() => {
    if (!currentAccount) {
      setSyncOverview(null);
      setShareOverview(null);
      return;
    }
    refreshSyncAndShare();

    // Realtime Server-Sent Events subscription (<100ms instant updates across synced accounts & devices)
    const token = getActiveSessionToken();
    let es: EventSource | null = null;
    if (token && typeof EventSource !== "undefined") {
      es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      es.addEventListener("library:changed", () => {
        syncAccountLibrary(currentAccount, { silent: true }).catch(() => {});
      });
      es.addEventListener("sync:changed", () => {
        refreshSyncAndShare();
      });
      es.addEventListener("share:changed", () => {
        refreshSyncAndShare();
      });
    }

    // Safety fallback poll every 15s (syncs both requests & library silently)
    const timer = setInterval(() => {
      refreshSyncAndShare();
      syncAccountLibrary(currentAccount, { silent: true }).catch(() => {});
    }, 15000);
    return () => {
      clearInterval(timer);
      if (es) es.close();
    };
  }, [currentAccount, refreshSyncAndShare, syncAccountLibrary]);

  const handleRespondSyncRequest = async (requestId: string, action: "accept" | "reject") => {
    const updated = await respondSyncRequestApi(requestId, action);
    setSyncOverview(updated);
    if (action === "accept" && currentAccount) {
      await syncAccountLibrary(currentAccount);
    }
  };

  const handleRespondShareRequest = async (requestId: string, action: "accept" | "reject") => {
    const updated = await respondShareRequestApi(requestId, action);
    setShareOverview(updated);
    if (action === "accept" && currentAccount) {
      await syncAccountLibrary(currentAccount);
    }
  };

  const handleOpenSyncModal = () => {
    refreshSyncAndShare();
    setShowSyncModal(true);
  };

  const handleOpenShareModal = (tracks: Array<{ id: string; name: string }>) => {
    refreshSyncAndShare();
    setShareModalTracks(tracks);
  };

  useEffect(() => {
    let cancelled = false;
    const bootstrapAuth = async () => {
      // Handle Google OAuth redirect hash fragment first (never sent to server logs)
      if (typeof window !== "undefined" && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const oauthTicket = hashParams.get("oauth_ticket");
        const oauthErrMsg = hashParams.get("oauth_error");
        if (oauthTicket || oauthErrMsg) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
          if (oauthErrMsg) {
            if (!cancelled) {
              setOauthError(oauthErrMsg);
              setFinalizeError(oauthErrMsg);
            }
          } else if (oauthTicket) {
            try {
              const exchanged = await exchangeGoogleOAuthTicket(oauthTicket);
              if (cancelled) return;
              if (exchanged.purpose === "login" && exchanged.token) {
                upsertSavedSession({ token: exchanged.token, account: exchanged.account });
                setSavedSessions(getSavedSessions());
                setCurrentAccount(exchanged.account);
                setAuthChecking(false);
                syncAccountLibrary(exchanged.account).catch(() => {});
                return;
              }
              if (exchanged.purpose === "change_email") {
                updateSavedSessionAccount(exchanged.account);
                setSavedSessions(getSavedSessions());
                setCurrentAccount(exchanged.account);
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Google OAuth login failed.";
              if (!cancelled) {
                setOauthError(msg);
                setFinalizeError(msg);
              }
            }
          }
        }
      }

      const token = getActiveSessionToken();
      if (!token) {
        if (!cancelled) {
          setCurrentAccount(null);
          setAuthChecking(false);
        }
        return;
      }
      try {
        const { account } = await fetchCurrentAccount(token);
        if (cancelled) return;
        upsertSavedSession({ token, account });
        setSavedSessions(getSavedSessions());
        setCurrentAccount(account);
        setAuthChecking(false);
        syncAccountLibrary(account).catch(() => {});
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          removeSavedSession(token);
          setActiveSessionToken("");
          setSavedSessions(getSavedSessions());
          setCurrentAccount(null);
        } else {
          // Offline or temporary server error: keep locally stored session if available
          const cached = getSavedSessions().find((s) => s.token === token);
          if (cached) {
            setCurrentAccount(cached.account);
            setActiveLibraryAccount(cached.account.id);
            refreshLibraryTracks().catch(() => {});
            setSyncStatus("offline");
          } else {
            setCurrentAccount(null);
          }
        }
        setAuthChecking(false);
      }
    };
    bootstrapAuth();
    return () => {
      cancelled = true;
      stopLibraryPlayback();
      if (progressClearTimerRef.current) clearTimeout(progressClearTimerRef.current);
      if (timelineProgressTimerRef.current) clearTimeout(timelineProgressTimerRef.current);
    };
  }, [syncAccountLibrary]);

  const handleAuthenticated = async (token: string, account: UserAccount) => {
    stopLibraryPlayback();
    engineRef.current.stopPlayingTimeline();
    upsertSavedSession({ token, account });
    setSavedSessions(getSavedSessions());
    setCurrentAccount(account);
    setShowSwitchAccountModal(false);
    setShowSettingsModal(false);
    setShowLibraryModal(false);
    setClips([]);
    setIsFinalized(false);
    setActiveLibraryAccount(account.id);
    await syncAccountLibrary(account);
  };

  const handleSelectSavedSession = async (sess: StoredAccountSession) => {
    try {
      const { account } = await fetchCurrentAccount(sess.token);
      await handleAuthenticated(sess.token, account);
    } catch {
      removeSavedSession(sess.token);
      setSavedSessions(getSavedSessions());
      setShowSwitchAccountModal(true);
    }
  };

  const handleAccountUpdated = (updated: UserAccount) => {
    setCurrentAccount(updated);
    updateSavedSessionAccount(updated);
    setSavedSessions(getSavedSessions());
  };

  const handleLogout = async () => {
    const token = getActiveSessionToken();
    try {
      if (token) await logoutAccountApi(token);
    } catch {}
    if (token) removeSavedSession(token);
    setActiveSessionToken("");
    setSavedSessions(getSavedSessions());
    stopLibraryPlayback();
    engineRef.current.stopPlayingTimeline();
    setActiveLibraryAccount(null);
    setLibraryTracks([]);
    setClips([]);
    setIsFinalized(false);
    setShowSettingsModal(false);
    setShowLibraryModal(false);
    setCurrentAccount(null);
  };

  const handleDeleteAccount = async () => {
    if (!currentAccount) return;
    const deletedId = currentAccount.id;
    await deleteAccountApi();
    removeSavedSession(deletedId);
    setActiveSessionToken("");
    setSavedSessions(getSavedSessions());
    stopLibraryPlayback();
    engineRef.current.stopPlayingTimeline();
    await deleteAccountLibraryDatabase(deletedId);
    setActiveLibraryAccount(null);
    setLibraryTracks([]);
    setClips([]);
    setIsFinalized(false);
    setShowSettingsModal(false);
    setShowLibraryModal(false);
    setCurrentAccount(null);
  };

  // State parameters for equalizer settings
  const [equalizer, setEqualizer] = useState<EqualizerSettings>({
    isEnabled: true,
    hz60: 2,
    hz230: 1,
    hz910: 0,
    hz3600: 2,
    hz14000: 2,
    isBassBoost: false,
    isSurroundSound: false,
  });

  // Dynamic Audio Freq ranges multiplier (0.0 to 1.5 multiplier)
  const [dynamicAudio, setDynamicAudio] = useState<DynamicAudioSettings>({
    lowFreq: 1.0,
    medFreq: 1.0,
    highFreq: 1.0,
  });

  // State parameters for vocal & voice processor settings
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>({
    isEnabled: false,
    filterType: "neutral",
    reverbAmount: 15,
    echoLevel: 0,
    noiseCancellation: false,
    vocalEnhancement: false,
  });

  // Undo/Redo Stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Pre-interaction snapshot to record clean history checkpoints for range sliders on drag-complete
  const preInteractionSnapshotRef = useRef<HistorySnapshot | null>(null);

  // Latest-state refs so history checkpoints are pushed strictly OUTSIDE React state updaters (StrictMode-safe)
  const clipsRef = useRef(clips);
  clipsRef.current = clips;
  const equalizerRef = useRef(equalizer);
  equalizerRef.current = equalizer;
  const dynamicAudioRef = useRef(dynamicAudio);
  dynamicAudioRef.current = dynamicAudio;
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  const pushUndoSnapshot = (snapshot: HistorySnapshot) => {
    setUndoStack((prevUndo) => {
      const nextUndo = [...prevUndo, snapshot];
      if (nextUndo.length > 50) nextUndo.shift();
      return nextUndo;
    });
    setRedoStack([]);
  };

  const takeInteractionSnapshot = () => {
    if (preInteractionSnapshotRef.current) return;
    preInteractionSnapshotRef.current = {
      clips: cloneClips(clipsRef.current),
      equalizer: { ...equalizerRef.current },
      dynamicAudio: { ...dynamicAudioRef.current },
      voiceSettings: { ...voiceSettingsRef.current },
    };
  };

  const commitInteractionSnapshot = () => {
    if (!preInteractionSnapshotRef.current) return;

    const current: HistorySnapshot = {
      clips: cloneClips(clipsRef.current),
      equalizer: { ...equalizerRef.current },
      dynamicAudio: { ...dynamicAudioRef.current },
      voiceSettings: { ...voiceSettingsRef.current },
    };

    const hasChanged =
      snapshotSignature(preInteractionSnapshotRef.current) !== snapshotSignature(current);
    if (hasChanged) {
      pushUndoSnapshot(preInteractionSnapshotRef.current);
    }
    preInteractionSnapshotRef.current = null;
  };

  // Wrapper setters that record history outside updaters (no duplicate StrictMode snapshots)
  const updateClipsWithHistory = (value: React.SetStateAction<AudioClip[]>) => {
    const prev = clipsRef.current;
    const next = typeof value === "function" ? (value as (p: AudioClip[]) => AudioClip[])(prev) : value;
    const prevSig = snapshotSignature({
      clips: prev,
      equalizer: equalizerRef.current,
      dynamicAudio: dynamicAudioRef.current,
      voiceSettings: voiceSettingsRef.current,
    });
    const nextSig = snapshotSignature({
      clips: next,
      equalizer: equalizerRef.current,
      dynamicAudio: dynamicAudioRef.current,
      voiceSettings: voiceSettingsRef.current,
    });

    if (prevSig !== nextSig && !preInteractionSnapshotRef.current) {
      pushUndoSnapshot({
        clips: cloneClips(prev),
        equalizer: { ...equalizerRef.current },
        dynamicAudio: { ...dynamicAudioRef.current },
        voiceSettings: { ...voiceSettingsRef.current },
      });
    }
    clipsRef.current = next;
    setClips(next);
  };

  const updateEqualizerWithHistory = (value: React.SetStateAction<EqualizerSettings>) => {
    const prev = equalizerRef.current;
    const next =
      typeof value === "function"
        ? (value as (p: EqualizerSettings) => EqualizerSettings)(prev)
        : value;
    if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
      pushUndoSnapshot({
        clips: cloneClips(clipsRef.current),
        equalizer: { ...prev },
        dynamicAudio: { ...dynamicAudioRef.current },
        voiceSettings: { ...voiceSettingsRef.current },
      });
    }
    equalizerRef.current = next;
    setEqualizer(next);
  };

  const updateDynamicAudioWithHistory = (value: React.SetStateAction<DynamicAudioSettings>) => {
    const prev = dynamicAudioRef.current;
    const next =
      typeof value === "function"
        ? (value as (p: DynamicAudioSettings) => DynamicAudioSettings)(prev)
        : value;
    if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
      pushUndoSnapshot({
        clips: cloneClips(clipsRef.current),
        equalizer: { ...equalizerRef.current },
        dynamicAudio: { ...prev },
        voiceSettings: { ...voiceSettingsRef.current },
      });
    }
    dynamicAudioRef.current = next;
    setDynamicAudio(next);
  };

  const updateVoiceSettingsWithHistory = (value: React.SetStateAction<VoiceSettings>) => {
    const prev = voiceSettingsRef.current;
    const next =
      typeof value === "function"
        ? (value as (p: VoiceSettings) => VoiceSettings)(prev)
        : value;
    if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
      pushUndoSnapshot({
        clips: cloneClips(clipsRef.current),
        equalizer: { ...equalizerRef.current },
        dynamicAudio: { ...dynamicAudioRef.current },
        voiceSettings: { ...prev },
      });
    }
    voiceSettingsRef.current = next;
    setVoiceSettings(next);
  };

  const undo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));

    const current: HistorySnapshot = {
      clips: cloneClips(clips),
      equalizer: { ...equalizer },
      dynamicAudio: { ...dynamicAudio },
      voiceSettings: { ...voiceSettings },
    };
    setRedoStack((prev) => [...prev, current]);

    setClips(cloneClips(previous.clips));
    setEqualizer({ ...previous.equalizer });
    setDynamicAudio({ ...previous.dynamicAudio });
    setVoiceSettings({ ...previous.voiceSettings });
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));

    const current: HistorySnapshot = {
      clips: cloneClips(clips),
      equalizer: { ...equalizer },
      dynamicAudio: { ...dynamicAudio },
      voiceSettings: { ...voiceSettings },
    };
    setUndoStack((prev) => [...prev, current]);

    setClips(cloneClips(next.clips));
    setEqualizer({ ...next.equalizer });
    setDynamicAudio({ ...next.dynamicAudio });
    setVoiceSettings({ ...next.voiceSettings });
  };

  // Switch tabs/view between editor and finalize
  const [isFinalized, setIsFinalized] = useState(false);
  const [bakedBuffer, setBakedBuffer] = useState<AudioBuffer | null>(null);
  const [isFinalizingProgress, setIsFinalizingProgress] = useState(false);

  React.useEffect(() => {
    if (isFinalized) {
      window.history.pushState({ view: "player" }, "");
    }
  }, [isFinalized]);

  React.useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (isFinalized && (!state || state.view !== "player")) {
        setIsFinalized(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isFinalized]);

  React.useEffect(() => {
    if (!showShortcutsModal && !showTutorialModal && !showLibraryModal && !showSettingsModal && !showSyncModal && !shareModalTracks) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Close topmost overlay first so Sync/Share closes cleanly without closing MUSIC LIBRARY behind it
        if (shareModalTracks) {
          setShareModalTracks(null);
        } else if (showSyncModal) {
          setShowSyncModal(false);
        } else if (showSettingsModal) {
          setShowSettingsModal(false);
        } else if (showLibraryModal) {
          setShowLibraryModal(false);
        } else if (showTutorialModal) {
          setShowTutorialModal(false);
        } else if (showShortcutsModal) {
          setShowShortcutsModal(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showShortcutsModal, showTutorialModal, showLibraryModal, showSettingsModal, showSyncModal, shareModalTracks]);

  const handleSaveClipToLibrary = async (clip: AudioClip): Promise<void> => {
    try {
      setProgressClamped(2, "Saving");
      const ctx = engineRef.current.getContext();
      const slicedBuffer = sliceAudioBufferForClip(ctx, clip.buffer, clip.startInCut, clip.durationInCut);
      const wavBlob = await encodeAudioBufferToWavBlobAsync(slicedBuffer, (ratio) => {
        setProgressClamped(4 + ratio * 84, "Saving");
      });
      setProgressClamped(92, "Saving");
      const savedRecord: LibraryTrackRecord = {
        id: `lib-tl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: clip.name || "Timeline Layer",
        trackId: clip.trackId || "library",
        source: "timeline",
        mimeType: "audio/wav",
        fileExt: "wav",
        sizeBytes: wavBlob.size,
        duration: slicedBuffer.duration,
        sampleRate: slicedBuffer.sampleRate,
        channels: slicedBuffer.numberOfChannels,
        createdAt: Date.now(),
        waveformPeaks: engineRef.current.computeWaveformPeaks(slicedBuffer, 48),
        blob: wavBlob,
      };
      await saveLibraryTrack(savedRecord);
      if (currentAccount) {
        addPendingUploadId(currentAccount.id, savedRecord.id);
        setProgressClamped(94, "Syncing");
        try {
          await uploadTrackToCloud(savedRecord, (ratio) =>
            setProgressClamped(94 + ratio * 5, "Syncing")
          );
          removePendingUploadId(currentAccount.id, savedRecord.id);
        } catch (err) {
          console.warn("Cloud upload failed, kept locally:", err);
          setSyncStatus("error");
          setLastSyncError("Saved locally; cloud sync pending.");
        }
      }
      await refreshLibraryTracks();
      finishLibraryProgress();
    } catch (err) {
      setLibraryProgress(null);
      throw err;
    }
  };

  const handleSaveAllClipsToLibrary = async (clipsToSave: AudioClip[]): Promise<void> => {
    if (clipsToSave.length === 0) return;
    try {
      const ctx = engineRef.current.getContext();
      const total = clipsToSave.length;
      for (let i = 0; i < total; i++) {
        const clip = clipsToSave[i];
        const basePct = (i / total) * 100;
        const spanPct = 100 / total;
        setProgressClamped(basePct + 2, "Saving");
        const slicedBuffer = sliceAudioBufferForClip(ctx, clip.buffer, clip.startInCut, clip.durationInCut);
        const wavBlob = await encodeAudioBufferToWavBlobAsync(slicedBuffer, (ratio) => {
          setProgressClamped(basePct + ratio * spanPct * 0.85, "Saving");
        });
        setProgressClamped(basePct + spanPct * 0.92, "Saving");
        const savedRecord: LibraryTrackRecord = {
          id: `lib-tl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: clip.name || "Timeline Layer",
          trackId: clip.trackId || "library",
          source: "timeline",
          mimeType: "audio/wav",
          fileExt: "wav",
          sizeBytes: wavBlob.size,
          duration: slicedBuffer.duration,
          sampleRate: slicedBuffer.sampleRate,
          channels: slicedBuffer.numberOfChannels,
          createdAt: Date.now(),
          waveformPeaks: engineRef.current.computeWaveformPeaks(slicedBuffer, 48),
          blob: wavBlob,
        };
        await saveLibraryTrack(savedRecord);
        if (currentAccount) {
          addPendingUploadId(currentAccount.id, savedRecord.id);
          try {
            await uploadTrackToCloud(savedRecord);
            removePendingUploadId(currentAccount.id, savedRecord.id);
          } catch (err) {
            console.warn("Cloud upload failed, kept locally:", err);
          }
        }
      }
      await refreshLibraryTracks();
      finishLibraryProgress();
    } catch (err) {
      setLibraryProgress(null);
      throw err;
    }
  };

  const handleSaveFilesToLibrary = async (files: File[]): Promise<number> => {
    if (files.length === 0) return 0;
    try {
      const ctx = engineRef.current.getContext();
      const total = files.length;
      let savedCount = 0;
      for (let i = 0; i < total; i++) {
        const file = files[i];
        const basePct = (i / total) * 100;
        const spanPct = 100 / total;
        setProgressClamped(basePct + 2, "Uploading");
        const arrayBuf = await readFileArrayBufferWithProgress(file, (ratio) => {
          setProgressClamped(basePct + ratio * spanPct * 0.65, "Uploading");
        });
        setProgressClamped(basePct + spanPct * 0.75, "Uploading");
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        setProgressClamped(basePct + spanPct * 0.88, "Uploading");
        const ext = inferAudioExtension(file);
        const displayName = file.name.replace(/\.[^/.]+$/, "").trim().slice(0, 64) || "Device Track";
        const record: LibraryTrackRecord = {
          id: `lib-dev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: displayName,
          trackId: "user",
          source: "device",
          mimeType: file.type || (ext === "mp3" ? "audio/mpeg" : `audio/${ext}`),
          fileExt: ext,
          sizeBytes: file.size,
          duration: decoded.duration,
          sampleRate: decoded.sampleRate,
          channels: decoded.numberOfChannels,
          createdAt: Date.now(),
          waveformPeaks: engineRef.current.computeWaveformPeaks(decoded, 48),
          blob: file,
        };
        setProgressClamped(basePct + spanPct * 0.88, "Uploading");
        await saveLibraryTrack(record);
        if (currentAccount) {
          addPendingUploadId(currentAccount.id, record.id);
          try {
            await uploadTrackToCloud(record, (ratio) =>
              setProgressClamped(basePct + spanPct * (0.88 + ratio * 0.11), "Syncing")
            );
            removePendingUploadId(currentAccount.id, record.id);
          } catch (err) {
            console.warn("Cloud upload failed, kept locally:", err);
            setSyncStatus("error");
            setLastSyncError("Saved locally; cloud sync pending.");
          }
        }
        savedCount++;
      }
      await refreshLibraryTracks();
      finishLibraryProgress();
      return savedCount;
    } catch (err) {
      setLibraryProgress(null);
      throw err;
    }
  };

  const handleAddLibraryClipToTimeline = (clip: AudioClip) => {
    updateClipsWithHistory((prev) => [...prev, clip]);
    if (isFinalized) {
      setIsFinalized(false);
      if (window.history.state?.view === "player") {
        window.history.back();
      }
    }
  };

  // Trigger OfflineAudioContext to render the timeline to single buffer
  const handleFinalize = async () => {
    if (clips.length === 0) return;
    engineRef.current.stopPlayingTimeline();
    setFinalizeError(null);
    setIsFinalizingProgress(true);

    try {
      const buffer = await engineRef.current.bakeAndCompileTimeline(
        clips,
        equalizer,
        dynamicAudio,
        voiceSettings
      );
      setBakedBuffer(buffer);
      setIsFinalized(true);
    } catch (e) {
      console.error("Failed to compile audio timeline", e);
      setFinalizeError("Could not bake the master mix. Try muting/removing invalid clips or shortening the timeline.");
    } finally {
      setIsFinalizingProgress(false);
    }
  };

  const handleBackToEditor = () => {
    if (isFinalized) {
      setIsFinalized(false);
      if (window.history.state?.view === "player") {
        window.history.back();
      }
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 size={28} className="animate-spin text-blue-500" />
        <span className="text-xs font-mono tracking-wider uppercase">
          Loading MUSIC &amp; SONG EDITOR...
        </span>
      </div>
    );
  }

  if (!currentAccount) {
    return (
      <LoginScreen
        onAuthenticated={handleAuthenticated}
        savedSessions={savedSessions}
        onSelectSavedSession={handleSelectSavedSession}
        initialError={oauthError}
      />
    );
  }

  return (
    <MobileFrame>
      {/* Header bar branding */}
      <header
        id="app-branding-header"
        className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800/90 px-4 py-2.5 shrink-0 flex items-center justify-between gap-3 shadow-md"
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            id="app-logo-tour-trigger"
            type="button"
            onClick={() => setShowTutorialModal(true)}
            title="Watch Desktop & Mobile Studio AI Guide"
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-900/40 shrink-0 cursor-pointer transition-all hover:scale-105 active:scale-95 ring-1 ring-white/20 hover:ring-sky-300/70"
          >
            <Music size={17} className="text-white" />
          </button>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-xs sm:text-sm font-black tracking-wider text-white leading-none truncate">
                MUSIC &amp; SONG EDITOR
              </h1>
            </div>
            <input
              id="studio-title-persistent-input"
              type="text"
              value={projectTitle}
              onChange={(e) => handleProjectTitleChange(e.target.value)}
              aria-label="Studio title"
              placeholder="Enter studio title..."
              className="bg-transparent text-[11px] font-medium text-slate-400 hover:text-slate-200 focus:text-white focus:outline-none truncate max-w-[180px] sm:max-w-[260px] mt-0.5 border-b border-transparent focus:border-blue-500/60 transition-colors"
            />
          </div>
        </div>

        {/* Desktop Studio Readouts */}
        <div className="hidden lg:flex items-center gap-5 text-xs font-mono select-none">
          <div className="flex items-center gap-2 text-slate-400">
            <span>LAYERS</span>
            <span className="text-blue-400 font-bold bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
              {clips.length}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <span>DURATION</span>
            <span className="text-blue-400 font-bold bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
              {engineRef.current.getTimelineLength(clips).toFixed(1)}s
            </span>
          </div>
        </div>

        {/* Account ID & Email Badge (visible on desktop/tablet) */}
        <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800/90 text-[10px] font-mono select-none shrink-0 max-w-[300px]">
          <span className="text-blue-400 font-bold shrink-0" id="header-account-id">
            ID: {currentAccount.id}
          </span>
          <span className="text-slate-600 shrink-0">•</span>
          <span className="text-emerald-300 font-semibold truncate" id="header-account-email">
            {currentAccount.email}
          </span>
        </div>

        {/* Real-time status indicator, Library, Shortcuts, Settings & PWA install prompt */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            id="app-library-trigger"
            type="button"
            onClick={() => setShowLibraryModal(true)}
            title="Open Music Library"
            style={
              libraryProgress
                ? {
                    backgroundImage: `linear-gradient(90deg, rgba(16, 185, 129, 0.85) ${libraryProgress.percent}%, rgba(6, 78, 59, 0.28) ${libraryProgress.percent}%)`,
                  }
                : undefined
            }
            className={`relative overflow-hidden flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-[10px] font-mono font-bold transition-all cursor-pointer ${
              libraryProgress
                ? "border-emerald-300 text-white shadow-md shadow-emerald-900/50"
                : "bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/50 text-emerald-300 hover:text-white"
            }`}
          >
            <Library size={12} />
            <span>Library</span>
            {libraryProgress ? (
              <span className="px-1.5 py-0.2 rounded-full bg-slate-950/50 text-white text-[9px] font-black">
                {libraryProgress.percent}%
              </span>
            ) : (
              libraryTracks.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/30 text-emerald-100 text-[9px] font-black">
                  {libraryTracks.length}
                </span>
              )
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            title="Keyboard shortcuts & studio guide"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-[10px] font-mono transition-colors cursor-pointer"
          >
            <Keyboard size={12} className="text-blue-400" />
            <span>Shortcuts</span>
          </button>
          <PWAInstallButton />
          <button
            id="app-settings-trigger"
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="Settings & Account details"
            aria-label="Settings"
            className="w-8 h-8 rounded-full bg-slate-950 hover:bg-slate-800 border border-slate-700 hover:border-blue-500/60 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <Settings size={14} />
          </button>
          <div className="hidden sm:flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-full border border-slate-800">
            <Activity size={12} className="text-blue-500 animate-pulse" />
            <span className="text-[9px] font-mono tracking-widest font-bold text-slate-300 uppercase">
              {isFinalized ? "Mastering Suite" : "Workstation"}
            </span>
          </div>
        </div>
      </header>
      <div className="md:hidden bg-slate-950/95 border-b border-slate-800/80 px-4 py-1 flex items-center justify-between gap-2 text-[10px] font-mono shrink-0">
        <span className="text-blue-400 font-bold shrink-0">ID: {currentAccount.id}</span>
        <span className="text-emerald-300 font-semibold truncate">{currentAccount.email}</span>
      </div>
      <OfflineIndicator />
      {finalizeError && (
        <div
          role="alert"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[9998] flex items-center gap-3 rounded-2xl bg-rose-950/95 border border-rose-700/70 px-4 py-2.5 text-xs font-medium text-rose-100 shadow-2xl max-w-[92vw]"
        >
          <span>{finalizeError}</span>
          <button
            type="button"
            onClick={() => setFinalizeError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main workspace container switch */}
      <main id="main-app-content" className="flex-1 flex flex-col relative overflow-hidden overflow-y-auto bg-slate-950">
        {isFinalized ? (
          <PlayerView
            engine={engineRef.current}
            bakedBuffer={bakedBuffer}
            onBackToEditor={handleBackToEditor}
            clips={clips}
            initialTitle={projectTitle}
            onTitleChange={handleProjectTitleChange}
          />
        ) : (
          <EditorView
            engine={engineRef.current}
            clips={clips}
            setClips={updateClipsWithHistory}
            equalizer={equalizer}
            setEqualizer={updateEqualizerWithHistory}
            dynamicAudio={dynamicAudio}
            setDynamicAudio={updateDynamicAudioWithHistory}
            voiceSettings={voiceSettings}
            setVoiceSettings={updateVoiceSettingsWithHistory}
            onFinalize={handleFinalize}
            undo={undo}
            redo={redo}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            takeInteractionSnapshot={takeInteractionSnapshot}
            commitInteractionSnapshot={commitInteractionSnapshot}
            modalsOpen={
              showShortcutsModal ||
              showTutorialModal ||
              showLibraryModal ||
              showSettingsModal ||
              showSwitchAccountModal ||
              showSyncModal ||
              Boolean(shareModalTracks)
            }
            libraryTracks={libraryTracks}
            libraryProgress={libraryProgress}
            timelineUploadProgress={timelineUploadProgress}
            onTimelineUploadProgress={updateTimelineUploadProgress}
            libPlayingTrackId={libPlayingTrackId}
            libQueueMode={libQueueMode}
            onPlayLibraryTrack={playLibraryTrackInstant}
            onPlayAllLibraryLoop={() => playLibraryQueue(libraryTracks.map((t) => t.id), "all_loop")}
            onStopLibraryPlayback={stopLibraryPlayback}
            onUploadLibraryTracksToTimeline={handleUploadLibraryTracksToTimeline}
            isAccountSynced={Boolean(syncOverview?.isSynced)}
            onOpenSyncModal={handleOpenSyncModal}
            onOpenLibrary={() => setShowLibraryModal(true)}
            onSaveClipToLibrary={handleSaveClipToLibrary}
            onDeleteLibraryTracks={handleDeleteLibraryTracks}
            onSaveFilesToLibrary={handleSaveFilesToLibrary}
            onAddLibraryClipToTimeline={handleAddLibraryClipToTimeline}
          />
        )}
      </main>

      {/* Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div
          className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 animate-fade-in"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl p-5 w-full max-w-md shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Keyboard size={16} className="text-blue-400" />
                <h2 className="text-sm font-bold text-white tracking-wider uppercase font-mono">
                  Studio Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-2 text-xs font-mono">
              {[
                { key: "Space", desc: "Play / Pause timeline" },
                { key: "S", desc: "Split selected clip at playhead" },
                { key: "Ctrl / ⌘ + Z", desc: "Undo last edit" },
                { key: "Ctrl / ⌘ + Y", desc: "Redo edit" },
                { key: "Delete / Backspace", desc: "Remove selected layer" },
                { key: "A – L & W – P", desc: "Play notes in Virtual Instrument Rack" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between bg-slate-950/70 px-3 py-2 rounded-xl border border-slate-800/80"
                >
                  <span className="text-slate-300 font-sans">{item.desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-300 text-[10px] font-bold">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI Studio Tutorial Video Modal (Desktop & Mobile Tours) */}
      {showTutorialModal && (
        <StudioTutorialModal
          onClose={() => setShowTutorialModal(false)}
          audioContext={engineRef.current.getContext()}
        />
      )}

      {/* Permanent Music Library Modal (IndexedDB offline storage) */}
      {showLibraryModal && (
        <LibraryModal
          engine={engineRef.current}
          timelineClips={clips}
          tracks={libraryTracks}
          libraryProgress={libraryProgress}
          playingTrackId={libPlayingTrackId}
          queueMode={libQueueMode}
          onPlayTrackInstant={playLibraryTrackInstant}
          onPlayQueue={playLibraryQueue}
          onStopPlayback={stopLibraryPlayback}
          onRefreshTracks={refreshLibraryTracks}
          onReorderTracks={handleReorderLibraryTracks}
          onRenameTrack={handleRenameLibraryTrack}
          onDeleteTracks={handleDeleteLibraryTracks}
          isAccountSynced={Boolean(syncOverview?.isSynced)}
          onOpenSyncModal={handleOpenSyncModal}
          onOpenShareModal={handleOpenShareModal}
          onSaveClipFromTimeline={handleSaveClipToLibrary}
          onSaveAllTimelineClips={handleSaveAllClipsToLibrary}
          onSaveFilesFromDevice={handleSaveFilesToLibrary}
          onUploadTracksToTimeline={handleUploadLibraryTracksToTimeline}
          onClose={() => setShowLibraryModal(false)}
        />
      )}

      {/* Settings & Account Details Modal */}
      {showSettingsModal && (
        <AccountSettingsModal
          account={currentAccount}
          syncStatus={syncStatus}
          syncedTrackCount={libraryTracks.length}
          lastSyncError={lastSyncError}
          savedSessions={savedSessions}
          onSyncNow={() => syncAccountLibrary(currentAccount)}
          onAccountUpdated={handleAccountUpdated}
          onSwitchAccountRequest={() => {
            setShowSettingsModal(false);
            setShowSwitchAccountModal(true);
          }}
          onSelectSavedSession={handleSelectSavedSession}
          onLogout={handleLogout}
          onDeleteAccount={handleDeleteAccount}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onOpenTutorial={() => setShowTutorialModal(true)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {/* Switch Account OTP Login Overlay */}
      {showSwitchAccountModal && (
        <LoginScreen
          isSwitchMode
          onCancelSwitch={() => setShowSwitchAccountModal(false)}
          onAuthenticated={handleAuthenticated}
          savedSessions={savedSessions.filter((s) => s.account.id !== currentAccount.id)}
          onSelectSavedSession={handleSelectSavedSession}
        />
      )}

      {/* Account-to-Account Sync Library Modal */}
      {showSyncModal && (
        <SyncLibraryModal
          syncOverview={syncOverview}
          onRefreshSync={async () => {
            await refreshSyncAndShare();
            if (currentAccount) await syncAccountLibrary(currentAccount);
          }}
          onClose={() => setShowSyncModal(false)}
        />
      )}

      {/* Share Songs Modal (with per-sender approval toggles) */}
      {shareModalTracks && (
        <ShareSongsModal
          tracksToShare={shareModalTracks}
          shareOverview={shareOverview}
          onEnsureTracksUploaded={handleEnsureTracksUploaded}
          onRefreshShare={refreshSyncAndShare}
          onClose={() => setShareModalTracks(null)}
        />
      )}

      {/* Incoming Sync / Share Accept or Reject Popup */}
      <IncomingRequestsPopup
        syncRequests={syncOverview?.incomingPending || []}
        shareRequests={shareOverview?.incomingPending || []}
        onRespondSync={handleRespondSyncRequest}
        onRespondShare={handleRespondShareRequest}
      />

      {/* Global Compiler Loading Indicator HUD Overlay */}
      {isFinalizingProgress && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center z-[9999] p-6 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center max-w-xs flex flex-col items-center gap-4 shadow-2xl">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <div>
              <p className="text-sm font-semibold text-slate-100 mb-1">Baking Master Track...</p>
              <p className="text-[10px] text-slate-400 leading-normal">
                Compositing multi-channel track nodes, executing 5-band EQ &amp; master limiting, and compiling 44.1 kHz stereo PCM...
              </p>
            </div>
          </div>
        </div>
      )}
    </MobileFrame>
  );
}

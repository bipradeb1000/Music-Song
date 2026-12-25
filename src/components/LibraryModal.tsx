import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Library,
  X,
  Upload,
  Download,
  Play,
  Square,
  Trash2,
  Plus,
  Edit3,
  Check,
  Search,
  HardDrive,
  Layers,
  BookmarkPlus,
  Music,
  Repeat,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  RefreshCw,
  Share2,
} from "lucide-react";
import { AudioClip } from "../types";
import { AudioEngine } from "../utils/audioEngine";
import {
  LibraryTrackMeta,
  getLibraryTrack,
  renameLibraryTrack,
  deleteLibraryTrack,
  formatBytes,
  sanitizeFileName,
} from "../utils/libraryStore";

interface LibraryModalProps {
  engine: AudioEngine;
  timelineClips: AudioClip[];
  tracks: LibraryTrackMeta[];
  libraryProgress: { percent: number; label: string } | null;
  playingTrackId: string | null;
  queueMode: "single" | "all_loop" | "selected_loop" | null;
  onPlayTrackInstant: (trackId: string) => void;
  onPlayQueue: (trackIds: string[], mode: "all_loop" | "selected_loop") => void;
  onStopPlayback: () => void;
  onRefreshTracks: () => Promise<LibraryTrackMeta[]>;
  onReorderTracks: (orderedIds: string[]) => Promise<void>;
  onRenameTrack?: (trackId: string, nextName: string) => Promise<void>;
  onDeleteTracks?: (trackIds: string[]) => Promise<void>;
  isAccountSynced?: boolean;
  onOpenSyncModal?: () => void;
  onOpenShareModal?: (tracks: Array<{ id: string; name: string }>) => void;
  onSaveClipFromTimeline: (clip: AudioClip) => Promise<void>;
  onSaveAllTimelineClips: (clips: AudioClip[]) => Promise<void>;
  onSaveFilesFromDevice: (files: File[]) => Promise<number>;
  onUploadTracksToTimeline: (trackIds: string[]) => Promise<number>;
  onClose: () => void;
}

const LONG_PRESS_MS = 400;

export const LibraryModal: React.FC<LibraryModalProps> = ({
  timelineClips,
  tracks,
  libraryProgress,
  playingTrackId,
  queueMode,
  onPlayTrackInstant,
  onPlayQueue,
  onStopPlayback,
  onRefreshTracks,
  onReorderTracks,
  onRenameTrack,
  onDeleteTracks,
  isAccountSynced = false,
  onOpenSyncModal,
  onOpenShareModal,
  onSaveClipFromTimeline,
  onSaveAllTimelineClips,
  onSaveFilesFromDevice,
  onUploadTracksToTimeline,
  onClose,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "timeline" | "device">("all");
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  // Multi-select & Long-Press Drag Reordering state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [localOrder, setLocalOrder] = useState<LibraryTrackMeta[]>(tracks);

  const localOrderRef = useRef<LibraryTrackMeta[]>(tracks);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartYRef = useRef<number>(0);
  const pressTrackIdRef = useRef<string | null>(null);
  const longPressActivatedRef = useRef<boolean>(false);
  const didDragReorderRef = useRef<boolean>(false);
  const suppressClickRef = useRef<boolean>(false);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isSelectionMode = selectedIds.length > 0;
  const isBusyProgress = Boolean(libraryProgress);

  useEffect(() => {
    if (!draggingId) {
      setLocalOrder(tracks);
      localOrderRef.current = tracks;
    }
  }, [tracks, draggingId]);

  const showNotice = (text: string, type: "info" | "error" = "info") => {
    setNotice({ text, type });
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    onRefreshTracks().catch(() => {
      showNotice("Could not load permanent Library storage in this browser.", "error");
    });
    return () => {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const clearPressTimer = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const startCardPointerDown = (e: React.PointerEvent<HTMLDivElement>, trackId: string) => {
    // Ignore pointer down originating on buttons or inputs inside card
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input")) return;

    pressTrackIdRef.current = trackId;
    pressStartYRef.current = e.clientY;
    longPressActivatedRef.current = false;
    didDragReorderRef.current = false;

    clearPressTimer();
    pressTimerRef.current = setTimeout(() => {
      longPressActivatedRef.current = true;
      suppressClickRef.current = true;
      // Start holding: select this track immediately (if not already selected) and allow drag-reorder
      setDraggingId(trackId);
      setSelectedIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(25);
        } catch {}
      }
    }, LONG_PRESS_MS);
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!pressTrackIdRef.current) return;

      // Cancel long press if user scrolls significantly before hold activates
      if (!longPressActivatedRef.current) {
        if (Math.abs(e.clientY - pressStartYRef.current) > 10) {
          clearPressTimer();
          pressTrackIdRef.current = null;
        }
        return;
      }

      // Active long-press drag reordering vertically across cards
      const activeId = pressTrackIdRef.current;
      const curList = localOrderRef.current;
      const activeIdx = curList.findIndex((t) => t.id === activeId);
      if (activeIdx === -1) return;

      for (let i = 0; i < curList.length; i++) {
        if (i === activeIdx) continue;
        const el = cardRefs.current[curList[i].id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if ((i < activeIdx && e.clientY < midY) || (i > activeIdx && e.clientY > midY)) {
          const next = [...curList];
          const [moved] = next.splice(activeIdx, 1);
          next.splice(i, 0, moved);
          localOrderRef.current = next;
          setLocalOrder(next);
          didDragReorderRef.current = true;
          break;
        }
      }
    };

    const onPointerUp = () => {
      clearPressTimer();
      const wasDragging = didDragReorderRef.current;
      const wasLongPress = longPressActivatedRef.current;
      pressTrackIdRef.current = null;
      longPressActivatedRef.current = false;
      didDragReorderRef.current = false;
      setDraggingId(null);

      if (wasDragging) {
        const orderedIds = localOrderRef.current.map((t) => t.id);
        onReorderTracks(orderedIds)
          .then(() => showNotice("Updated Library track order."))
          .catch(() => showNotice("Failed to save track order.", "error"));
      }
      if (wasLongPress) {
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [onReorderTracks]);

  const moveTrackByDelta = async (trackId: string, delta: -1 | 1) => {
    const idx = localOrderRef.current.findIndex((t) => t.id === trackId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= localOrderRef.current.length) return;
    const next = [...localOrderRef.current];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    localOrderRef.current = next;
    setLocalOrder(next);
    await onReorderTracks(next.map((t) => t.id));
  };

  const handleSaveFromDevice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (files.length === 0) return;

    try {
      const savedCount = await onSaveFilesFromDevice(files);
      showNotice(`Saved ${savedCount} audio file${savedCount === 1 ? "" : "s"} permanently to Library.`);
    } catch (err) {
      console.error("Failed saving device file to Library", err);
      showNotice("Unsupported or corrupted audio file. Try MP3, WAV, M4A, AAC, OGG, or FLAC.", "error");
    }
  };

  const handleSaveClipFromTimeline = async (clip: AudioClip) => {
    setBusyId(`save-${clip.id}`);
    try {
      await onSaveClipFromTimeline(clip);
      showNotice(`Saved "${clip.name}" permanently to Library!`);
    } catch (err) {
      console.error("Failed to save timeline layer to Library", err);
      showNotice("Could not save timeline layer to Library.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveAllTimelineClips = async () => {
    if (timelineClips.length === 0) return;
    setBusyId("save-all");
    try {
      await onSaveAllTimelineClips(timelineClips);
      showNotice(`Saved all ${timelineClips.length} timeline layers permanently to Library!`);
    } catch (err) {
      console.error("Failed saving all timeline clips", err);
      showNotice("Could not save all timeline layers.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadTracksToTimeline = async (ids: string[]) => {
    if (ids.length === 0) return;
    setBusyId(ids.length === 1 ? `load-${ids[0]}` : "bulk-load");
    try {
      const count = await onUploadTracksToTimeline(ids);
      showNotice(`Added ${count} track${count === 1 ? "" : "s"} to TIMELINE TRACK LAYERS!`);
    } catch (err) {
      console.error("Failed to load Library track onto timeline", err);
      showNotice("Could not decode audio file for timeline import.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const triggerDownload = async (meta: LibraryTrackMeta) => {
    const record = await getLibraryTrack(meta.id);
    if (!record) return;
    const url = URL.createObjectURL(record.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitizeFileName(record.name)}.${record.fileExt || "wav"}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadToDevice = async (meta: LibraryTrackMeta) => {
    setBusyId(`dl-${meta.id}`);
    try {
      await triggerDownload(meta);
      showNotice(`Downloading "${meta.name}" to your device.`);
    } catch (err) {
      console.error("Failed to download Library track", err);
      showNotice("Download failed for this Library item.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDownload = async () => {
    const list = localOrder.filter((t) => selectedIds.includes(t.id));
    if (list.length === 0) return;
    setBusyId("bulk-dl");
    try {
      for (const meta of list) {
        await triggerDownload(meta);
        await new Promise((r) => setTimeout(r, 120));
      }
      showNotice(`Started downloading ${list.length} selected track${list.length === 1 ? "" : "s"}.`);
    } catch {
      showNotice("Failed downloading selected tracks.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    try {
      if (onRenameTrack) {
        await onRenameTrack(id, trimmed);
      } else {
        await renameLibraryTrack(id, trimmed);
        await onRefreshTracks();
      }
      setEditingId(null);
      showNotice("Renamed Library track.");
    } catch {
      showNotice("Failed to rename track.", "error");
    }
  };

  const handleDelete = async (meta: LibraryTrackMeta) => {
    if (playingTrackId === meta.id) onStopPlayback();
    setBusyId(`del-${meta.id}`);
    try {
      if (onDeleteTracks) {
        await onDeleteTracks([meta.id]);
      } else {
        await deleteLibraryTrack(meta.id);
        await onRefreshTracks();
      }
      setSelectedIds((prev) => prev.filter((id) => id !== meta.id));
      showNotice(`Deleted "${meta.name}" from Library.`);
    } catch {
      showNotice("Failed to delete track from Library.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (playingTrackId && selectedIds.includes(playingTrackId)) onStopPlayback();
    setBusyId("bulk-del");
    try {
      const count = selectedIds.length;
      if (onDeleteTracks) {
        await onDeleteTracks([...selectedIds]);
      } else {
        for (const id of selectedIds) {
          await deleteLibraryTrack(id);
        }
        await onRefreshTracks();
      }
      setSelectedIds([]);
      showNotice(`Deleted ${count} selected track${count === 1 ? "" : "s"} from Library.`);
    } catch {
      showNotice("Failed deleting selected tracks.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handlePlaySelectedSerially = () => {
    const orderedSelected = localOrder.filter((t) => selectedIds.includes(t.id)).map((t) => t.id);
    if (orderedSelected.length === 0) return;
    onPlayQueue(orderedSelected, "selected_loop");
  };

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return localOrder.filter((t) => {
      if (sourceFilter !== "all" && t.source !== sourceFilter) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.fileExt.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [localOrder, sourceFilter, searchQuery]);

  const totalBytes = useMemo(() => localOrder.reduce((sum, t) => sum + (t.sizeBytes || 0), 0), [localOrder]);

  return (
    <div
      id="library-modal-overlay"
      className="fixed inset-0 bg-slate-950/95 z-[9999] flex items-center justify-center p-3 sm:p-5 overflow-hidden animate-fade-in"
      onClick={onClose}
    >
      <input
        ref={fileInputRef}
        id="library-device-file-input"
        type="file"
        accept="audio/*"
        multiple
        onChange={handleSaveFromDevice}
        className="hidden"
      />

      <div
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            {/* Progress-colored Library Logo */}
            <div
              id="library-modal-logo-box"
              className={`relative overflow-hidden w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg border transition-colors ${
                libraryProgress
                  ? "bg-slate-950 border-emerald-400 shadow-emerald-900/50"
                  : "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400/30 shadow-emerald-950/50"
              }`}
              title={libraryProgress ? `${libraryProgress.label} ${libraryProgress.percent}%` : "Music Library"}
            >
              {libraryProgress && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-emerald-500 to-teal-400 transition-all duration-150"
                  style={{ height: `${libraryProgress.percent}%` }}
                />
              )}
              <Library size={19} className="relative z-10" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-wider text-white uppercase">
                MUSIC LIBRARY
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-mono">
                {libraryProgress
                  ? `${libraryProgress.label}... ${libraryProgress.percent}%`
                  : `${localOrder.length} Saved Track${localOrder.length === 1 ? "" : "s"} • ${formatBytes(totalBytes)} • Offline IndexedDB`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Sync with another account */}
            {onOpenSyncModal && (
              <button
                id="library-sync-btn"
                type="button"
                onClick={onOpenSyncModal}
                title={isAccountSynced ? "Synced with another account — tap to manage or unsync" : "Sync library with another account"}
                aria-label="Sync library"
                className={`p-2 rounded-xl border cursor-pointer transition-all flex items-center gap-1.5 ${
                  isAccountSynced
                    ? "bg-cyan-500/20 border-cyan-400 text-cyan-300 hover:bg-cyan-500/30"
                    : "bg-slate-950 hover:bg-slate-800 border-slate-700 text-cyan-300"
                }`}
              >
                <RefreshCw size={14} />
              </button>
            )}

            {/* Play All Serially & Loopwise */}
            <button
              id="library-play-all-loop-btn"
              type="button"
              disabled={localOrder.length === 0}
              onClick={() => onPlayQueue(localOrder.map((t) => t.id), "all_loop")}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-40 ${
                queueMode === "all_loop"
                  ? "bg-amber-500 border-amber-400 text-slate-950 shadow-md shadow-amber-950/40"
                  : "bg-slate-950 hover:bg-slate-800 border-slate-700 text-amber-300"
              }`}
              title="Play all Library songs serially in a loop"
            >
              {queueMode === "all_loop" ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
              <span>{queueMode === "all_loop" ? "Stop Loop" : "Play All"}</span>
            </button>

            <button
              id="library-save-from-device-btn"
              type="button"
              disabled={isBusyProgress}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/50 cursor-pointer transition-all"
            >
              <Upload size={14} />
              <span>{libraryProgress ? `${libraryProgress.percent}%` : "Save from My Device"}</span>
            </button>

            <button
              id="library-close-btn"
              type="button"
              onClick={onClose}
              aria-label="Close Library"
              className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Selection Mode Bulk Action Bar */}
        {isSelectionMode && (
          <div
            id="library-selection-bar"
            className="mx-4 sm:mx-6 mt-2.5 px-3 py-2 rounded-2xl bg-blue-950/55 border border-blue-500/50 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-blue-200">
              <CheckSquare size={14} className="text-blue-400" />
              <span>{selectedIds.length} Selected</span>
              <button
                type="button"
                onClick={() => {
                  const allFilteredSelected =
                    filteredTracks.length > 0 && filteredTracks.every((t) => selectedIds.includes(t.id));
                  setSelectedIds(allFilteredSelected ? [] : filteredTracks.map((t) => t.id));
                }}
                title={
                  filteredTracks.length > 0 && filteredTracks.every((t) => selectedIds.includes(t.id))
                    ? "Deselect all"
                    : "Select all"
                }
                aria-label={
                  filteredTracks.length > 0 && filteredTracks.every((t) => selectedIds.includes(t.id))
                    ? "Deselect all"
                    : "Select all"
                }
                className={`w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                  filteredTracks.length > 0 && filteredTracks.every((t) => selectedIds.includes(t.id))
                    ? "bg-blue-600 border-blue-400 text-white"
                    : "bg-slate-900/90 border-slate-500 text-slate-200 hover:border-blue-400 hover:text-white"
                }`}
              >
                {filteredTracks.length > 0 && filteredTracks.every((t) => selectedIds.includes(t.id)) ? (
                  <Check size={15} strokeWidth={2.75} />
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                title="Clear selection"
                aria-label="Clear selection"
                className="w-7 h-7 rounded-md bg-slate-900/90 hover:bg-rose-950/70 border border-slate-600 hover:border-rose-400/70 text-slate-200 hover:text-rose-200 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={16} strokeWidth={2.5} />
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handlePlaySelectedSerially}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  queueMode === "selected_loop"
                    ? "bg-amber-500 border-amber-400 text-slate-950"
                    : "bg-slate-900 border-amber-500/50 text-amber-300 hover:bg-slate-800"
                }`}
              >
                {queueMode === "selected_loop" ? <Square size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}
                <span>{queueMode === "selected_loop" ? "Stop" : "Play Serial"}</span>
              </button>

              <button
                type="button"
                disabled={busyId === "bulk-load"}
                onClick={() => handleLoadTracksToTimeline(localOrder.filter((t) => selectedIds.includes(t.id)).map((t) => t.id))}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus size={12} />
                <span>Upload</span>
              </button>

              <button
                type="button"
                disabled={busyId === "bulk-dl"}
                onClick={handleBulkDownload}
                className="px-2.5 py-1 rounded-lg bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Download size={12} />
                <span>Download</span>
              </button>

              {onOpenShareModal && (
                <button
                  id="library-bulk-share-btn"
                  type="button"
                  onClick={() => {
                    const selected = localOrder
                      .filter((t) => selectedIds.includes(t.id))
                      .map((t) => ({ id: t.id, name: t.name }));
                    onOpenShareModal(selected);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 size={12} />
                  <span>Share</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyId === "bulk-del"}
                onClick={handleBulkDelete}
                className="px-2.5 py-1 rounded-lg bg-rose-700/80 hover:bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}

        {/* Notice banner */}
        {notice && (
          <div
            role="status"
            className={`mx-4 sm:mx-6 mt-2.5 px-3.5 py-1.5 rounded-xl border text-xs font-mono shrink-0 ${
              notice.type === "error"
                ? "bg-rose-950/60 border-rose-700/60 text-rose-200"
                : "bg-emerald-950/50 border-emerald-700/50 text-emerald-200"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3">
          {/* Compact TIMELINE TRACK Save Bar */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-3 py-2 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-blue-300 uppercase shrink-0 mr-1">
              <Layers size={12} />
              <span>TIMELINE TRACK</span>
            </div>

            {timelineClips.length === 0 ? (
              <span className="text-[10px] text-slate-500">No active timeline tracks.</span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 flex-1">
                {timelineClips.map((clip) => {
                  const isBusy = busyId === `save-${clip.id}` || busyId === "save-all" || isBusyProgress;
                  return (
                    <button
                      key={clip.id}
                      id={`library-save-timeline-clip-${clip.id}`}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveClipFromTimeline(clip)}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/60 text-[11px] text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                      title="Save this timeline track permanently to Library"
                    >
                      <Music size={10} className="text-blue-400 shrink-0" />
                      <span className="max-w-[140px] truncate font-medium">{clip.name}</span>
                      <span className="text-[9px] font-mono text-slate-500">
                        {(clip.durationInCut / clip.speed).toFixed(1)}s
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono font-bold">
                        {busyId === `save-${clip.id}` && libraryProgress ? `${libraryProgress.percent}%` : "Save"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {timelineClips.length > 1 && (
              <button
                type="button"
                disabled={isBusyProgress}
                onClick={handleSaveAllTimelineClips}
                className="px-2 py-1 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/50 text-blue-200 text-[9px] font-mono font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <BookmarkPlus size={11} />
                <span>{busyId === "save-all" && libraryProgress ? `${libraryProgress.percent}%` : "Save All"}</span>
              </button>
            )}
          </div>

          {/* Search & Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[190px]">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved Library music..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[10px] font-mono">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "timeline", label: "Timeline" },
                  { id: "device", label: "My Device" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    sourceFilter === tab.id ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Compact Track Cards with Long-Press Multi-Select & Drag-Reorder */}
          {filteredTracks.length === 0 ? (
            <div className="py-12 px-6 bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl flex flex-col items-center gap-2.5 text-center">
              <HardDrive size={26} className="text-slate-600" />
              <div>
                <p className="text-sm font-bold text-slate-200">
                  {localOrder.length === 0 ? "Your Library is Empty" : "No Matching Tracks"}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  {localOrder.length === 0
                    ? "Save any track from TIMELINE TRACK or import songs from your device."
                    : "Try clearing your search filter or switching tabs."}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredTracks.map((track, idx) => {
                const isPreviewing = playingTrackId === track.id;
                const isEditing = editingId === track.id;
                const isSelected = selectedIds.includes(track.id);
                const isDragging = draggingId === track.id;
                const isBusy =
                  busyId === `load-${track.id}` ||
                  busyId === `dl-${track.id}` ||
                  busyId === `del-${track.id}`;

                return (
                  <div
                    key={track.id}
                    ref={(el) => {
                      cardRefs.current[track.id] = el;
                    }}
                    id={`library-track-card-${track.id}`}
                    onPointerDown={(e) => startCardPointerDown(e, track.id)}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest("button") || target.closest("input")) return;
                      if (suppressClickRef.current) return;
                      if (isSelectionMode) {
                        toggleSelected(track.id);
                      }
                    }}
                    className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all select-none ${
                      isDragging
                        ? "bg-emerald-950/50 border-2 border-emerald-400 scale-[1.01] shadow-2xl z-20 cursor-grabbing touch-none"
                        : isSelected
                          ? "bg-blue-950/40 border border-blue-400/80 shadow-md"
                          : isPreviewing
                            ? "bg-amber-950/20 border border-amber-500/60"
                            : "bg-slate-950 border border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    {/* Left: Optional Select Check + Title + Download icon | Badges + Delete icon */}
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      {isSelectionMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelected(track.id)}
                          aria-label={isSelected ? "Deselect track" : "Select track"}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                            isSelected
                              ? "bg-blue-600 border-blue-400 text-white"
                              : "bg-slate-900 border-slate-700 text-transparent"
                          }`}
                        >
                          <Check size={12} />
                        </button>
                      )}

                      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5 flex-1 max-w-[260px]">
                              <input
                                type="text"
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleRenameSubmit(track.id);
                                  if (e.key === "Escape") setEditingId(null);
                                }}
                                className="flex-1 bg-slate-900 border border-emerald-500 rounded-lg px-2 py-0.5 text-xs font-bold text-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameSubmit(track.id)}
                                className="p-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                                aria-label="Save track name"
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <h3 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                                {track.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(track.id);
                                  setEditingName(track.name);
                                }}
                                title="Rename track"
                                aria-label="Rename track"
                                className="text-slate-500 hover:text-slate-200 p-0.5 cursor-pointer shrink-0"
                              >
                                <Edit3 size={12} />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDownloadToDevice(track)}
                            className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-700/80 text-emerald-300 hover:text-emerald-200 cursor-pointer transition-colors shrink-0 ml-1"
                            title="Download to device"
                            aria-label="Download"
                          >
                            <Download size={13} />
                          </button>

                          {onOpenShareModal && (
                            <button
                              type="button"
                              onClick={() => onOpenShareModal([{ id: track.id, name: track.name }])}
                              className="p-1.5 rounded-xl bg-slate-900 hover:bg-violet-950/60 border border-slate-700/80 hover:border-violet-500/60 text-violet-300 hover:text-violet-200 cursor-pointer transition-colors shrink-0"
                              title="Share song to another account"
                              aria-label="Share"
                            >
                              <Share2 size={13} />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span
                            className={`px-1.5 py-0.5 rounded uppercase font-bold border text-[9px] ${
                              track.source === "timeline"
                                ? "bg-blue-950/60 border-blue-800/60 text-blue-300"
                                : "bg-emerald-950/60 border-emerald-800/60 text-emerald-300"
                            }`}
                          >
                            {track.source === "timeline" ? "Timeline" : "My Device"}
                          </span>
                          <span className="uppercase bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800 text-[9px]">
                            {track.fileExt || "wav"}
                          </span>
                          <span>{track.duration.toFixed(1)}s</span>
                          <span>•</span>
                          <span>{formatBytes(track.sizeBytes)}</span>

                          {track.sharedFrom && (
                            <button
                              type="button"
                              onClick={() => onOpenShareModal?.([])}
                              title={`Shared by ${track.sharedFrom.email} (ID: ${track.sharedFrom.accountId}). Tap to manage approval.`}
                              className="px-1.5 py-0.5 rounded bg-violet-950/60 border border-violet-700/60 text-violet-300 text-[9px] font-bold hover:bg-violet-900/60 cursor-pointer truncate max-w-[160px]"
                            >
                              From: {track.sharedFrom.email}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(track)}
                            className="ml-1 p-1 rounded-lg bg-rose-950/30 hover:bg-rose-950/60 disabled:opacity-50 border border-rose-900/40 text-rose-400 hover:text-rose-300 cursor-pointer transition-colors"
                            title="Delete permanently from Library"
                            aria-label="Delete"
                          >
                            <Trash2 size={12} />
                          </button>

                          {isSelectionMode && (
                            <div className="flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveTrackByDelta(track.id, -1)}
                                title="Move up"
                                aria-label="Move up"
                                className="p-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp size={11} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === filteredTracks.length - 1}
                                onClick={() => moveTrackByDelta(track.id, 1)}
                                title="Move down"
                                aria-label="Move down"
                                className="p-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Icon-only Upload to Timeline (+) & Instant Preview Play/Stop */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleLoadTracksToTimeline([track.id])}
                        className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer transition-colors shadow-md shadow-blue-950/50"
                        title="Upload to Timeline"
                        aria-label="Upload to Timeline"
                      >
                        <Plus size={16} />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onPlayTrackInstant(track.id)}
                        className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition-all disabled:opacity-50 ${
                          isPreviewing
                            ? "bg-amber-500 border-amber-400 text-slate-950"
                            : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100"
                        }`}
                        title={isPreviewing ? "Stop preview" : "Play instantly"}
                        aria-label={isPreviewing ? "Stop preview" : "Preview audio"}
                      >
                        {isPreviewing ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 shrink-0">
          <span>Tip: Long-press any track to select multiple or hold &amp; drag up/down to reorder.</span>
          <span className="text-emerald-400 font-bold">
            Total Stored: {formatBytes(totalBytes)}
          </span>
        </div>
      </div>
    </div>
  );
};

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Play,
  Square,
  Scissors,
  Trash2,
  Sliders,
  Volume2,
  Activity,
  Music,
  Upload,
  Maximize2,
  ListRestart,
  RotateCcw,
  Undo2,
  Redo2,
  Sparkles,
  Mic,
  Clock,
  Copy,
  ZoomIn,
  ZoomOut,
  Wand2,
  Disc3,
  AlertCircle,
  Repeat,
  ArrowLeftRight,
  Library,
  BookmarkPlus,
  Plus,
  Save,
  RefreshCw,
} from "lucide-react";
import { AudioClip, EqualizerSettings, DynamicAudioSettings, VoiceSettings, EQ_PRESETS } from "../types";
import { AudioEngine } from "../utils/audioEngine";
import {
  LibraryTrackMeta,
  getLibraryTrack,
  readFileArrayBufferWithProgress,
  formatBytes,
} from "../utils/libraryStore";
import { WaveformVisualizer } from "./WaveformVisualizer";
import { CustomInstrumentsBoard } from "./CustomInstrumentsBoard";

interface EditorViewProps {
  engine: AudioEngine;
  clips: AudioClip[];
  setClips: React.Dispatch<React.SetStateAction<AudioClip[]>>;
  equalizer: EqualizerSettings;
  setEqualizer: React.Dispatch<React.SetStateAction<EqualizerSettings>>;
  dynamicAudio: DynamicAudioSettings;
  setDynamicAudio: React.Dispatch<React.SetStateAction<DynamicAudioSettings>>;
  voiceSettings: VoiceSettings;
  setVoiceSettings: React.Dispatch<React.SetStateAction<VoiceSettings>>;
  onFinalize: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  takeInteractionSnapshot: () => void;
  commitInteractionSnapshot: () => void;
  modalsOpen?: boolean;
  libraryTracks?: LibraryTrackMeta[];
  libraryProgress?: { percent: number; label: string } | null;
  timelineUploadProgress?: { percent: number; label: string } | null;
  onTimelineUploadProgress?: (progress: { percent: number; label: string } | null) => void;
  libPlayingTrackId?: string | null;
  libQueueMode?: "single" | "all_loop" | "selected_loop" | null;
  onPlayLibraryTrack?: (trackId: string) => void;
  onPlayAllLibraryLoop?: () => void;
  onStopLibraryPlayback?: () => void;
  onUploadLibraryTracksToTimeline?: (trackIds: string[]) => Promise<number>;
  isAccountSynced?: boolean;
  onOpenSyncModal?: () => void;
  onOpenLibrary?: () => void;
  onSaveClipToLibrary?: (clip: AudioClip) => Promise<void>;
  onDeleteLibraryTracks?: (trackIds: string[]) => Promise<void>;
  onSaveFilesToLibrary?: (files: File[]) => Promise<number>;
  onAddLibraryClipToTimeline?: (clip: AudioClip) => void;
}

const TRACK_COLORS: Record<string, { bg: string; border: string; bar: string; badge: string }> = {
  drone: {
    bg: "bg-amber-500/20",
    border: "border-amber-500/60",
    bar: "bg-amber-400/75",
    badge: "text-amber-300",
  },
  tabla: {
    bg: "bg-orange-500/20",
    border: "border-orange-500/60",
    bar: "bg-orange-400/75",
    badge: "text-orange-300",
  },
  dhol: {
    bg: "bg-rose-500/20",
    border: "border-rose-500/60",
    bar: "bg-rose-400/75",
    badge: "text-rose-300",
  },
  flute: {
    bg: "bg-emerald-500/20",
    border: "border-emerald-500/60",
    bar: "bg-emerald-400/75",
    badge: "text-emerald-300",
  },
  mic: {
    bg: "bg-pink-500/20",
    border: "border-pink-500/60",
    bar: "bg-pink-400/80",
    badge: "text-pink-300",
  },
  instrument: {
    bg: "bg-violet-500/20",
    border: "border-violet-500/60",
    bar: "bg-violet-400/75",
    badge: "text-violet-300",
  },
};

function getTrackTheme(trackId: string, isSelected: boolean) {
  if (isSelected) {
    return {
      bg: "bg-blue-600/30",
      border: "border-blue-400 shadow-lg shadow-blue-950/60",
      bar: "bg-sky-300/85",
      badge: "text-blue-200",
    };
  }
  return (
    TRACK_COLORS[trackId] || {
      bg: "bg-slate-800/85",
      border: "border-slate-700 hover:border-slate-500",
      bar: "bg-blue-400/60",
      badge: "text-slate-300",
    }
  );
}

export const EditorView: React.FC<EditorViewProps> = ({
  engine,
  clips,
  setClips,
  equalizer,
  setEqualizer,
  dynamicAudio,
  setDynamicAudio,
  voiceSettings,
  setVoiceSettings,
  onFinalize,
  undo,
  redo,
  canUndo,
  canRedo,
  takeInteractionSnapshot,
  commitInteractionSnapshot,
  modalsOpen = false,
  libraryTracks = [],
  libraryProgress = null,
  timelineUploadProgress = null,
  onTimelineUploadProgress,
  libPlayingTrackId = null,
  libQueueMode = null,
  onPlayLibraryTrack,
  onPlayAllLibraryLoop,
  onStopLibraryPlayback,
  onUploadLibraryTracksToTimeline,
  isAccountSynced = false,
  onOpenSyncModal,
  onOpenLibrary,
  onSaveClipToLibrary,
  onDeleteLibraryTracks,
  onSaveFilesToLibrary,
  onAddLibraryClipToTimeline,
}) => {
  const [selectedClipId, setSelectedClipId] = useState<string | null>(() => clips[0]?.id || null);
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [snapGridSec, setSnapGridSec] = useState<number>(0);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const [masterVolume, setMasterVolume] = useState<number>(1.0);

  // Metronome state
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [bpm, setBpm] = useState(110);
  const metronomeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const metronomeBeatRef = useRef(0);

  // Microphone recording state
  const [isMicRecording, setIsMicRecording] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // UI status / toast banner
  const [statusNotice, setStatusNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isCustomInstrumentsOpen, setIsCustomInstrumentsOpen] = useState(false);
  const [savedCustomInstruments, setSavedCustomInstruments] = useState<AudioClip[]>([]);
  const [desktopRackTab, setDesktopRackTab] = useState<"all" | "eq" | "dynamic" | "voice">("all");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const instrumentInputRef = useRef<HTMLInputElement | null>(null);
  const libraryUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [sidebarLibPreviewId, setSidebarLibPreviewId] = useState<string | null>(null);
  const sidebarLibSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const sidebarLibGainRef = useRef<GainNode | null>(null);

  const stopSidebarLibPreview = () => {
    const src = sidebarLibSrcRef.current;
    const gain = sidebarLibGainRef.current;
    sidebarLibSrcRef.current = null;
    sidebarLibGainRef.current = null;
    setSidebarLibPreviewId(null);
    if (!src) return;
    try {
      const ctx = engine.getContext();
      const now = ctx.currentTime;
      if (gain) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.012);
        src.stop(now + 0.016);
      } else {
        src.stop();
      }
      setTimeout(() => {
        try { src.disconnect(); } catch {}
        try { gain?.disconnect(); } catch {}
      }, 30);
    } catch {}
  };

  const [togglingSaveClipIds, setTogglingSaveClipIds] = useState<Record<string, boolean>>({});
  const findSavedLibraryTrackId = useCallback(
    (clip: AudioClip): string | null => {
      const targetName = (clip.name || "").trim().toLowerCase();
      const match = libraryTracks.find(
        (t) =>
          t.name.trim().toLowerCase() === targetName &&
          Math.abs(t.duration - clip.durationInCut) <= 0.25
      );
      return match ? match.id : null;
    },
    [libraryTracks]
  );

  const isClipSavedInLibrary = useCallback(
    (clip: AudioClip) => Boolean(findSavedLibraryTrackId(clip)),
    [findSavedLibraryTrackId]
  );

  const handleToggleClipSavedInLibrary = async (clip: AudioClip) => {
    if (!onSaveClipToLibrary || togglingSaveClipIds[clip.id]) return;
    setTogglingSaveClipIds((prev) => ({ ...prev, [clip.id]: true }));
    try {
      const savedId = findSavedLibraryTrackId(clip);
      if (savedId && onDeleteLibraryTracks) {
        await onDeleteLibraryTracks([savedId]);
        showNotice(`Removed "${clip.name}" from Library.`);
      } else {
        await onSaveClipToLibrary(clip);
        showNotice(`Saved "${clip.name}" permanently to Library!`);
      }
    } catch {
      showNotice("Could not update Library for this layer.", "error");
    } finally {
      setTogglingSaveClipIds((prev) => {
        const next = { ...prev };
        delete next[clip.id];
        return next;
      });
    }
  };

  const handleSidebarLibPreview = (track: LibraryTrackMeta) => {
    if (onPlayLibraryTrack) {
      onPlayLibraryTrack(track.id);
    }
  };

  const handleSidebarLibUploadToTimeline = async (track: LibraryTrackMeta) => {
    try {
      if (onUploadLibraryTracksToTimeline) {
        const count = await onUploadLibraryTracksToTimeline([track.id]);
        if (count > 0) {
          showNotice(`Added "${track.name}" to TIMELINE TRACK LAYERS!`);
        }
        return;
      }
      const record = await getLibraryTrack(track.id);
      if (!record) return;
      const ctx = engine.getContext();
      const decoded = await ctx.decodeAudioData(await record.blob.arrayBuffer());
      const newClip: AudioClip = {
        id: `lib-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
        waveformPeaks: engine.computeWaveformPeaks(decoded),
        equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
        dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
      };
      stopSidebarLibPreview();
      if (onAddLibraryClipToTimeline) {
        onAddLibraryClipToTimeline(newClip);
      } else {
        const next = [...clipsRef.current, newClip];
        setClips(next);
        resyncLiveTimeline(next);
      }
      setSelectedClipId(newClip.id);
      showNotice(`Added "${record.name}" to TIMELINE TRACK LAYERS!`);
    } catch {
      showNotice("Could not load Library track onto timeline.", "error");
    }
  };

  const handleSidebarDeviceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (files.length === 0 || !onSaveFilesToLibrary) return;
    try {
      const count = await onSaveFilesToLibrary(files);
      showNotice(`Saved ${count} track${count === 1 ? "" : "s"} permanently to Library!`);
    } catch {
      showNotice("Could not save audio file. Try MP3, WAV, M4A, AAC, OGG, or FLAC.", "error");
    }
  };

  // Refs for instant live resync during playback
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const loopPlaybackRef = useRef(loopPlayback);
  loopPlaybackRef.current = loopPlayback;
  const equalizerRef = useRef(equalizer);
  equalizerRef.current = equalizer;
  const dynamicAudioRef = useRef(dynamicAudio);
  dynamicAudioRef.current = dynamicAudio;
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;
  const resyncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingHistoryResyncRef = useRef(false);
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  // Direct DOM refs so live playhead needle & timers animate at 60fps with ZERO React re-renders during playback
  const playheadScrubDesktopRef = useRef<HTMLInputElement | null>(null);
  const playheadScrubMobileRef = useRef<HTMLInputElement | null>(null);
  const playheadTextDesktopRef = useRef<HTMLSpanElement | null>(null);
  const playheadTextMobileRef = useRef<HTMLSpanElement | null>(null);
  const footerPlayheadRef = useRef<HTMLSpanElement | null>(null);
  const needleDesktopRef = useRef<HTMLDivElement | null>(null);
  const needleMobileRef = useRef<HTMLDivElement | null>(null);

  const showNotice = useCallback((text: string, type: "info" | "error" = "info") => {
    setStatusNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const t = setTimeout(() => setStatusNotice(null), 4000);
    return () => clearTimeout(t);
  }, [statusNotice]);

  useEffect(() => {
    if (isCustomInstrumentsOpen) {
      window.history.pushState({ view: "instruments" }, "");
    }
  }, [isCustomInstrumentsOpen]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (isCustomInstrumentsOpen && (!state || state.view !== "instruments")) {
        setIsCustomInstrumentsOpen(false);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isCustomInstrumentsOpen]);

  // Metronome loop
  useEffect(() => {
    if (metronomeTimerRef.current) {
      clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
    }
    if (metronomeOn) {
      metronomeBeatRef.current = 0;
      engine.playMetronomeClick(true);
      const intervalMs = Math.round((60 / bpm) * 1000);
      metronomeTimerRef.current = setInterval(() => {
        metronomeBeatRef.current = (metronomeBeatRef.current + 1) % 4;
        engine.playMetronomeClick(metronomeBeatRef.current === 0);
      }, intervalMs);
    }
    return () => {
      if (metronomeTimerRef.current) clearInterval(metronomeTimerRef.current);
    };
  }, [metronomeOn, bpm, engine]);

  useEffect(() => {
    return () => {
      stopSidebarLibPreview();
      if (micTimerRef.current) clearInterval(micTimerRef.current);
      if (resyncDebounceRef.current) clearTimeout(resyncDebounceRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const timelineLength = Math.max(8.0, engine.getTimelineLength(clips));
  const selectedClipDetails = selectedClipId ? clips.find((c) => c.id === selectedClipId) || null : null;

  const syncPlayheadDom = useCallback(
    (rawPos: number, lenOverride?: number) => {
      const total = Math.max(8.0, lenOverride ?? timelineLength);
      const clamped = Math.max(0, Math.min(total, rawPos));
      const formatted = `${clamped.toFixed(2)}s`;
      const pct = `${Math.min(100, Math.max(0, (clamped / total) * 100))}%`;
      if (playheadScrubDesktopRef.current) playheadScrubDesktopRef.current.value = String(clamped);
      if (playheadScrubMobileRef.current) playheadScrubMobileRef.current.value = String(clamped);
      if (playheadTextDesktopRef.current) playheadTextDesktopRef.current.textContent = formatted;
      if (playheadTextMobileRef.current) playheadTextMobileRef.current.textContent = formatted;
      if (footerPlayheadRef.current) footerPlayheadRef.current.textContent = formatted;
      if (needleDesktopRef.current) needleDesktopRef.current.style.left = pct;
      if (needleMobileRef.current) needleMobileRef.current.style.left = pct;
    },
    [timelineLength]
  );

  useEffect(() => {
    if (!isPlaying) {
      syncPlayheadDom(playhead);
      return;
    }
    if (isCustomInstrumentsOpen) return;
    let rafId = 0;
    const tick = () => {
      syncPlayheadDom(engine.getCurrentPlayhead());
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isCustomInstrumentsOpen, playhead, engine, syncPlayheadDom]);

  const isClipAudible = useCallback((clip: AudioClip, list: AudioClip[]) => {
    const hasSolo = list.some((c) => c.solo);
    return hasSolo ? Boolean(clip.solo && !clip.muted) : !clip.muted;
  }, []);

  // Re-schedules live timeline playback seamlessly at the exact current playhead whenever timeline structure changes
  const resyncLiveTimeline = useCallback(
    (nextClips: AudioClip[], overridePos?: number, overrideLoop?: boolean) => {
      if (!isPlayingRef.current) return;
      if (nextClips.length === 0) {
        engine.stopPlayingTimeline();
        setIsPlaying(false);
        setPlayhead(0);
        return;
      }

      const nextLen = Math.max(8.0, engine.getTimelineLength(nextClips));
      const rawPos = overridePos !== undefined ? overridePos : engine.getCurrentPlayhead();
      const targetPos = rawPos >= nextLen ? 0 : Math.max(0, rawPos);
      const shouldLoop = overrideLoop !== undefined ? overrideLoop : loopPlaybackRef.current;

      engine.playTimeline(
        nextClips,
        equalizerRef.current,
        dynamicAudioRef.current,
        voiceSettingsRef.current,
        () => {},
        () => {
          setIsPlaying(false);
          setPlayhead(0);
          syncPlayheadDom(0, nextLen);
        },
        targetPos,
        shouldLoop
      );
    },
    [engine, syncPlayheadDom]
  );

  // Throttled live resync for continuous timeline drags / trim sliders
  const scheduleLiveResync = useCallback(
    (nextClips: AudioClip[]) => {
      if (!isPlayingRef.current) return;
      if (resyncDebounceRef.current) clearTimeout(resyncDebounceRef.current);
      resyncDebounceRef.current = setTimeout(() => {
        resyncLiveTimeline(nextClips);
      }, 60);
    },
    [resyncLiveTimeline]
  );

  // Resync live audio when Undo/Redo changes clips while playing
  useEffect(() => {
    if (!pendingHistoryResyncRef.current) return;
    pendingHistoryResyncRef.current = false;
    if (isPlayingRef.current) {
      resyncLiveTimeline(clips);
    }
  }, [clips, resyncLiveTimeline]);

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    pendingHistoryResyncRef.current = true;
    undo();
  }, [canUndo, undo]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    pendingHistoryResyncRef.current = true;
    redo();
  }, [canRedo, redo]);

  const handleTogglePlay = useCallback(() => {
    if (clips.length === 0) {
      showNotice("Add an audio track, record vocals, or load the Demo Fusion mix first.");
      return;
    }
    if (isPlaying) {
      const pausedAt = Math.min(timelineLength, engine.getCurrentPlayhead());
      engine.stopPlayingTimeline();
      setIsPlaying(false);
      setPlayhead(pausedAt);
      syncPlayheadDom(pausedAt);
    } else {
      const startAt = playhead >= timelineLength ? 0 : playhead;
      setIsPlaying(true);
      engine.playTimeline(
        clips,
        equalizer,
        dynamicAudio,
        voiceSettings,
        () => {},
        () => {
          setIsPlaying(false);
          setPlayhead(0);
          syncPlayheadDom(0);
        },
        startAt,
        loopPlayback
      );
    }
  }, [clips, isPlaying, playhead, timelineLength, engine, equalizer, dynamicAudio, voiceSettings, loopPlayback, showNotice, syncPlayheadDom]);

  const handleStop = () => {
    engine.stopPlayingTimeline();
    setIsPlaying(false);
    setPlayhead(0);
    syncPlayheadDom(0);
  };

  const handleSplit = useCallback(() => {
    if (!selectedClipId) return;
    const oldIdx = clips.findIndex((c) => c.id === selectedClipId);
    const activePlayhead = engine.getIsPlaying() ? engine.getCurrentPlayhead() : playhead;
    const splitRes = engine.splitClip(clips, selectedClipId, activePlayhead);
    if (splitRes === clips) {
      showNotice("Move the playhead inside the selected clip before splitting.", "error");
      return;
    }
    const updated = splitRes.map((c) => ({
      ...c,
      waveformPeaks: engine.computeWaveformPeaks(c.buffer),
    }));
    setClips(updated);
    if (oldIdx >= 0 && updated[oldIdx]) {
      setSelectedClipId(updated[oldIdx].id);
    }
    resyncLiveTimeline(updated);
    showNotice("Clip split at playhead.");
  }, [selectedClipId, clips, playhead, engine, setClips, resyncLiveTimeline, showNotice]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    const remains = clips.filter((c) => c.id !== selectedClipId);
    setClips(remains);
    setSelectedClipId(remains[0]?.id || null);
    resyncLiveTimeline(remains);
  }, [selectedClipId, clips, setClips, resyncLiveTimeline]);

  const handleDuplicateSelected = () => {
    if (!selectedClipDetails) return;
    const newId = `${selectedClipDetails.id}-copy-${Date.now()}`;
    const nextStart = selectedClipDetails.startOffset + selectedClipDetails.durationInCut / selectedClipDetails.speed;
    const copy: AudioClip = {
      ...selectedClipDetails,
      id: newId,
      name: `${selectedClipDetails.name} (Copy)`,
      startOffset: Number(nextStart.toFixed(2)),
      equalizer: selectedClipDetails.equalizer ? { ...selectedClipDetails.equalizer } : undefined,
      dynamicAudio: selectedClipDetails.dynamicAudio ? { ...selectedClipDetails.dynamicAudio } : undefined,
      voiceSettings: selectedClipDetails.voiceSettings ? { ...selectedClipDetails.voiceSettings } : undefined,
    };
    const nextClips = [...clips, copy];
    setClips(nextClips);
    setSelectedClipId(newId);
    resyncLiveTimeline(nextClips);
    showNotice("Duplicated selected layer.");
  };

  const handleReverseSelected = () => {
    if (!selectedClipDetails) return;
    const revBuf = engine.reverseAudioBuffer(selectedClipDetails.buffer);
    const nextClips = clips.map((c) =>
      c.id === selectedClipDetails.id
        ? {
            ...c,
            buffer: revBuf,
            reversed: !c.reversed,
            waveformPeaks: engine.computeWaveformPeaks(revBuf),
          }
        : c
    );
    setClips(nextClips);
    resyncLiveTimeline(nextClips);
    showNotice(selectedClipDetails.reversed ? "Restored forward audio." : "Reversed selected clip audio!");
  };

  // Global keyboard shortcuts (disabled while Virtual Studio or app modals are open)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCustomInstrumentsOpen || modalsOpen) return;
      const target = e.target as HTMLElement | null;
      const isInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT";
      if (isInput) return;

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplit();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedClipId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCustomInstrumentsOpen, modalsOpen, handleTogglePlay, handleUndo, handleRedo, handleSplit, handleDeleteSelected, selectedClipId]);

  const activeEq = selectedClipDetails?.equalizer || equalizer;
  const activeDyn = selectedClipDetails?.dynamicAudio || dynamicAudio;
  const activeVoice: VoiceSettings = selectedClipDetails?.voiceSettings || voiceSettings;

  const updateActiveVoice = (newVoice: VoiceSettings) => {
    if (selectedClipId) {
      const prev = clipsRef.current;
      const next = prev.map((c) => (c.id === selectedClipId ? { ...c, voiceSettings: newVoice } : c));
      setClips(next);
      if (isPlayingRef.current) {
        const updated = next.find((c) => c.id === selectedClipId);
        if (updated) {
          engine.updateActiveClipParams(
            updated.id,
            updated.equalizer || equalizer,
            updated.dynamicAudio || dynamicAudio,
            newVoice,
            { volume: updated.volume, pan: updated.pan, isAudible: isClipAudible(updated, next) }
          );
        }
      }
    } else {
      setVoiceSettings(newVoice);
      if (isPlayingRef.current) {
        clipsRef.current.forEach((c) => {
          if (!c.voiceSettings) {
            engine.updateActiveClipParams(c.id, c.equalizer || equalizer, c.dynamicAudio || dynamicAudio, newVoice);
          }
        });
      }
    }
  };

  const updateActiveEq = (newEq: EqualizerSettings) => {
    if (selectedClipId) {
      const prev = clipsRef.current;
      const next = prev.map((c) => (c.id === selectedClipId ? { ...c, equalizer: newEq } : c));
      setClips(next);
      if (isPlayingRef.current) {
        const updated = next.find((c) => c.id === selectedClipId);
        if (updated) {
          engine.updateActiveClipParams(
            updated.id,
            newEq,
            updated.dynamicAudio || dynamicAudio,
            updated.voiceSettings || voiceSettings,
            { volume: updated.volume, pan: updated.pan, isAudible: isClipAudible(updated, next) }
          );
        }
      }
    } else {
      setEqualizer(newEq);
      if (isPlayingRef.current) {
        clipsRef.current.forEach((c) => {
          if (!c.equalizer) {
            engine.updateActiveClipParams(c.id, newEq, c.dynamicAudio || dynamicAudio, c.voiceSettings || voiceSettings);
          }
        });
      }
    }
  };

  const updateActiveDyn = (newDyn: DynamicAudioSettings) => {
    if (selectedClipId) {
      const prev = clipsRef.current;
      const next = prev.map((c) => (c.id === selectedClipId ? { ...c, dynamicAudio: newDyn } : c));
      setClips(next);
      if (isPlayingRef.current) {
        const updated = next.find((c) => c.id === selectedClipId);
        if (updated) {
          engine.updateActiveClipParams(
            updated.id,
            updated.equalizer || equalizer,
            newDyn,
            updated.voiceSettings || voiceSettings,
            { volume: updated.volume, pan: updated.pan, isAudible: isClipAudible(updated, next) }
          );
        }
      }
    } else {
      setDynamicAudio(newDyn);
      if (isPlayingRef.current) {
        clipsRef.current.forEach((c) => {
          if (!c.dynamicAudio) {
            engine.updateActiveClipParams(c.id, c.equalizer || equalizer, newDyn, c.voiceSettings || voiceSettings);
          }
        });
      }
    }
  };

  const resetActiveVoice = () =>
    updateActiveVoice({
      isEnabled: false,
      filterType: "neutral",
      reverbAmount: 15,
      echoLevel: 0,
      noiseCancellation: false,
      vocalEnhancement: false,
    });

  const resetActiveEq = () =>
    updateActiveEq({
      isEnabled: true,
      hz60: 0,
      hz230: 0,
      hz910: 0,
      hz3600: 0,
      hz14000: 0,
      isBassBoost: false,
      isSurroundSound: false,
    });

  const resetActiveDyn = () =>
    updateActiveDyn({
      lowFreq: 1.0,
      medFreq: 1.0,
      highFreq: 1.0,
    });

  const loadDefaultPresetLoops = async () => {
    setIsSynthesizing(true);
    try {
      onTimelineUploadProgress?.({ percent: 10, label: "Generating" });
      engine.getContext();
      const sitarDrone = engine.generateProceduralBuffer("Raga Drone", 8.0);
      onTimelineUploadProgress?.({ percent: 35, label: "Generating" });
      const tablaPerc = engine.generateProceduralBuffer("Tabla Beat", 8.0);
      onTimelineUploadProgress?.({ percent: 60, label: "Generating" });
      const dholPerc = engine.generateProceduralBuffer("Punjabi Dhol", 8.0);
      onTimelineUploadProgress?.({ percent: 82, label: "Generating" });
      const sufiFlute = engine.generateProceduralBuffer("Sufi Flute", 8.0);
      onTimelineUploadProgress?.({ percent: 95, label: "Preparing" });

      const defaultClips: AudioClip[] = [
        {
          id: `track-drone-${Date.now()}`,
          name: "Sitar Alap Drone",
          trackId: "drone",
          buffer: sitarDrone,
          duration: 8.0,
          startOffset: 0.0,
          startInCut: 0.0,
          durationInCut: 8.0,
          speed: 1.0,
          volume: 0.9,
          pan: -0.15,
          waveformPeaks: engine.computeWaveformPeaks(sitarDrone),
          equalizer: { isEnabled: true, hz60: 2, hz230: 1, hz910: 0, hz3600: 3, hz14000: 4, isBassBoost: false, isSurroundSound: true },
          dynamicAudio: { lowFreq: 0.9, medFreq: 1.1, highFreq: 1.2 },
          voiceSettings: { isEnabled: true, filterType: "cosmic", reverbAmount: 35, echoLevel: 15, noiseCancellation: false, vocalEnhancement: true },
        },
        {
          id: `track-tabla-${Date.now()}`,
          name: "Classic TeenTaal Tabla",
          trackId: "tabla",
          buffer: tablaPerc,
          duration: 8.0,
          startOffset: 0.0,
          startInCut: 0.0,
          durationInCut: 8.0,
          speed: 1.0,
          volume: 1.0,
          pan: 0.1,
          waveformPeaks: engine.computeWaveformPeaks(tablaPerc),
          equalizer: { isEnabled: true, hz60: 4, hz230: 2, hz910: -1, hz3600: 0, hz14000: 1, isBassBoost: true, isSurroundSound: false },
          dynamicAudio: { lowFreq: 1.15, medFreq: 0.95, highFreq: 0.95 },
          voiceSettings: { isEnabled: true, filterType: "warm", reverbAmount: 12, echoLevel: 0, noiseCancellation: true, vocalEnhancement: false },
        },
        {
          id: `track-dhol-${Date.now()}`,
          name: "Punjabi Dhol Groove",
          trackId: "dhol",
          buffer: dholPerc,
          duration: 8.0,
          startOffset: 2.0,
          startInCut: 0.0,
          durationInCut: 6.0,
          speed: 1.0,
          volume: 0.95,
          pan: -0.1,
          waveformPeaks: engine.computeWaveformPeaks(dholPerc),
          equalizer: { isEnabled: true, hz60: 5, hz230: 2, hz910: -1, hz3600: 1, hz14000: 2, isBassBoost: true, isSurroundSound: false },
          dynamicAudio: { lowFreq: 1.25, medFreq: 0.95, highFreq: 1.1 },
        },
        {
          id: `track-flute-${Date.now()}`,
          name: "Sufi Bansuri Solo",
          trackId: "flute",
          buffer: sufiFlute,
          duration: 8.0,
          startOffset: 1.0,
          startInCut: 0.0,
          durationInCut: 7.0,
          speed: 1.0,
          volume: 1.0,
          pan: 0.2,
          waveformPeaks: engine.computeWaveformPeaks(sufiFlute),
          equalizer: { isEnabled: true, hz60: -3, hz230: 0, hz910: 2, hz3600: 4, hz14000: 4, isBassBoost: false, isSurroundSound: true },
          dynamicAudio: { lowFreq: 0.6, medFreq: 1.15, highFreq: 1.25 },
          voiceSettings: { isEnabled: true, filterType: "temple", reverbAmount: 45, echoLevel: 25, noiseCancellation: false, vocalEnhancement: true },
        },
      ];

      setClips(defaultClips);
      setSelectedClipId(defaultClips[0].id);
      setPlayhead(0);
      resyncLiveTimeline(defaultClips, 0);
      onTimelineUploadProgress?.({ percent: 100, label: "Done" });
      showNotice("Loaded 4-layer Demo Fusion Mix. Press Play (Space) to listen!");
    } catch (e) {
      console.error(e);
      onTimelineUploadProgress?.(null);
      showNotice("Could not initialize audio demo.", "error");
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleAddQuickLoop = (name: string, type: string, trackKey: string) => {
    try {
      engine.getContext();
      const buf = engine.generateProceduralBuffer(type, 8.0);
      const id = `${trackKey}-${Date.now()}`;
      const newClip: AudioClip = {
        id,
        name,
        trackId: trackKey,
        buffer: buf,
        duration: 8.0,
        startOffset: 0,
        startInCut: 0.0,
        durationInCut: 8.0,
        speed: 1.0,
        volume: 1.0,
        pan: 0,
        waveformPeaks: engine.computeWaveformPeaks(buf),
        equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
        dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
      };
      const nextClips = [...clips, newClip];
      setClips(nextClips);
      setSelectedClipId(id);
      resyncLiveTimeline(nextClips);
      showNotice(`Added "${name}" loop to timeline.`);
    } catch (e) {
      console.error(e);
      showNotice("Failed to synthesize loop.", "error");
    }
  };

  const toggleMicRecording = async () => {
    if (isMicRecording) {
      if (micTimerRef.current) {
        clearInterval(micTimerRef.current);
        micTimerRef.current = null;
      }
      mediaRecorderRef.current?.stop();
      setIsMicRecording(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showNotice("Microphone recording requires HTTPS or localhost.", "error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      micChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        try {
          setIsSynthesizing(true);
          onTimelineUploadProgress?.({ percent: 12, label: "Preparing" });
          const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || "audio/webm" });
          onTimelineUploadProgress?.({ percent: 45, label: "Reading" });
          const arrayBuf = await blob.arrayBuffer();
          onTimelineUploadProgress?.({ percent: 72, label: "Decoding" });
          const audioCtx = engine.getContext();
          const decoded = await audioCtx.decodeAudioData(arrayBuf);
          onTimelineUploadProgress?.({ percent: 94, label: "Adding" });
          const newId = `mic-vocal-${Date.now()}`;
          const micClip: AudioClip = {
            id: newId,
            name: `Vocal Take ${clipsRef.current.filter((c) => c.trackId === "mic").length + 1}`,
            trackId: "mic",
            buffer: decoded,
            duration: decoded.duration,
            startOffset: engine.getIsPlaying() ? engine.getCurrentPlayhead() : playhead,
            startInCut: 0,
            durationInCut: decoded.duration,
            speed: 1.0,
            volume: 1.0,
            pan: 0,
            waveformPeaks: engine.computeWaveformPeaks(decoded),
            equalizer: { isEnabled: true, hz60: -2, hz230: 0, hz910: 1, hz3600: 3, hz14000: 2, isBassBoost: false, isSurroundSound: false },
            dynamicAudio: { lowFreq: 0.9, medFreq: 1.15, highFreq: 1.1 },
            voiceSettings: { isEnabled: true, filterType: "warm", reverbAmount: 20, echoLevel: 5, noiseCancellation: true, vocalEnhancement: true },
          };
          setClips((prev) => {
            const next = [...prev, micClip];
            resyncLiveTimeline(next);
            return next;
          });
          setSelectedClipId(newId);
          onTimelineUploadProgress?.({ percent: 100, label: "Done" });
          showNotice(`Recorded ${decoded.duration.toFixed(1)}s vocal take onto timeline!`);
        } catch (err) {
          console.error("Failed to decode mic audio", err);
          onTimelineUploadProgress?.(null);
          showNotice("Could not process microphone recording.", "error");
        } finally {
          setIsSynthesizing(false);
          setMicSeconds(0);
        }
      };

      recorder.start();
      setIsMicRecording(true);
      setMicSeconds(0);
      micTimerRef.current = setInterval(() => setMicSeconds((s) => s + 1), 1000);
    } catch {
      showNotice("Microphone access denied or unavailable.", "error");
    }
  };

  const decodeAndCreateClip = async (file: File, trackId: string): Promise<AudioClip> => {
    const audioCtx = engine.getContext();
    const arrayBuffer = await file.arrayBuffer();
    const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    return {
      id: `${trackId}-upload-${Date.now()}`,
      name: file.name.replace(/\.[^/.]+$/, "").substring(0, 26) || "Imported Audio",
      trackId,
      buffer: decodedBuffer,
      duration: decodedBuffer.duration,
      startOffset: clipsRef.current.length === 0 ? 0 : engine.getIsPlaying() ? engine.getCurrentPlayhead() : playhead,
      startInCut: 0.0,
      durationInCut: decodedBuffer.duration,
      speed: 1.0,
      volume: 1.0,
      pan: 0,
      waveformPeaks: engine.computeWaveformPeaks(decodedBuffer),
      equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
      dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
    };
  };

  const handleInstrumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    setIsSynthesizing(true);
    try {
      onTimelineUploadProgress?.({ percent: 4, label: "Importing" });
      const arrayBuffer = await readFileArrayBufferWithProgress(file, (ratio) => {
        onTimelineUploadProgress?.({ percent: 5 + ratio * 65, label: "Importing" });
      });
      onTimelineUploadProgress?.({ percent: 78, label: "Decoding" });
      const audioCtx = engine.getContext();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      onTimelineUploadProgress?.({ percent: 94, label: "Adding" });
      const clip: AudioClip = {
        id: `instrument-upload-${Date.now()}`,
        name: file.name.replace(/\.[^/.]+$/, "").substring(0, 26) || "Imported Audio",
        trackId: "instrument",
        buffer: decodedBuffer,
        duration: decodedBuffer.duration,
        startOffset: clipsRef.current.length === 0 ? 0 : engine.getIsPlaying() ? engine.getCurrentPlayhead() : playhead,
        startInCut: 0.0,
        durationInCut: decodedBuffer.duration,
        speed: 1.0,
        volume: 1.0,
        pan: 0,
        waveformPeaks: engine.computeWaveformPeaks(decodedBuffer),
        equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
        dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
      };
      setSavedCustomInstruments((prev) => [...prev, clip]);
      onTimelineUploadProgress?.({ percent: 100, label: "Done" });
      showNotice(`Saved "${clip.name}" to your Instrument Library.`);
    } catch {
      onTimelineUploadProgress?.(null);
      showNotice("Unsupported audio format. Try MP3, WAV, AAC, OGG, or M4A.", "error");
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    setIsSynthesizing(true);
    try {
      onTimelineUploadProgress?.({ percent: 4, label: "Uploading" });
      const arrayBuffer = await readFileArrayBufferWithProgress(file, (ratio) => {
        onTimelineUploadProgress?.({ percent: 5 + ratio * 65, label: "Uploading" });
      });
      onTimelineUploadProgress?.({ percent: 78, label: "Decoding" });
      const audioCtx = engine.getContext();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      onTimelineUploadProgress?.({ percent: 94, label: "Adding" });
      const clip: AudioClip = {
        id: `user-upload-${Date.now()}`,
        name: file.name.replace(/\.[^/.]+$/, "").substring(0, 26) || "Imported Audio",
        trackId: "user",
        buffer: decodedBuffer,
        duration: decodedBuffer.duration,
        startOffset: clipsRef.current.length === 0 ? 0 : engine.getIsPlaying() ? engine.getCurrentPlayhead() : playhead,
        startInCut: 0.0,
        durationInCut: decodedBuffer.duration,
        speed: 1.0,
        volume: 1.0,
        pan: 0,
        waveformPeaks: engine.computeWaveformPeaks(decodedBuffer),
        equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
        dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
      };
      const nextClips = [...clipsRef.current, clip];
      setClips(nextClips);
      setSelectedClipId(clip.id);
      resyncLiveTimeline(nextClips);
      onTimelineUploadProgress?.({ percent: 100, label: "Done" });
      showNotice(`Imported "${clip.name}" onto timeline.`);
    } catch {
      onTimelineUploadProgress?.(null);
      showNotice("Unsupported audio format. Try MP3, WAV, AAC, OGG, or M4A.", "error");
    } finally {
      setIsSynthesizing(false);
    }
  };

  // Instant update helper: updates mix/DSP in-place OR triggers live timeline resync for timing/trim changes
  const updateSelectedClip = (
    patch: Partial<AudioClip>,
    mode: "inplace" | "resync" | "none" = "none"
  ) => {
    if (!selectedClipId) return;
    const prev = clipsRef.current;
    const next = prev.map((c) => (c.id === selectedClipId ? { ...c, ...patch } : c));
    clipsRef.current = next;
    setClips(next);
    const updated = next.find((c) => c.id === selectedClipId);
    if (updated && isPlayingRef.current) {
      if (mode === "inplace") {
        engine.updateActiveClipParams(
          updated.id,
          updated.equalizer || equalizer,
          updated.dynamicAudio || dynamicAudio,
          updated.voiceSettings || voiceSettings,
          {
            volume: updated.volume,
            pan: updated.pan,
            isAudible: isClipAudible(updated, next),
            speed: updated.speed,
            pitchCents: updated.pitchCents,
          }
        );
      } else if (mode === "resync") {
        scheduleLiveResync(next);
      }
    }
  };

  const toggleClipMute = (clipId: string) => {
    const next = clipsRef.current.map((c) => (c.id === clipId ? { ...c, muted: !c.muted } : c));
    clipsRef.current = next;
    setClips(next);
    if (isPlayingRef.current) {
      next.forEach((c) => {
        engine.updateActiveClipParams(c.id, c.equalizer || equalizer, c.dynamicAudio || dynamicAudio, c.voiceSettings || voiceSettings, {
          volume: c.volume,
          pan: c.pan,
          isAudible: isClipAudible(c, next),
        });
      });
    }
  };

  const toggleClipSolo = (clipId: string) => {
    const next = clipsRef.current.map((c) => (c.id === clipId ? { ...c, solo: !c.solo } : c));
    clipsRef.current = next;
    setClips(next);
    if (isPlayingRef.current) {
      next.forEach((c) => {
        engine.updateActiveClipParams(c.id, c.equalizer || equalizer, c.dynamicAudio || dynamicAudio, c.voiceSettings || voiceSettings, {
          volume: c.volume,
          pan: c.pan,
          isAudible: isClipAudible(c, next),
        });
      });
    }
  };

  // Drag clip horizontally along timeline with live instant resync & optional Snap Grid
  const startClipDrag = (e: React.PointerEvent<HTMLDivElement>, clip: AudioClip, trackContainer: HTMLDivElement | null) => {
    if (!trackContainer) return;
    setSelectedClipId(clip.id);
    const startX = e.clientX;
    const initialOffset = clip.startOffset;
    const trackWidth = trackContainer.getBoundingClientRect().width || 300;
    let moved = false;

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      if (Math.abs(dx) > 3 && !moved) {
        moved = true;
        takeInteractionSnapshot();
      }
      if (!moved) return;
      const deltaSeconds = (dx / trackWidth) * timelineLength;
      let nextOffset = Math.max(0, initialOffset + deltaSeconds);
      if (snapGridSec > 0) {
        nextOffset = Math.round(nextOffset / snapGridSec) * snapGridSec;
      } else {
        nextOffset = Math.round(nextOffset * 20) / 20;
      }

      setClips((prev) => {
        const next = prev.map((c) => (c.id === clip.id ? { ...c, startOffset: nextOffset } : c));
        scheduleLiveResync(next);
        return next;
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) commitInteractionSnapshot();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const renderSources = (isDesktop = false) => (
    <div id={isDesktop ? "desktop-add-elements-grid" : "add-elements-grid"} className={isDesktop ? "flex flex-col gap-3" : "grid grid-cols-1 sm:grid-cols-2 gap-3"}>
      {/* Live Microphone Vocal Recording */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-widest text-pink-400 uppercase font-mono">
            LIVE VOCAL / MIC RECORDER
          </span>
          {isMicRecording && (
            <span className="text-[10px] font-mono font-bold text-rose-400 animate-pulse">● {micSeconds}s</span>
          )}
        </div>
        <p className="text-[10px] text-slate-400 leading-snug">
          Record singing, voiceovers, or acoustic instruments directly to the timeline.
        </p>
        <button
          type="button"
          onClick={toggleMicRecording}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            isMicRecording
              ? "bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-950/50 animate-pulse"
              : "bg-pink-600/20 hover:bg-pink-600/30 border border-pink-500/40 text-pink-300"
          }`}
        >
          <Mic size={14} />
          <span>{isMicRecording ? `Stop Recording (${micSeconds}s)` : "Record Microphone"}</span>
        </button>
      </div>

      {/* Permanent Music Library */}
      {onOpenLibrary && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2">
          <input
            ref={libraryUploadInputRef}
            id={isDesktop ? "desktop-library-quick-upload" : "mobile-library-quick-upload"}
            type="file"
            accept="audio/*"
            multiple
            onChange={handleSidebarDeviceUpload}
            className="hidden"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold tracking-widest text-emerald-400 uppercase font-mono">
              PERMANENT LIBRARY
            </span>
            <div className="flex items-center gap-1.5">
              {onOpenSyncModal && (
                <button
                  id={isDesktop ? "desktop-library-sync-btn" : "mobile-library-sync-btn"}
                  type="button"
                  onClick={onOpenSyncModal}
                  title={isAccountSynced ? "Synced — tap to manage or unsync" : "Sync library with another account"}
                  aria-label="Sync library"
                  className={`w-6 h-6 flex items-center justify-center rounded-full border cursor-pointer transition-colors ${
                    isAccountSynced
                      ? "bg-cyan-500/25 border-cyan-400 text-cyan-300"
                      : "bg-slate-950 hover:bg-slate-800 border-slate-700 text-cyan-300"
                  }`}
                >
                  <RefreshCw size={11} />
                </button>
              )}
              {onPlayAllLibraryLoop && (
                <button
                  id={isDesktop ? "desktop-library-loop-all-btn" : "mobile-library-loop-all-btn"}
                  type="button"
                  disabled={libraryTracks.length === 0}
                  onClick={() => {
                    if (libQueueMode === "all_loop") {
                      onStopLibraryPlayback?.();
                    } else {
                      onPlayAllLibraryLoop();
                    }
                  }}
                  title={libQueueMode === "all_loop" ? "Stop Library loop" : "Play all Library songs in loop"}
                  aria-label={libQueueMode === "all_loop" ? "Stop Library loop" : "Play all Library songs in loop"}
                  className={`w-6 h-6 flex items-center justify-center rounded-full border cursor-pointer disabled:opacity-40 transition-colors ${
                    libQueueMode === "all_loop"
                      ? "bg-amber-500 border-amber-400 text-slate-950"
                      : "bg-slate-950 hover:bg-slate-800 border-slate-700 text-amber-300"
                  }`}
                >
                  {libQueueMode === "all_loop" ? <Square size={9} fill="currentColor" /> : <Play size={11} fill="currentColor" className="ml-0.5" />}
                </button>
              )}
              {onSaveFilesToLibrary && (
                <button
                  type="button"
                  disabled={Boolean(libraryProgress)}
                  onClick={() => libraryUploadInputRef.current?.click()}
                  title="Upload music from my device into Library"
                  aria-label="Upload music from device to Library"
                  className="w-6 h-6 flex items-center justify-center rounded-full bg-emerald-600/20 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-300 hover:text-white cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Upload size={11} />
                </button>
              )}
              <span
                className="text-[9px] font-mono text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/60 flex items-center gap-1"
                title={`${libraryTracks.length} saved in Library`}
              >
                <Save size={9} />
                <span>{libraryTracks.length}</span>
              </span>
            </div>
          </div>

          {libraryTracks.length > 0 && (
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-0.5">
              {libraryTracks.map((track) => {
                const isPrev = libPlayingTrackId === track.id || sidebarLibPreviewId === track.id;
                return (
                  <div
                    key={track.id}
                    className="bg-slate-950/90 border border-slate-800 hover:border-slate-700 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold text-slate-100 truncate">
                        {track.name}
                      </span>
                      <div className="flex items-center gap-1 text-[8px] font-mono text-slate-400">
                        <span
                          className={`px-1 py-0.2 rounded uppercase font-bold border ${
                            track.source === "timeline"
                              ? "bg-blue-950/60 border-blue-800/60 text-blue-300"
                              : "bg-emerald-950/60 border-emerald-800/60 text-emerald-300"
                          }`}
                        >
                          {track.source === "timeline" ? "TL" : "DEV"}
                        </span>
                        <span className="uppercase">{track.fileExt || "wav"}</span>
                        <span>{track.duration.toFixed(1)}s</span>
                        <span>•</span>
                        <span>{formatBytes(track.sizeBytes)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSidebarLibUploadToTimeline(track)}
                        title="Upload to Timeline Track"
                        aria-label="Upload to Timeline Track"
                        className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Plus size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSidebarLibPreview(track)}
                        title={isPrev ? "Stop preview" : "Preview audio"}
                        aria-label={isPrev ? "Stop preview" : "Preview audio"}
                        className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                          isPrev
                            ? "bg-amber-500 border-amber-400 text-slate-950"
                            : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200"
                        }`}
                      >
                        {isPrev ? <Square size={9} fill="currentColor" /> : <Play size={9} fill="currentColor" className="ml-0.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            id={isDesktop ? "desktop-open-library-btn" : "open-library-btn"}
            type="button"
            onClick={onOpenLibrary}
            style={
              libraryProgress
                ? {
                    backgroundImage: `linear-gradient(90deg, rgba(16, 185, 129, 0.78) ${libraryProgress.percent}%, rgba(6, 78, 59, 0.25) ${libraryProgress.percent}%)`,
                  }
                : undefined
            }
            className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              libraryProgress
                ? "border-emerald-400 text-white"
                : "bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/45 text-emerald-300 hover:text-white"
            }`}
          >
            <Library size={14} />
            <span>
              {libraryProgress
                ? `${libraryProgress.label} ${libraryProgress.percent}%`
                : "Open Library"}
            </span>
          </button>
        </div>
      )}

      {/* 65+ Virtual Instruments */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2.5 justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase font-mono">
            65+ VIRTUAL INSTRUMENTS
          </span>
          <p className="text-[10px] text-slate-500">Play keys, synths, basses, Indian classical &amp; drums.</p>
        </div>

        <div className="flex items-center justify-between bg-slate-950/75 p-2.5 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-slate-200">Instrument Rack</span>
            <span className="text-[9px] text-slate-500 font-mono">Piano, Sitar, 808s, Sequencer</span>
          </div>
          <button
            id={isDesktop ? "desktop-custom-instruments-toggle" : "custom-instruments-toggle"}
            type="button"
            onClick={() => setIsCustomInstrumentsOpen(true)}
            className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-[10px] font-black tracking-widest uppercase rounded-lg transition-all flex items-center gap-1 active:scale-95 shadow-md shadow-blue-950/50 cursor-pointer"
          >
            <Sparkles size={11} />
            <span>Open</span>
          </button>
        </div>

        {savedCustomInstruments.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-slate-800/60 pt-2 bg-slate-950/50 p-2 rounded-xl border border-slate-800/50 max-h-[140px] overflow-y-auto">
            <span className="text-[9px] font-bold tracking-widest text-indigo-400 uppercase font-mono">
              Recorded Library ({savedCustomInstruments.length})
            </span>
            <div className="flex flex-col gap-1">
              {savedCustomInstruments.map((inst) => (
                <div key={inst.id} className="flex items-center justify-between gap-1.5 bg-slate-950 rounded-lg p-1.5 border border-slate-800">
                  <div className="flex flex-col truncate flex-1 select-none">
                    <span className="text-[10px] font-bold text-slate-200 truncate">{inst.name}</span>
                    <span className="text-[8px] text-slate-500 font-mono">{inst.duration.toFixed(1)}s</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Preview"
                      onClick={() => {
                        if (inst.buffer) {
                          const ctx = engine.getContext();
                          if (ctx.state === "suspended") ctx.resume();
                          const source = ctx.createBufferSource();
                          source.buffer = inst.buffer;
                          source.connect(engine.getMasterInput());
                          source.onended = () => {
                            try { source.disconnect(); } catch {}
                          };
                          source.start(ctx.currentTime + 0.004);
                        }
                      }}
                      className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <Play size={10} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      title="Add loop to timeline"
                      onClick={() => {
                        const timelineId = `${inst.id}-tl-${Date.now()}`;
                        const copyClip: AudioClip = {
                          ...inst,
                          id: timelineId,
                          startOffset: 0,
                          waveformPeaks: inst.waveformPeaks || engine.computeWaveformPeaks(inst.buffer),
                        };
                        const nextClips = [...clips, copyClip];
                        setClips(nextClips);
                        setSelectedClipId(timelineId);
                        resyncLiveTimeline(nextClips);
                      }}
                      className="px-1.5 py-0.5 bg-blue-600 hover:bg-blue-500 text-white text-[9px] font-bold uppercase rounded cursor-pointer"
                    >
                      + Add
                    </button>
                    <button
                      type="button"
                      title="Delete recording"
                      onClick={() => setSavedCustomInstruments((prev) => prev.filter((item) => item.id !== inst.id))}
                      className="p-1 rounded bg-slate-900 border border-slate-800 hover:border-rose-800 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          id={isDesktop ? "desktop-browse-instrument-trigger" : "browse-instrument-trigger"}
          type="button"
          onClick={() => instrumentInputRef.current?.click()}
          className="w-full py-2 bg-slate-800/80 border border-dashed border-slate-700 text-slate-300 hover:bg-slate-800 rounded-xl text-[10px] font-semibold flex items-center justify-center gap-1.5 hover:text-white transition-colors cursor-pointer"
        >
          <Upload size={12} />
          <span>Save Instrument Sample</span>
        </button>
      </div>

      {/* Quick Studio Backing Loops */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2">
        <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase font-mono">
          QUICK STUDIO LOOPS
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { label: "Sitar Drone", type: "Raga Drone", key: "drone" },
            { label: "Tabla Beat", type: "Tabla Beat", key: "tabla" },
            { label: "Punjabi Dhol", type: "Punjabi Dhol", key: "dhol" },
            { label: "Sufi Flute", type: "Sufi Flute", key: "flute" },
            { label: "Tanpura Drone", type: "Tanpura Drone", key: "drone" },
            { label: "Lo-Fi Pad", type: "Lo-Fi Pad", key: "instrument" },
            { label: "Trap 808 Beat", type: "Trap 808 Beat", key: "tabla" },
            { label: "Guitar Chords", type: "Guitar Chords", key: "instrument" },
            { label: "Piano Chords", type: "Piano Chords", key: "instrument" },
          ].map((loop) => (
            <button
              key={loop.label}
              type="button"
              onClick={() => handleAddQuickLoop(loop.label, loop.type, loop.key)}
              className="py-1.5 px-2 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 text-[10px] font-semibold text-slate-300 hover:text-white transition-all text-left flex items-center justify-between cursor-pointer"
            >
              <span className="truncate">+ {loop.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={loadDefaultPresetLoops}
            className="py-1.5 px-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-[10px] font-bold text-blue-300 transition-all text-center cursor-pointer"
          >
            ✨ Full Demo
          </button>
        </div>
      </div>

      {/* Sound File Uploader */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2 justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase font-mono">
            IMPORT AUDIO FILE
          </span>
          <p className="text-[10px] text-slate-500">Upload .mp3, .wav, .m4a, .aac, .ogg or .flac tracks.</p>
        </div>
        <button
          id={isDesktop ? "desktop-browse-upload-trigger" : "browse-upload-trigger"}
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2.5 bg-blue-950/60 border border-dashed border-blue-700/80 text-blue-300 hover:bg-blue-950 rounded-xl text-center text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Upload size={14} />
          <span>Select Audio File</span>
        </button>
      </div>
    </div>
  );

  const renderPlayheadScrubber = (isDesktop = false) => (
    <div
      id={isDesktop ? "desktop-playhead-scrub-section" : "playhead-scrub-section"}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2 shadow-md"
    >
      <div className="flex items-center justify-between text-[11px] font-mono">
        <div className="flex items-center gap-2">
          <Sliders size={13} className="text-blue-500" />
          <span className="font-bold text-slate-300 tracking-wider uppercase">TIMELINE SCRUBBER</span>
        </div>
        <span className="text-blue-400 font-bold font-mono text-xs bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
          <span ref={isDesktop ? playheadTextDesktopRef : playheadTextMobileRef}>{playhead.toFixed(2)}s</span>{" "}
          <span className="text-slate-500 font-normal">/ {timelineLength.toFixed(1)}s</span>
        </span>
      </div>

      <input
        ref={isDesktop ? playheadScrubDesktopRef : playheadScrubMobileRef}
        id={isDesktop ? "desktop-playhead-scrub" : "playhead-scrub-timeline"}
        type="range"
        min="0"
        max={timelineLength}
        step="0.05"
        defaultValue={playhead}
        onChange={(e) => {
          const val = parseFloat(e.target.value);
          setPlayhead(val);
          syncPlayheadDom(val);
          if (isPlaying) {
            resyncLiveTimeline(clips, val);
          }
        }}
        className="w-full h-2 bg-slate-950 rounded-full appearance-none cursor-pointer accent-blue-500"
      />

      <div className="flex justify-between items-center text-[9px] font-mono text-slate-500 px-0.5 select-none">
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
          <button
            key={frac}
            type="button"
            className="cursor-pointer hover:text-blue-400 transition-colors"
            onClick={() => {
              const target = timelineLength * frac;
              setPlayhead(target);
              syncPlayheadDom(target);
              if (isPlaying) resyncLiveTimeline(clips, target);
            }}
          >
            {(timelineLength * frac).toFixed(1)}s
          </button>
        ))}
      </div>
    </div>
  );

  const renderTransportControls = (isDesktop = false) => (
    <div
      id={isDesktop ? "desktop-control-panel-bar" : "control-panel-bar"}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md shrink-0"
    >
      <div className="flex items-center gap-2">
        <button
          id={isDesktop ? "desktop-transport-play-btn" : "transport-play-btn"}
          type="button"
          onClick={handleTogglePlay}
          className={`p-3 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isPlaying
              ? "bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md shadow-amber-900/40"
              : "bg-blue-600 text-white hover:bg-blue-500 shadow-md shadow-blue-900/40"
          }`}
          title={isPlaying ? "Pause Timeline (Space)" : "Play Timeline (Space)"}
        >
          {isPlaying ? <Square size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
        </button>

        <button
          id={isDesktop ? "desktop-transport-stop-btn" : "transport-stop-btn"}
          type="button"
          onClick={handleStop}
          className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
          title="Stop & Rewind"
        >
          <ListRestart size={17} />
        </button>

        <button
          type="button"
          onClick={() => {
            const nextLoop = !loopPlayback;
            setLoopPlayback(nextLoop);
            if (isPlaying) resyncLiveTimeline(clips, undefined, nextLoop);
          }}
          title={loopPlayback ? "Loop Playback ON" : "Loop Playback OFF"}
          className={`p-2.5 rounded-full border flex items-center justify-center cursor-pointer transition-all ${
            loopPlayback
              ? "bg-indigo-600/30 border-indigo-500 text-indigo-300"
              : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
          }`}
        >
          <Repeat size={15} />
        </button>

        <div className="w-[1px] h-7 bg-slate-800 mx-0.5" />

        <button
          id={isDesktop ? "desktop-history-undo-btn" : "history-undo-btn"}
          type="button"
          onClick={handleUndo}
          disabled={!canUndo}
          title={canUndo ? "Undo (Ctrl+Z)" : "Nothing to undo"}
          className={`p-2.5 rounded-full flex items-center justify-center transition-all ${
            canUndo ? "bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer" : "bg-slate-950/60 text-slate-600 cursor-not-allowed"
          }`}
        >
          <Undo2 size={16} />
        </button>

        <button
          id={isDesktop ? "desktop-history-redo-btn" : "history-redo-btn"}
          type="button"
          onClick={handleRedo}
          disabled={!canRedo}
          title={canRedo ? "Redo (Ctrl+Y)" : "Nothing to redo"}
          className={`p-2.5 rounded-full flex items-center justify-center transition-all ${
            canRedo ? "bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer" : "bg-slate-950/60 text-slate-600 cursor-not-allowed"
          }`}
        >
          <Redo2 size={16} />
        </button>
      </div>

      {/* Metronome & Master Volume */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800 text-[10px] font-mono">
          <button
            type="button"
            onClick={() => setMetronomeOn((m) => !m)}
            className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${
              metronomeOn ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-400 hover:text-white"
            }`}
            title="Toggle studio metronome click"
          >
            {metronomeOn ? "CLICK ON" : "CLICK"}
          </button>
          <input
            type="number"
            min={50}
            max={200}
            value={bpm}
            onChange={(e) => setBpm(Math.max(50, Math.min(200, Number(e.target.value) || 110)))}
            aria-label="Metronome BPM"
            className="w-10 bg-transparent text-blue-400 font-bold text-center focus:outline-none"
          />
          <span className="text-slate-500">BPM</span>
        </div>

        <div className="hidden sm:flex items-center gap-2 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
          <Volume2 size={13} className="text-blue-400 shrink-0" />
          <input
            type="range"
            min="0"
            max="1.5"
            step="0.05"
            value={masterVolume}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setMasterVolume(v);
              engine.setMasterVolume(v);
            }}
            aria-label="Master Volume"
            className="w-16 h-1.5 accent-blue-500 cursor-pointer"
          />
          <span className="text-[10px] font-mono text-slate-300 w-8 text-right">{Math.round(masterVolume * 100)}%</span>
        </div>
      </div>
    </div>
  );

  const renderTimeline = (isDesktop = false) => {
    const playheadPct = Math.min(100, Math.max(0, (playhead / timelineLength) * 100));
    const tickCount = Math.max(4, Math.min(16, Math.round(timelineLength / 2)));

    return (
      <div
        id={isDesktop ? "desktop-tracks-timeline-section" : "tracks-timeline-section"}
        className="bg-slate-900/90 border border-slate-800/80 rounded-2xl p-4 flex flex-col gap-3 shadow-md"
      >
        <div className="flex items-center justify-between border-b border-slate-800/60 pb-2 gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold tracking-widest text-slate-300 flex items-center gap-1.5 uppercase font-mono">
              <Activity size={13} className="text-blue-500" />
              TIMELINE TRACK LAYERS ({clips.length})
            </span>
            {timelineUploadProgress && (
              <span
                id={isDesktop ? "desktop-timeline-upload-pct" : "timeline-upload-pct"}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-950/70 border border-blue-500/60 text-[10px] font-mono font-bold text-sky-300"
              >
                <span className="w-12 h-1.5 rounded-full bg-slate-900 overflow-hidden inline-block">
                  <span
                    className="block h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-100"
                    style={{ width: `${timelineUploadProgress.percent}%` }}
                  />
                </span>
                <span>{timelineUploadProgress.label} {timelineUploadProgress.percent}%</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {clips.length > 0 && (
              <>
                <select
                  value={snapGridSec}
                  onChange={(e) => setSnapGridSec(parseFloat(e.target.value))}
                  aria-label="Snap grid"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-0.5 text-[10px] font-mono text-slate-300 cursor-pointer"
                  title="Snap clips when dragging"
                >
                  <option value={0}>Snap: Free</option>
                  <option value={0.25}>Snap: 0.25s</option>
                  <option value={0.5}>Snap: 0.5s</option>
                  <option value={1.0}>Snap: 1.0s</option>
                </select>
                <div className="flex items-center gap-1 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => setTimelineZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                    className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    title="Zoom out timeline"
                  >
                    <ZoomOut size={12} />
                  </button>
                  <span className="text-blue-400 font-bold px-1">{timelineZoom}x</span>
                  <button
                    type="button"
                    onClick={() => setTimelineZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                    className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    title="Zoom in timeline"
                  >
                    <ZoomIn size={12} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {clips.length === 0 ? (
          <div className="py-6 px-4 text-center flex flex-col gap-4 items-center border border-dashed border-slate-800 rounded-2xl bg-slate-950/60">
            <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Disc3 size={24} />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-100">Welcome to Music &amp; Song Studio</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Start creating right away — load a 4-track fusion demo, record your voice, play 65+ virtual instruments, or import any audio file.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-2xl">
              <button
                type="button"
                onClick={loadDefaultPresetLoops}
                className="p-3 rounded-xl bg-gradient-to-br from-blue-600/25 to-indigo-600/25 hover:from-blue-600/40 hover:to-indigo-600/40 border border-blue-500/40 text-left flex flex-col gap-1 cursor-pointer transition-all"
              >
                <Wand2 size={16} className="text-blue-400" />
                <span className="text-xs font-bold text-white">Demo Fusion</span>
                <span className="text-[10px] text-slate-400">4 instant pro tracks</span>
              </button>
              <button
                type="button"
                onClick={toggleMicRecording}
                className="p-3 rounded-xl bg-pink-600/15 hover:bg-pink-600/25 border border-pink-500/30 text-left flex flex-col gap-1 cursor-pointer transition-all"
              >
                <Mic size={16} className="text-pink-400" />
                <span className="text-xs font-bold text-white">Record Mic</span>
                <span className="text-[10px] text-slate-400">Vocals &amp; acoustics</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCustomInstrumentsOpen(true)}
                className="p-3 rounded-xl bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 text-left flex flex-col gap-1 cursor-pointer transition-all"
              >
                <Sparkles size={16} className="text-violet-400" />
                <span className="text-xs font-bold text-white">65+ Synths</span>
                <span className="text-[10px] text-slate-400">Piano, Sitar, 808s</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-left flex flex-col gap-1 cursor-pointer transition-all"
              >
                <Upload size={16} className="text-emerald-400" />
                <span className="text-xs font-bold text-white">Import Audio</span>
                <span className="text-[10px] text-slate-400">MP3, WAV, AAC, M4A</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div style={{ width: `${timelineZoom * 100}%`, minWidth: "100%" }} className="relative flex flex-col gap-2">
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const nextPos = Number((ratio * timelineLength).toFixed(2));
                  setPlayhead(nextPos);
                  if (isPlaying) resyncLiveTimeline(clips, nextPos);
                }}
                className="h-6 bg-slate-950 rounded-lg border border-slate-800 relative flex items-center justify-between px-2 text-[9px] font-mono text-slate-500 cursor-pointer select-none"
                title="Click to jump playhead"
              >
                {Array.from({ length: tickCount + 1 }).map((_, idx) => {
                  const sec = (timelineLength * idx) / tickCount;
                  return <span key={idx}>{sec.toFixed(1)}s</span>;
                })}
              </div>

              <div
                id={isDesktop ? "desktop-timeline-tracks-scroller" : "timeline-tracks-scroller"}
                className={`relative flex flex-col gap-2 overflow-y-auto p-1 ${isDesktop ? "max-h-[360px]" : "max-h-60"}`}
              >
                <div
                  ref={isDesktop ? needleDesktopRef : needleMobileRef}
                  style={{ left: `${playheadPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)] z-30"
                >
                  <div className="w-2.5 h-2.5 -ml-1 rounded-full bg-sky-400 border border-slate-950" />
                </div>

                {clips.map((clip) => {
                  const startPct = (clip.startOffset / timelineLength) * 100;
                  const durationPct = ((clip.durationInCut / clip.speed) / timelineLength) * 100;
                  const isSelected = selectedClipId === clip.id;
                  const theme = getTrackTheme(clip.trackId, isSelected);
                  const audible = isClipAudible(clip, clips);
                  const peaks = clip.waveformPeaks || [];

                  return (
                    <div
                      key={clip.id}
                      id={`track-wrapper-${clip.id}`}
                      className={`relative h-16 bg-slate-950/90 rounded-xl border p-1 overflow-hidden transition-opacity ${
                        isSelected ? "border-blue-500/50" : "border-slate-800/70"
                      } ${!audible ? "opacity-45" : "opacity-100"}`}
                    >
                      <div className="absolute left-2 top-1 right-2 flex justify-between items-center text-[9px] font-bold tracking-wider select-none z-20 pointer-events-none">
                        <span className="truncate max-w-[180px] text-slate-400 uppercase font-mono">
                          {clip.name} {clip.reversed ? "• REV" : ""}
                        </span>
                        <div className="flex items-center gap-1 pointer-events-auto">
                          <span className="font-mono text-slate-500 mr-1">
                            {(clip.durationInCut / clip.speed).toFixed(1)}s
                          </span>
                          {onSaveClipToLibrary && (() => {
                            const isSaved = isClipSavedInLibrary(clip);
                            const isToggling = Boolean(togglingSaveClipIds[clip.id]);
                            return (
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  handleToggleClipSavedInLibrary(clip);
                                }}
                                className={`px-1.5 py-0.2 rounded text-[8px] font-mono font-black border cursor-pointer disabled:opacity-50 flex items-center gap-0.5 transition-colors ${
                                  isSaved
                                    ? "bg-emerald-600/35 border-emerald-500 text-emerald-300 hover:bg-rose-600/35 hover:border-rose-400 hover:text-rose-200"
                                    : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500"
                                }`}
                                title={isSaved ? "Saved in Library — tap to unsave" : "Tap to save this layer permanently to Library"}
                              >
                                <BookmarkPlus size={9} />
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleClipMute(clip.id);
                            }}
                            className={`px-1.5 py-0.2 rounded text-[8px] font-mono font-black border cursor-pointer ${
                              clip.muted
                                ? "bg-rose-600 border-rose-500 text-white"
                                : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                            }`}
                            title="Mute layer (Instant)"
                          >
                            M
                          </button>
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleClipSolo(clip.id);
                            }}
                            className={`px-1.5 py-0.2 rounded text-[8px] font-mono font-black border cursor-pointer ${
                              clip.solo
                                ? "bg-amber-500 border-amber-400 text-slate-950"
                                : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                            }`}
                            title="Solo layer (Instant)"
                          >
                            S
                          </button>
                        </div>
                      </div>

                      <div
                        id={`clip-block-${clip.id}`}
                        onPointerDown={(e) => {
                          const wrapper = e.currentTarget.parentElement as HTMLDivElement | null;
                          startClipDrag(e, clip, wrapper);
                        }}
                        style={{
                          left: `${startPct}%`,
                          width: `${Math.max(8, durationPct)}%`,
                        }}
                        className={`absolute top-5 bottom-1 rounded-lg border flex items-center justify-between px-2 cursor-grab active:cursor-grabbing transition-colors z-10 overflow-hidden select-none ${theme.bg} ${theme.border}`}
                      >
                        {peaks.length > 0 && (
                          <div className="absolute inset-0 flex items-center gap-[1px] px-1 opacity-45 pointer-events-none">
                            {peaks.map((pk, idx) => (
                              <div key={idx} style={{ height: `${Math.round(pk * 85)}%` }} className={`flex-1 rounded-full ${theme.bar}`} />
                            ))}
                          </div>
                        )}

                        <div className="relative z-10 flex items-center gap-1.5 truncate">
                          <Music size={11} className={theme.badge} />
                          <span className={`text-[10px] font-bold truncate drop-shadow ${theme.badge}`}>{clip.name}</span>
                        </div>

                        <div className="relative z-10 flex items-center gap-1.5 text-[9px] font-mono text-slate-200/80 shrink-0 bg-slate-950/60 px-1.5 py-0.5 rounded">
                          <span>{Math.round((clip.volume ?? 1) * 100)}%</span>
                          <span>•</span>
                          <span>{clip.speed.toFixed(1)}x</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Selected Clip Inspector */}
        {selectedClipDetails && (
          <div id="clip-editing-subpanel" className="bg-slate-950/90 border border-slate-800 p-3.5 rounded-xl flex flex-col gap-3 font-sans mt-1">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                <span className="text-[10px] font-mono font-bold text-blue-400 uppercase shrink-0">LAYER:</span>
                <input
                  type="text"
                  value={selectedClipDetails.name}
                  onFocus={takeInteractionSnapshot}
                  onBlur={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ name: e.target.value }, "none")}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-semibold text-white focus:outline-none focus:border-blue-500 w-full max-w-[210px]"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {onSaveClipToLibrary && (() => {
                  const isSelSaved = isClipSavedInLibrary(selectedClipDetails);
                  const isToggling = Boolean(togglingSaveClipIds[selectedClipDetails.id]);
                  return (
                    <button
                      id="clip-save-to-library-btn"
                      type="button"
                      disabled={isToggling}
                      onClick={() => handleToggleClipSavedInLibrary(selectedClipDetails)}
                      className={`px-2 py-1 rounded-lg border flex items-center gap-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                        isSelSaved
                          ? "bg-emerald-600/35 border-emerald-500 text-emerald-300 hover:bg-rose-600/35 hover:border-rose-400 hover:text-rose-200"
                          : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                      }`}
                      title={isSelSaved ? "Saved in Library — tap to unsave" : "Tap to save selected layer permanently to Library"}
                    >
                      <BookmarkPlus size={12} /> {isSelSaved ? "Saved (Tap to Unsave)" : "Save to Library"}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={handleReverseSelected}
                  className={`px-2 py-1 rounded-lg border flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                    selectedClipDetails.reversed
                      ? "bg-amber-600/25 border-amber-500 text-amber-300"
                      : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white"
                  }`}
                  title="Reverse audio playback"
                >
                  <ArrowLeftRight size={12} /> Reverse
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="text-blue-400 hover:text-blue-300 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                >
                  <Copy size={12} /> Duplicate
                </button>
                <button
                  id="clip-delete-btn"
                  type="button"
                  onClick={handleDeleteSelected}
                  className="text-rose-400 hover:text-rose-300 px-2 py-1 rounded-lg bg-rose-950/30 border border-rose-900/40 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                >
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Start Offset */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>START TIME</span>
                  <span className="text-blue-400 font-bold">{selectedClipDetails.startOffset.toFixed(1)}s</span>
                </span>
                <input
                  id="clip-offset-input-range"
                  type="range"
                  min="0"
                  max={Math.max(12.0, timelineLength + 2)}
                  step="0.1"
                  value={selectedClipDetails.startOffset}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ startOffset: Math.max(0, parseFloat(e.target.value)) }, "resync")}
                  className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Speed */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>SPEED</span>
                  <span className="text-blue-400 font-bold">{selectedClipDetails.speed.toFixed(2)}x</span>
                </span>
                <input
                  id="clip-speed-input-range"
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.05"
                  value={selectedClipDetails.speed}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={() => {
                    commitInteractionSnapshot();
                    if (isPlaying) resyncLiveTimeline(clips);
                  }}
                  onTouchEnd={() => {
                    commitInteractionSnapshot();
                    if (isPlaying) resyncLiveTimeline(clips);
                  }}
                  onChange={(e) => updateSelectedClip({ speed: parseFloat(e.target.value) }, "inplace")}
                  className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Pitch Semitones */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>PITCH</span>
                  <span className="text-indigo-400 font-bold">
                    {Math.round((selectedClipDetails.pitchCents || 0) / 100) > 0
                      ? `+${Math.round((selectedClipDetails.pitchCents || 0) / 100)}`
                      : Math.round((selectedClipDetails.pitchCents || 0) / 100)}{" "}
                    st
                  </span>
                </span>
                <input
                  type="range"
                  min="-1200"
                  max="1200"
                  step="100"
                  value={selectedClipDetails.pitchCents || 0}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ pitchCents: parseInt(e.target.value, 10) }, "inplace")}
                  className="w-full accent-indigo-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Track Volume */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>TRACK VOL</span>
                  <span className="text-emerald-400 font-bold">{Math.round((selectedClipDetails.volume ?? 1) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={selectedClipDetails.volume ?? 1}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ volume: parseFloat(e.target.value) }, "inplace")}
                  className="w-full accent-emerald-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Stereo Pan */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>PAN (L / R)</span>
                  <span className="text-sky-400 font-bold">
                    {(selectedClipDetails.pan ?? 0) === 0
                      ? "Center"
                      : (selectedClipDetails.pan ?? 0) < 0
                        ? `L ${Math.abs(Math.round((selectedClipDetails.pan ?? 0) * 100))}%`
                        : `R ${Math.round((selectedClipDetails.pan ?? 0) * 100)}%`}
                  </span>
                </span>
                <input
                  type="range"
                  min="-1"
                  max="1"
                  step="0.05"
                  value={selectedClipDetails.pan ?? 0}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ pan: parseFloat(e.target.value) }, "inplace")}
                  className="w-full accent-sky-400 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Trim Start */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>TRIM START</span>
                  <span className="text-blue-400 font-bold">{selectedClipDetails.startInCut.toFixed(1)}s</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, selectedClipDetails.duration - 0.5)}
                  step="0.1"
                  value={selectedClipDetails.startInCut}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => {
                    const nextStartInCut = parseFloat(e.target.value);
                    const maxDur = Math.max(0.5, selectedClipDetails.duration - nextStartInCut);
                    updateSelectedClip(
                      {
                        startInCut: nextStartInCut,
                        durationInCut: Math.min(selectedClipDetails.durationInCut, maxDur),
                      },
                      "resync"
                    );
                  }}
                  className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Trim Length */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>CLIP LENGTH</span>
                  <span className="text-blue-400 font-bold">{selectedClipDetails.durationInCut.toFixed(1)}s</span>
                </span>
                <input
                  type="range"
                  min="0.5"
                  max={Math.max(0.5, selectedClipDetails.duration - selectedClipDetails.startInCut)}
                  step="0.1"
                  value={selectedClipDetails.durationInCut}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateSelectedClip({ durationInCut: parseFloat(e.target.value) }, "resync")}
                  className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                />
              </div>

              {/* Fade In / Out */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                  <span>FADE IN / OUT</span>
                  <span className="text-violet-400 font-bold">
                    {(selectedClipDetails.fadeIn ?? 0).toFixed(1)}s / {(selectedClipDetails.fadeOut ?? 0).toFixed(1)}s
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.2"
                    title="Fade In"
                    value={selectedClipDetails.fadeIn ?? 0}
                    onMouseDown={takeInteractionSnapshot}
                    onMouseUp={commitInteractionSnapshot}
                    onChange={(e) => updateSelectedClip({ fadeIn: parseFloat(e.target.value) }, "resync")}
                    className="w-1/2 accent-violet-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                  />
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.2"
                    title="Fade Out"
                    value={selectedClipDetails.fadeOut ?? 0}
                    onMouseDown={takeInteractionSnapshot}
                    onMouseUp={commitInteractionSnapshot}
                    onChange={(e) => updateSelectedClip({ fadeOut: parseFloat(e.target.value) }, "resync")}
                    className="w-1/2 accent-violet-500 h-1.5 rounded bg-slate-900 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                id="clip-split-trigger"
                type="button"
                disabled={
                  !isPlaying &&
                  (playhead <= selectedClipDetails.startOffset ||
                    playhead >= selectedClipDetails.startOffset + selectedClipDetails.durationInCut / selectedClipDetails.speed)
                }
                onClick={handleSplit}
                className="flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg bg-blue-950/80 text-blue-300 border border-blue-900/60 hover:bg-blue-900/50 flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                <Scissors size={13} /> Split at Playhead ({(isPlaying ? engine.getCurrentPlayhead() : playhead).toFixed(2)}s)
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderEqualizer = () => (
    <div id="equalizer-settings-container" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3.5 shadow-md">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Sliders className="text-blue-500" size={16} />
            <span className="text-xs font-bold tracking-widest text-slate-300">GRAPHIC EQUALIZER</span>
          </div>
          {selectedClipDetails ? (
            <span className="text-[10px] font-mono font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 w-fit uppercase">
              Layer: {selectedClipDetails.name}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-500">Editing default profile</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            id="reset-eq-btn"
            type="button"
            onClick={resetActiveEq}
            className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold border border-slate-700/80 font-mono transition-all cursor-pointer"
          >
            <RotateCcw size={10} className="text-blue-400" />
            RESET
          </button>
          <label className="relative inline-flex items-center cursor-pointer select-none">
            <input
              id="equalizer-master-toggle"
              type="checkbox"
              checked={activeEq.isEnabled}
              onChange={(e) => updateActiveEq({ ...activeEq, isEnabled: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
            <span className="ml-1.5 text-[9px] font-semibold text-slate-400 uppercase tracking-widest font-mono">
              {activeEq.isEnabled ? "ON" : "OFF"}
            </span>
          </label>
        </div>
      </div>

      {/* 1-Click EQ Presets */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {EQ_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              takeInteractionSnapshot();
              updateActiveEq({ ...preset.eq });
              commitInteractionSnapshot();
            }}
            className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 text-[9px] font-mono font-semibold text-slate-300 whitespace-nowrap cursor-pointer transition-colors"
          >
            {preset.name}
          </button>
        ))}
      </div>

      <div id="equalizer-fader-slots" className={`grid grid-cols-5 gap-1 pt-1 transition-opacity ${activeEq.isEnabled ? "opacity-100" : "opacity-35 pointer-events-none"}`}>
        {[
          { tag: "60Hz", key: "hz60" },
          { tag: "230Hz", key: "hz230" },
          { tag: "910Hz", key: "hz910" },
          { tag: "3.6kHz", key: "hz3600" },
          { tag: "14kHz", key: "hz14000" },
        ].map(({ tag, key }) => {
          const val = activeEq[key as keyof EqualizerSettings] as number;
          return (
            <div key={tag} className="flex flex-col items-center gap-2">
              <span className="text-[9px] font-mono font-medium text-slate-400">{tag}</span>
              <div className="h-28 flex items-center justify-center p-1.5 relative bg-slate-950 rounded-xl border border-slate-800/80 w-8">
                <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-0.5 bg-slate-900"></div>
                <input
                  id={`eq-fader-${key}`}
                  type="range"
                  min="-12"
                  max="12"
                  step="1"
                  value={val}
                  style={{ writingMode: "vertical-lr", direction: "rtl" }}
                  onMouseDown={takeInteractionSnapshot}
                  onTouchStart={takeInteractionSnapshot}
                  onMouseUp={commitInteractionSnapshot}
                  onTouchEnd={commitInteractionSnapshot}
                  onChange={(e) => updateActiveEq({ ...activeEq, [key]: parseInt(e.target.value, 10) })}
                  className="h-full accent-blue-500 cursor-pointer appearance-none bg-transparent w-full z-10"
                />
              </div>
              <span className="text-[10px] font-mono text-blue-400 font-bold">{val > 0 ? `+${val}` : val}dB</span>
            </div>
          );
        })}
      </div>

      <div id="equalizer-special-modes" className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-300 tracking-wide">BASS BOOST</span>
            <span className="text-[8px] text-slate-500 font-mono">Sub-bass punch</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="eq-bassboost-toggle"
              type="checkbox"
              disabled={!activeEq.isEnabled}
              checked={activeEq.isBassBoost}
              onChange={(e) => updateActiveEq({ ...activeEq, isBassBoost: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
          </label>
        </div>

        <div className="flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-300 tracking-wide">SURROUND</span>
            <span className="text-[8px] text-slate-500 font-mono">Haas wide stereo</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="eq-surround-toggle"
              type="checkbox"
              disabled={!activeEq.isEnabled}
              checked={activeEq.isSurroundSound}
              onChange={(e) => updateActiveEq({ ...activeEq, isSurroundSound: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
          </label>
        </div>
      </div>
    </div>
  );

  const renderDynamicAudio = () => (
    <div id="dynamic-settings-container" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 shadow-md">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <Volume2 className="text-blue-500" size={16} />
          <span className="text-xs font-bold tracking-widest text-slate-300 uppercase">DYNAMIC AUDIO BANDS</span>
        </div>
        <button
          id="reset-dyn-btn"
          type="button"
          onClick={resetActiveDyn}
          className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold border border-slate-700/80 font-mono transition-all cursor-pointer"
        >
          <RotateCcw size={10} className="text-blue-400" />
          RESET
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {[
          { id: "dynamic-lowfreq-slider", label: "LOW BAND (BASS)", key: "lowFreq" as const },
          { id: "dynamic-medfreq-slider", label: "MID BAND (VOCAL)", key: "medFreq" as const },
          { id: "dynamic-highfreq-slider", label: "HIGH BAND (AIR)", key: "highFreq" as const },
        ].map((band) => (
          <div key={band.key} className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] font-medium text-slate-400 font-mono">
              <span>{band.label}</span>
              <span className="text-blue-400 font-bold">{activeDyn[band.key].toFixed(2)}x</span>
            </div>
            <input
              id={band.id}
              type="range"
              min="0.0"
              max="1.5"
              step="0.05"
              value={activeDyn[band.key]}
              onMouseDown={takeInteractionSnapshot}
              onTouchStart={takeInteractionSnapshot}
              onMouseUp={commitInteractionSnapshot}
              onTouchEnd={commitInteractionSnapshot}
              onChange={(e) => updateActiveDyn({ ...activeDyn, [band.key]: parseFloat(e.target.value) })}
              className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
            />
          </div>
        ))}
      </div>
    </div>
  );

  const renderVoiceSettings = () => (
    <div id="voice-settings-container" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4 shadow-md">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Mic className="text-blue-500" size={16} />
            <span className="text-xs font-bold tracking-widest text-slate-300 uppercase">VOCAL &amp; VOICE FX</span>
          </div>
          {selectedClipDetails ? (
            <span className="text-[10px] font-mono font-semibold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20 w-fit uppercase">
              Layer: {selectedClipDetails.name}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-500">Editing default profile</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            id="reset-voice-btn"
            type="button"
            onClick={resetActiveVoice}
            className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold border border-slate-700/80 font-mono transition-all cursor-pointer"
          >
            <RotateCcw size={10} className="text-blue-400" />
            RESET
          </button>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="voice-master-toggle"
              type="checkbox"
              checked={activeVoice.isEnabled}
              onChange={(e) => updateActiveVoice({ ...activeVoice, isEnabled: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
          </label>
        </div>
      </div>

      <div id="voice-settings-controls" className={`flex flex-col gap-3.5 transition-all duration-300 ${activeVoice.isEnabled ? "opacity-100" : "opacity-35 pointer-events-none"}`}>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] text-slate-400 font-bold tracking-widest font-mono uppercase">Vocal Tone Filter</label>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: "neutral", label: "Neutral Studio" },
              { id: "warm", label: "Warm Analog" },
              { id: "bright", label: "Bright Shimmer" },
              { id: "deep", label: "Baritone Deep" },
              { id: "temple", label: "Temple Echo" },
              { id: "antique", label: "Antique Radio" },
              { id: "robot", label: "Vocoder Robot" },
              { id: "cosmic", label: "Cosmic Phaser" },
              { id: "megaphone", label: "Megaphone" },
              { id: "harmony", label: "Doubler Harmony" },
            ].map((filt) => (
              <button
                key={filt.id}
                type="button"
                onClick={() => updateActiveVoice({ ...activeVoice, filterType: filt.id })}
                className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-bold tracking-wide transition-all text-left flex items-center justify-between cursor-pointer ${
                  activeVoice.filterType === filt.id
                    ? "bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-900/30 font-mono"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span>{filt.label}</span>
                {activeVoice.filterType === filt.id && <Sparkles size={10} className="text-white animate-spin-slow" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] font-bold text-slate-400 font-mono uppercase">
            <span>Reverb Amount</span>
            <span className="text-blue-400">{activeVoice.reverbAmount}%</span>
          </div>
          <input
            id="voice-reverb-slider"
            type="range"
            min="0"
            max="100"
            step="1"
            value={activeVoice.reverbAmount}
            onMouseDown={takeInteractionSnapshot}
            onTouchStart={takeInteractionSnapshot}
            onMouseUp={commitInteractionSnapshot}
            onTouchEnd={commitInteractionSnapshot}
            onChange={(e) => updateActiveVoice({ ...activeVoice, reverbAmount: parseInt(e.target.value, 10) })}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] font-bold text-slate-400 font-mono uppercase">
            <span>Spatial Echo</span>
            <span className="text-blue-400">{activeVoice.echoLevel}%</span>
          </div>
          <input
            id="voice-echo-slider"
            type="range"
            min="0"
            max="100"
            step="1"
            value={activeVoice.echoLevel}
            onMouseDown={takeInteractionSnapshot}
            onTouchStart={takeInteractionSnapshot}
            onMouseUp={commitInteractionSnapshot}
            onTouchEnd={commitInteractionSnapshot}
            onChange={(e) => updateActiveVoice({ ...activeVoice, echoLevel: parseInt(e.target.value, 10) })}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-300 tracking-wide">NOISE GATE</span>
              <span className="text-[8px] text-slate-500 font-mono">Hum reducer</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id="voice-noise-cancel-toggle"
                type="checkbox"
                checked={activeVoice.noiseCancellation}
                onChange={(e) => updateActiveVoice({ ...activeVoice, noiseCancellation: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
            </label>
          </div>

          <div className="flex items-center justify-between bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-300 tracking-wide">ENHANCE</span>
              <span className="text-[8px] text-slate-500 font-mono">Vocal presence</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id="voice-enhance-toggle"
                type="checkbox"
                checked={activeVoice.vocalEnhancement}
                onChange={(e) => updateActiveVoice({ ...activeVoice, vocalEnhancement: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div id="editor-view-container" className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden relative">
      <input
        id="hidden-uploader-node"
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.amr,.3gp"
        onChange={handleFileUpload}
        className="hidden"
      />
      <input
        id="hidden-instrument-uploader-node"
        ref={instrumentInputRef}
        type="file"
        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.amr,.3gp"
        onChange={handleInstrumentUpload}
        className="hidden"
      />

      {statusNotice && (
        <div
          className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl border shadow-2xl flex items-center gap-2 text-xs font-medium animate-fade-in ${
            statusNotice.type === "error"
              ? "bg-rose-950/95 border-rose-700 text-rose-200"
              : "bg-slate-900/95 border-blue-500/50 text-blue-100"
          }`}
        >
          <AlertCircle size={15} className={statusNotice.type === "error" ? "text-rose-400" : "text-blue-400"} />
          <span>{statusNotice.text}</span>
        </div>
      )}

      {/* DESKTOP WORKSTATION LAYOUT */}
      <div className="hidden lg:flex flex-col flex-1 h-full overflow-hidden">
        <div className="bg-slate-900/80 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Activity size={17} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-200 tracking-wider font-mono uppercase">
                STUDIO MASTER WORKSTATION
              </span>
              <span className="text-[10px] text-slate-500 font-mono">
                Multitrack DAW • Live Instant DSP &amp; Limiter
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono">
              <Clock size={13} className="text-blue-500" />
              <span ref={footerPlayheadRef} className="text-blue-400 font-bold">{playhead.toFixed(2)}s</span>
              <span className="text-slate-600">/</span>
              <span className="text-slate-400">{timelineLength.toFixed(1)}s</span>
            </div>

            <div className="flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono">
              <span className="text-slate-500 text-[10px] tracking-wider uppercase">STATUS:</span>
              <span className={isPlaying ? "text-emerald-400 font-bold animate-pulse" : "text-slate-400"}>
                {isPlaying ? "LIVE PLAYING" : "STANDBY"}
              </span>
            </div>
          </div>

          <button
            id="desktop-editor-finalize-trigger"
            type="button"
            disabled={clips.length === 0}
            onClick={onFinalize}
            className="py-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold tracking-wider text-xs flex items-center gap-2 shadow-lg shadow-blue-900/40 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Maximize2 size={14} />
            <span>FINALIZE &amp; MASTER</span>
          </button>
        </div>

        <div className="flex-1 flex flex-row overflow-hidden min-h-0 divide-x divide-slate-800/80">
          <div className="w-80 flex flex-col p-4 gap-3 overflow-y-auto bg-slate-950/80 shrink-0">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-bold tracking-widest text-slate-400 uppercase font-mono">
                SOUND &amp; SOURCES
              </span>
              <span className="text-[10px] text-blue-400 font-mono font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                {clips.length} active
              </span>
            </div>
            {renderSources(true)}
          </div>

          <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto bg-slate-950">
            <WaveformVisualizer analyser={engine.getAnalyser()} isPlaying={isPlaying && !isCustomInstrumentsOpen} />
            {renderPlayheadScrubber(true)}
            {renderTransportControls(true)}
            {renderTimeline(true)}
          </div>

          <div className="w-96 flex flex-col p-4 gap-4 overflow-y-auto bg-slate-950/80 shrink-0">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-bold tracking-widest text-slate-400 uppercase font-mono">
                DSP MASTERING RACK
              </span>
              <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
                {(["all", "eq", "dynamic", "voice"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDesktopRackTab(tab)}
                    className={`px-2 py-0.5 rounded capitalize transition-colors cursor-pointer ${
                      desktopRackTab === tab ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab === "dynamic" ? "Dyn" : tab.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {(desktopRackTab === "all" || desktopRackTab === "eq") && renderEqualizer()}
            {(desktopRackTab === "all" || desktopRackTab === "dynamic") && renderDynamicAudio()}
            {(desktopRackTab === "all" || desktopRackTab === "voice") && renderVoiceSettings()}
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET COMPACT VIEW */}
      <div className="lg:hidden flex-1 flex flex-col min-h-0 bg-slate-950">
        <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto">
          <WaveformVisualizer analyser={engine.getAnalyser()} isPlaying={isPlaying && !isCustomInstrumentsOpen} />
          {renderPlayheadScrubber(false)}
          {renderTransportControls(false)}
          {renderTimeline(false)}
          {renderSources(false)}
          {renderEqualizer()}
          {renderDynamicAudio()}
          {renderVoiceSettings()}
        </div>

        <div className="shrink-0 bg-slate-950/95 backdrop-blur-md p-3.5 flex justify-center border-t border-slate-800/80">
          <button
            id="editor-finalize-trigger"
            type="button"
            disabled={clips.length === 0}
            onClick={onFinalize}
            className="w-full max-w-[390px] py-3 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Maximize2 size={16} />
            FINALIZE &amp; MASTER
          </button>
        </div>
      </div>

      {isSynthesizing && (() => {
        const importPct = Math.max(0, Math.min(100, Math.round(timelineUploadProgress?.percent ?? 0)));
        const importLabel = timelineUploadProgress?.label || "Processing";
        return (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-6 animate-fade-in">
            <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-6 text-center w-full max-w-xs flex flex-col items-center gap-3.5 shadow-2xl">
              <div className="relative w-14 h-14 flex items-center justify-center">
                <div className="absolute inset-0 border-4 border-slate-800 rounded-full" />
                <div className="absolute inset-0 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="relative z-10 text-xs font-black font-mono text-blue-300 tabular-nums">
                  {importPct}%
                </span>
              </div>
              <div className="w-full flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-300 font-semibold uppercase tracking-wider">{importLabel}...</span>
                  <span className="text-blue-400 font-black tabular-nums">{importPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 transition-all duration-150 ease-out"
                    style={{ width: `${importPct}%` }}
                  />
                </div>
              </div>
              <p className="text-[11px] font-medium text-slate-400 leading-snug">
                Processing audio waveform &amp; preparing studio layer...
              </p>
            </div>
          </div>
        );
      })()}

      {isCustomInstrumentsOpen && (
        <CustomInstrumentsBoard
          audioContext={engine.getContext()}
          externalAnalyser={engine.getAnalyser()}
          synthDestination={engine.getMasterInput()}
          onAddProgress={(pct, label) => {
            if (pct === null) {
              onTimelineUploadProgress?.(null);
            } else {
              onTimelineUploadProgress?.({ percent: pct, label: label || "Uploading" });
            }
          }}
          onAddRecordedClip={(newClip, addDirectlyToTimeline) => {
            const enrichedClip: AudioClip = {
              ...newClip,
              volume: 1.0,
              pan: 0,
              waveformPeaks: engine.computeWaveformPeaks(newClip.buffer),
            };
            setSavedCustomInstruments((prev) => [...prev, enrichedClip]);
            if (addDirectlyToTimeline) {
              const timelineId = `${enrichedClip.id}-tl-${Date.now()}`;
              const tlClip: AudioClip = {
                ...enrichedClip,
                id: timelineId,
                startOffset: 0,
              };
              setClips((prev) => {
                const next = [...prev, tlClip];
                resyncLiveTimeline(next);
                return next;
              });
              setSelectedClipId(timelineId);
              showNotice(`Added "${enrichedClip.name}" directly to timeline!`);
            } else {
              showNotice(`Saved "${enrichedClip.name}" to Recorded Library.`);
            }
          }}
          onClose={() => {
            if (isCustomInstrumentsOpen) {
              setIsCustomInstrumentsOpen(false);
              if (window.history.state?.view === "instruments") {
                window.history.back();
              }
            }
          }}
        />
      )}
    </div>
  );
};

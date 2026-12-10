import React, { useState, useRef } from "react";
import { Music, Activity, Keyboard, X } from "lucide-react";
import { MobileFrame } from "./components/MobileFrame";
import { EditorView } from "./components/EditorView";
import { PlayerView } from "./components/PlayerView";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { StudioTutorialModal } from "./components/StudioTutorialModal";
import { AudioEngine } from "./utils/audioEngine";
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
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);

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

  const takeInteractionSnapshot = () => {
    if (preInteractionSnapshotRef.current) return;
    preInteractionSnapshotRef.current = {
      clips: cloneClips(clips),
      equalizer: { ...equalizer },
      dynamicAudio: { ...dynamicAudio },
      voiceSettings: { ...voiceSettings },
    };
  };

  const commitInteractionSnapshot = () => {
    if (!preInteractionSnapshotRef.current) return;

    const current: HistorySnapshot = {
      clips: cloneClips(clips),
      equalizer: { ...equalizer },
      dynamicAudio: { ...dynamicAudio },
      voiceSettings: { ...voiceSettings },
    };

    const hasChanged =
      snapshotSignature(preInteractionSnapshotRef.current) !== snapshotSignature(current);
    if (hasChanged) {
      const saved = preInteractionSnapshotRef.current;
      setUndoStack((prev) => {
        const next = [...prev, saved];
        if (next.length > 50) next.shift();
        return next;
      });
      setRedoStack([]);
    }
    preInteractionSnapshotRef.current = null;
  };

  // Wrapper setters that automatically record history for non-sliding instant actions
  const updateClipsWithHistory = (value: React.SetStateAction<AudioClip[]>) => {
    setClips((prev) => {
      const next = typeof value === "function" ? (value as (p: AudioClip[]) => AudioClip[])(prev) : value;
      const prevSig = snapshotSignature({
        clips: prev,
        equalizer,
        dynamicAudio,
        voiceSettings,
      });
      const nextSig = snapshotSignature({
        clips: next,
        equalizer,
        dynamicAudio,
        voiceSettings,
      });

      if (prevSig !== nextSig && !preInteractionSnapshotRef.current) {
        const snapshot: HistorySnapshot = {
          clips: cloneClips(prev),
          equalizer: { ...equalizer },
          dynamicAudio: { ...dynamicAudio },
          voiceSettings: { ...voiceSettings },
        };
        setUndoStack((prevUndo) => {
          const nextUndo = [...prevUndo, snapshot];
          if (nextUndo.length > 50) nextUndo.shift();
          return nextUndo;
        });
        setRedoStack([]);
      }
      return next;
    });
  };

  const updateEqualizerWithHistory = (value: React.SetStateAction<EqualizerSettings>) => {
    setEqualizer((prev) => {
      const next =
        typeof value === "function"
          ? (value as (p: EqualizerSettings) => EqualizerSettings)(prev)
          : value;
      if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
        const snapshot: HistorySnapshot = {
          clips: cloneClips(clips),
          equalizer: { ...prev },
          dynamicAudio: { ...dynamicAudio },
          voiceSettings: { ...voiceSettings },
        };
        setUndoStack((prevUndo) => {
          const nextUndo = [...prevUndo, snapshot];
          if (nextUndo.length > 50) nextUndo.shift();
          return nextUndo;
        });
        setRedoStack([]);
      }
      return next;
    });
  };

  const updateDynamicAudioWithHistory = (value: React.SetStateAction<DynamicAudioSettings>) => {
    setDynamicAudio((prev) => {
      const next =
        typeof value === "function"
          ? (value as (p: DynamicAudioSettings) => DynamicAudioSettings)(prev)
          : value;
      if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
        const snapshot: HistorySnapshot = {
          clips: cloneClips(clips),
          equalizer: { ...equalizer },
          dynamicAudio: { ...prev },
          voiceSettings: { ...voiceSettings },
        };
        setUndoStack((prevUndo) => {
          const nextUndo = [...prevUndo, snapshot];
          if (nextUndo.length > 50) nextUndo.shift();
          return nextUndo;
        });
        setRedoStack([]);
      }
      return next;
    });
  };

  const updateVoiceSettingsWithHistory = (value: React.SetStateAction<VoiceSettings>) => {
    setVoiceSettings((prev) => {
      const next =
        typeof value === "function"
          ? (value as (p: VoiceSettings) => VoiceSettings)(prev)
          : value;
      if (JSON.stringify(prev) !== JSON.stringify(next) && !preInteractionSnapshotRef.current) {
        const snapshot: HistorySnapshot = {
          clips: cloneClips(clips),
          equalizer: { ...equalizer },
          dynamicAudio: { ...dynamicAudio },
          voiceSettings: { ...prev },
        };
        setUndoStack((prevUndo) => {
          const nextUndo = [...prevUndo, snapshot];
          if (nextUndo.length > 50) nextUndo.shift();
          return nextUndo;
        });
        setRedoStack([]);
      }
      return next;
    });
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

  // Trigger OfflineAudioContext to render the timeline to single buffer
  const handleFinalize = async () => {
    if (clips.length === 0) return;
    engineRef.current.stopPlayingTimeline();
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

        {/* Real-time status indicator, Shortcuts & PWA install prompt */}
        <div className="flex items-center gap-2 shrink-0">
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
          <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-full border border-slate-800">
            <Activity size={12} className="text-blue-500 animate-pulse" />
            <span className="text-[9px] font-mono tracking-widest font-bold text-slate-300 uppercase">
              {isFinalized ? "Mastering Suite" : "Workstation"}
            </span>
          </div>
        </div>
      </header>
      <OfflineIndicator />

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

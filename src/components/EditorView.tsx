import React, { useRef, useState, useEffect } from "react";
import { 
  Play, 
  Square, 
  Scissors, 
  Trash2, 
  Plus, 
  Sliders, 
  Volume2, 
  Activity, 
  Music, 
  Compass,
  Upload, 
  Maximize2,
  ListRestart,
  RotateCcw,
  Undo2,
  Redo2,
  Sparkles,
  Mic,
  MicOff,
  Clock
} from "lucide-react";
import { AudioClip, EqualizerSettings, DynamicAudioSettings, VoiceSettings } from "../types";
import { AudioEngine } from "../utils/audioEngine";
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
}) => {
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0); // in seconds
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedClipDetails, setSelectedClipDetails] = useState<AudioClip | null>(null);

  // Audio loading / setup flags
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isCustomInstrumentsOpen, setIsCustomInstrumentsOpen] = useState(false);
  const [savedCustomInstruments, setSavedCustomInstruments] = useState<AudioClip[]>([]);

  // Synchronize browser history / mobile device back button with Custom Instruments Board modal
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
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isCustomInstrumentsOpen]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const instrumentInputRef = useRef<HTMLInputElement | null>(null);
  const [desktopRackTab, setDesktopRackTab] = useState<"all" | "eq" | "dynamic" | "voice">("all");

  const timelineLength = Math.max(8.0, engine.getTimelineLength(clips));

  // Desktop keyboard spacebar shortcut for play/pause
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        const target = e.target as HTMLElement | null;
        const isInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";
        if (!isInput) {
          e.preventDefault();
          handleTogglePlay();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying, clips, equalizer, dynamicAudio, voiceSettings, playhead]);

  useEffect(() => {
    if (selectedClipId) {
      const match = clips.find((c) => c.id === selectedClipId);
      setSelectedClipDetails(match || null);
    } else {
      setSelectedClipDetails(null);
    }
  }, [selectedClipId, clips]);

  // Find currently highlighted clip to connect EQ & Dynamic bands independently
  const currentClip = clips.find((c) => c.id === selectedClipId);

  // Resolved active state variables for GUI sliders
  const activeEq = currentClip?.equalizer || {
    isEnabled: false,
    hz60: 0,
    hz230: 0,
    hz910: 0,
    hz3600: 0,
    hz14000: 0,
    isBassBoost: false,
    isSurroundSound: false,
  };

  const activeDyn = currentClip?.dynamicAudio || {
    lowFreq: 1.0,
    medFreq: 1.0,
    highFreq: 1.0,
  };

  const activeVoice: VoiceSettings = currentClip?.voiceSettings || voiceSettings;

  const updateActiveVoice = (newVoice: VoiceSettings) => {
    if (selectedClipId) {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id === selectedClipId) {
            const updated = { ...c, voiceSettings: newVoice };
            if (isPlaying) {
              engine.updateActiveClipParams(
                c.id,
                c.equalizer || equalizer,
                c.dynamicAudio || dynamicAudio,
                newVoice
              );
            }
            return updated;
          }
          return c;
        })
      );
    } else {
      setVoiceSettings(newVoice);
      if (isPlaying) {
        clips.forEach((c) => {
          if (!c.voiceSettings) {
            engine.updateActiveClipParams(
              c.id,
              c.equalizer || equalizer,
              c.dynamicAudio || dynamicAudio,
              newVoice
            );
          }
        });
      }
    }
  };

  const resetActiveVoice = () => {
    const defaultVoice: VoiceSettings = {
      isEnabled: false,
      filterType: "neutral",
      reverbAmount: 15,
      echoLevel: 0,
      noiseCancellation: false,
      vocalEnhancement: false,
    };
    updateActiveVoice(defaultVoice);
  };

  const updateActiveEq = (newEq: EqualizerSettings) => {
    if (selectedClipId) {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id === selectedClipId) {
            const updated = { ...c, equalizer: newEq };
            if (isPlaying) {
              engine.updateActiveClipParams(c.id, newEq, c.dynamicAudio || activeDyn, c.voiceSettings || voiceSettings);
            }
            return updated;
          }
          return c;
        })
      );
    } else {
      setEqualizer(newEq);
    }
  };

  const updateActiveDyn = (newDyn: DynamicAudioSettings) => {
    if (selectedClipId) {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id === selectedClipId) {
            const updated = { ...c, dynamicAudio: newDyn };
            if (isPlaying) {
              engine.updateActiveClipParams(c.id, c.equalizer || activeEq, newDyn, c.voiceSettings || voiceSettings);
            }
            return updated;
          }
          return c;
        })
      );
    } else {
      setDynamicAudio(newDyn);
    }
  };

  const resetActiveEq = () => {
    const defaultEq: EqualizerSettings = {
      isEnabled: true,
      hz60: 0,
      hz230: 0,
      hz910: 0,
      hz3600: 0,
      hz14000: 0,
      isBassBoost: false,
      isSurroundSound: false,
    };
    updateActiveEq(defaultEq);
  };

  const resetActiveDyn = () => {
    const defaultDyn: DynamicAudioSettings = {
      lowFreq: 1.0,
      medFreq: 1.0,
      highFreq: 1.0,
    };
    updateActiveDyn(defaultDyn);
  };

  // Lazy synthesize default multi-track loops if timeline is empty
  const loadDefaultPresetLoops = async () => {
    setIsSynthesizing(true);
    try {
      engine.getContext(); // trigger init
      
      const sitarDrone = engine.generateProceduralBuffer("Raga Drone", 8.0);
      const tablaPerc = engine.generateProceduralBuffer("Tabla Beat", 8.0);
      const dholPerc = engine.generateProceduralBuffer("Punjabi Dhol", 8.0);
      const sufiFlute = engine.generateProceduralBuffer("Sufi Flute", 8.0);

      const defaultClips: AudioClip[] = [
        {
          id: "track-1-drone",
          name: "Sitar Alap Drone",
          trackId: "drone",
          buffer: sitarDrone,
          duration: 8.0,
          startOffset: 0.0,
          startInCut: 0.0,
          durationInCut: 8.0,
          speed: 1.0,
          equalizer: {
            isEnabled: true,
            hz60: 2,
            hz230: 1,
            hz910: 0,
            hz3600: 3,
            hz14000: 5,
            isBassBoost: false,
            isSurroundSound: true, // Swirling atmospheric feel
          },
          dynamicAudio: {
            lowFreq: 0.9,
            medFreq: 1.1,
            highFreq: 1.25,
          },
          voiceSettings: {
            isEnabled: true,
            filterType: "cosmic",
            reverbAmount: 40,
            echoLevel: 20,
            noiseCancellation: false,
            vocalEnhancement: true,
          }
        },
        {
          id: "track-2-tabla",
          name: "Classic TeenTaal Tabla",
          trackId: "tabla",
          buffer: tablaPerc,
          duration: 8.0,
          startOffset: 0.0,
          startInCut: 0.0,
          durationInCut: 8.0,
          speed: 1.0,
          equalizer: {
            isEnabled: true,
            hz60: 4,
            hz230: 2,
            hz910: -1,
            hz3600: 0,
            hz14000: 1,
            isBassBoost: true, // Deep resonant ghe strokes
            isSurroundSound: false,
          },
          dynamicAudio: {
            lowFreq: 1.2,
            medFreq: 0.95,
            highFreq: 0.9,
          },
          voiceSettings: {
            isEnabled: true,
            filterType: "warm",
            reverbAmount: 12,
            echoLevel: 0,
            noiseCancellation: true,
            vocalEnhancement: false,
          }
        },
        {
          id: "track-3-dhol",
          name: "Neon Punjabi Dhol Beat",
          trackId: "dhol",
          buffer: dholPerc,
          duration: 8.0,
          startOffset: 2.0, // starts slightly staggered
          startInCut: 0.0,
          durationInCut: 6.0,
          speed: 1.0,
          equalizer: {
            isEnabled: true,
            hz60: 6,
            hz230: 3,
            hz910: -1,
            hz3600: 1,
            hz14000: 3,
            isBassBoost: true, // Thumping low-end kick energy
            isSurroundSound: false,
          },
          dynamicAudio: {
            lowFreq: 1.35,
            medFreq: 0.9,
            highFreq: 1.15,
          },
          voiceSettings: {
            isEnabled: true,
            filterType: "bright",
            reverbAmount: 10,
            echoLevel: 5,
            noiseCancellation: true,
            vocalEnhancement: true,
          }
        },
        {
          id: "track-4-flute",
          name: "Sufi Flute Solo",
          trackId: "flute",
          buffer: sufiFlute,
          duration: 8.0,
          startOffset: 1.0,
          startInCut: 0.0,
          durationInCut: 7.0,
          speed: 1.0,
          equalizer: {
            isEnabled: true,
            hz60: -4, // Keep low frequencies clean/uncluttered
            hz230: 0,
            hz910: 2,
            hz3600: 4,
            hz14000: 5, // Shimmering high-end breath presence
            isBassBoost: false,
            isSurroundSound: true,
          },
          dynamicAudio: {
            lowFreq: 0.5,
            medFreq: 1.2,
            highFreq: 1.3,
          },
          voiceSettings: {
            isEnabled: true,
            filterType: "temple",
            reverbAmount: 55,
            echoLevel: 35,
            noiseCancellation: false,
            vocalEnhancement: true,
          }
        },
      ];

      setClips(defaultClips);
      setSelectedClipId("track-1-drone");
    } catch (e) {
      console.error(e);
    } finally {
      setIsSynthesizing(false);
    }
  };

  // Prepopulate on component mount is removed to keep timeline empty by default
  useEffect(() => {
    // Keep timeline completely empty on load
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      engine.stopPlayingTimeline();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      engine.playTimeline(
        clips,
        equalizer,
        dynamicAudio,
        voiceSettings,
        (currentPos) => {
          setPlayhead(Math.min(timelineLength, currentPos));
        },
        () => {
          setIsPlaying(false);
          setPlayhead(0);
        },
        playhead
      );
    }
  };

  const handleStop = () => {
    engine.stopPlayingTimeline();
    setIsPlaying(false);
    setPlayhead(0);
  };

  // Perform split clip at current playhead cursor
  const handleSplit = () => {
    if (!selectedClipId) return;
    const splitRes = engine.splitClip(clips, selectedClipId, playhead);
    setClips(splitRes);
  };

  // Delete clip from timeline
  const handleDeleteSelected = () => {
    if (!selectedClipId) return;
    const remains = clips.filter((c) => c.id !== selectedClipId);
    setClips(remains);
    setSelectedClipId(remains[0]?.id || null);
  };

  // Add individual predefined procedural synthesizer segment 
  const handleAddTrack = (name: string, type: string) => {
    const defaultOffset = timelineLength; // append at end
    const buf = engine.generateProceduralBuffer(type, 8.0);
    const newClip: AudioClip = {
      id: `${type.toLowerCase()}-${Date.now()}`,
      name: `${name} ${clips.length + 1}`,
      trackId: type.toLowerCase().replace(" ", "-"),
      buffer: buf,
      duration: 8.0,
      startOffset: defaultOffset,
      startInCut: 0.0,
      durationInCut: 8.0,
      speed: 1.0,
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
      dynamicAudio: {
        lowFreq: 1.0,
        medFreq: 1.0,
        highFreq: 1.0,
      },
    };
    setClips([...clips, newClip]);
    setSelectedClipId(newClip.id);
  };

  // Instrument customs file uploads
  const handleInstrumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset value so same file can be uploaded again repeatedly
    event.target.value = "";

    setIsSynthesizing(true);
    try {
      const audioCtx = engine.getContext();
      const arrayBuffer = await file.arrayBuffer();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);

      const newClip: AudioClip = {
        id: `instrument-upload-${Date.now()}`,
        name: file.name.substring(0, 24) || "My Instrument",
        trackId: "instrument",
        buffer: decodedBuffer,
        duration: decodedBuffer.duration,
        startOffset: engine.getTimelineLength(clips),
        startInCut: 0.0,
        durationInCut: decodedBuffer.duration,
        speed: 1.0,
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
        dynamicAudio: {
          lowFreq: 1.0,
          medFreq: 1.0,
          highFreq: 1.0,
        },
      };

      setSavedCustomInstruments((prev) => [...prev, newClip]);
    } catch (e) {
      console.error("Failed to decode instrument audio file", e);
      alert("Unsupported format. Please select standard MP3, WAV or AAC audio files.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  // User customs file uploads
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset value so same file can be uploaded again repeatedly
    event.target.value = "";

    setIsSynthesizing(true);
    try {
      const audioCtx = engine.getContext();
      const arrayBuffer = await file.arrayBuffer();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);

      const newClip: AudioClip = {
        id: `user-upload-${Date.now()}`,
        name: file.name.substring(0, 24) || "My Upload",
        trackId: "user",
        buffer: decodedBuffer,
        duration: decodedBuffer.duration,
        startOffset: engine.getTimelineLength(clips),
        startInCut: 0.0,
        durationInCut: decodedBuffer.duration,
        speed: 1.0,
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
        dynamicAudio: {
          lowFreq: 1.0,
          medFreq: 1.0,
          highFreq: 1.0,
        },
      };

      setClips([...clips, newClip]);
      setSelectedClipId(newClip.id);
    } catch (e) {
      console.error("Failed to decode custom audio file", e);
      alert("Unsupported format. Please select standard MP3, WAV or AAC audio files.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  // Clip speed value updates
  const handleClipSpeedChange = (speedVal: number) => {
    if (!selectedClipId) return;
    setClips(
      clips.map((c) => {
        if (c.id === selectedClipId) {
          return { ...c, speed: speedVal };
        }
        return c;
      })
    );
  };

  // Clip start offset updates (horizontal drag mock)
  const handleClipOffsetChange = (offsetVal: number) => {
    if (!selectedClipId) return;
    setClips(
      clips.map((c) => {
        if (c.id === selectedClipId) {
          return { ...c, startOffset: Math.max(0, offsetVal) };
        }
        return c;
      })
    );
  };

  // Modular Render Sections
  const renderSources = (isDesktop = false) => (
    <div id={isDesktop ? "desktop-add-elements-grid" : "add-elements-grid"} className={isDesktop ? "flex flex-col gap-3" : "grid grid-cols-2 gap-3"}>
      {/* Indian & Virtual Instruments */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2.5 justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">🎹 ADD INDIAN INSTRUMENTS</span>
          <p className="text-[9px] text-slate-500">Play virtual software tracks or import custom instrumentation loops.</p>
        </div>

        <div className="flex items-center justify-between bg-slate-950/65 p-2 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-200">Custom Instruments</span>
            <span className="text-[8px] text-slate-500 font-mono">Launch 20+ Virtual Synths</span>
          </div>
          
          <button
            id={isDesktop ? "desktop-custom-instruments-toggle" : "custom-instruments-toggle"}
            onClick={() => setIsCustomInstrumentsOpen(true)}
            className="px-3 py-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-[10px] font-black tracking-widest uppercase rounded-lg transition-all flex items-center gap-1 active:scale-95 shadow-md shadow-blue-950/50 cursor-pointer"
          >
            <Sparkles size={11} className="animate-pulse" />
            <span>Play</span>
          </button>
        </div>

        {/* List of Saved instruments */}
        {savedCustomInstruments.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-1 pb-1 border-t border-slate-800/60 pt-2 bg-slate-950/40 p-2 rounded-xl border border-slate-800/50 max-h-[140px] overflow-y-auto">
            <span className="text-[8px] font-bold tracking-widest text-indigo-400 uppercase">Saved Recorded Sound list</span>
            <div className="flex flex-col gap-1">
              {savedCustomInstruments.map((inst) => (
                <div key={inst.id} className="flex items-center justify-between gap-1.5 bg-slate-950/90 rounded-lg p-1.5 border border-slate-800/80">
                  <div className="flex flex-col truncate flex-1 select-none">
                    <span className="text-[9px] font-bold text-slate-200 truncate">{inst.name}</span>
                    <span className="text-[8px] text-slate-500 font-mono leading-none mt-0.5">{inst.duration.toFixed(1)}s Loop</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {/* Playback preview of buffer */}
                    <button
                      title="Preview"
                      onClick={() => {
                        if (inst.buffer) {
                          try {
                            const ctx = engine.getContext();
                            const source = ctx.createBufferSource();
                            source.buffer = inst.buffer;
                            const analyser = engine.getAnalyser();
                            if (analyser) {
                              source.connect(analyser);
                            } else {
                              source.connect(ctx.destination);
                            }
                            source.start(0);
                          } catch (e) {
                            console.error(e);
                          }
                        }
                      }}
                      className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-100 transition-all hover:bg-slate-800 cursor-pointer"
                    >
                      <Play size={9} fill="currentColor" />
                    </button>

                    {/* Add directly to timeline */}
                    <button
                      title="Add loop to timeline"
                      onClick={() => {
                        const timelineId = `${inst.id}-timeline-${Date.now()}`;
                        const copyClip: AudioClip = {
                          ...inst,
                          id: timelineId,
                          startOffset: engine.getTimelineLength(clips),
                        };
                        takeInteractionSnapshot();
                        setClips([...clips, copyClip]);
                        setSelectedClipId(timelineId);
                        commitInteractionSnapshot();
                      }}
                      className="px-1.5 py-0.5 bg-blue-600 hover:bg-blue-500 text-white text-[8px] font-black tracking-widest uppercase rounded transition-all cursor-pointer"
                    >
                      + Add
                    </button>

                    {/* Delete from saved list */}
                    <button
                      title="Delete recording"
                      onClick={() => {
                        setSavedCustomInstruments((prev) => prev.filter(item => item.id !== inst.id));
                      }}
                      className="p-1 rounded bg-slate-900 border border-slate-800 hover:bg-red-950/50 hover:border-red-900 text-slate-500 hover:text-red-400 transition-all cursor-pointer"
                    >
                      <Trash2 size={9} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          id={isDesktop ? "desktop-browse-instrument-trigger" : "browse-instrument-trigger"}
          onClick={() => instrumentInputRef.current?.click()}
          className="w-full py-2 bg-slate-800/80 border border-dashed border-slate-700 text-slate-300 hover:bg-slate-800 rounded-xl text-center text-[10px] font-semibold flex items-center justify-center gap-1.5 hover:text-white transition-colors cursor-pointer"
        >
          <Upload size={12} />
          <span>Select Instrument File</span>
        </button>
      </div>

      {/* Sound File Uploader */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2 justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">📤 IMPORT SOUND FILE</span>
          <p className="text-[9px] text-slate-500">Upload your own .mp3, .wav or instrumentation file to edit.</p>
        </div>
        <button
          id={isDesktop ? "desktop-browse-upload-trigger" : "browse-upload-trigger"}
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-3 bg-blue-950/60 border border-dashed border-blue-800 text-blue-400 hover:bg-blue-950/90 rounded-xl text-center text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-colors"
        >
          <Upload size={16} />
          <span>Select Audio File</span>
        </button>
      </div>
    </div>
  );

  const renderPlayheadScrubber = (isDesktop = false) => (
    <div
      id={isDesktop ? "desktop-playhead-scrub-section" : "playhead-scrub-section"}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5 shadow-md"
    >
      <div className="flex items-center justify-between text-[11px] font-mono">
        <div className="flex items-center gap-2">
          <Sliders size={13} className="text-blue-500" />
          <span className="font-bold text-slate-300 tracking-wider uppercase">
            SCRUB TIMELINE PLAYHEAD
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] text-slate-500 font-mono hidden sm:inline uppercase">
            {isPlaying ? "Live Analysis" : "Scrub Ready"}
          </span>
          <span className="text-blue-400 font-bold font-mono text-xs bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
            {playhead.toFixed(2)}s <span className="text-slate-500 font-normal">/ {timelineLength.toFixed(1)}s</span>
          </span>
        </div>
      </div>

      {/* Scrub range slider */}
      <div className="relative flex items-center py-0.5">
        <input
          id={isDesktop ? "desktop-playhead-scrub" : "playhead-scrub-timeline"}
          type="range"
          min="0"
          max={timelineLength}
          step="0.05"
          value={playhead}
          onChange={(e) => {
            const val = parseFloat(e.target.value);
            setPlayhead(val);
            if (isPlaying) {
              engine.playTimeline(
                clips,
                equalizer,
                dynamicAudio,
                voiceSettings,
                (currentPos) => {
                  setPlayhead(Math.min(timelineLength, currentPos));
                },
                () => {
                  setIsPlaying(false);
                  setPlayhead(0);
                },
                val
              );
            }
          }}
          className="w-full h-2.5 bg-slate-950 rounded-full appearance-none cursor-pointer accent-blue-500 focus:outline-none"
        />
      </div>

      {/* Quick Marker Cues / Timestamps */}
      <div className="flex justify-between items-center text-[9px] font-mono text-slate-500 px-1 select-none">
        <button
          type="button"
          className="cursor-pointer hover:text-blue-400 transition-colors"
          onClick={() => setPlayhead(0)}
        >
          0.0s (Start)
        </button>
        <button
          type="button"
          className="cursor-pointer hover:text-blue-400 transition-colors"
          onClick={() => setPlayhead(timelineLength * 0.25)}
        >
          {(timelineLength * 0.25).toFixed(1)}s
        </button>
        <button
          type="button"
          className="cursor-pointer hover:text-blue-400 transition-colors"
          onClick={() => setPlayhead(timelineLength * 0.5)}
        >
          {(timelineLength * 0.5).toFixed(1)}s
        </button>
        <button
          type="button"
          className="cursor-pointer hover:text-blue-400 transition-colors"
          onClick={() => setPlayhead(timelineLength * 0.75)}
        >
          {(timelineLength * 0.75).toFixed(1)}s
        </button>
        <button
          type="button"
          className="cursor-pointer hover:text-blue-400 transition-colors"
          onClick={() => setPlayhead(timelineLength)}
        >
          {timelineLength.toFixed(1)}s (End)
        </button>
      </div>
    </div>
  );

  const renderTransportControls = (isDesktop = false) => (
    <div
      id={isDesktop ? "desktop-control-panel-bar" : "control-panel-bar"}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-md shrink-0"
    >
      <div className="flex items-center gap-2">
        <button
          id={isDesktop ? "desktop-transport-play-btn" : "transport-play-btn"}
          onClick={handleTogglePlay}
          className={`p-3 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isPlaying 
              ? "bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md shadow-amber-900/40" 
              : "bg-blue-600 text-white hover:bg-blue-500 shadow-md shadow-blue-900/40"
          }`}
          title={isPlaying ? "Pause Timeline (Space)" : "Play Timeline (Space)"}
        >
          {isPlaying ? <Square size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
        </button>

        <button
          id={isDesktop ? "desktop-transport-stop-btn" : "transport-stop-btn"}
          onClick={handleStop}
          className="p-3 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
          title="Stop & Reset to Start"
        >
          <ListRestart size={18} />
        </button>

        <div className="w-[1px] h-8 bg-slate-800 self-center mx-1"></div>

        <button
          id={isDesktop ? "desktop-history-undo-btn" : "history-undo-btn"}
          onClick={undo}
          disabled={!canUndo}
          title={canUndo ? "Undo last action" : "Nothing to undo"}
          className={`p-3 rounded-full flex items-center justify-center transition-all ${
            canUndo
              ? "bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white cursor-pointer" 
              : "bg-slate-900/50 text-slate-600 cursor-not-allowed"
          }`}
        >
          <Undo2 size={18} />
        </button>

        <button
          id={isDesktop ? "desktop-history-redo-btn" : "history-redo-btn"}
          onClick={redo}
          disabled={!canRedo}
          title={canRedo ? "Redo action" : "Nothing to redo"}
          className={`p-3 rounded-full flex items-center justify-center transition-all ${
            canRedo
              ? "bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white cursor-pointer" 
              : "bg-slate-900/50 text-slate-600 cursor-not-allowed"
          }`}
        >
          <Redo2 size={18} />
        </button>
      </div>

      <div className="flex items-center gap-3">
        {isDesktop && (
          <div className="hidden sm:flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 font-mono text-xs">
            <Clock size={13} className="text-blue-500" />
            <span className="text-blue-400 font-bold">{playhead.toFixed(2)}s</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-400">{timelineLength.toFixed(1)}s</span>
          </div>
        )}
        <div className="text-right flex flex-col items-end">
          <span className="text-[9px] font-mono text-slate-500 tracking-wider uppercase">STATUS</span>
          <span className={`text-xs font-mono font-bold flex items-center gap-1.5 ${isPlaying ? "text-emerald-400 animate-pulse" : "text-blue-400"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isPlaying ? "bg-emerald-400 animate-ping" : "bg-slate-600"}`}></span>
            {isPlaying ? "LIVE PLAYING" : "STANDBY"}
          </span>
        </div>
      </div>
    </div>
  );

  const renderTimeline = (isDesktop = false) => (
    <div id={isDesktop ? "desktop-tracks-timeline-section" : "tracks-timeline-section"} className="bg-slate-900/90 border border-slate-800/80 rounded-2xl p-4 flex flex-col gap-3 shadow-md">
      <div className="flex items-center justify-between border-b border-slate-800/60 pb-2">
        <span className="text-xs font-bold tracking-widest text-slate-400 flex items-center gap-1.5 uppercase font-mono">
          <Activity size={13} className="text-blue-500" />
          TIMELINE TRACK LAYERS ({clips.length})
        </span>
        <span className="text-[10px] text-slate-500 font-mono">Click clip to inspect & trim</span>
      </div>

      {clips.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 flex flex-col gap-2 items-center border border-dashed border-slate-850 rounded-xl bg-slate-950/40">
          <Music size={24} className="text-slate-700" />
          <span>No audio track layers added yet.</span>
          <span className="text-[10px] text-slate-600">Import an audio file or select virtual instruments to begin editing.</span>
        </div>
      ) : (
        <div id={isDesktop ? "desktop-timeline-tracks-scroller" : "timeline-tracks-scroller"} className={`flex flex-col gap-2.5 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 p-1 ${isDesktop ? "max-h-[380px]" : "max-h-56"}`}>
          {clips.map((clip) => {
            const startPct = (clip.startOffset / timelineLength) * 100;
            const durationPct = ((clip.durationInCut / clip.speed) / timelineLength) * 100;
            const isSelected = selectedClipId === clip.id;

            return (
              <div 
                key={clip.id} 
                id={`track-wrapper-${clip.id}`}
                className="relative h-14 bg-slate-950/80 rounded-xl border border-slate-800/60 p-1 overflow-hidden"
              >
                {/* Backdrop track row label */}
                <div className="absolute left-2.5 top-1 right-2.5 flex justify-between items-center text-[8px] font-bold uppercase tracking-wider text-slate-500 select-none z-0">
                  <span className="truncate max-w-[200px]">{clip.name}</span>
                  <span className="font-mono">{((clip.durationInCut / clip.speed)).toFixed(1)}s</span>
                </div>

                {/* Render Clip block */}
                <div
                  id={`clip-block-${clip.id}`}
                  onClick={() => setSelectedClipId(clip.id)}
                  style={{
                    left: `${startPct}%`,
                    width: `${Math.max(10, durationPct)}%`,
                  }}
                  className={`absolute top-5 bottom-1 rounded-lg border flex items-center justify-between px-2 cursor-pointer transition-all z-10 ${
                    isSelected
                      ? "bg-blue-600/30 border-blue-500 shadow-lg shadow-blue-950 text-blue-200"
                      : "bg-slate-800/80 border-slate-700 hover:bg-slate-700/80 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <Music size={11} className={isSelected ? "text-blue-400 animate-pulse" : "text-slate-500"} />
                    <span className="text-[10px] font-semibold truncate">{clip.name}</span>
                  </div>

                  <div className="flex items-center gap-1 text-[9px] font-mono text-slate-500 shrink-0">
                    <span>{clip.speed.toFixed(1)}x</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clip editor operations */}
      {selectedClipDetails && (
        <div id="clip-editing-subpanel" className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl flex flex-col gap-3 font-sans mt-1">
          <div className="flex items-center justify-between border-b border-slate-800/60 pb-2">
            <span className="text-xs font-semibold tracking-wider text-blue-400 truncate uppercase flex items-center gap-1.5">
              <span>⚙️ SELECTED:</span>
              <span className="text-slate-200">{selectedClipDetails.name}</span>
            </span>
            <button
              id="clip-delete-btn"
              onClick={handleDeleteSelected}
              className="text-rose-400 hover:text-rose-300 p-1 flex items-center gap-1 text-xs font-medium cursor-pointer transition-colors"
            >
              <Trash2 size={13} /> Delete Layer
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Slip Position Slider */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                <span>START TIME OFFSET</span>
                <span className="text-blue-400 font-bold">{selectedClipDetails.startOffset.toFixed(1)}s</span>
              </span>
              <input
                id="clip-offset-input-range"
                type="range"
                min="0"
                max={Math.max(8.0, timelineLength - 1.0)}
                step="0.1"
                value={selectedClipDetails.startOffset}
                onMouseDown={takeInteractionSnapshot}
                onTouchStart={takeInteractionSnapshot}
                onMouseUp={commitInteractionSnapshot}
                onTouchEnd={commitInteractionSnapshot}
                onChange={(e) => handleClipOffsetChange(parseFloat(e.target.value))}
                className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
              />
            </div>

            {/* Clip Speed slider */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-slate-400 font-mono flex justify-between">
                <span>SPEED MULTIPLIER</span>
                <span className="text-blue-400 font-bold">{selectedClipDetails.speed.toFixed(2)}x</span>
              </span>
              <input
                id="clip-speed-input-range"
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={selectedClipDetails.speed}
                onMouseDown={takeInteractionSnapshot}
                onTouchStart={takeInteractionSnapshot}
                onMouseUp={commitInteractionSnapshot}
                onTouchEnd={commitInteractionSnapshot}
                onChange={(e) => handleClipSpeedChange(parseFloat(e.target.value))}
                className="w-full accent-blue-500 h-1.5 rounded bg-slate-900 cursor-pointer"
              />
            </div>
          </div>

          {/* Split actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
            <button
              id="clip-split-trigger"
              disabled={playhead <= selectedClipDetails.startOffset || playhead >= (selectedClipDetails.startOffset + selectedClipDetails.durationInCut / selectedClipDetails.speed)}
              onClick={handleSplit}
              className="flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg bg-blue-950/80 text-blue-300 border border-blue-900/60 hover:bg-blue-900/50 flex items-center justify-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <Scissors size={13} /> Split at Playhead ({playhead.toFixed(2)}s)
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderEqualizer = () => (
    <div id="equalizer-settings-container" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4 shadow-md">
      {/* Toggle Title Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Sliders className="text-blue-500" size={16} />
            <span className="text-xs font-bold tracking-widest text-slate-300">GRAPHIC EQUALIZER</span>
          </div>
          {selectedClipDetails ? (
            <span className="text-[10px] font-mono font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 w-fit uppercase">
              🎛️ Layer: {selectedClipDetails.name}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-500">
              Editing default profile
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            id="reset-eq-btn"
            onClick={resetActiveEq}
            title="Reset Equalizer to flat profile"
            className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold tracking-wide border border-slate-700/80 font-mono transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcw size={10} className="text-blue-400" />
            RESET
          </button>
          <label className="relative inline-flex items-center cursor-pointer select-none">
            <input
              id="equalizer-master-toggle"
              type="checkbox"
              checked={activeEq.isEnabled}
              onChange={(e) => {
                const updated = { ...activeEq, isEnabled: e.target.checked };
                updateActiveEq(updated);
              }}
              className="sr-only peer"
            />
            <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white"></div>
            <span className="ml-1.5 text-[9px] font-semibold text-slate-400 uppercase tracking-widest font-mono">
              {activeEq.isEnabled ? "ON" : "OFF"}
            </span>
          </label>
        </div>
      </div>

      {/* 5 bands and sliders */}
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
                <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-0.5 bg-slate-900 border-dashed"></div>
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
                  onChange={(e) => {
                    const updated = { ...activeEq, [key]: parseInt(e.target.value) };
                    updateActiveEq(updated);
                  }}
                  className="h-full vertical-range accent-blue-500 cursor-pointer appearance-none bg-transparent w-full z-10"
                />
              </div>
              <span className="text-[10px] font-mono text-blue-500 font-bold">{val > 0 ? `+${val}` : val}dB</span>
            </div>
          );
        })}
      </div>

      {/* Equalizer sub-settings (Bass boost, Surround sound) */}
      <div id="equalizer-special-modes" className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-800/80">
        <div className="flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-300 tracking-wide">BASS BOOST</span>
            <span className="text-[8px] text-slate-500 font-mono">Thumping sub-bass</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="eq-bassboost-toggle"
              type="checkbox"
              disabled={!activeEq.isEnabled}
              checked={activeEq.isBassBoost}
              onChange={(e) => {
                const updated = { ...activeEq, isBassBoost: e.target.checked };
                updateActiveEq(updated);
              }}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white disabled:opacity-40"></div>
          </label>
        </div>

        <div className="flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-300 tracking-wide">SURROUND</span>
            <span className="text-[8px] text-slate-500 font-mono">Haas wide audio</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="eq-surround-toggle"
              type="checkbox"
              disabled={!activeEq.isEnabled}
              checked={activeEq.isSurroundSound}
              onChange={(e) => {
                const updated = { ...activeEq, isSurroundSound: e.target.checked };
                updateActiveEq(updated);
              }}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white disabled:opacity-40"></div>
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
        <div className="flex items-center gap-2">
          <button
            id="reset-dyn-btn"
            onClick={resetActiveDyn}
            title="Reset dynamic bands to default 1.0x"
            className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold tracking-wide border border-slate-700/80 font-mono transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcw size={10} className="text-blue-400" />
            RESET
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {/* Low Freq Slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-400 font-mono">
            <span>LOW BAND (BASS) Vol</span>
            <span className="text-blue-400 font-bold">{activeDyn.lowFreq.toFixed(2)}x</span>
          </div>
          <input
            id="dynamic-lowfreq-slider"
            type="range"
            min="0.0"
            max="1.5"
            step="0.05"
            value={activeDyn.lowFreq}
            onMouseDown={takeInteractionSnapshot}
            onTouchStart={takeInteractionSnapshot}
            onMouseUp={commitInteractionSnapshot}
            onTouchEnd={commitInteractionSnapshot}
            onChange={(e) => {
              const updated = { ...activeDyn, lowFreq: parseFloat(e.target.value) };
              updateActiveDyn(updated);
            }}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        {/* Med Freq Slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-400 font-mono">
            <span>MID BAND (VOCAL) Vol</span>
            <span className="text-blue-400 font-bold">{activeDyn.medFreq.toFixed(2)}x</span>
          </div>
          <input
            id="dynamic-medfreq-slider"
            type="range"
            min="0.0"
            max="1.5"
            step="0.05"
            value={activeDyn.medFreq}
            onMouseDown={takeInteractionSnapshot}
            onTouchStart={takeInteractionSnapshot}
            onMouseUp={commitInteractionSnapshot}
            onTouchEnd={commitInteractionSnapshot}
            onChange={(e) => {
              const updated = { ...activeDyn, medFreq: parseFloat(e.target.value) };
              updateActiveDyn(updated);
            }}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        {/* High Freq Slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-400 font-mono">
            <span>HIGH BAND (TREBLE) Vol</span>
            <span className="text-blue-400 font-bold">{activeDyn.highFreq.toFixed(2)}x</span>
          </div>
          <input
            id="dynamic-highfreq-slider"
            type="range"
            min="0.0"
            max="1.5"
            step="0.05"
            value={activeDyn.highFreq}
            onMouseDown={takeInteractionSnapshot}
            onTouchStart={takeInteractionSnapshot}
            onMouseUp={commitInteractionSnapshot}
            onTouchEnd={commitInteractionSnapshot}
            onChange={(e) => {
              const updated = { ...activeDyn, highFreq: parseFloat(e.target.value) };
              updateActiveDyn(updated);
            }}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>
      </div>
    </div>
  );

  const renderVoiceSettings = () => (
    <div id="voice-settings-container" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4 shadow-md">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Mic className="text-blue-500 animate-pulse" size={16} />
            <span className="text-xs font-bold tracking-widest text-slate-300 uppercase">VOCAL & VOICE SETTINGS</span>
          </div>
          {selectedClipDetails ? (
            <span className="text-[10px] font-mono font-semibold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20 w-fit uppercase">
              🎤 Layer: {selectedClipDetails.name}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-500">
              Editing default profile
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            id="reset-voice-btn"
            onClick={resetActiveVoice}
            title="Reset voice settings to bypassed neutral"
            className="px-2 py-1 flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold tracking-wide border border-slate-700/80 font-mono transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcw size={10} className="text-blue-400" />
            RESET
          </button>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="voice-master-toggle"
              type="checkbox"
              checked={activeVoice.isEnabled}
              onChange={(e) => {
                const updated = { ...activeVoice, isEnabled: e.target.checked };
                updateActiveVoice(updated);
              }}
              className="sr-only peer"
            />
            <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white transition-all"></div>
          </label>
        </div>
      </div>

      <div id="voice-settings-controls" className={`flex flex-col gap-3.5 transition-all duration-300 ${activeVoice.isEnabled ? "opacity-100" : "opacity-35 pointer-events-none"}`}>
        {/* 10 Voice Filter selection list */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] text-slate-400 font-bold tracking-widest font-mono uppercase">Vocal Tone Voice Filter</label>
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
              { id: "harmony", label: "Doubler Harmony" }
            ].map((filt) => (
              <button
                key={filt.id}
                type="button"
                onClick={() => {
                  const updated = { ...activeVoice, filterType: filt.id };
                  updateActiveVoice(updated);
                }}
                className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-bold tracking-wide transition-all duration-150 text-left flex items-center justify-between cursor-pointer ${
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

        {/* Reverb Slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] font-bold text-slate-400 font-mono uppercase">
            <span>Singing Reverb Amount</span>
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
            onChange={(e) => {
              const updated = { ...activeVoice, reverbAmount: parseInt(e.target.value) };
              updateActiveVoice(updated);
            }}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        {/* Echo feedback level slider */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] font-bold text-slate-400 font-mono uppercase">
            <span>Spatial Echo Feedback</span>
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
            onChange={(e) => {
              const updated = { ...activeVoice, echoLevel: parseInt(e.target.value) };
              updateActiveVoice(updated);
            }}
            className="w-full accent-blue-500 h-1.5 rounded cursor-pointer appearance-none bg-slate-950"
          />
        </div>

        {/* Special mode toggles */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-300 tracking-wide">NOISE GATE</span>
              <span className="text-[8px] text-slate-500 font-mono">Hum canceler</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id="voice-noise-cancel-toggle"
                type="checkbox"
                checked={activeVoice.noiseCancellation}
                onChange={(e) => {
                  const updated = { ...activeVoice, noiseCancellation: e.target.checked };
                  updateActiveVoice(updated);
                }}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white transition-all"></div>
            </label>
          </div>

          <div className="flex items-center justify-between bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-300 tracking-wide">ENHANCE</span>
              <span className="text-[8px] text-slate-500 font-mono">Vocal compressor</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id="voice-enhance-toggle"
                type="checkbox"
                checked={activeVoice.vocalEnhancement}
                onChange={(e) => {
                  const updated = { ...activeVoice, vocalEnhancement: e.target.checked };
                  updateActiveVoice(updated);
                }}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white transition-all"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div id="editor-view-container" className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden relative">
      {/* Hidden file upload inputs usable from both mobile and desktop */}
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

      {/* ========================================================= */}
      {/* DESKTOP WORKSTATION LAYOUT (lg: 1024px and above)        */}
      {/* ========================================================= */}
      <div className="hidden lg:flex flex-col flex-1 h-full overflow-hidden">
        {/* Top Header Deck */}
        <div className="bg-slate-900 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between gap-6 shrink-0 shadow-md">
          {/* Left: Studio branding & project session info */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Activity size={17} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-200 tracking-wider font-mono uppercase">
                STUDIO MASTER WORKSTATION
              </span>
              <span className="text-[10px] text-slate-500 font-mono">
                Multitrack DAW & Real-time DSP Engine
              </span>
            </div>
          </div>

          {/* Center telemetry and playhead timer readout */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono shadow-inner">
              <Clock size={13} className="text-blue-500" />
              <span className="text-blue-400 font-bold">{playhead.toFixed(2)}s</span>
              <span className="text-slate-600">/</span>
              <span className="text-slate-400">{timelineLength.toFixed(1)}s</span>
            </div>

            <div className="flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono">
              <span className="text-slate-500 text-[10px] tracking-wider uppercase">STATUS:</span>
              <span className={isPlaying ? "text-emerald-400 font-bold animate-pulse" : "text-slate-400"}>
                {isPlaying ? "LIVE PLAYING" : "STANDBY"}
              </span>
            </div>

            <div className="hidden xl:flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono">
              <span className="text-slate-500 text-[10px] tracking-wider uppercase">ACTIVE TRACKS:</span>
              <span className="text-blue-400 font-bold">{clips.length}</span>
            </div>
          </div>

          {/* Right Action: Finalize */}
          <div className="flex items-center gap-3">
            <button
              id="desktop-editor-finalize-trigger"
              onClick={onFinalize}
              className="py-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold tracking-wider text-xs flex items-center gap-2 shadow-lg shadow-blue-900/50 hover:shadow-blue-500/30 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Maximize2 size={14} />
              <span>FINALIZE & MASTER</span>
            </button>
          </div>
        </div>

        {/* 3-Column Studio Workstation Body */}
        <div className="flex-1 flex flex-row overflow-hidden min-h-0 divide-x divide-slate-800/80">
          {/* Left Column: Sound Sources & Instruments Rack */}
          <div className="w-80 flex flex-col p-4 gap-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 bg-slate-950/80 shrink-0">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-bold tracking-widest text-slate-400 uppercase font-mono">
                SOUND & INSTRUMENTS
              </span>
              <span className="text-[10px] text-blue-400 font-mono font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                {clips.length} active
              </span>
            </div>
            {renderSources(true)}
          </div>

          {/* Center Column: Multi-Track Timeline & Waveform */}
          <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 bg-slate-950">
            {/* Dynamic Deviation Analyzer */}
            <WaveformVisualizer analyser={engine.getAnalyser()} isPlaying={isPlaying} />
            {/* SCRUB TIMELINE PLAYHEAD placed under DYNAMIC DEVIATION ANALYZER */}
            {renderPlayheadScrubber(true)}
            {/* Play, Stop, Undo, and Redo buttons under SCRUB TIMELINE PLAYHEAD */}
            {renderTransportControls(true)}
            {/* Timeline track layers placed under Play, Stop, Undo, Redo buttons */}
            {renderTimeline(true)}
          </div>

          {/* Right Column: Audio DSP Rack (Equalizer, Dynamics, Voice) */}
          <div className="w-96 flex flex-col p-4 gap-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 bg-slate-950/80 shrink-0">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-bold tracking-widest text-slate-400 uppercase font-mono">
                DSP MASTERING RACK
              </span>
              {/* Quick Filter tabs */}
              <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
                <button
                  onClick={() => setDesktopRackTab("all")}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${desktopRackTab === "all" ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"}`}
                >
                  All
                </button>
                <button
                  onClick={() => setDesktopRackTab("eq")}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${desktopRackTab === "eq" ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"}`}
                >
                  EQ
                </button>
                <button
                  onClick={() => setDesktopRackTab("dynamic")}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${desktopRackTab === "dynamic" ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"}`}
                >
                  Dyn
                </button>
                <button
                  onClick={() => setDesktopRackTab("voice")}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${desktopRackTab === "voice" ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"}`}
                >
                  Voice
                </button>
              </div>
            </div>

            {(desktopRackTab === "all" || desktopRackTab === "eq") && renderEqualizer()}
            {(desktopRackTab === "all" || desktopRackTab === "dynamic") && renderDynamicAudio()}
            {(desktopRackTab === "all" || desktopRackTab === "voice") && renderVoiceSettings()}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MOBILE COMPACT VIEW (< lg: mobile phones and small tabs) */}
      {/* ========================================================= */}
      <div className="lg:hidden flex-1 flex flex-col p-4 gap-4 bg-slate-950 pb-24 justify-start overflow-y-auto">
        {/* Waveform Realtime Visualizer */}
        <WaveformVisualizer analyser={engine.getAnalyser()} isPlaying={isPlaying} />

        {/* SCRUB TIMELINE PLAYHEAD placed under DYNAMIC DEVIATION ANALYZER */}
        {renderPlayheadScrubber(false)}

        {/* Play, Stop, Undo, and Redo buttons under SCRUB TIMELINE PLAYHEAD */}
        {renderTransportControls(false)}

        {/* Timeline Tracks Section */}
        {renderTimeline(false)}

        {/* Add elements / uploads */}
        {renderSources(false)}

        {/* Equalizer */}
        {renderEqualizer()}

        {/* Dynamic Audio */}
        {renderDynamicAudio()}

        {/* Vocal & Voice Settings */}
        {renderVoiceSettings()}

        {/* Mobile Finalize Button Bar */}
        <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent p-4 flex justify-center z-45">
          <button
            id="editor-finalize-trigger"
            onClick={onFinalize}
            className="w-full max-w-[390px] py-3.5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/50 hover:shadow-blue-500/30 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Maximize2 size={16} />
            FINALIZE
          </button>
        </div>
      </div>

      {/* Global Synthesizing Progress Modal */}
      {isSynthesizing && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-6 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center max-w-xs flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs font-semibold text-slate-200">Synthesizing audio samples and preparing master timeline elements...</p>
          </div>
        </div>
      )}

      {/* Global Custom Instruments Board Modal */}
      {isCustomInstrumentsOpen && (
        <CustomInstrumentsBoard
          audioContext={engine.getContext()}
          externalAnalyser={engine.getAnalyser()}
          onAddRecordedClip={(newClip) => {
            setSavedCustomInstruments((prev) => [...prev, newClip]);
          }}
          onClose={() => {
            if (isCustomInstrumentsOpen) {
              setIsCustomInstrumentsOpen(false);
              window.history.back();
            }
          }}
        />
      )}
    </div>
  );
};

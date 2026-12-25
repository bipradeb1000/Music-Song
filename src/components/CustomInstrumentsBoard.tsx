import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Check,
  X,
  Radio,
  Zap,
  CornerRightDown,
  Info,
  Sliders,
  Activity,
  Search,
  Layers,
  Drum,
  Sparkles,
  Grid3X3,
} from "lucide-react";
import { AudioClip } from "../types";
import {
  CustomInstrument,
  INSTRUMENTS_LIST,
  KEYBOARD_KEYS,
  STRING_FRETS,
  ScalePreset,
  AcousticSpacePreset,
  HarmonicBoosterPreset,
  SynthOptions,
  getNoteFrequencyWithScale,
  getPercussionPadsForInstrument,
  getInstrumentDecayFactor,
  synthesizeInstrumentNote,
  synthesizePercussionHit,
} from "../utils/instrumentSynth";

interface RecordedNote {
  pitch: number;
  name: string;
  percType?: string;
  time: number;
  duration: number;
  instrumentId: string;
}

interface CustomInstrumentsBoardProps {
  audioContext: AudioContext;
  onAddRecordedClip: (clip: AudioClip, addDirectlyToTimeline?: boolean) => void;
  onClose: () => void;
  externalAnalyser?: AnalyserNode | null;
  synthDestination?: AudioNode | null;
  onAddProgress?: (percent: number | null, label?: string) => void;
}

const TOTAL_WHITE_KEYS = KEYBOARD_KEYS.filter((k) => !k.isBlack).length;
const KEYBOARD_LAYOUT = KEYBOARD_KEYS.map((keyboardKey, keyIdx) => ({
  ...keyboardKey,
  keyIdx,
  leftPct: keyboardKey.isBlack
    ? (KEYBOARD_KEYS.slice(0, keyIdx).filter((k) => !k.isBlack).length / TOTAL_WHITE_KEYS) * 100
    : 0,
}));

const SEQ_ROWS = [
  { label: "Bass / Ghe", percType: "ghe", color: "bg-rose-500" },
  { label: "Snare / Ta", percType: "ta", color: "bg-amber-500" },
  { label: "Hat / Rim", percType: "808_hat", color: "bg-sky-400" },
  { label: "Clap / Dha", percType: "dha", color: "bg-emerald-400" },
];

export const CustomInstrumentsBoard: React.FC<CustomInstrumentsBoardProps> = ({
  audioContext,
  onAddRecordedClip,
  onClose,
  externalAnalyser,
  synthDestination,
  onAddProgress,
}) => {
  const [selectedInst, setSelectedInst] = useState<CustomInstrument | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [octaveShift, setOctaveShift] = useState<number>(0);
  const [playMode, setPlayMode] = useState<"single" | "chord" | "arp" | "octave">("single");
  const [sustainPedal, setSustainPedal] = useState<boolean>(false);
  const [stereoChorus, setStereoChorus] = useState<boolean>(true);
  const [showSargam, setShowSargam] = useState<boolean>(true);
  const [isStudioPanelExpanded, setIsStudioPanelExpanded] = useState<boolean>(false);
  const [boardNotice, setBoardNotice] = useState<string | null>(null);
  const isPointerDownRef = useRef(false);
  const keyElementRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const keyFlashTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Percussion 16-Step Sequencer state
  const [showSequencer, setShowSequencer] = useState<boolean>(false);
  const [seqBpm, setSeqBpm] = useState<number>(115);
  const [seqGrid, setSeqGrid] = useState<boolean[][]>(() => [
    [true, false, false, false, false, false, true, false, true, false, false, false, false, false, false, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, true],
    [false, false, false, false, false, false, false, false, false, false, true, false, false, false, false, false],
  ]);
  const [seqCurrentStep, setSeqCurrentStep] = useState<number>(-1);
  const [isSeqPlaying, setIsSeqPlaying] = useState<boolean>(false);
  const seqTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Recording & Playback State
  const [isRecording, setIsRecording] = useState(false);
  const [recordedNotes, setRecordedNotes] = useState<RecordedNote[]>([]);
  const [isPlayingBack, setIsPlayingBack] = useState(false);
  const [isPlaybackPaused, setIsPlaybackPaused] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [isAddingProgress, setIsAddingProgress] = useState(false);
  const [addPercentage, setAddPercentage] = useState(0);
  const [quantizeRecording, setQuantizeRecording] = useState(false);

  const recordingStartTimeRef = useRef<number | null>(null);
  const recordingPauseTimeRef = useRef<number | null>(null);
  const totalPausedDurationRef = useRef<number>(0);
  const playbackTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const activeOscillatorsRef = useRef<(() => void)[]>([]);
  const playbackTimeStartRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(0);
  const addIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Master Effects State
  const [acousticSpace, setAcousticSpace] = useState<AcousticSpacePreset>("concert");
  const [pitchScalePreset, setPitchScalePreset] = useState<ScalePreset>("chromatic");
  const [synthReleaseMult, setSynthReleaseMult] = useState<number>(1.2);
  const [harmonicBooster, setHarmonicBooster] = useState<HarmonicBoosterPreset>("sparkles");
  const [vibratoRate, setVibratoRate] = useState<number>(6.0);

  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastNoteTriggerMsRef = useRef<Record<string, number>>({});

  const synthOptions: SynthOptions = {
    acousticSpace,
    harmonicBooster,
    synthReleaseMult,
    vibratoRate,
    stereoChorus,
  };

  useEffect(() => {
    const up = () => {
      isPointerDownRef.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", up);
      Object.values(keyFlashTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (selectedInst) {
      window.history.pushState({ view: "instrument_detail", instrumentId: selectedInst.id }, "");
    }
  }, [selectedInst]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (selectedInst && (!state || state.view !== "instrument_detail")) {
        setSelectedInst(null);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [selectedInst]);

  useEffect(() => {
    if (!boardNotice) return;
    const t = setTimeout(() => setBoardNotice(null), 3200);
    return () => clearTimeout(t);
  }, [boardNotice]);

  // Live Oscilloscope Renderer (runs ONLY when FX panel is expanded — zero hidden GPU/CPU overhead)
  useEffect(() => {
    if (!selectedInst || !isStudioPanelExpanded) return;
    let animationId: number;
    const canvas = canvasRef.current;
    let reusableArray: Uint8Array | null = null;

    const draw = () => {
      animationId = requestAnimationFrame(draw);
      const analyser = analyserRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (!analyser) {
        ctx.fillStyle = "rgba(10, 15, 30, 0.4)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#475569";
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
        return;
      }

      const bufferLength = analyser.frequencyBinCount;
      if (!reusableArray || reusableArray.length !== bufferLength) {
        reusableArray = new Uint8Array(bufferLength);
      }
      analyser.getByteTimeDomainData(reusableArray);

      ctx.fillStyle = "rgba(10, 15, 30, 0.4)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 2.25;
      ctx.strokeStyle = "#38bdf8";
      ctx.beginPath();

      const sliceWidth = canvas.width / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = reusableArray[i] / 128.0;
        const y = (v * canvas.height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();
    };

    draw();
    return () => cancelAnimationFrame(animationId);
  }, [selectedInst, isStudioPanelExpanded, audioContext]);

  useEffect(() => {
    if (externalAnalyser) {
      analyserRef.current = externalAnalyser;
    } else if (audioContext && !analyserRef.current) {
      try {
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        analyser.connect(audioContext.destination);
        analyserRef.current = analyser;
      } catch {}
    }
  }, [audioContext, externalAnalyser]);

  // Sample-accurate Web Audio Lookahead 16-Step Sequencer
  const seqGridRef = useRef(seqGrid);
  seqGridRef.current = seqGrid;
  const seqOptsRef = useRef(synthOptions);
  seqOptsRef.current = synthOptions;
  const soundDestRef = useRef<AudioNode | null>(null);
  soundDestRef.current = synthDestination || analyserRef.current || null;

  useEffect(() => {
    if (seqTimerRef.current) {
      clearInterval(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    if (!isSeqPlaying || !selectedInst || selectedInst.category !== "percussion") {
      setSeqCurrentStep(-1);
      return;
    }

    if (audioContext.state === "suspended") audioContext.resume();
    let step = 0;
    let nextNoteTime = audioContext.currentTime + 0.03;
    const stepDurationSec = 60 / seqBpm / 4;
    const uiTimers: ReturnType<typeof setTimeout>[] = [];

    const scheduler = () => {
      const lookaheadEnd = audioContext.currentTime + 0.11;
      while (nextNoteTime < lookaheadEnd) {
        const scheduledStep = step;
        const scheduledAt = nextNoteTime;
        const grid = seqGridRef.current;

        SEQ_ROWS.forEach((row, rIdx) => {
          if (grid[rIdx]?.[scheduledStep]) {
            synthesizePercussionHit(
              audioContext,
              row.percType,
              selectedInst.id,
              seqOptsRef.current,
              soundDestRef.current,
              scheduledAt
            );
          }
        });

        const uiDelayMs = Math.max(0, (scheduledAt - audioContext.currentTime) * 1000);
        const uiTimer = setTimeout(() => setSeqCurrentStep(scheduledStep), uiDelayMs);
        uiTimers.push(uiTimer);
        if (uiTimers.length > 32) uiTimers.shift();

        nextNoteTime += stepDurationSec;
        step = (step + 1) % 16;
      }
    };

    scheduler();
    seqTimerRef.current = setInterval(scheduler, 25);
    return () => {
      if (seqTimerRef.current) clearInterval(seqTimerRef.current);
      uiTimers.forEach(clearTimeout);
    };
  }, [isSeqPlaying, seqBpm, selectedInst, audioContext]);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (seqTimerRef.current) clearInterval(seqTimerRef.current);
      if (addIntervalRef.current) clearInterval(addIntervalRef.current);
    };
  }, []);

  const getNoteFreq = (note: string) => getNoteFrequencyWithScale(note, octaveShift, pitchScalePreset);

  // Refs for keyboard hotkeys
  const triggerKeyRef = useRef<(name: string, freqOrPerc: number | string, percType?: string) => void>(() => {});
  const getFreqRef = useRef<(note: string) => number>(() => 440);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedInst) return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT") return;
      if (e.repeat) return;

      const key = e.key.toUpperCase();
      if (selectedInst.category === "percussion") {
        const pads = getPercussionPadsForInstrument(selectedInst.id);
        const pad = pads.find((p) => p.hotkey === key);
        if (pad) {
          e.preventDefault();
          triggerKeyRef.current(pad.name, pad.type, pad.type);
        }
      } else if (selectedInst.category === "strings") {
        const str = STRING_FRETS.find((s) => s.hotkey === key);
        if (str) {
          e.preventDefault();
          triggerKeyRef.current(str.note, getFreqRef.current(str.note) * str.mult);
        }
        const matchKey = KEYBOARD_KEYS.find((k) => k.hotkey === key);
        if (matchKey) {
          e.preventDefault();
          triggerKeyRef.current(matchKey.keyName, getFreqRef.current(matchKey.keyName));
        }
      } else {
        const matchKey = KEYBOARD_KEYS.find((k) => k.hotkey === key);
        if (matchKey) {
          e.preventDefault();
          triggerKeyRef.current(matchKey.keyName, getFreqRef.current(matchKey.keyName));
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedInst]);

  const flashKeyElement = (noteName: string) => {
    const el = keyElementRefs.current[noteName];
    if (!el) return;
    el.setAttribute("data-flash", "true");
    const prevTimer = keyFlashTimersRef.current[noteName];
    if (prevTimer) clearTimeout(prevTimer);
    keyFlashTimersRef.current[noteName] = setTimeout(() => {
      el.removeAttribute("data-flash");
      delete keyFlashTimersRef.current[noteName];
    }, 140);
  };

  const playAndRecordNote = (noteName: string, frequencyOrPercType: number | string, percType?: string) => {
    if (!selectedInst) return;
    if (audioContext.state !== "running") audioContext.resume();

    // Prevent rapid-fire duplicate re-triggers within 35ms on touch/pointer swipes
    const nowMs = performance.now();
    const lastMs = lastNoteTriggerMsRef.current[noteName] || 0;
    if (nowMs - lastMs < 35) return;
    lastNoteTriggerMsRef.current[noteName] = nowMs;

    flashKeyElement(noteName);

    const feedbackNode = soundDestRef.current || synthDestination || analyserRef.current || null;
    const sustainScale = sustainPedal ? 1.85 : 1.0;

    const captureNote = (label: string, pitchVal: number, offsetDeltaSec: number, pType?: string) => {
      if (!isRecording || isRecordingPaused) return;
      const now = audioContext.currentTime;
      const startTs = recordingStartTimeRef.current ?? now;
      let timeOffset = Math.max(0.0, now - startTs - totalPausedDurationRef.current + offsetDeltaSec);
      if (quantizeRecording) {
        const gridStep = 60 / seqBpm / 4; // 16th note snap
        timeOffset = Math.round(timeOffset / gridStep) * gridStep;
      }
      setRecordedNotes((prev) => [
        ...prev,
        {
          pitch: pitchVal,
          name: label,
          percType: pType,
          time: timeOffset,
          duration: (selectedInst.category === "percussion" ? 0.6 : 0.9) * sustainScale,
          instrumentId: selectedInst.id,
        },
      ]);
    };

    if (selectedInst.category === "percussion" && typeof frequencyOrPercType === "string") {
      const pType = percType || frequencyOrPercType;
      synthesizePercussionHit(audioContext, pType, selectedInst.id, synthOptions, feedbackNode);
      captureNote(noteName, 0, 0, pType);
      return;
    }

    if (typeof frequencyOrPercType === "number") {
      if (playMode === "single") {
        synthesizeInstrumentNote(audioContext, frequencyOrPercType, selectedInst.id, synthOptions, feedbackNode, undefined, sustainScale);
        captureNote(noteName, frequencyOrPercType, 0);
      } else if (playMode === "octave") {
        // 5ms micro-voicing prevents exact phase-locked transient summation spike
        [1, 2].forEach((m, idx) => {
          const f = frequencyOrPercType * m;
          const delay = idx * 0.005;
          synthesizeInstrumentNote(audioContext, f, selectedInst.id, synthOptions, feedbackNode, audioContext.currentTime + 0.005 + delay, sustainScale);
          captureNote(`${noteName}${idx === 1 ? "+Oct" : ""}`, f, delay);
        });
      } else if (playMode === "chord") {
        const ratios = [1, 1.25992, 1.49831];
        ratios.forEach((r, idx) => {
          const f = frequencyOrPercType * r;
          const delay = idx * 0.006;
          synthesizeInstrumentNote(audioContext, f, selectedInst.id, synthOptions, feedbackNode, audioContext.currentTime + 0.005 + delay, sustainScale);
          captureNote(`${noteName}${idx === 0 ? "" : idx === 1 ? "+3" : "+5"}`, f, delay);
        });
      } else {
        const ratios = [1, 1.25992, 1.49831];
        ratios.forEach((r, idx) => {
          const f = frequencyOrPercType * r;
          const delay = idx * 0.085;
          synthesizeInstrumentNote(audioContext, f, selectedInst.id, synthOptions, feedbackNode, audioContext.currentTime + 0.005 + delay, sustainScale);
          captureNote(`${noteName}-arp${idx + 1}`, f, delay);
        });
      }
    }
  };

  triggerKeyRef.current = playAndRecordNote;
  getFreqRef.current = getNoteFreq;

  const handleStrumStrings = () => {
    if (!selectedInst) return;
    if (audioContext.state === "suspended") audioContext.resume();
    const sustainScale = sustainPedal ? 1.85 : 1.0;
    const dest = soundDestRef.current || synthDestination || analyserRef.current || null;
    STRING_FRETS.forEach((str, idx) => {
      const f = getNoteFreq(str.note) * str.mult;
      const delay = idx * 0.05;
      synthesizeInstrumentNote(audioContext, f, selectedInst.id, synthOptions, dest, audioContext.currentTime + delay, sustainScale);
      if (isRecording && !isRecordingPaused) {
        const now = audioContext.currentTime;
        const startTs = recordingStartTimeRef.current ?? now;
        const tOffset = Math.max(0, now - startTs - totalPausedDurationRef.current + delay);
        setRecordedNotes((prev) => [
          ...prev,
          { pitch: f, name: str.note, time: tOffset, duration: 1.0 * sustainScale, instrumentId: selectedInst.id },
        ]);
      }
    });
  };

  const handleLoadSequencerToRecorder = () => {
    if (!selectedInst) return;
    const stepDur = 60 / seqBpm / 4;
    const notes: RecordedNote[] = [];
    for (let s = 0; s < 16; s++) {
      SEQ_ROWS.forEach((row, rIdx) => {
        if (seqGrid[rIdx]?.[s]) {
          notes.push({
            pitch: 0,
            name: row.label,
            percType: row.percType,
            time: Number((s * stepDur).toFixed(3)),
            duration: 0.5,
            instrumentId: selectedInst.id,
          });
        }
      });
    }
    if (notes.length === 0) {
      setBoardNotice("Enable at least one step in the sequencer grid first.");
      return;
    }
    setRecordedNotes(notes);
    setBoardNotice(`Captured ${notes.length} sequencer hits (${(16 * stepDur).toFixed(1)}s loop). Click Add to Timeline!`);
  };

  const handleGenerateBeatPattern = (style: "teentaal" | "bhangra" | "trap808") => {
    if (!selectedInst) return;
    const step = style === "trap808" ? 0.22 : style === "bhangra" ? 0.24 : 0.26;
    const pattern: { stepIdx: number; percType: string; name: string }[] =
      style === "teentaal"
        ? [
            { stepIdx: 0, percType: "dha", name: "Dha" },
            { stepIdx: 2, percType: "ghe", name: "Ghe" },
            { stepIdx: 3, percType: "ta", name: "Ta" },
            { stepIdx: 4, percType: "dha", name: "Dha" },
            { stepIdx: 6, percType: "tin", name: "Tin" },
            { stepIdx: 7, percType: "ta", name: "Ta" },
            { stepIdx: 8, percType: "dha", name: "Dha" },
            { stepIdx: 10, percType: "ghe", name: "Ghe" },
            { stepIdx: 12, percType: "tin", name: "Tin" },
            { stepIdx: 14, percType: "ta", name: "Ta" },
            { stepIdx: 15, percType: "shaker", name: "Shake" },
          ]
        : style === "bhangra"
          ? [
              { stepIdx: 0, percType: "dhol_low", name: "Boom" },
              { stepIdx: 1, percType: "dhol_high", name: "Tak" },
              { stepIdx: 3, percType: "dhol_low", name: "Boom" },
              { stepIdx: 4, percType: "dhol_high", name: "Tak" },
              { stepIdx: 6, percType: "dhol_low", name: "Boom" },
              { stepIdx: 7, percType: "dhol_high", name: "Tak" },
              { stepIdx: 8, percType: "dhol_low", name: "Boom" },
              { stepIdx: 10, percType: "808_clap", name: "Clap" },
              { stepIdx: 12, percType: "dhol_low", name: "Boom" },
              { stepIdx: 14, percType: "dhol_high", name: "Tak" },
            ]
          : [
              { stepIdx: 0, percType: "808_kick", name: "Kick" },
              { stepIdx: 2, percType: "808_hat", name: "Hat" },
              { stepIdx: 4, percType: "808_snare", name: "Snare" },
              { stepIdx: 5, percType: "808_hat", name: "Hat" },
              { stepIdx: 6, percType: "808_kick", name: "Kick" },
              { stepIdx: 8, percType: "808_hat", name: "Hat" },
              { stepIdx: 10, percType: "808_kick", name: "Kick" },
              { stepIdx: 12, percType: "808_clap", name: "Clap" },
              { stepIdx: 14, percType: "808_hat", name: "Hat" },
              { stepIdx: 15, percType: "808_hat", name: "Hat" },
            ];

    const notes: RecordedNote[] = pattern.map((p) => ({
      pitch: 0,
      name: p.name,
      percType: p.percType,
      time: Number((p.stepIdx * step).toFixed(2)),
      duration: 0.5,
      instrumentId: selectedInst.id,
    }));
    setRecordedNotes(notes);
    setBoardNotice(`Loaded ${style.toUpperCase()} groove (${notes.length} hits). Press Listen Play or Add to Timeline!`);
  };

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      setIsRecordingPaused(false);
    } else {
      stopPlayback();
      setRecordedNotes([]);
      recordingStartTimeRef.current = audioContext.currentTime;
      setIsRecording(true);
      setIsRecordingPaused(false);
      totalPausedDurationRef.current = 0;
      recordingPauseTimeRef.current = null;
    }
  };

  const pauseRecording = () => {
    if (!isRecording) return;
    if (isRecordingPaused) {
      if (recordingPauseTimeRef.current !== null) {
        totalPausedDurationRef.current += audioContext.currentTime - recordingPauseTimeRef.current;
      }
      setIsRecordingPaused(false);
      recordingPauseTimeRef.current = null;
    } else {
      recordingPauseTimeRef.current = audioContext.currentTime;
      setIsRecordingPaused(true);
    }
  };

  const restartRecording = () => {
    stopPlayback();
    setRecordedNotes([]);
    recordingStartTimeRef.current = audioContext.currentTime;
    setIsRecording(true);
    setIsRecordingPaused(false);
    totalPausedDurationRef.current = 0;
    recordingPauseTimeRef.current = null;
  };

  const startPlayback = (resumeFromTime?: number) => {
    if (recordedNotes.length === 0) return;
    stopPlayback();
    if (audioContext.state === "suspended") audioContext.resume();

    setIsPlayingBack(true);
    setIsPlaybackPaused(false);

    const minTime = Math.min(...recordedNotes.map((n) => n.time));
    const normalizedNotes = recordedNotes.map((n) => ({ ...n, time: Math.max(0, n.time - minTime) }));
    const startTimeOffset = resumeFromTime || 0;
    playbackTimeStartRef.current = Date.now() - startTimeOffset * 1000;
    pausedTimeRef.current = startTimeOffset;

    const maxDuration = Math.max(...normalizedNotes.map((n) => n.time + n.duration)) || 2.0;
    const remainingTime = Math.max(0.2, maxDuration - startTimeOffset);

    const baseAudioTime = audioContext.currentTime + 0.02;
    const feedNode = soundDestRef.current || synthDestination || analyserRef.current || null;
    normalizedNotes.forEach((note) => {
      if (note.time >= startTimeOffset) {
        const scheduledAt = baseAudioTime + (note.time - startTimeOffset);
        let stopFn: () => void = () => {};
        if (note.percType) {
          stopFn = synthesizePercussionHit(audioContext, note.percType, note.instrumentId, synthOptions, feedNode, scheduledAt);
        } else {
          stopFn = synthesizeInstrumentNote(audioContext, note.pitch, note.instrumentId, synthOptions, feedNode, scheduledAt);
        }
        activeOscillatorsRef.current.push(stopFn);
      }
    });

    const finalTimer = setTimeout(() => {
      setIsPlayingBack(false);
      setIsPlaybackPaused(false);
      pausedTimeRef.current = 0;
    }, remainingTime * 1000 + 200);
    playbackTimersRef.current.push(finalTimer);
  };

  const pausePlayback = () => {
    if (!isPlayingBack || isPlaybackPaused) return;
    playbackTimersRef.current.forEach(clearTimeout);
    playbackTimersRef.current = [];
    activeOscillatorsRef.current.forEach((stop) => stop());
    activeOscillatorsRef.current = [];
    pausedTimeRef.current = (Date.now() - playbackTimeStartRef.current) / 1000;
    setIsPlayingBack(false);
    setIsPlaybackPaused(true);
  };

  const stopPlayback = () => {
    playbackTimersRef.current.forEach(clearTimeout);
    playbackTimersRef.current = [];
    activeOscillatorsRef.current.forEach((stop) => stop());
    activeOscillatorsRef.current = [];
    setIsPlayingBack(false);
    setIsPlaybackPaused(false);
    pausedTimeRef.current = 0;
  };

  const addRecordedProjectTrack = async (addToTimeline: boolean = true) => {
    if (recordedNotes.length === 0) {
      setBoardNotice("Play or record some notes first before adding.");
      return;
    }
    if (isAddingProgress) return;

    stopPlayback();
    setIsSeqPlaying(false);
    setIsAddingProgress(true);
    setAddPercentage(0);
    if (addToTimeline) onAddProgress?.(0, "Rendering");

    const minNoteTime = Math.min(...recordedNotes.map((n) => n.time));
    const trimmedNotes = recordedNotes.map((n) => ({
      ...n,
      time: Math.max(0.02, n.time - minNoteTime + 0.02),
    }));

    const tailSeconds = selectedInst ? getInstrumentDecayFactor(selectedInst.id) * (synthReleaseMult / 1.2) + 0.8 : 1.5;
    const rawEnd = Math.max(...trimmedNotes.map((n) => n.time + n.duration));
    const sequenceDuration = Math.min(180.0, Math.max(2.0, rawEnd + Math.min(2.5, tailSeconds * 0.6)));

    const sampleRate = 44100;
    // @ts-ignore
    const OfflineCtxClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const offlineCtx = new OfflineCtxClass(2, Math.max(1, Math.ceil(sampleRate * sequenceDuration)), sampleRate);

    const totalNotes = Math.max(1, trimmedNotes.length);
    trimmedNotes.forEach((note, idx) => {
      if (note.percType) {
        synthesizePercussionHit(offlineCtx, note.percType, note.instrumentId, synthOptions, null, note.time);
      } else {
        synthesizeInstrumentNote(offlineCtx, note.pitch, note.instrumentId, synthOptions, null, note.time);
      }
      if (idx % 12 === 0 || idx === totalNotes - 1) {
        const prepPct = Math.round(((idx + 1) / totalNotes) * 35);
        setAddPercentage(prepPct);
        if (addToTimeline) onAddProgress?.(prepPct, "Preparing");
      }
    });

    const totalSteps = 10;
    let currentStep = 0;
    if (addIntervalRef.current) clearInterval(addIntervalRef.current);
    const intervalId = setInterval(async () => {
      currentStep++;
      const pct = Math.min(92, Math.round(35 + (currentStep / totalSteps) * 57));
      setAddPercentage(pct);
      if (addToTimeline) onAddProgress?.(pct, "Rendering");

      if (currentStep >= totalSteps) {
        clearInterval(intervalId);
        addIntervalRef.current = null;
        try {
          const renderedBuffer = await offlineCtx.startRendering();
          setAddPercentage(100);
          if (addToTimeline) onAddProgress?.(100, "Added");
          const newClip: AudioClip = {
            id: `custom-inst-${Date.now()}`,
            name: `${selectedInst?.name || "Instrument"} Track`,
            trackId: "instrument",
            buffer: renderedBuffer,
            duration: renderedBuffer.duration,
            startOffset: 0.0,
            startInCut: 0.0,
            durationInCut: renderedBuffer.duration,
            speed: 1.0,
            equalizer: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
            dynamicAudio: { lowFreq: 1.0, medFreq: 1.0, highFreq: 1.0 },
          };

          onAddRecordedClip(newClip, addToTimeline);
          setIsAddingProgress(false);
          setAddPercentage(0);
          onClose();
        } catch (e) {
          console.error("Failed to render offline synthesizer buffer", e);
          if (addToTimeline) onAddProgress?.(null);
          setBoardNotice("Audio rendering failed. Try a shorter note sequence.");
          setIsAddingProgress(false);
          setAddPercentage(0);
        }
      }
    }, 30);
    addIntervalRef.current = intervalId;
  };

  const filteredInstruments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INSTRUMENTS_LIST.filter(
      (inst) =>
        (categoryFilter === "all" || inst.category === categoryFilter) &&
        (!q || inst.name.toLowerCase().includes(q) || inst.desc.toLowerCase().includes(q))
    );
  }, [categoryFilter, searchQuery]);

  const normalizedSequenceLength =
    recordedNotes.length > 0
      ? Math.max(...recordedNotes.map((n) => n.time + n.duration)) - Math.min(...recordedNotes.map((n) => n.time))
      : 0;

  return (
    <div id="custom-instruments-slide-overlay" className="fixed inset-0 bg-slate-950 z-50 overflow-y-auto p-4 flex flex-col gap-4 animate-fade-in">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-3">
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <Radio className="text-blue-500" size={18} />
            <span className="text-sm font-black tracking-widest text-slate-100 uppercase">
              PRO VIRTUAL INSTRUMENT STUDIO ({INSTRUMENTS_LIST.length} INSTRUMENTS)
            </span>
          </div>
          <span className="text-[10px] text-slate-500 mt-0.5">
            Play with Chords, Arps, Sustain, Glissando swipe, Sargam scales, &amp; 16-Step Beat Sequencer
          </span>
        </div>

        {!selectedInst && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 px-3 border border-slate-800 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-all text-xs flex items-center gap-1 font-bold cursor-pointer"
          >
            <X size={14} />
            <span>Exit Rack</span>
          </button>
        )}
      </div>

      {boardNotice && (
        <div className="max-w-4xl mx-auto w-full px-4 py-2 rounded-xl bg-blue-950/70 border border-blue-700/50 text-blue-200 text-xs font-medium text-center">
          {boardNotice}
        </div>
      )}

      {!selectedInst ? (
        <div className="flex flex-col gap-4 max-w-6xl mx-auto w-full pt-2">
          <div className="bg-blue-950/25 border border-blue-900/40 rounded-2xl p-3.5 flex gap-3 text-xs text-blue-200">
            <Info size={18} className="shrink-0 text-blue-400 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <span className="font-bold">Studio Virtual Synthesis Engine</span>
              <span className="text-slate-300">
                Choose any of {INSTRUMENTS_LIST.length} synthesized instruments across Keys, Bass &amp; Pads, Strings, Wind, and Percussion. Supports Glissando swipe, Sustain, Chord/Arp/Octave modes, Sargam note labels, and a 16-Step Drum Sequencer.
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-1">
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sitar, rhodes, 808, taiko, flute..."
                className="w-full pl-9 pr-3 py-2 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 scrollbar-none">
              {[
                { id: "all", label: `All (${INSTRUMENTS_LIST.length})`, emoji: "✨" },
                { id: "keyboard", label: "Keys & Mallets", emoji: "🎹" },
                { id: "bass_pad", label: "Bass & Pads", emoji: "🔊" },
                { id: "strings", label: "Strings", emoji: "🪕" },
                { id: "percussion", label: "Drums", emoji: "🥁" },
                { id: "wind", label: "Wind & Brass", emoji: "🌬️" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-full whitespace-nowrap transition-all cursor-pointer border ${
                    categoryFilter === cat.id
                      ? "bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-950/40"
                      : "bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200"
                  }`}
                >
                  <span className="mr-1">{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div id="instruments-grid-categories" className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 pt-1 pb-8">
            {filteredInstruments.map((inst) => (
              <button
                key={inst.id}
                id={`inst-circle-button-${inst.id}`}
                type="button"
                onClick={() => {
                  setSelectedInst(inst);
                  setRecordedNotes([]);
                  setIsRecording(false);
                  setIsSeqPlaying(false);
                }}
                title={inst.desc}
                className="group flex flex-col items-center gap-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800/90 hover:border-blue-500/50 p-3.5 rounded-3xl transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-95 text-center cursor-pointer"
              >
                <div className={`w-12 h-12 rounded-full bg-gradient-to-tr ${inst.color} flex items-center justify-center text-2xl shadow-md transform group-hover:scale-110 transition-transform`}>
                  {inst.emoji}
                </div>
                <div className="flex flex-col gap-0.5 w-full">
                  <span className="text-[11px] font-bold text-slate-100 group-hover:text-blue-400 transition-colors truncate">
                    {inst.name}
                  </span>
                  <span className="text-[8px] font-mono tracking-wider text-slate-500 uppercase">
                    {inst.category === "bass_pad" ? "bass / pad" : inst.category}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div id="advance-instrument-canvas" className="flex flex-col gap-4 max-w-6xl mx-auto w-full">
          {/* Deck Top-Bar Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 p-3 rounded-2xl">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setIsSeqPlaying(false);
                  setSelectedInst(null);
                  setIsRecording(false);
                  if (window.history.state?.view === "instrument_detail") {
                    window.history.back();
                  }
                }}
                className="text-xs font-bold text-blue-400 bg-blue-950/50 border border-blue-900/40 px-3 py-1.5 rounded-lg hover:bg-blue-950 cursor-pointer"
              >
                ← Back to Rack
              </button>
              <div className="flex items-center gap-2">
                <span className="text-xl">{selectedInst.emoji}</span>
                <div className="flex flex-col">
                  <span className="text-xs font-black tracking-wide text-slate-100">{selectedInst.name}</span>
                  <span className="text-[9px] font-mono text-slate-400">{selectedInst.desc}</span>
                </div>
              </div>
            </div>

            {/* Recording & Export Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={toggleRecording}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                  isRecording
                    ? "bg-red-600 border-red-500 text-white animate-pulse"
                    : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-red-400 shrink-0" />
                <span>{isRecording ? "Stop Rec" : "Record"}</span>
              </button>

              {isRecording && (
                <button
                  type="button"
                  onClick={pauseRecording}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    isRecordingPaused
                      ? "bg-amber-600 border-amber-500 text-white"
                      : "bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700"
                  }`}
                >
                  {isRecordingPaused ? <Play size={12} /> : <Pause size={12} />}
                  <span>{isRecordingPaused ? "Resume Rec" : "Pause Rec"}</span>
                </button>
              )}

              <button
                type="button"
                disabled={recordedNotes.length === 0}
                onClick={() => {
                  if (isPlayingBack) stopPlayback();
                  else startPlayback(isPlaybackPaused ? pausedTimeRef.current : 0);
                }}
                className={`p-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                  recordedNotes.length === 0
                    ? "opacity-40 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-600"
                    : isPlayingBack
                      ? "bg-blue-600/30 border-blue-500 text-blue-300 animate-pulse"
                      : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {isPlayingBack ? <Pause size={12} /> : <Play size={12} />}
                <span>{isPlayingBack ? "Stop Play" : isPlaybackPaused ? "Resume" : "Listen Play"}</span>
              </button>

              {isPlayingBack && (
                <button
                  id="playback-pause-action"
                  type="button"
                  onClick={pausePlayback}
                  className="p-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border bg-slate-800 border-slate-700 text-indigo-400 hover:bg-slate-700 cursor-pointer"
                >
                  <Pause size={12} />
                  <span>Pause</span>
                </button>
              )}

              <button
                type="button"
                disabled={recordedNotes.length === 0}
                onClick={restartRecording}
                className={`p-1.5 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 border cursor-pointer ${
                  recordedNotes.length === 0
                    ? "opacity-40 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-600"
                    : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>

              {recordedNotes.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isAddingProgress}
                    onClick={() => addRecordedProjectTrack(true)}
                    style={
                      isAddingProgress
                        ? {
                            backgroundImage: `linear-gradient(90deg, rgba(16, 185, 129, 0.9) ${addPercentage}%, rgba(2, 6, 23, 0.95) ${addPercentage}%)`,
                          }
                        : undefined
                    }
                    className={`p-2 px-4 text-xs font-bold rounded-xl flex items-center gap-1.5 border transition-all select-none ${
                      isAddingProgress
                        ? "border-emerald-300 text-white font-black uppercase"
                        : "text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border-emerald-500/60 cursor-pointer shadow-lg"
                    }`}
                  >
                    <Check size={14} className="stroke-[3px]" />
                    <span>{isAddingProgress ? `${addPercentage}%` : `Add to Timeline (${recordedNotes.length})`}</span>
                  </button>
                  {!isAddingProgress && (
                    <button
                      type="button"
                      onClick={() => addRecordedProjectTrack(false)}
                      className="p-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Save Library
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Studio FX Panel */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setIsStudioPanelExpanded(!isStudioPanelExpanded)}
              className="flex items-center justify-between w-full p-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-2xl cursor-pointer select-none transition-all shadow"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Sliders size={13} className="text-blue-500" />
                <span>STUDIO SOUND &amp; EFFECTS RACK</span>
                <span className="text-[10px] text-slate-500 font-normal hidden sm:inline">
                  (Acoustic Space, Harmonic EQ, Raga Scales, Chorus, Release, Vibrato &amp; Scope)
                </span>
              </div>
              <span className="text-[9px] font-black px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400 uppercase">
                {isStudioPanelExpanded ? "Collapse ▲" : "Expand FX ▼"}
              </span>
            </button>

            <div className={`bg-slate-900 border border-slate-800 p-4 rounded-3xl gap-5 items-center ${isStudioPanelExpanded ? "grid grid-cols-1 md:grid-cols-12" : "hidden"}`}>
              <div className="md:col-span-4 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Activity size={14} className="text-sky-400" />
                  <span className="text-[10px] font-black tracking-widest text-slate-300 uppercase">LIVE OSCILLOSCOPE</span>
                </div>
                <div className="relative bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden p-1.5">
                  <canvas ref={canvasRef} className="w-full h-20 block rounded-xl" width={340} height={80} />
                </div>
              </div>

              <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase">Acoustic Space</label>
                  <select
                    value={acousticSpace}
                    onChange={(e) => setAcousticSpace(e.target.value as AcousticSpacePreset)}
                    className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <option value="dry">Dry Studio</option>
                    <option value="concert">Concert Hall</option>
                    <option value="temple">Temple Reverb</option>
                    <option value="space">Cosmic Echo</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase">Tone Booster</label>
                  <select
                    value={harmonicBooster}
                    onChange={(e) => setHarmonicBooster(e.target.value as HarmonicBoosterPreset)}
                    className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <option value="none">Flat Pure</option>
                    <option value="bass">Sub Bass</option>
                    <option value="sparkles">Sparkle Highs</option>
                    <option value="warmth">Analog Warmth</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase">Melodic Scale</label>
                  <select
                    value={pitchScalePreset}
                    onChange={(e) => setPitchScalePreset(e.target.value as ScalePreset)}
                    className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <option value="chromatic">Chromatic</option>
                    <option value="major">Major Scale</option>
                    <option value="bhairavi">Raga Bhairavi</option>
                    <option value="yaman">Raga Yaman</option>
                    <option value="pentatonic">Pentatonic</option>
                    <option value="maqam">Maqam Hijaz</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase">
                    <span>Release</span>
                    <span className="font-mono text-blue-400">{synthReleaseMult.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="3.5"
                    step="0.1"
                    value={synthReleaseMult}
                    onChange={(e) => setSynthReleaseMult(parseFloat(e.target.value))}
                    className="w-full accent-blue-500 h-1.5 mt-1 bg-slate-950 rounded-lg cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase">
                    <span>Vibrato</span>
                    <span className="font-mono text-sky-400">{vibratoRate.toFixed(1)}Hz</span>
                  </div>
                  <input
                    type="range"
                    min="2.0"
                    max="14.0"
                    step="0.5"
                    value={vibratoRate}
                    onChange={(e) => setVibratoRate(parseFloat(e.target.value))}
                    className="w-full accent-sky-400 h-1.5 mt-1 bg-slate-950 rounded-lg cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1 justify-center">
                  <label className="text-[9px] font-bold text-slate-400 uppercase">Stereo Chorus</label>
                  <button
                    type="button"
                    onClick={() => setStereoChorus((c) => !c)}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      stereoChorus
                        ? "bg-blue-600/30 border-blue-500 text-blue-200"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    {stereoChorus ? "WIDE ON" : "MONO OFF"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3">
            {/* Left Stats & Grooves */}
            <div className="w-full sm:w-1/4 flex flex-col gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase font-mono">
                  TAPE TRACK MONITOR
                </span>
                <div className="flex flex-col gap-1 text-[11px] font-mono">
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-500">Captured Notes:</span>
                    <span className="font-semibold text-slate-200">{recordedNotes.length}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 py-1.5">
                    <span className="text-slate-500">Sequence Len:</span>
                    <span className="font-semibold text-slate-200">{normalizedSequenceLength.toFixed(1)}s</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-800">
                    <span className="text-slate-500">Status:</span>
                    <span className={`font-semibold ${isRecording ? "text-red-400 animate-pulse" : isPlayingBack ? "text-amber-400" : "text-emerald-400"}`}>
                      {isRecording ? "● RECORDING" : isPlayingBack ? "■ PLAYBACK" : "✓ STANDBY"}
                    </span>
                  </div>
                  <label className="flex items-center justify-between pt-1.5 cursor-pointer text-[10px] text-slate-300">
                    <span>Quantize ({seqBpm} BPM)</span>
                    <input
                      type="checkbox"
                      checked={quantizeRecording}
                      onChange={(e) => setQuantizeRecording(e.target.checked)}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {selectedInst.category === "percussion" ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-amber-400 uppercase font-mono">
                    <Drum size={13} />
                    <span>1-Click Beat Grooves</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleGenerateBeatPattern("teentaal")}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 text-left cursor-pointer"
                    >
                      ✨ Classical TeenTaal Pattern
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateBeatPattern("bhangra")}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 text-left cursor-pointer"
                    >
                      🔥 Energetic Bhangra Groove
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateBeatPattern("trap808")}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 text-left cursor-pointer"
                    >
                      🔊 Modern 808 Beat
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase font-mono">
                    PRO PLAYING TIPS
                  </span>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Drag your finger/mouse across keys or strings for <strong className="text-slate-200">Glissando sweeps</strong>, toggle <strong className="text-slate-200">Sustain</strong> for lush holds, or play with <kbd className="px-1 py-0.5 bg-slate-800 rounded text-blue-300 font-mono">A–;</kbd>.
                  </p>
                </div>
              )}
            </div>

            {/* Interactive Playing Surface */}
            <div className="w-full sm:w-3/4 bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <Zap size={14} className="text-amber-500" />
                  <span>Interactive Playing Deck</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedInst.category === "percussion" ? (
                    <button
                      type="button"
                      onClick={() => setShowSequencer((s) => !s)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border flex items-center gap-1.5 cursor-pointer ${
                        showSequencer
                          ? "bg-blue-600 border-blue-500 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-300 hover:text-white"
                      }`}
                    >
                      <Grid3X3 size={12} />
                      <span>{showSequencer ? "Pad View" : "16-Step Sequencer"}</span>
                    </button>
                  ) : (
                    <>
                      <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-0.5 text-[10px] font-mono">
                        <Layers size={11} className="text-blue-400" />
                        {(["single", "chord", "arp", "octave"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPlayMode(m)}
                            className={`px-1.5 py-0.5 rounded uppercase font-bold cursor-pointer ${
                              playMode === m ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                            }`}
                          >
                            {m === "octave" ? "OCT+" : m}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSustainPedal((s) => !s)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border cursor-pointer ${
                          sustainPedal
                            ? "bg-emerald-600/30 border-emerald-500 text-emerald-300"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                        }`}
                        title="Hold notes longer (Sustain Pedal)"
                      >
                        SUSTAIN
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSargam((s) => !s)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border cursor-pointer ${
                          showSargam
                            ? "bg-amber-600/25 border-amber-500/60 text-amber-300"
                            : "bg-slate-950 border-slate-800 text-slate-400"
                        }`}
                        title="Show Indian Sargam (Sa Re Ga Ma) labels"
                      >
                        SA-RE-GA
                      </button>

                      <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-0.5 text-[10px] font-mono">
                        <span className="text-slate-500">OCT</span>
                        {[-1, 0, 1].map((oct) => (
                          <button
                            key={oct}
                            type="button"
                            onClick={() => setOctaveShift(oct)}
                            className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                              octaveShift === oct ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                            }`}
                          >
                            {oct > 0 ? `+${oct}` : oct}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {selectedInst.category === "percussion" ? (
                showSequencer ? (
                  <div className="flex flex-col gap-3 py-2">
                    <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsSeqPlaying((p) => !p)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                            isSeqPlaying ? "bg-amber-500 text-slate-950" : "bg-blue-600 text-white"
                          }`}
                        >
                          {isSeqPlaying ? <Pause size={12} /> : <Play size={12} />}
                          <span>{isSeqPlaying ? "Stop Loop" : "Play Loop"}</span>
                        </button>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
                          <span className="text-slate-400">BPM</span>
                          <input
                            type="number"
                            min={60}
                            max={190}
                            value={seqBpm}
                            onChange={(e) => setSeqBpm(Math.max(60, Math.min(190, Number(e.target.value) || 115)))}
                            className="w-10 bg-transparent text-blue-400 font-bold text-center focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleLoadSequencerToRecorder}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles size={12} />
                        <span>Capture Pattern to Track</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-2 overflow-x-auto pb-1">
                      {SEQ_ROWS.map((row, rIdx) => (
                        <div key={row.percType} className="flex items-center gap-2 min-w-[540px]">
                          <span className="w-20 text-[10px] font-mono font-bold text-slate-300 shrink-0 truncate">
                            {row.label}
                          </span>
                          <div className="grid grid-cols-16 gap-1 flex-1">
                            {seqGrid[rIdx].map((active, stepIdx) => {
                              const isCurrent = seqCurrentStep === stepIdx;
                              return (
                                <button
                                  key={stepIdx}
                                  type="button"
                                  onClick={() =>
                                    setSeqGrid((prev) =>
                                      prev.map((r, ri) =>
                                        ri === rIdx ? r.map((v, si) => (si === stepIdx ? !v : v)) : r
                                      )
                                    )
                                  }
                                  className={`h-8 rounded-md border transition-all cursor-pointer ${
                                    active
                                      ? `${row.color} border-white/40 shadow`
                                      : stepIdx % 4 === 0
                                        ? "bg-slate-800 border-slate-700"
                                        : "bg-slate-950 border-slate-800"
                                  } ${isCurrent ? "ring-2 ring-white scale-105" : ""}`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 gap-2.5 py-2 w-full min-h-[240px] touch-manipulation">
                    {getPercussionPadsForInstrument(selectedInst.id).map((pad) => {
                      return (
                        <button
                          key={pad.type}
                          ref={(el) => {
                            keyElementRefs.current[pad.name] = el;
                          }}
                          type="button"
                          id={`percussion-pad-${pad.type}`}
                          onPointerDown={() => playAndRecordNote(pad.name, pad.type, pad.type)}
                          className="group flex flex-col items-center justify-center gap-1 p-3 rounded-2xl border-2 transition-transform duration-75 cursor-pointer h-[84px] select-none relative bg-slate-800/90 hover:bg-slate-800 border-slate-700 hover:border-blue-500 data-[flash=true]:bg-blue-600/30 data-[flash=true]:border-blue-400 data-[flash=true]:scale-95 data-[flash=true]:shadow-lg data-[flash=true]:shadow-blue-900/40"
                        >
                          <span className="absolute top-1.5 right-2 text-[9px] font-mono text-slate-500">{pad.hotkey}</span>
                          <span className="text-sm sm:text-base font-black text-slate-100">{pad.noteName}</span>
                          <span className="text-[10px] text-slate-400 truncate w-full text-center">{pad.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )
              ) : selectedInst.category === "strings" ? (
                <div className="flex flex-col gap-3 py-2 min-h-[240px] justify-center">
                  <div className="flex items-center justify-between bg-amber-950/25 border border-amber-900/40 px-3 py-2 rounded-xl text-[11px] text-amber-200">
                    <div className="flex items-center gap-1.5">
                      <CornerRightDown size={14} />
                      <span>Tap or swipe across strings (keys 1–8) • {pitchScalePreset.toUpperCase()}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStrumStrings}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[10px] font-bold uppercase cursor-pointer"
                    >
                      ✨ Strum All
                    </button>
                  </div>
                  <div className="flex flex-col gap-2 touch-none">
                    {STRING_FRETS.map((str, idx) => {
                      const freq = getNoteFreq(str.note) * str.mult;
                      return (
                        <button
                          key={idx}
                          ref={(el) => {
                            keyElementRefs.current[str.note] = el;
                          }}
                          type="button"
                          id={`string-fret-line-${idx}`}
                          onPointerDown={() => {
                            isPointerDownRef.current = true;
                            playAndRecordNote(str.note, freq);
                          }}
                          onPointerEnter={(e) => {
                            if (isPointerDownRef.current && (e.buttons === 1 || e.pointerType === "touch")) {
                              playAndRecordNote(str.note, freq);
                            }
                          }}
                          className="group relative flex items-center justify-between w-full h-9 px-4 rounded-xl border transition-colors duration-75 cursor-pointer overflow-hidden select-none bg-slate-950 hover:bg-slate-900 border-slate-800 hover:border-amber-500/70 data-[flash=true]:bg-amber-950/60 data-[flash=true]:border-amber-400"
                        >
                          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-slate-700 group-hover:bg-amber-500 group-data-[flash=true]:bg-amber-400 group-data-[flash=true]:animate-vibrate" />
                          <span className="z-10 text-[11px] font-bold text-slate-300 group-hover:text-amber-300 bg-slate-950/80 px-1.5 rounded">
                            {str.label}
                          </span>
                          <div className="z-10 flex items-center gap-2 bg-slate-950 px-2 py-0.5 border border-slate-800 rounded font-mono text-[10px] text-slate-400">
                            <span>{Math.round(freq)}Hz</span>
                            <kbd className="text-amber-400 font-bold">[{str.hotkey}]</kbd>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-4 min-h-[220px] w-full">
                  <div className="w-full overflow-x-auto pb-2">
                    <div className="relative flex w-[640px] sm:w-full max-w-xl mx-auto h-[178px] bg-slate-950 rounded-xl p-1.5 border border-slate-800 select-none shrink-0 mb-1 touch-none">
                      {KEYBOARD_LAYOUT.map((keyboardKey) => {
                        if (keyboardKey.isBlack) {
                          return (
                            <button
                              key={keyboardKey.keyIdx}
                              ref={(el) => {
                                keyElementRefs.current[keyboardKey.keyName] = el;
                              }}
                              type="button"
                              id={`piano-black-key-${keyboardKey.keyName}`}
                              onPointerDown={() => {
                                isPointerDownRef.current = true;
                                playAndRecordNote(keyboardKey.keyName, getNoteFreq(keyboardKey.keyName));
                              }}
                              onPointerEnter={(e) => {
                                if (isPointerDownRef.current && (e.buttons === 1 || e.pointerType === "touch")) {
                                  playAndRecordNote(keyboardKey.keyName, getNoteFreq(keyboardKey.keyName));
                                }
                              }}
                              className="absolute z-20 border w-7 h-[98px] rounded-b-lg flex flex-col justify-end pb-2 items-center cursor-pointer shadow-lg transition-transform duration-75 -translate-x-1/2 bg-slate-950 hover:bg-slate-800 border-slate-700 data-[flash=true]:bg-blue-600 data-[flash=true]:border-blue-300 data-[flash=true]:translate-y-0.5"
                              style={{ left: `${keyboardKey.leftPct}%` }}
                            >
                              {showSargam && (
                                <span className="text-[8px] font-bold text-amber-300 mb-0.5">{keyboardKey.sargam}</span>
                              )}
                              <span className="text-[8px] font-mono font-black text-slate-300">{keyboardKey.hotkey}</span>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={keyboardKey.keyIdx}
                            ref={(el) => {
                              keyElementRefs.current[keyboardKey.keyName] = el;
                            }}
                            type="button"
                            id={`piano-white-key-${keyboardKey.keyName}`}
                            onPointerDown={() => {
                              isPointerDownRef.current = true;
                              playAndRecordNote(keyboardKey.keyName, getNoteFreq(keyboardKey.keyName));
                            }}
                            onPointerEnter={(e) => {
                              if (isPointerDownRef.current && (e.buttons === 1 || e.pointerType === "touch")) {
                                playAndRecordNote(keyboardKey.keyName, getNoteFreq(keyboardKey.keyName));
                              }
                            }}
                            className="flex-1 border-r border-slate-300 last:border-0 rounded-b-lg flex flex-col justify-end pb-2.5 items-center gap-0.5 cursor-pointer shadow transition-transform duration-75 bg-white hover:bg-slate-100 data-[flash=true]:bg-blue-200 data-[flash=true]:translate-y-0.5"
                          >
                            {showSargam && (
                              <span className="text-[9px] font-bold text-indigo-600 select-none">{keyboardKey.sargam}</span>
                            )}
                            <span className="text-[9px] text-slate-600 font-black select-none">{keyboardKey.keyName}</span>
                            <span className="text-[8px] font-mono font-bold text-slate-400">{keyboardKey.hotkey}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  X,
  Play,
  Pause,
  RotateCcw,
  Monitor,
  Smartphone,
  Volume2,
  VolumeX,
  Subtitles,
  ExternalLink,
  Download,
  Sparkles,
} from "lucide-react";

interface StudioTutorialModalProps {
  onClose: () => void;
  audioContext: AudioContext;
}

interface TutorialScene {
  id: string;
  shortLabel: string;
  start: number;
  end: number;
  title: string;
  badge: string;
  subtitle: string;
  narration: string;
  accent: string;
}

const TOTAL_DURATION = 82;

const SCENES: TutorialScene[] = [
  {
    id: "header_start",
    shortLabel: "1. Start",
    start: 0,
    end: 7.5,
    title: "HEADER & QUICK-START",
    badge: "STEP 1 • WORKSPACE",
    subtitle:
      "Set a permanent Studio Title in the header, view Layers & Duration, or click Demo Fusion to launch 4 tracks instantly.",
    narration:
      "Step one. Enter your permanent studio title at the top, check your layer count and shortcuts, or click Demo Fusion to load a four track mix right away.",
    accent: "#3b82f6",
  },
  {
    id: "sources_mic",
    shortLabel: "2. Mic & Loops",
    start: 7.5,
    end: 15.5,
    title: "MIC RECORDER, LOOPS & IMPORT",
    badge: "STEP 2 • SOUND SOURCES",
    subtitle:
      "Click Record Microphone for live vocals, add 1-click Sitar, Tabla, 808 & Chord loops, or import MP3, WAV & M4A files.",
    narration:
      "Step two. Use Record Microphone for live vocals, drop one click Sitar, Tabla, eight oh eight, or chord loops, or import your own audio files.",
    accent: "#ec4899",
  },
  {
    id: "transport_analyzer",
    shortLabel: "3. Transport",
    start: 15.5,
    end: 23.5,
    title: "ANALYZER, SCRUBBER & TRANSPORT",
    badge: "STEP 3 • PLAYBACK & CLICK",
    subtitle:
      "Switch Spectrum or Scope view, scrub the Timeline, toggle Play, Stop, Loop, Undo, Redo, BPM Click, and Master Volume.",
    narration:
      "Step three. Toggle Spectrum or Scope in the Dynamic Analyzer, scrub any timestamp, and control Play, Stop, Loop, Undo, Redo, Metronome B P M, and Master Volume.",
    accent: "#38bdf8",
  },
  {
    id: "timeline_layers",
    shortLabel: "4. Timeline",
    start: 23.5,
    end: 32,
    title: "TIMELINE TRACKS: DRAG, MUTE & SOLO",
    badge: "STEP 4 • LIVE MIXING",
    subtitle:
      "Choose Snap Grid and Zoom, drag clips horizontally, and toggle M (Mute) or S (Solo) with instant real-time effect while playing.",
    narration:
      "Step four. Pick Snap Grid and Zoom, drag waveform clips along the timeline, and toggle Mute or Solo switches for instant live mixing while playing.",
    accent: "#f59e0b",
  },
  {
    id: "layer_inspector",
    shortLabel: "5. Inspector",
    start: 32,
    end: 40.5,
    title: "LAYER INSPECTOR: PITCH, TRIM & SPLIT",
    badge: "STEP 5 • CLIP TOOLS",
    subtitle:
      "Rename layers, click Reverse or Duplicate, adjust Start Time, Speed, Pitch (st), Volume, Pan, Trim, Fades, and Split at Playhead.",
    narration:
      "Step five. In the Layer Inspector, use Reverse, Duplicate, or Delete, adjust Start Time, Speed, Pitch semitones, Volume, Pan, Trim, Fades, and Split at Playhead.",
    accent: "#6366f1",
  },
  {
    id: "dsp_rack",
    shortLabel: "6. EQ & Voice",
    start: 40.5,
    end: 49,
    title: "GRAPHIC EQ, DYNAMICS & VOCAL FX",
    badge: "STEP 6 • DSP RACK",
    subtitle:
      "Flip ON switches for 5-band EQ, 1-click EQ Presets, Bass Boost, Surround, Dynamic Bands, and 10 Vocal FX with Noise Gate & Enhance.",
    narration:
      "Step six. Toggle the Graphic Equalizer, choose one click E Q presets, flip Bass Boost and Surround switches, shape Dynamic bands, and enable Vocal F X with Noise Gate and Enhance.",
    accent: "#fb923c",
  },
  {
    id: "instruments_keys",
    shortLabel: "7. Synths",
    start: 49,
    end: 57.5,
    title: "65+ INSTRUMENTS: KEYS, SARGAM & CHORD",
    badge: "STEP 7 • VIRTUAL STUDIO",
    subtitle:
      "Search 65 instruments, switch Single/Chord/Arp/Oct+ modes, toggle Sustain & SA-RE-GA labels, swipe keys, and Record to Timeline.",
    narration:
      "Step seven. Search sixty five instruments, switch Single, Chord, Arp, or Octave modes, turn on Sustain and Sargam labels, swipe keys, and record straight to the timeline.",
    accent: "#a855f7",
  },
  {
    id: "strings_sequencer",
    shortLabel: "8. Sequencer",
    start: 57.5,
    end: 65.5,
    title: "STRINGS STRUM & 16-STEP SEQUENCER",
    badge: "STEP 8 • RHYTHM & RAGA",
    subtitle:
      "Strum scale-tuned Sitars & Guitars, tap 12 drum pads, or build custom beats in the 16-Step Sequencer and Capture Pattern.",
    narration:
      "Step eight. Strum scale tuned strings, tap velocity drum pads, or program beats in the sixteen step sequencer and capture patterns directly onto your track.",
    accent: "#14b8a6",
  },
  {
    id: "finalize_master",
    shortLabel: "9. Master",
    start: 65.5,
    end: 74.5,
    title: "FINALIZE & MASTER SUITE",
    badge: "STEP 9 • LYRICS & EXPORT",
    subtitle:
      "Add Cover Art, scrub the Master Waveform, pick Mastering Presets & Peak Normalize, create AI or Template lyrics, and download WAV + ID3.",
    narration:
      "Step nine. In Finalize and Master, generate studio cover art, pick mastering presets with peak normalize, create A I or template lyrics, and download R I F F wave files with I D three tags.",
    accent: "#10b981",
  },
  {
    id: "app_links",
    shortLabel: "10. Links",
    start: 74.5,
    end: TOTAL_DURATION,
    title: "ACCESS MUSIC & SONG EDITOR ANYWHERE",
    badge: "STEP 10 • OFFICIAL LINKS",
    subtitle:
      "Open https://musong.netlify.app/ or https://music-song-zeta.vercel.app/ on desktop or mobile to produce music anytime.",
    narration:
      "Open Music and Song Editor anytime on desktop or mobile at musong dot netlify dot app, or music dash song dash zeta dot vercel dot app.",
    accent: "#60a5fa",
  },
];

const APP_LINKS = [
  { label: "Netlify App", url: "https://musong.netlify.app/" },
  { label: "Vercel App", url: "https://music-song-zeta.vercel.app/" },
];

// Draws a crisp animated pointer arrow + click ripple ring
function drawPointer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  clicking: boolean,
  t: number,
  isMobile: boolean
) {
  if (clicking) {
    const r = 10 + ((t * 4) % 1) * 16;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (isMobile) {
    // Touch finger circle indicator
    ctx.fillStyle = clicking ? "rgba(56, 189, 248, 0.45)" : "rgba(255, 255, 255, 0.25)";
    ctx.beginPath();
    ctx.arc(x, y, clicking ? 11 : 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    // Desktop mouse pointer arrow
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#020617";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(5, 14);
    ctx.lineTo(9, 21);
    ctx.lineTo(12, 19);
    ctx.lineTo(8, 12);
    ctx.lineTo(14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawToggleSwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  on: boolean,
  label?: string
) {
  ctx.fillStyle = on ? "#2563eb" : "#1e293b";
  ctx.beginPath();
  ctx.roundRect(x, y, 28, 14, 7);
  ctx.fill();
  ctx.fillStyle = on ? "#ffffff" : "#94a3b8";
  ctx.beginPath();
  ctx.arc(on ? x + 21 : x + 7, y + 7, 5, 0, Math.PI * 2);
  ctx.fill();
  if (label) {
    ctx.fillStyle = on ? "#93c5fd" : "#94a3b8";
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 33, y + 10);
  }
}

export const StudioTutorialModal: React.FC<StudioTutorialModalProps> = ({
  onClose,
  audioContext,
}) => {
  const [videoMode, setVideoMode] = useState<"desktop" | "mobile">(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : "desktop"
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isExportingVideo, setIsExportingVideo] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startWallRef = useRef<number>(performance.now());
  const pauseOffsetRef = useRef<number>(0);
  const lastSpokenSceneRef = useRef<string | null>(null);
  const musicTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const musicBusRef = useRef<GainNode | null>(null);
  const chordStepRef = useRef<number>(0);
  const mediaDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const lastUiTimeRef = useRef<number>(0);

  const currentScene =
    SCENES.find((s) => currentTime >= s.start && currentTime < s.end) || SCENES[SCENES.length - 1];

  const stopVoice = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, []);

  const speakScene = useCallback(
    (scene: TutorialScene) => {
      if (!voiceEnabled || !soundEnabled) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(scene.narration);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en-US|en-GB/i.test(v.lang) && /natural|google|aria|guy|jenny/i.test(v.name)) ||
          voices.find((v) => v.lang.startsWith("en"));
        if (preferred) utter.voice = preferred;
        utter.lang = "en-US";
        utter.rate = 1.03;
        utter.pitch = 1.02;
        utter.volume = 0.95;
        window.speechSynthesis.speak(utter);
      } catch {}
    },
    [voiceEnabled, soundEnabled]
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (lastSpokenSceneRef.current !== currentScene.id) {
      lastSpokenSceneRef.current = currentScene.id;
      speakScene(currentScene);
    }
  }, [currentScene, isPlaying, speakScene]);

  // AI Musical Soundtrack Generator
  useEffect(() => {
    if (musicTimerRef.current) {
      clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
    }
    if (!isPlaying || !soundEnabled) return;

    try {
      if (audioContext.state === "suspended") audioContext.resume();
      if (!musicBusRef.current) {
        const bus = audioContext.createGain();
        bus.gain.setValueAtTime(0.1, audioContext.currentTime);
        bus.connect(audioContext.destination);
        musicBusRef.current = bus;
      }
      const bus = musicBusRef.current;
      bus.gain.setTargetAtTime(voiceEnabled ? 0.075 : 0.14, audioContext.currentTime, 0.05);

      const chords = [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [261.63, 329.63, 392.0, 493.88],
        [196.0, 246.94, 293.66, 329.63],
      ];

      const playPulse = () => {
        if (!musicBusRef.current) return;
        const now = audioContext.currentTime;
        const step = chordStepRef.current % 16;
        const chord = chords[Math.floor((chordStepRef.current / 16) % chords.length)];

        if (step % 8 === 0) {
          chord.forEach((f) => {
            const osc = audioContext.createOscillator();
            const g = audioContext.createGain();
            osc.type = step === 0 ? "triangle" : "sine";
            osc.frequency.setValueAtTime(f, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.14, now + 0.08);
            g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
            osc.connect(g);
            g.connect(bus);
            if (mediaDestRef.current) g.connect(mediaDestRef.current);
            osc.onended = () => {
              try {
                osc.disconnect();
                g.disconnect();
              } catch {}
            };
            osc.start(now);
            osc.stop(now + 1.85);
          });
        }

        const bell = audioContext.createOscillator();
        const bellG = audioContext.createGain();
        bell.type = "sine";
        bell.frequency.setValueAtTime(chord[step % chord.length] * (step % 4 === 2 ? 2 : 1), now);
        bellG.gain.setValueAtTime(0.001, now);
        bellG.gain.linearRampToValueAtTime(0.07, now + 0.01);
        bellG.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        bell.connect(bellG);
        bellG.connect(bus);
        if (mediaDestRef.current) bellG.connect(mediaDestRef.current);
        bell.onended = () => {
          try {
            bell.disconnect();
            bellG.disconnect();
          } catch {}
        };
        bell.start(now);
        bell.stop(now + 0.45);

        chordStepRef.current += 1;
      };

      playPulse();
      musicTimerRef.current = setInterval(playPulse, 360);
    } catch {}

    return () => {
      if (musicTimerRef.current) clearInterval(musicTimerRef.current);
    };
  }, [isPlaying, soundEnabled, voiceEnabled, audioContext]);

  useEffect(() => {
    return () => {
      stopVoice();
      if (musicTimerRef.current) clearInterval(musicTimerRef.current);
      if (recorderRef.current && recorderRef.current.state === "recording") {
        try {
          recorderRef.current.stop();
        } catch {}
      }
      if (musicBusRef.current) {
        try {
          musicBusRef.current.disconnect();
        } catch {}
        musicBusRef.current = null;
      }
    };
  }, [stopVoice]);

  // 60fps App-Screen Renderer for Desktop (16:9) & Mobile (9:16)
  useEffect(() => {
    let rafId: number;
    startWallRef.current = performance.now() - pauseOffsetRef.current * 1000;

    const renderFrame = (nowMs: number) => {
      rafId = requestAnimationFrame(renderFrame);

      let t = pauseOffsetRef.current;
      if (isPlaying) {
        t = (nowMs - startWallRef.current) / 1000;
        if (t >= TOTAL_DURATION) {
          t = TOTAL_DURATION;
          pauseOffsetRef.current = TOTAL_DURATION;
          setIsPlaying(false);
          stopVoice();
        }
        pauseOffsetRef.current = t;
        // Throttle React progress bar/timer updates to ~5Hz while canvas stays silky 60fps
        if (Math.abs(t - lastUiTimeRef.current) >= 0.2 || t >= TOTAL_DURATION) {
          lastUiTimeRef.current = t;
          setCurrentTime(t);
        }
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const isMob = videoMode === "mobile";
      const scene = SCENES.find((s) => t >= s.start && t < s.end) || SCENES[SCENES.length - 1];
      const sp = Math.min(1, Math.max(0, (t - scene.start) / (scene.end - scene.start)));

      // Background canvas
      ctx.fillStyle = "#020617";
      ctx.fillRect(0, 0, w, h);

      // Step badge at top
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.beginPath();
      ctx.roundRect(14, 10, w - 28, 30, 10);
      ctx.fill();
      ctx.strokeStyle = `${scene.accent}88`;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = scene.accent;
      ctx.beginPath();
      ctx.arc(28, 25, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.font = `bold ${isMob ? 9.5 : 11}px monospace`;
      ctx.textAlign = "left";
      ctx.fillText(`${scene.badge} — ${scene.title}`, 40, 29, w - 56);

      // Compute App Screen Frame (Desktop browser window or Mobile phone frame)
      const subReserve = showSubtitles ? (isMob ? 86 : 62) : 14;
      const fx = isMob ? 18 : 20;
      const fy = 48;
      const fw = w - fx * 2;
      const fh = h - fy - subReserve - 8;

      // App Shell Background & Border
      ctx.fillStyle = "#020617";
      ctx.beginPath();
      ctx.roundRect(fx, fy, fw, fh, isMob ? 22 : 14);
      ctx.fill();
      ctx.strokeStyle = isMob ? "#334155" : "#1e293b";
      ctx.lineWidth = isMob ? 3 : 1.5;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(fx, fy, fw, fh, isMob ? 22 : 14);
      ctx.clip();

      // === RENDER APP HEADER BAR ===
      const hdrH = isMob ? 34 : 36;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(fx, fy, fw, hdrH);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(fx, fy + hdrH - 1, fw, 1);

      // Logo icon
      ctx.fillStyle = "#2563eb";
      ctx.beginPath();
      ctx.roundRect(fx + 10, fy + 6, 22, 22, 6);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("♫", fx + 21, fy + 21);

      // Title & Persistent Studio Name
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${isMob ? 9 : 11}px sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText("MUSIC & SONG EDITOR", fx + 38, fy + 16);

      ctx.fillStyle = "#94a3b8";
      ctx.font = `${isMob ? 8 : 9}px sans-serif`;
      const typedTitle = scene.id === "header_start" && sp > 0.25 ? "My Song Mix" : "Untitled Studio Mix";
      ctx.fillText(typedTitle, fx + 38, fy + 28);

      if (!isMob) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 9px monospace";
        ctx.fillText("LAYERS [4]   DURATION [8.0s]", fx + fw * 0.42, fy + 21);
      }

      // Header right: Shortcuts / Finalize button
      const finX = fx + fw - (isMob ? 74 : 138);
      ctx.fillStyle = scene.id === "finalize_master" ? "#10b981" : "#2563eb";
      ctx.beginPath();
      ctx.roundRect(finX, fy + 6, isMob ? 64 : 126, 22, 7);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${isMob ? 7.5 : 9}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(
        scene.id === "finalize_master" ? "MASTERING" : isMob ? "FINALIZE" : "FINALIZE & MASTER",
        finX + (isMob ? 32 : 63),
        fy + 20
      );

      // Workspace inner bounds below header
      const wy = fy + hdrH + 4;
      const wh = fh - hdrH - 8;

      // === RENDER FULL-SCREEN OVERLAYS OR WORKSTATION ===
      if (scene.id === "app_links") {
        // Scene 10: Stylish Desktop / Mobile Finale with official URLs inside app frame
        const cx = fx + fw / 2;
        ctx.fillStyle = "#090f24";
        ctx.fillRect(fx, wy, fw, wh);

        ctx.fillStyle = "#60a5fa";
        ctx.font = `bold ${isMob ? 10 : 13}px monospace`;
        ctx.textAlign = "center";
        ctx.fillText("MUSIC & SONG EDITOR • LIVE WEB APPS", cx, wy + wh * 0.22);

        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${isMob ? 16 : 24}px sans-serif`;
        ctx.fillText("START CREATING ANYWHERE", cx, wy + wh * 0.34);

        APP_LINKS.forEach((lnk, idx) => {
          const bw = fw - (isMob ? 28 : 180);
          const bx = cx - bw / 2;
          const by = wy + wh * 0.45 + idx * 66;
          ctx.fillStyle = "rgba(37, 99, 235, 0.22)";
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 50, 12);
          ctx.fill();
          ctx.strokeStyle = "#60a5fa";
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = "#93c5fd";
          ctx.font = "bold 9px monospace";
          ctx.fillText(lnk.label.toUpperCase(), cx, by + 18);

          ctx.fillStyle = "#ffffff";
          ctx.font = `bold ${isMob ? 11 : 15}px monospace`;
          ctx.fillText(lnk.url, cx, by + 38);
        });
      } else if (scene.id === "instruments_keys" || scene.id === "strings_sequencer") {
        // Scene 7 & 8: Pro Virtual Instrument Studio Modal inside Desktop / Mobile screen!
        ctx.fillStyle = "#070c1c";
        ctx.fillRect(fx, wy, fw, wh);

        // Modal Top Bar
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(fx + 8, wy + 4, fw - 16, 28, 8);
        ctx.fill();
        ctx.fillStyle = "#e2e8f0";
        ctx.font = `bold ${isMob ? 8.5 : 10}px monospace`;
        ctx.textAlign = "left";
        ctx.fillText(
          scene.id === "instruments_keys"
            ? "PRO VIRTUAL STUDIO (65) • GRAND PIANO"
            : "808 DRUM GRID • 16-STEP SEQUENCER",
          fx + 16,
          wy + 21
        );

        // Add to Timeline green button
        ctx.fillStyle = "#059669";
        ctx.beginPath();
        ctx.roundRect(fx + fw - (isMob ? 86 : 124), wy + 7, isMob ? 72 : 110, 22, 6);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${isMob ? 7.5 : 9}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("✓ Add to Timeline", fx + fw - (isMob ? 50 : 69), wy + 21);

        if (scene.id === "instruments_keys") {
          // Mode Controls Bar: SINGLE | CHORD | ARP | OCT+ | SUSTAIN | SA-RE-GA | OCT
          const modeY = wy + 40;
          const modes = ["SINGLE", "CHORD", "ARP", "OCT+"];
          const activeMode = Math.floor(sp * 4) % 4;
          modes.forEach((m, i) => {
            const mx = fx + 12 + i * (isMob ? 42 : 54);
            ctx.fillStyle = i === activeMode ? "#4f46e5" : "#1e293b";
            ctx.beginPath();
            ctx.roundRect(mx, modeY, isMob ? 38 : 48, 20, 5);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 8px monospace";
            ctx.fillText(m, mx + (isMob ? 19 : 24), modeY + 13);
          });

          // SUSTAIN & SA-RE-GA pills
          const susX = fx + (isMob ? 190 : 250);
          ctx.fillStyle = sp > 0.3 ? "#065f46" : "#0f172a";
          ctx.beginPath();
          ctx.roundRect(susX, modeY, 54, 20, 5);
          ctx.fill();
          ctx.fillStyle = "#6ee7b7";
          ctx.fillText("SUSTAIN", susX + 27, modeY + 13);

          if (!isMob) {
            ctx.fillStyle = "#78350f";
            ctx.beginPath();
            ctx.roundRect(susX + 62, modeY, 64, 20, 5);
            ctx.fill();
            ctx.fillStyle = "#fcd34d";
            ctx.fillText("SA-RE-GA", susX + 94, modeY + 13);
          }

          // Search / Category chips
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 12, modeY + 28, fw - 24, 24, 8);
          ctx.fill();
          ctx.fillStyle = "#94a3b8";
          ctx.font = "9px monospace";
          ctx.textAlign = "left";
          ctx.fillText("🔍 Filter: All (65) • Keys & Mallets • Bass & Pads • Strings • Drums • Wind", fx + 20, modeY + 43);

          // Interactive Piano Keys with Sargam labels + Glissando pointer swipe!
          const pkX = fx + 14;
          const pkY = modeY + 62;
          const pkW = fw - 28;
          const pkH = wh - (pkY - wy) - 20;
          const whiteN = isMob ? 7 : 10;
          const kw = pkW / whiteN;
          const sargam = ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa'", "Re'", "Ga'"];
          const names = ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5", "E5"];
          const swipeIdx = Math.floor(sp * whiteN) % whiteN;

          for (let k = 0; k < whiteN; k++) {
            const lit = k === swipeIdx || (activeMode === 1 && k === (swipeIdx + 2) % whiteN);
            ctx.fillStyle = lit ? "#93c5fd" : "#f8fafc";
            ctx.beginPath();
            ctx.roundRect(pkX + k * kw + 1, pkY, kw - 2, pkH, [0, 0, 8, 8]);
            ctx.fill();
            ctx.fillStyle = "#4f46e5";
            ctx.font = "bold 9px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(sargam[k] || "", pkX + k * kw + kw / 2, pkY + pkH - 26);
            ctx.fillStyle = "#334155";
            ctx.font = "bold 8px monospace";
            ctx.fillText(names[k] || "", pkX + k * kw + kw / 2, pkY + pkH - 12);
          }
          for (let k = 0; k < whiteN - 1; k++) {
            if (k % 7 === 2 || k % 7 === 6) continue;
            ctx.fillStyle = "#0f172a";
            ctx.beginPath();
            ctx.roundRect(pkX + (k + 1) * kw - kw * 0.27, pkY, kw * 0.54, pkH * 0.58, [0, 0, 5, 5]);
            ctx.fill();
          }

          drawPointer(ctx, pkX + (swipeIdx + 0.5) * kw, pkY + pkH * 0.72, true, t, isMob);
        } else {
          // Scene 8: Strings Strum + 16-Step Beat Sequencer
          const strY = wy + 40;
          const strH = isMob ? 115 : 105;
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 12, strY, fw - 24, strH, 10);
          ctx.fill();

          ctx.fillStyle = "#fbbf24";
          ctx.font = "bold 9px monospace";
          ctx.textAlign = "left";
          ctx.fillText("STRINGS DECK (RAGA YAMAN) • ✨ STRUM ALL", fx + 20, strY + 16);

          for (let s = 0; s < 5; s++) {
            const sy = strY + 28 + s * 15;
            const vibrating = Math.abs(sp * 5 - s) < 0.7;
            ctx.strokeStyle = vibrating ? "#f59e0b" : "#475569";
            ctx.lineWidth = vibrating ? 2.5 : 1.5;
            ctx.beginPath();
            ctx.moveTo(fx + 20, sy);
            ctx.lineTo(fx + fw - 20, sy);
            ctx.stroke();
          }

          // 16-Step Sequencer Grid below
          const seqY = strY + strH + 12;
          const seqH = wh - (seqY - wy) - 12;
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 12, seqY, fw - 24, seqH, 10);
          ctx.fill();
          ctx.fillStyle = "#38bdf8";
          ctx.font = "bold 9px monospace";
          ctx.fillText("16-STEP BEAT SEQUENCER • PLAY LOOP • CAPTURE PATTERN", fx + 20, seqY + 16);

          const cols = isMob ? 8 : 16;
          const rows = 4;
          const gw = fw - 44;
          const cw = gw / cols;
          const ch = Math.min(24, (seqH - 36) / rows);
          const activeCol = Math.floor(sp * cols * 2) % cols;
          const rowCols = ["#f43f5e", "#f59e0b", "#38bdf8", "#10b981"];

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const on = (r === 0 && c % 4 === 0) || (r === 1 && c % 4 === 2) || (r === 2 && c % 2 === 0) || (r === 3 && c === 6);
              ctx.fillStyle = on ? rowCols[r] : "#1e293b";
              ctx.beginPath();
              ctx.roundRect(fx + 22 + c * cw + 1, seqY + 24 + r * (ch + 4), cw - 3, ch, 4);
              ctx.fill();
              if (c === activeCol) {
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
            }
          }
          drawPointer(ctx, fx + 22 + activeCol * cw + cw / 2, seqY + 24 + ch * 1.5, true, t, isMob);
        }
      } else if (scene.id === "finalize_master") {
        // Scene 9: Finalize & Master Screen (Vinyl, Master Waveform, Mastering Console, AI Lyrics, Download WAV)
        const colW = isMob ? fw - 20 : (fw - 30) / 2;
        const leftX = fx + 10;
        const rightX = isMob ? leftX : leftX + colW + 10;

        // Top Disc + Waveform Card
        const card1H = isMob ? wh * 0.48 : wh - 12;
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(leftX, wy + 4, colW, card1H, 12);
        ctx.fill();

        // Spinning Vinyl + Cover Art
        const vx = leftX + 46;
        const vy = wy + 48;
        ctx.save();
        ctx.translate(vx, vy);
        ctx.rotate(t * 2.2);
        ctx.fillStyle = "#020617";
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#2563eb";
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Title + Auto Studio Cover badge
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Song: My Song Mix", leftX + 86, wy + 34);
        ctx.fillStyle = "#93c5fd";
        ctx.font = "9px monospace";
        ctx.fillText("Artist: Studio Producer", leftX + 86, wy + 50);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(leftX + 86, wy + 58, 108, 18, 5);
        ctx.fill();
        ctx.fillStyle = "#a5b4fc";
        ctx.font = "bold 8px monospace";
        ctx.fillText("✨ Auto Studio Cover", leftX + 92, wy + 70);

        // Master Waveform Scrubber
        const wfY = wy + 88;
        ctx.fillStyle = "#020617";
        ctx.beginPath();
        ctx.roundRect(leftX + 10, wfY, colW - 20, 44, 8);
        ctx.fill();
        for (let i = 0; i < 40; i++) {
          const bh = 6 + 26 * Math.abs(Math.sin(i * 0.55));
          ctx.fillStyle = i / 40 <= sp ? "#38bdf8" : "#475569";
          ctx.fillRect(leftX + 16 + (i * (colW - 32)) / 40, wfY + (44 - bh) / 2, 3, bh);
        }

        // Mastering Presets + Peak Normalize
        const mpY = wfY + 54;
        const presets = ["Transparent", "Warm", "Club Punch", "Broadcast"];
        presets.forEach((p, idx) => {
          const pw = (colW - 32) / 4;
          const px = leftX + 10 + idx * (pw + 4);
          ctx.fillStyle = idx === 2 ? "#1d4ed8" : "#020617";
          ctx.beginPath();
          ctx.roundRect(px, mpY, pw, 26, 6);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 7.5px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(p, px + pw / 2, mpY + 16);
        });
        ctx.fillStyle = "#34d399";
        ctx.font = "bold 8px monospace";
        ctx.textAlign = "left";
        ctx.fillText("✓ Peak Normalize (-0.5 dB)  |  PEAK -0.3 dB  |  RMS -11.5 dB", leftX + 12, mpY + 42);

        // Download WAV + ID3 button
        const dlY = mpY + 52;
        ctx.fillStyle = "#059669";
        ctx.beginPath();
        ctx.roundRect(leftX + 10, dlY, colW - 20, 26, 8);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⬇ DOWNLOAD MASTER (.WAV + ID3)", leftX + colW / 2, dlY + 17);

        // Right / Bottom Card: Track Lyrics Studio
        const lyY = isMob ? wy + card1H + 10 : wy + 4;
        const lyH = isMob ? wh - card1H - 16 : wh - 12;
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(rightX, lyY, colW, lyH, 12);
        ctx.fill();

        ctx.fillStyle = "#93c5fd";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "left";
        ctx.fillText("TRACK LYRICS STUDIO • ID3 USLT", rightX + 12, lyY + 20);

        ctx.fillStyle = "#020617";
        ctx.beginPath();
        ctx.roundRect(rightX + 10, lyY + 30, colW - 20, lyH - 68, 8);
        ctx.fill();
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "9px sans-serif";
        ctx.fillText("[Intro]  (Romantic & Melodic)", rightX + 18, lyY + 48);
        ctx.fillText("[Verse 1]  Beneath the evening sky...", rightX + 18, lyY + 64);
        ctx.fillText("[Chorus]  Sing it out, let rhythm flow...", rightX + 18, lyY + 80);

        // AI LYRICS + SMART TEMPLATE buttons
        ctx.fillStyle = "#1e3a8a";
        ctx.beginPath();
        ctx.roundRect(rightX + 10, lyY + lyH - 30, 82, 22, 6);
        ctx.fill();
        ctx.fillStyle = "#bfdbfe";
        ctx.font = "bold 8px sans-serif";
        ctx.fillText("✨ AI LYRICS", rightX + 20, lyY + lyH - 16);

        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(rightX + 98, lyY + lyH - 30, 96, 22, 6);
        ctx.fill();
        ctx.fillStyle = "#6ee7b7";
        ctx.fillText("🪄 TEMPLATE", rightX + 108, lyY + lyH - 16);

        drawPointer(
          ctx,
          sp < 0.5 ? leftX + colW * 0.6 : leftX + colW * 0.5,
          sp < 0.5 ? mpY + 13 : dlY + 13,
          sp > 0.65,
          t,
          isMob
        );
      } else {
        // === MAIN DAW WORKSTATION SCREEN (Steps 1 to 6) ===
        const showLeft = !isMob;
        const showRight = !isMob;
        const leftW = showLeft ? 190 : 0;
        const rightW = showRight ? 210 : 0;
        const midX = fx + (showLeft ? leftW + 8 : 8);
        const midW = fw - leftW - rightW - (isMob ? 16 : 24);

        // Left Column: Sound & Sources (Desktop)
        if (showLeft) {
          ctx.fillStyle = "#090f21";
          ctx.fillRect(fx + 4, wy, leftW, wh);

          const micActive = scene.id === "sources_mic" && sp < 0.45;
          // Mic Recorder Card
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 8, wy + 6, leftW - 10, 62, 10);
          ctx.fill();
          ctx.fillStyle = "#f472b6";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "left";
          ctx.fillText(micActive ? "LIVE MIC • ● 03s" : "LIVE VOCAL / MIC", fx + 16, wy + 22);
          ctx.fillStyle = micActive ? "#e11d48" : "#831843";
          ctx.beginPath();
          ctx.roundRect(fx + 14, wy + 34, leftW - 22, 24, 7);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(micActive ? "Stop Recording" : "🎙️ Record Microphone", fx + 8 + (leftW - 10) / 2, wy + 49);

          // 65+ Instruments Card
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 8, wy + 76, leftW - 10, 58, 10);
          ctx.fill();
          ctx.fillStyle = "#94a3b8";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "left";
          ctx.fillText("65+ INSTRUMENTS", fx + 16, wy + 92);
          ctx.fillStyle = "#2563eb";
          ctx.beginPath();
          ctx.roundRect(fx + 122, wy + 102, 54, 22, 6);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 8.5px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Open", fx + 149, wy + 116);

          // Quick Studio Loops
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 8, wy + 142, leftW - 10, 128, 10);
          ctx.fill();
          ctx.fillStyle = "#94a3b8";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "left";
          ctx.fillText("QUICK STUDIO LOOPS", fx + 16, wy + 158);
          const loops = ["+ Sitar", "+ Tabla", "+ Dhol", "+ Flute", "+ 808 Beat", "+ Guitar", "+ Piano", "✨ Demo"];
          loops.forEach((lp, i) => {
            const lx = fx + 14 + (i % 2) * 84;
            const ly = wy + 166 + Math.floor(i / 2) * 24;
            ctx.fillStyle = i === 7 ? "#1d4ed8" : "#020617";
            ctx.beginPath();
            ctx.roundRect(lx, ly, 78, 20, 5);
            ctx.fill();
            ctx.fillStyle = "#cbd5e1";
            ctx.font = "bold 8px sans-serif";
            ctx.fillText(lp, lx + 6, ly + 13);
          });

          // Import File Card
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(fx + 8, wy + 278, leftW - 10, 52, 10);
          ctx.fill();
          ctx.fillStyle = "#60a5fa";
          ctx.font = "bold 8.5px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⬆ Select Audio File (.mp3/.wav)", fx + 8 + (leftW - 10) / 2, wy + 308);
        }

        // Center Column: Dynamic Analyzer + Scrubber + Transport + Timeline + Inspector
        // 1. Dynamic Analyzer
        const anH = isMob ? 52 : 62;
        ctx.fillStyle = "#070c1e";
        ctx.beginPath();
        ctx.roundRect(midX, wy + 4, midW, anH, 10);
        ctx.fill();
        ctx.strokeStyle = "#1e3a8a";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = "#38bdf8";
        ctx.font = "bold 8px monospace";
        ctx.textAlign = "left";
        ctx.fillText(
          scene.id === "transport_analyzer" && sp > 0.45 ? "DYNAMIC ANALYZER • SCOPE" : "DYNAMIC ANALYZER • SPECTRUM",
          midX + 10,
          wy + 18
        );

        const bars = isMob ? 24 : 38;
        for (let b = 0; b < bars; b++) {
          const bh = 6 + (anH - 26) * Math.abs(Math.sin(b * 0.45 + t * 5));
          ctx.fillStyle = "#3b82f6";
          ctx.fillRect(midX + 12 + (b * (midW - 24)) / bars, wy + anH - 6 - bh, Math.max(2, (midW - 30) / bars - 2), bh);
        }

        // 2. Timeline Scrubber & Transport Bar
        const trY = wy + anH + 10;
        const trH = isMob ? 42 : 44;
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(midX, trY, midW, trH, 10);
        ctx.fill();

        // Play, Stop, Loop, Undo, Redo circles
        const btns = [
          { lbl: "▶", bg: "#d97706" },
          { lbl: "↺", bg: "#1e293b" },
          { lbl: "🔁", bg: "#4338ca" },
          { lbl: "↶", bg: "#1e293b" },
          { lbl: "↷", bg: "#1e293b" },
        ];
        btns.forEach((bt, i) => {
          const bx = midX + 10 + i * (isMob ? 28 : 32);
          ctx.fillStyle = bt.bg;
          ctx.beginPath();
          ctx.arc(bx + 11, trY + 22, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(bt.lbl, bx + 11, trY + 25);
        });

        // CLICK 110 BPM + Master Vol
        ctx.fillStyle = "#065f46";
        ctx.beginPath();
        ctx.roundRect(midX + midW - (isMob ? 98 : 154), trY + 11, isMob ? 90 : 144, 22, 7);
        ctx.fill();
        ctx.fillStyle = "#6ee7b7";
        ctx.font = "bold 8px monospace";
        ctx.fillText(isMob ? "CLICK 110 BPM" : "CLICK ON 110 BPM • VOL 100%", midX + midW - (isMob ? 53 : 82), trY + 25);

        // 3. Timeline Track Layers OR Welcome Cards (Step 1)
        const tlY = trY + trH + 8;
        const tlH = isMob ? wh - (tlY - wy) - (scene.id === "dsp_rack" ? 132 : 84) : wh - (tlY - wy) - 6;
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(midX, tlY, midW, tlH, 10);
        ctx.fill();

        if (scene.id === "header_start" && sp < 0.65) {
          // Welcome Cards
          ctx.fillStyle = "#f8fafc";
          ctx.font = `bold ${isMob ? 10 : 12}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("Welcome to MUSIC & SONG EDITOR", midX + midW / 2, tlY + 34);

          const cards = [
            { title: "Demo Fusion", c: "#2563eb" },
            { title: "Record Mic", c: "#db2777" },
            { title: "65+ Synths", c: "#7c3aed" },
            { title: "Import Audio", c: "#059669" },
          ];
          const cw = (midW - 36) / (isMob ? 2 : 4);
          cards.forEach((cd, i) => {
            const cx = midX + 12 + (isMob ? (i % 2) * (cw + 8) : i * (cw + 4));
            const cy = tlY + 54 + (isMob ? Math.floor(i / 2) * 58 : 0);
            ctx.fillStyle = `${cd.c}33`;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cw, 48, 8);
            ctx.fill();
            ctx.strokeStyle = cd.c;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 8.5px sans-serif";
            ctx.fillText(cd.title, cx + cw / 2, cy + 28);
          });
        } else {
          // Multi-Track Waveforms + M / S + Inspector!
          ctx.fillStyle = "#94a3b8";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "left";
          ctx.fillText("TIMELINE TRACK LAYERS (4) • SNAP: 0.5s • ZOOM 1x", midX + 10, tlY + 16);

          const layers = [
            { name: "Sitar Alap Drone", c: "#f59e0b", x: 0.02, w: 0.9, muted: false, solo: scene.id === "timeline_layers" && sp > 0.6 },
            { name: "Classic TeenTaal Tabla", c: "#fb923c", x: 0.02, w: 0.9, muted: scene.id === "timeline_layers" && sp > 0.25 && sp < 0.6, solo: false },
            { name: "Punjabi Dhol Groove", c: "#fb7185", x: scene.id === "timeline_layers" ? 0.16 + 0.08 * Math.sin(sp * 4) : 0.22, w: 0.66, muted: false, solo: false },
          ];

          layers.forEach((ly, idx) => {
            const ry = tlY + 24 + idx * 34;
            ctx.fillStyle = "#020617";
            ctx.beginPath();
            ctx.roundRect(midX + 8, ry, midW - 16, 30, 7);
            ctx.fill();

            const bx = midX + 10 + (midW - 20) * ly.x;
            const bw = (midW - 20) * ly.w;
            ctx.fillStyle = ly.muted ? "rgba(71,85,105,0.3)" : `${ly.c}33`;
            ctx.beginPath();
            ctx.roundRect(bx, ry + 8, bw, 18, 5);
            ctx.fill();
            ctx.strokeStyle = ly.muted ? "#475569" : ly.c;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = "#e2e8f0";
            ctx.font = "bold 7.5px monospace";
            ctx.textAlign = "left";
            ctx.fillText(ly.name, bx + 6, ry + 20);

            // M and S buttons
            ctx.fillStyle = ly.muted ? "#e11d48" : "#0f172a";
            ctx.fillRect(midX + midW - 44, ry + 3, 14, 10);
            ctx.fillStyle = ly.solo ? "#f59e0b" : "#0f172a";
            ctx.fillRect(midX + midW - 26, ry + 3, 14, 10);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 7px monospace";
            ctx.fillText("M", midX + midW - 40, ry + 10);
            ctx.fillText("S", midX + midW - 22, ry + 10);
          });

          // Live Needle
          const nx = midX + 10 + (midW - 20) * ((t * 0.25) % 1);
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(nx, tlY + 22);
          ctx.lineTo(nx, tlY + 126);
          ctx.stroke();

          // Layer Inspector box below tracks
          const insY = tlY + 132;
          if (insY + 46 < tlY + tlH) {
            ctx.fillStyle = "#020617";
            ctx.beginPath();
            ctx.roundRect(midX + 8, insY, midW - 16, tlH - 138, 8);
            ctx.fill();
            ctx.fillStyle = "#60a5fa";
            ctx.font = "bold 8px monospace";
            ctx.fillText("INSPECTOR: Reverse • Duplicate • Pitch (+2 st) • Speed (1.2x) • Trim • Split", midX + 14, insY + 16);
            ctx.fillStyle = "#94a3b8";
            ctx.font = "8px monospace";
            ctx.fillText("START: 0.0s   VOL: 100%   PAN: Center   FADE IN/OUT: 0.4s", midX + 14, insY + 34);
          }
        }

        // Right Column (Desktop) OR Bottom DSP Panel (Mobile Step 6): Equalizer, Presets, Dynamic & Voice FX Switches!
        if (showRight || (isMob && scene.id === "dsp_rack")) {
          const rx = showRight ? fx + fw - rightW - 4 : midX;
          const ry = showRight ? wy + 4 : tlY + tlH + 6;
          const rw = showRight ? rightW : midW;
          const rh = showRight ? wh - 8 : 124;

          ctx.fillStyle = "#090f21";
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 10);
          ctx.fill();

          ctx.fillStyle = "#e2e8f0";
          ctx.font = "bold 8.5px monospace";
          ctx.textAlign = "left";
          ctx.fillText("GRAPHIC EQUALIZER", rx + 10, ry + 16);
          drawToggleSwitch(ctx, rx + rw - 66, ry + 7, true, "ON");

          // EQ Preset chips
          ["Flat", "Deep Bass", "Vocal"].forEach((pr, i) => {
            ctx.fillStyle = i === 1 && scene.id === "dsp_rack" ? "#2563eb" : "#0f172a";
            ctx.beginPath();
            ctx.roundRect(rx + 10 + i * 62, ry + 26, 58, 16, 4);
            ctx.fill();
            ctx.fillStyle = "#cbd5e1";
            ctx.font = "bold 7.5px monospace";
            ctx.fillText(pr, rx + 14 + i * 62, ry + 37);
          });

          // 5 EQ Bars
          const eqTop = ry + 48;
          const eqH = isMob ? 36 : 72;
          for (let i = 0; i < 5; i++) {
            const ex = rx + 22 + i * ((rw - 44) / 5);
            const lvl = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2 + i));
            ctx.fillStyle = "#020617";
            ctx.fillRect(ex, eqTop, 8, eqH);
            ctx.fillStyle = "#3b82f6";
            ctx.fillRect(ex, eqTop + eqH * (1 - lvl), 8, eqH * lvl);
          }

          if (!isMob) {
            // Bass Boost & Surround Switches + Vocal FX
            drawToggleSwitch(ctx, rx + 12, eqTop + eqH + 16, true, "BASS BOOST");
            drawToggleSwitch(ctx, rx + 114, eqTop + eqH + 16, scene.id === "dsp_rack", "SURROUND");

            const vTop = eqTop + eqH + 46;
            ctx.fillStyle = "#0f172a";
            ctx.beginPath();
            ctx.roundRect(rx + 8, vTop, rw - 16, 128, 10);
            ctx.fill();
            ctx.fillStyle = "#93c5fd";
            ctx.font = "bold 8.5px monospace";
            ctx.fillText("VOCAL & VOICE FX", rx + 16, vTop + 18);
            drawToggleSwitch(ctx, rx + rw - 52, vTop + 9, true);

            ctx.fillStyle = "#cbd5e1";
            ctx.font = "8px sans-serif";
            ctx.fillText("Warm • Bright • Temple Echo • Robot", rx + 16, vTop + 42);
            ctx.fillText("Reverb: 35%   |   Echo: 20%", rx + 16, vTop + 62);
            drawToggleSwitch(ctx, rx + 16, vTop + 82, true, "NOISE GATE");
            drawToggleSwitch(ctx, rx + 112, vTop + 82, true, "ENHANCE");
          }
        }

        // Animated Cursor / Tap highlighting exact feature per Scene!
        let px = midX + midW * 0.5;
        let py = wy + 16;
        if (scene.id === "header_start") {
          px = sp < 0.4 ? fx + 120 : midX + midW * 0.25;
          py = sp < 0.4 ? fy + 24 : tlY + 75;
        } else if (scene.id === "sources_mic") {
          px = showLeft ? fx + 90 : midX + midW * 0.3;
          py = showLeft ? wy + 46 + sp * 140 : tlY + 75;
        } else if (scene.id === "transport_analyzer") {
          px = midX + 20 + sp * 110;
          py = trY + 22;
        } else if (scene.id === "timeline_layers") {
          px = midX + midW - (sp > 0.5 ? 19 : 37);
          py = tlY + 30 + (sp > 0.5 ? 0 : 34);
        } else if (scene.id === "layer_inspector") {
          px = midX + 90 + sp * 140;
          py = tlY + 150;
        } else if (scene.id === "dsp_rack") {
          px = showRight ? fx + fw - rightW + 40 + sp * 90 : midX + 80;
          py = showRight ? wy + 34 + sp * 150 : tlY + tlH + 34;
        }
        drawPointer(ctx, px, py, Math.sin(t * 6) > 0.2, t, isMob);
      }

      ctx.restore();

      // === ENGLISH SUBTITLE BAR (Pixel-wrapped, zero clipping) ===
      if (showSubtitles) {
        ctx.font = `600 ${isMob ? 11 : 13}px sans-serif`;
        const maxTextW = w - 48;
        const words = scene.subtitle.split(" ");
        const lines: string[] = [];
        let cur = "";
        for (const wd of words) {
          const cand = cur ? `${cur} ${wd}` : wd;
          if (ctx.measureText(cand).width <= maxTextW) {
            cur = cand;
          } else {
            if (cur) lines.push(cur);
            cur = wd;
          }
        }
        if (cur) lines.push(cur);

        const lh = isMob ? 15 : 18;
        const subH = Math.max(isMob ? 64 : 48, lines.length * lh + 14);
        const subY = h - subH - 8;

        ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
        ctx.beginPath();
        ctx.roundRect(14, subY, w - 28, subH, 12);
        ctx.fill();
        ctx.strokeStyle = "rgba(59, 130, 246, 0.45)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "center";
        const firstY = subY + (subH - (lines.length - 1) * lh) / 2 + 4;
        lines.forEach((ln, idx) => ctx.fillText(ln, w / 2, firstY + idx * lh));
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, videoMode, showSubtitles, stopVoice]);

  const handleSeek = (sec: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_DURATION, sec));
    pauseOffsetRef.current = clamped;
    lastUiTimeRef.current = clamped;
    startWallRef.current = performance.now() - clamped * 1000;
    setCurrentTime(clamped);
    const nextScene = SCENES.find((s) => clamped >= s.start && clamped < s.end) || SCENES[SCENES.length - 1];
    lastSpokenSceneRef.current = nextScene.id;
    if (isPlaying) speakScene(nextScene);
  };

  const handleRestart = () => {
    lastSpokenSceneRef.current = null;
    handleSeek(0);
    setIsPlaying(true);
  };

  const handleExportWebmVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") return;
    setIsExportingVideo(true);
    try {
      if (audioContext.state === "suspended") await audioContext.resume();
      const dest = audioContext.createMediaStreamDestination();
      mediaDestRef.current = dest;
      const canvasStream = canvas.captureStream(30);
      const combined = new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
      const supportedMime = candidates.find(
        (m) => typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(m)
      );
      const recorder = supportedMime
        ? new MediaRecorder(combined, { mimeType: supportedMime })
        : new MediaRecorder(combined);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        mediaDestRef.current = null;
        recorderRef.current = null;
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `music_song_editor_${videoMode}_tour.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setIsExportingVideo(false);
      };
      handleRestart();
      recorder.start();
      setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 15000);
    } catch {
      setIsExportingVideo(false);
    }
  };

  return (
    <div
      id="studio-tutorial-video-modal"
      className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[9999] flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in"
      onClick={() => {
        stopVoice();
        onClose();
      }}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl p-4 sm:p-5 shadow-2xl flex flex-col gap-3.5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <Sparkles size={16} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-xs sm:text-sm font-black tracking-wider text-white uppercase">
                MUSIC &amp; SONG EDITOR — STEP-BY-STEP VIDEO TOUR
              </h2>
              <span className="text-[10px] text-slate-400 font-mono">
                Every Feature, Switch &amp; Button • English AI Voice + Subtitles
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setVideoMode("desktop");
                handleRestart();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                videoMode === "desktop" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
              }`}
            >
              <Monitor size={14} />
              <span>Desktop App Video</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoMode("mobile");
                handleRestart();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                videoMode === "mobile" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
              }`}
            >
              <Smartphone size={14} />
              <span>Mobile App Video</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              stopVoice();
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close video tour"
          >
            <X size={16} />
          </button>
        </div>

        {/* App-Screen Video Canvas */}
        <div className="w-full flex justify-center bg-slate-950 rounded-2xl border border-slate-800 p-2 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={videoMode === "desktop" ? 960 : 370}
            height={videoMode === "desktop" ? 520 : 610}
            className={`rounded-xl shadow-2xl border border-slate-800/80 ${
              videoMode === "desktop" ? "w-full max-w-[900px] aspect-[960/520]" : "h-[440px] sm:h-[510px] w-auto"
            }`}
          />
        </div>

        {/* Step-by-Step Chapter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {SCENES.map((sc) => {
            const active = currentScene.id === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSeek(sc.start + 0.05)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold whitespace-nowrap border cursor-pointer transition-all ${
                  active
                    ? "bg-blue-600 border-blue-500 text-white"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {sc.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Video Controls */}
        <div className="flex flex-col gap-2 bg-slate-950/90 border border-slate-800 rounded-2xl p-3">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={TOTAL_DURATION}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleSeek(parseFloat(e.target.value))}
              aria-label="Video timeline"
              className="flex-1 h-1.5 accent-blue-500 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-blue-400 font-bold w-20 text-right">
              {Math.floor(currentTime)}s / {TOTAL_DURATION}s
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    setIsPlaying(false);
                    stopVoice();
                  } else {
                    if (currentTime >= TOTAL_DURATION) handleRestart();
                    else {
                      startWallRef.current = performance.now() - pauseOffsetRef.current * 1000;
                      lastSpokenSceneRef.current = null;
                      setIsPlaying(true);
                    }
                  }
                }}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>

              <button
                type="button"
                onClick={handleRestart}
                className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Replay</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (!next) stopVoice();
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  soundEnabled ? "bg-slate-900 border-slate-700 text-emerald-400" : "bg-slate-950 border-slate-800 text-slate-500"
                }`}
              >
                {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                <span>{soundEnabled ? "AI Sound On" : "Muted"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next) stopVoice();
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  voiceEnabled ? "bg-blue-950/60 border-blue-700/60 text-blue-300" : "bg-slate-950 border-slate-800 text-slate-500"
                }`}
              >
                {voiceEnabled ? "Voice ON" : "Voice OFF"}
              </button>

              <button
                type="button"
                onClick={() => setShowSubtitles((s) => !s)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  showSubtitles ? "bg-indigo-950/60 border-indigo-600/60 text-indigo-300" : "bg-slate-950 border-slate-800 text-slate-500"
                }`}
              >
                <Subtitles size={13} />
                <span>CC</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isExportingVideo}
              onClick={handleExportWebmVideo}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download size={13} className="text-emerald-400" />
              <span>{isExportingVideo ? "Recording Clip..." : "Save Clip (.webm)"}</span>
            </button>
          </div>
        </div>

        {/* Official App Links */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-blue-950/20 border border-blue-900/40 rounded-2xl p-3">
          <span className="text-[11px] font-mono font-bold text-blue-300 uppercase">Official App Links:</span>
          <div className="flex flex-wrap items-center gap-2">
            {APP_LINKS.map((lnk) => (
              <a
                key={lnk.url}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-blue-950 border border-blue-700/50 text-xs font-mono text-blue-300 hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <span>{lnk.url}</span>
                <ExternalLink size={12} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

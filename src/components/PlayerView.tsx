import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  Edit3,
  Check,
  Download,
  Music,
  Sparkles,
  Image as ImageIcon,
  FileText,
  Wand2,
  Sliders,
  Copy,
  User,
  Gauge,
} from "lucide-react";
import {
  AudioEngine,
  MasteringPreset,
  AudioBufferStats,
} from "../utils/audioEngine";
import { AudioClip, INDIAN_LANGUAGES, LYRIC_MOODS } from "../types";
import { WaveformVisualizer } from "./WaveformVisualizer";

interface PlayerViewProps {
  engine: AudioEngine;
  bakedBuffer: AudioBuffer | null;
  onBackToEditor: () => void;
  clips: AudioClip[];
  initialTitle?: string;
  onTitleChange?: (nextTitle: string) => void;
}

const MASTERING_PRESETS: { id: MasteringPreset; label: string; desc: string }[] = [
  { id: "transparent", label: "Transparent Studio", desc: "Clean neutral mix with gentle safety limiter" },
  { id: "warm_vinyl", label: "Warm Analog", desc: "Lush low-mid warmth & smooth top rolloff" },
  { id: "club_punch", label: "Club Punch", desc: "Deep sub-bass & crisp high-end presence" },
  { id: "broadcast", label: "Broadcast Loud", desc: "Tight vocal clarity & maximized loudness" },
  { id: "acoustic_air", label: "Acoustic Air", desc: "Natural body with shimmering airy sparkle" },
];

function buildLocalTemplateLyrics(
  title: string,
  language: string,
  mood: string,
  instruments: string[]
): string {
  const trackLabel = title.trim() || "Untitled Studio Master";
  const instLine = instruments.length > 0 ? instruments.slice(0, 3).join(", ") : "strings and rhythm";
  return `[Intro]
(${mood} atmosphere with ${instLine})

[Verse 1]
Beneath the evening sky, "${trackLabel}" begins to flow,
Every note carries a feeling only quiet hearts know.
In ${language} cadence, the melody rises slow,
Painting echoes in the silence with a warm golden glow.

[Chorus]
Sing it out, let the rhythm hold the night,
"${trackLabel}" shining softly in the silver light.
Every beat, every chord, bringing distant dreams in sight,
Play the melody again till the morning feels bright.

[Verse 2]
Through the gentle pulse of ${instLine} in the air,
Memories drift like embers without a single care.
Hold the harmony steady, let the cadence breathe and soar,
Every bar leaves us wishing for one more encore.

[Chorus]
Sing it out, let the rhythm hold the night,
"${trackLabel}" shining softly in the silver light.
Every beat, every chord, bringing distant dreams in sight,
Play the melody again till the morning feels bright.

[Bridge]
Slow down the tempo, let the quiet spaces speak,
Stronger in the stillness than the words we try to seek.

[Outro]
Fading out gently on the final resonant tone,
"${trackLabel}" lingers on after the song has flown.`;
}

function createAutoCoverDataUrl(title: string, artist: string, mood: string): string | undefined {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, "#020617");
    grad.addColorStop(0.5, "#1e3a8a");
    grad.addColorStop(1, "#312e81");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 2;
    for (const r of [85, 135, 185, 230]) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText((title || "Studio Master").slice(0, 22), 256, 228);

    ctx.fillStyle = "#93c5fd";
    ctx.font = "600 18px sans-serif";
    ctx.fillText((artist || "Music & Song Studio").slice(0, 28), 256, 266);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "14px monospace";
    ctx.fillText((mood || "Master Mix").slice(0, 30), 256, 302);

    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "bold 12px monospace";
    ctx.fillText("MUSIC & SONG STUDIO • 44.1KHZ STEREO", 256, 468);

    return canvas.toDataURL("image/jpeg", 0.9);
  } catch {
    return undefined;
  }
}

export const PlayerView: React.FC<PlayerViewProps> = ({
  engine,
  bakedBuffer,
  onBackToEditor,
  clips,
  initialTitle,
  onTitleChange,
}) => {
  const [songTitle, setSongTitle] = useState(initialTitle || "Untitled Studio Mix");
  const [artistName, setArtistName] = useState("Music & Song Studio");
  const [lyrics, setLyrics] = useState(
    "[Intro]\n\n[Chorus]\nCompose your catchy song hook here...\n\n[Verse 1]\nWrite your rhythmic verses...\n\n[Chorus]\nRepeat your main chorus hook...\n\n[Outro]"
  );

  const [isEditingLyrics, setIsEditingLyrics] = useState(false);
  const [editableLyricsText, setEditableLyricsText] = useState(lyrics);
  const [copiedLyrics, setCopiedLyrics] = useState(false);

  const [selectedLanguage, setSelectedLanguage] = useState("english");
  const [songMood, setSongMood] = useState(LYRIC_MOODS[0]);
  const [isGeneratingLyrics, setIsGeneratingLyrics] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(undefined);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  // Mastering DSP State
  const [masteringPreset, setMasteringPreset] = useState<MasteringPreset>("transparent");
  const [normalizeAudio, setNormalizeAudio] = useState<boolean>(true);
  const [outputGain, setOutputGain] = useState<number>(1.0);
  const [masteredBuffer, setMasteredBuffer] = useState<AudioBuffer | null>(bakedBuffer);
  const [isApplyingMaster, setIsApplyingMaster] = useState(false);

  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);

  const playbackSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackGainRef = useRef<GainNode | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const pausedTimeOffsetRef = useRef<number>(0);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // Debounced offline mastering render (avoids flooding OfflineAudioContext while dragging Master Drive)
  useEffect(() => {
    let cancelled = false;
    if (!bakedBuffer) {
      setMasteredBuffer(null);
      return;
    }

    setIsApplyingMaster(true);
    const debounce = setTimeout(() => {
      engine
        .applyMasteringOffline(bakedBuffer, {
          preset: masteringPreset,
          normalize: normalizeAudio,
          outputGain,
        })
        .then((rendered) => {
          if (!cancelled) {
            setMasteredBuffer(rendered);
            setIsApplyingMaster(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setMasteredBuffer(bakedBuffer);
            setIsApplyingMaster(false);
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  }, [bakedBuffer, masteringPreset, normalizeAudio, outputGain, engine]);

  const activeBuffer = masteredBuffer || bakedBuffer;
  const totalDuration = activeBuffer ? activeBuffer.duration : 8.0;

  // Seamlessly hot-swap active player source when user switches Mastering Preset/Drive while playing
  useEffect(() => {
    if (!isPlayingRef.current || !activeBuffer) return;
    const ctx = engine.getContext();
    const currentOffset = Math.max(0, Math.min(activeBuffer.duration - 0.05, ctx.currentTime - playStartTimeRef.current));
    startPlayback(currentOffset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masteredBuffer]);

  const bufferStats: AudioBufferStats | null = useMemo(() => {
    if (!activeBuffer) return null;
    return engine.analyzeBufferStats(activeBuffer);
  }, [activeBuffer, engine]);

  const masterPeaks = useMemo(() => {
    if (!activeBuffer) return [];
    return engine.computeWaveformPeaks(activeBuffer, 120);
  }, [activeBuffer, engine]);

  const estimatedWavMb = activeBuffer
    ? ((activeBuffer.length * activeBuffer.numberOfChannels * 2) / (1024 * 1024)).toFixed(2)
    : "0.00";

  // Draw interactive master waveform scrubber canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || masterPeaks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const progressRatio = totalDuration > 0 ? Math.min(1, Math.max(0, playProgress / totalDuration)) : 0;
    const barW = w / masterPeaks.length;

    masterPeaks.forEach((pk, idx) => {
      const barH = Math.max(4, pk * (h - 10));
      const x = idx * barW;
      const y = (h - barH) / 2;
      const barRatio = idx / masterPeaks.length;
      ctx.fillStyle = barRatio <= progressRatio ? "#38bdf8" : "rgba(100, 116, 139, 0.45)";
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y, Math.max(1.5, barW - 1.5), barH, 2);
      ctx.fill();
    });

    // Playhead vertical line
    const needleX = progressRatio * w;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(Math.max(0, needleX - 1), 0, 2, h);
  }, [masterPeaks, playProgress, totalDuration]);

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, [bakedBuffer]);

  const fadeAndStopPlaybackNodes = () => {
    const src = playbackSourceRef.current;
    const gain = playbackGainRef.current;
    playbackSourceRef.current = null;
    playbackGainRef.current = null;
    if (!src) return;
    try {
      const ctx = engine.getContext();
      const now = ctx.currentTime;
      if (gain) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.012);
        src.stop(now + 0.015);
      } else {
        src.stop();
      }
      setTimeout(() => {
        try { src.disconnect(); } catch {}
        try { gain?.disconnect(); } catch {}
      }, 30);
    } catch {}
  };

  const startPlayback = (overrideOffset?: number) => {
    if (!activeBuffer) return;
    fadeAndStopPlaybackNodes();
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }

    const ctx = engine.getContext();
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const source = ctx.createBufferSource();
    source.buffer = activeBuffer;

    const now = ctx.currentTime + 0.004;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(1.0, now + 0.008);

    source.connect(masterGain);
    masterGain.connect(engine.getMasterInput());

    const startPos = Math.max(
      0,
      Math.min(
        Math.max(0, totalDuration - 0.05),
        overrideOffset !== undefined ? overrideOffset : pausedTimeOffsetRef.current
      )
    );
    pausedTimeOffsetRef.current = startPos;
    source.start(now, startPos);

    playbackSourceRef.current = source;
    playbackGainRef.current = masterGain;
    playStartTimeRef.current = now - startPos;
    setIsPlaying(true);

    progressIntervalRef.current = setInterval(() => {
      const elapsed = ctx.currentTime - playStartTimeRef.current;
      if (elapsed >= totalDuration) {
        stopPlayback();
      } else {
        setPlayProgress(elapsed);
      }
    }, 80);
  };

  const pausePlayback = () => {
    if (isPlaying && playbackSourceRef.current) {
      const ctx = engine.getContext();
      pausedTimeOffsetRef.current = Math.max(0, Math.min(totalDuration, ctx.currentTime - playStartTimeRef.current));
      fadeAndStopPlaybackNodes();
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      setIsPlaying(false);
    }
  };

  const stopPlayback = () => {
    fadeAndStopPlaybackNodes();
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    setIsPlaying(false);
    setPlayProgress(0);
    pausedTimeOffsetRef.current = 0;
  };

  const handleTogglePlay = () => {
    if (isPlaying) pausePlayback();
    else startPlayback();
  };

  const handleSeek = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, nextSec));
    pausedTimeOffsetRef.current = clamped;
    setPlayProgress(clamped);
    if (isPlaying) {
      startPlayback(clamped);
    }
  };

  const handleAutoGenerateLyrics = async () => {
    setIsGeneratingLyrics(true);
    setGenerationError("");
    try {
      const clipNames = clips.map((c) => c.name).filter(Boolean);
      const langObj = INDIAN_LANGUAGES.find((l) => l.code === selectedLanguage);
      const languageText = langObj ? langObj.name : "English";

      const res = await fetch("/api/lyrics/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songTitle: songTitle || "Untitled Studio Master",
          language: languageText,
          mood: songMood,
          instruments: clipNames,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        setGenerationError(
          "AI lyrics endpoint is unavailable on this static host. Click 'Smart Template' to draft structured lyrics offline!"
        );
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 503 && data.code === "MISSING_API_KEY") {
          setGenerationError(
            "AI key is not configured on this server. Click 'Smart Template' to draft structured lyrics offline!"
          );
          return;
        }
        throw new Error(data.error || "Server failed to generate lyrics.");
      }

      if (data.lyrics) {
        setLyrics(data.lyrics);
        setEditableLyricsText(data.lyrics);
      } else {
        throw new Error("No lyrics returned.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong during lyrics generation.";
      setGenerationError(msg);
    } finally {
      setIsGeneratingLyrics(false);
    }
  };

  const handleUseTemplateLyrics = () => {
    const langObj = INDIAN_LANGUAGES.find((l) => l.code === selectedLanguage);
    const languageText = langObj ? langObj.name : "English";
    const generated = buildLocalTemplateLyrics(
      songTitle,
      languageText,
      songMood,
      clips.map((c) => c.name)
    );
    setLyrics(generated);
    setEditableLyricsText(generated);
    setGenerationError("");
  };

  const handleCopyLyrics = async () => {
    try {
      await navigator.clipboard.writeText(lyrics);
      setCopiedLyrics(true);
      setTimeout(() => setCopiedLyrics(false), 2000);
    } catch {}
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAutoCover = () => {
    const generated = createAutoCoverDataUrl(songTitle, artistName, songMood);
    if (generated) setCoverDataUrl(generated);
  };

  const handleDownloadStructuredSong = () => {
    if (!activeBuffer) return;
    try {
      const finalCover = coverDataUrl || createAutoCoverDataUrl(songTitle, artistName, songMood);
      const finalBlob = engine.encodeWavWithID3Lyrics(
        activeBuffer,
        songTitle || "Untitled",
        lyrics,
        finalCover,
        artistName || "Music & Song Studio"
      );
      const downloadUrl = URL.createObjectURL(finalBlob);
      const linkNode = document.createElement("a");
      linkNode.href = downloadUrl;
      const fileSafeTitle = (songTitle || "untitled").toLowerCase().replace(/[^a-z0-9]+/gi, "_");
      linkNode.download = `${fileSafeTitle}_master.wav`;

      document.body.appendChild(linkNode);
      linkNode.click();
      document.body.removeChild(linkNode);
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
    } catch (error) {
      console.error("Audio block tagging download failed", error);
      setGenerationError("Could not export WAV file. Try removing custom cover art or shortening the mix.");
    }
  };

  const handleDownloadLyricsTxt = () => {
    const content = `${songTitle || "Untitled"} — ${artistName}\nLanguage: ${selectedLanguage} | Mood: ${songMood}\n\n${lyrics}`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const fileSafeTitle = (songTitle || "untitled").toLowerCase().replace(/[^a-z0-9]+/gi, "_");
    link.download = `${fileSafeTitle}_lyrics.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div id="player-view-container" className="flex-1 flex flex-col min-h-0 bg-slate-950 overflow-hidden">
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleCoverUpload}
        className="hidden"
      />

      <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-4">
      {/* Top Navigation */}
      <div className="flex items-center justify-between max-w-6xl mx-auto w-full">
        <button
          id="player-back-btn"
          type="button"
          onClick={onBackToEditor}
          className="py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors active:scale-95 text-xs font-semibold cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Back to Studio</span>
        </button>
        <div className="flex items-center gap-2">
          {isApplyingMaster && (
            <span className="text-[10px] font-mono text-amber-400 animate-pulse">Applying Mastering DSP...</span>
          )}
          <span className="text-xs font-bold uppercase tracking-widest text-blue-400 font-mono">
            MASTERING &amp; EXPORT SUITE
          </span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto w-full lg:grid lg:grid-cols-12 lg:gap-6 pb-4 lg:pb-8 flex flex-col gap-5 items-start">
        {/* Left Column (7 cols on lg): Master Player, Waveform Scrubber, Mastering Console */}
        <div className="w-full lg:col-span-7 flex flex-col gap-4">
          <div
            id="final-master-disc-card"
            className="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-5 flex flex-col gap-4 relative overflow-hidden shadow-xl"
          >
            {/* Top Player Row: Vinyl Disc + Metadata Inputs */}
            <div className="flex flex-col sm:flex-row items-center gap-5 z-10">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <div
                  id="vinyl-record-disc"
                  className={`w-full h-full rounded-full bg-slate-950 border-4 border-slate-800 shadow-inner flex items-center justify-center relative overflow-hidden ${
                    isPlaying ? "animate-spin" : ""
                  }`}
                  style={{ animationDuration: "3.5s" }}
                >
                  <div className="absolute inset-2 border border-slate-900/80 rounded-full" />
                  <div className="absolute inset-5 border border-slate-900/70 rounded-full" />
                  <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-slate-900 via-blue-950 to-slate-950 border border-slate-700/60 flex flex-col items-center justify-center text-[6px] font-bold text-center p-1 text-slate-100 z-10 relative overflow-hidden">
                    {coverDataUrl && (
                      <img src={coverDataUrl} alt="Cover art" className="absolute inset-0 w-full h-full object-cover opacity-85" />
                    )}
                    <span className="relative z-10 uppercase tracking-widest text-[5px] text-blue-300 drop-shadow">MASTER</span>
                    <span className="relative z-10 truncate w-full max-w-[44px] text-[7px] drop-shadow">{songTitle || "STUDIO"}</span>
                    <div className="relative z-10 mt-0.5 w-2 h-2 bg-slate-950 border border-slate-700 rounded-full" />
                  </div>
                </div>
              </div>

              <div className="flex-1 w-full flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] font-mono tracking-widest text-slate-400 uppercase">SONG TITLE</label>
                    <input
                      id="finalize-song-title-input"
                      type="text"
                      value={songTitle}
                      onChange={(e) => {
                        setSongTitle(e.target.value);
                        onTitleChange?.(e.target.value);
                      }}
                      placeholder="Type song name..."
                      className="w-full bg-slate-950 px-3 py-1.5 border border-slate-800 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] font-mono tracking-widest text-slate-400 uppercase flex items-center gap-1">
                      <User size={10} /> ARTIST / PRODUCER
                    </label>
                    <input
                      type="text"
                      value={artistName}
                      onChange={(e) => setArtistName(e.target.value)}
                      placeholder="Artist name..."
                      className="w-full bg-slate-950 px-3 py-1.5 border border-slate-800 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-blue-400 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon size={12} />
                    <span>{coverDataUrl ? "Change Cover Art" : "Upload Cover Art"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateAutoCover}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-indigo-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wand2 size={12} />
                    <span>Auto Studio Cover</span>
                  </button>
                  {coverDataUrl && (
                    <img
                      src={coverDataUrl}
                      alt="Cover preview"
                      className="w-7 h-7 rounded-md object-cover border border-slate-700"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Master Waveform Scrubber */}
            <div className="w-full flex flex-col gap-1.5 z-10 bg-slate-950/90 border border-slate-800 rounded-2xl p-3">
              <canvas
                ref={waveformCanvasRef}
                width={640}
                height={68}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  handleSeek(ratio * totalDuration);
                }}
                className="w-full h-16 cursor-pointer rounded-lg"
                title="Click anywhere on waveform to seek"
              />
              <input
                type="range"
                min={0}
                max={totalDuration}
                step={0.05}
                value={playProgress}
                onChange={(e) => handleSeek(parseFloat(e.target.value))}
                aria-label="Seek master playback"
                className="w-full h-1.5 bg-slate-900 rounded-full appearance-none cursor-pointer accent-blue-500"
              />
              <div className="flex justify-between items-center text-[10px] font-mono text-slate-400">
                <span>{playProgress.toFixed(1)}s</span>
                <span className="text-slate-500">Click waveform or drag slider to seek</span>
                <span>{totalDuration.toFixed(1)}s</span>
              </div>
            </div>

            {/* Transport Controls + Live Spectrum */}
            <div className="flex items-center justify-between gap-4 z-10">
              <div className="flex items-center gap-2.5">
                <button
                  id="final-player-reset-btn"
                  type="button"
                  onClick={stopPlayback}
                  className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  title="Stop & Reset"
                >
                  <RotateCcw size={16} />
                </button>
                <button
                  id="final-player-play-btn"
                  type="button"
                  onClick={handleTogglePlay}
                  className="p-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center justify-center shadow-lg shadow-blue-900/40 active:scale-95 transition-all cursor-pointer"
                  title={isPlaying ? "Pause" : "Play Master"}
                >
                  {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}
                </button>
              </div>

              {bufferStats && (
                <div className="flex items-center gap-3 text-[10px] font-mono bg-slate-950/90 px-3 py-2 rounded-xl border border-slate-800">
                  <div className="flex flex-col">
                    <span className="text-slate-500">PEAK</span>
                    <span className="text-emerald-400 font-bold">{bufferStats.peakDb} dB</span>
                  </div>
                  <div className="w-[1px] h-6 bg-slate-800" />
                  <div className="flex flex-col">
                    <span className="text-slate-500">RMS</span>
                    <span className="text-blue-400 font-bold">{bufferStats.rmsDb} dB</span>
                  </div>
                  <div className="w-[1px] h-6 bg-slate-800" />
                  <div className="flex flex-col">
                    <span className="text-slate-500">SIZE</span>
                    <span className="text-slate-200 font-bold">{estimatedWavMb} MB</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Master Analyzer */}
          <WaveformVisualizer analyser={engine.getAnalyser()} isPlaying={isPlaying} />

          {/* Mastering DSP Console */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col gap-3.5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Sliders size={15} className="text-blue-400" />
                <span className="text-xs font-bold tracking-widest text-slate-200 uppercase font-mono">
                  MASTERING CONSOLE
                </span>
              </div>
              <label className="flex items-center gap-2 text-[10px] font-mono text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={normalizeAudio}
                  onChange={(e) => setNormalizeAudio(e.target.checked)}
                  className="accent-emerald-500 cursor-pointer"
                />
                <span>Peak Normalize (-0.5 dB)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {MASTERING_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setMasteringPreset(p.id)}
                  title={p.desc}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    masteringPreset === p.id
                      ? "bg-blue-600/25 border-blue-500 text-white"
                      : "bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <div className="text-[11px] font-bold truncate">{p.label}</div>
                  <div className="text-[9px] text-slate-400 line-clamp-2 mt-0.5 leading-tight">{p.desc}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 bg-slate-950/70 px-3 py-2 rounded-xl border border-slate-800">
              <Gauge size={14} className="text-blue-400 shrink-0" />
              <span className="text-[10px] font-mono text-slate-400 uppercase shrink-0">Master Drive</span>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={outputGain}
                onChange={(e) => setOutputGain(parseFloat(e.target.value))}
                className="flex-1 h-1.5 accent-blue-500 cursor-pointer"
              />
              <span className="text-xs font-mono font-bold text-blue-400 w-11 text-right">
                {Math.round(outputGain * 100)}%
              </span>
            </div>
          </div>

          {/* Desktop Export Buttons */}
          <div className="hidden lg:grid grid-cols-3 gap-3 w-full">
            <button
              type="button"
              onClick={handleDownloadStructuredSong}
              className="col-span-2 py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download size={17} />
              <span>DOWNLOAD MASTER (.WAV + ID3)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadLyricsTxt}
              className="py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <FileText size={15} className="text-blue-400" />
              <span>Export Lyrics (.TXT)</span>
            </button>
          </div>
        </div>

        {/* Right Column (5 cols on lg): Track Lyrics Studio & Output Specs */}
        <div className="w-full lg:col-span-5 flex flex-col gap-4">
          <div id="lyrics-editor-block" className="bg-slate-900 border border-slate-800 rounded-3xl p-5 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5">
                <Music size={14} className="text-blue-400" />
                <span className="text-xs font-bold tracking-widest text-slate-300 uppercase">TRACK LYRICS STUDIO</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyLyrics}
                  className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Copy size={10} />
                  <span>{copiedLyrics ? "Copied!" : "Copy"}</span>
                </button>
                <span className="text-[10px] text-blue-400 font-mono bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-900/40">
                  ID3 USLT
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">
                  Language / Aesthetic
                </label>
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {INDIAN_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">
                  Song Mood / Vibe
                </label>
                <select
                  value={songMood}
                  onChange={(e) => setSongMood(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {LYRIC_MOODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div id="lyrics-display-framer" className="bg-slate-950 rounded-2xl border border-slate-800 p-3.5 relative min-h-56 flex flex-col justify-between">
              {isEditingLyrics ? (
                <textarea
                  id="lyrics-manual-editor-textarea"
                  value={editableLyricsText}
                  onChange={(e) => setEditableLyricsText(e.target.value)}
                  rows={10}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 font-sans focus:outline-none focus:border-blue-500"
                  placeholder="Write your custom lyrics here..."
                />
              ) : (
                <div
                  id="lyrics-render-viewport"
                  className="text-xs text-slate-300 font-medium leading-relaxed font-sans whitespace-pre-line text-center max-h-72 overflow-y-auto py-1"
                >
                  {lyrics}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5 gap-2 mt-3 select-none flex-wrap">
                {isEditingLyrics ? (
                  <>
                    <div />
                    <div className="flex items-center gap-2">
                      <button
                        id="cancel-lyrics-edit-btn"
                        type="button"
                        onClick={() => {
                          setEditableLyricsText(lyrics);
                          setIsEditingLyrics(false);
                        }}
                        className="py-1.5 px-3 rounded-lg border border-slate-800 hover:bg-slate-900 text-slate-400 text-[10px] font-mono cursor-pointer"
                      >
                        CANCEL
                      </button>
                      <button
                        id="save-lyrics-edit-btn"
                        type="button"
                        onClick={() => {
                          setLyrics(editableLyricsText);
                          setIsEditingLyrics(false);
                        }}
                        className="py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={11} /> SAVE CHANGES
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        id="generate-lyrics-btn"
                        type="button"
                        disabled={isGeneratingLyrics}
                        onClick={handleAutoGenerateLyrics}
                        className={`py-1.5 px-2.5 rounded-lg border border-blue-800/60 hover:border-blue-500 bg-blue-950/40 hover:bg-blue-950 text-blue-300 text-[10px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                          isGeneratingLyrics ? "opacity-80 animate-pulse pointer-events-none" : ""
                        }`}
                      >
                        {isGeneratingLyrics ? (
                          <>
                            <span className="w-2.5 h-2.5 rounded-full border border-blue-400 border-t-transparent animate-spin shrink-0" />
                            GENERATING...
                          </>
                        ) : (
                          <>
                            <Sparkles size={11} />
                            <span>AI LYRICS</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleUseTemplateLyrics}
                        className="py-1.5 px-2.5 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900 text-slate-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 size={11} className="text-emerald-400" />
                        <span>SMART TEMPLATE</span>
                      </button>
                    </div>

                    <button
                      id="toggle-lyrics-edit-mode"
                      type="button"
                      onClick={() => {
                        setEditableLyricsText(lyrics);
                        setIsEditingLyrics(true);
                      }}
                      className="py-1.5 px-2.5 rounded-lg border border-slate-800 hover:bg-slate-900 text-blue-400 text-[10px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 size={11} />
                      EDIT TEXT
                    </button>
                  </>
                )}
              </div>

              {generationError && (
                <p className="text-[10px] text-amber-300 text-center font-mono bg-amber-950/30 py-2 px-3 rounded-xl border border-amber-800/50 mt-2 select-text">
                  {generationError}
                </p>
              )}
            </div>

            <p className="text-[10px] text-slate-500 leading-snug text-center">
              Exported WAV starts with standard <strong className="text-slate-300">RIFF/WAVE</strong> headers and embeds{" "}
              <strong className="text-slate-300">ID3v2.3</strong> Title, Artist, Lyrics &amp; Cover Art.
            </p>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2 font-mono text-xs text-slate-400">
            <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
              <span>OUTPUT CONTAINER</span>
              <span className="text-slate-200 font-bold">RIFF 16-bit PCM Stereo WAV</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
              <span>SAMPLING RATE</span>
              <span className="text-slate-200 font-bold">44.1 kHz + Master Limiter</span>
            </div>
            <div className="flex justify-between">
              <span>METADATA TAGS</span>
              <span className="text-blue-400 font-bold">ID3v2.3 TIT2 + TPE1 + USLT + APIC</span>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Mobile / Tablet Non-Overlapping Footer Export Bar */}
      <div className="lg:hidden shrink-0 bg-slate-950/95 backdrop-blur-md px-4 py-3 flex items-center justify-center gap-2.5 border-t border-slate-800/80">
        <button
          id="player-download-trigger"
          type="button"
          onClick={handleDownloadStructuredSong}
          className="flex-1 max-w-[340px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 active:scale-[0.98] transition-all cursor-pointer"
        >
          <Download size={16} />
          DOWNLOAD MASTER (.WAV)
        </button>
        <button
          type="button"
          onClick={handleDownloadLyricsTxt}
          className="py-3 px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          title="Export Lyrics (.TXT)"
        >
          <FileText size={15} className="text-blue-400" />
          <span>.TXT</span>
        </button>
      </div>
    </div>
  );
};

import React, { useRef, useEffect, useState } from "react";
import { Activity, Waves, BarChart3 } from "lucide-react";

interface WaveformVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({ analyser, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<"spectrum" | "oscilloscope">("spectrum");

  useEffect(() => {
    let animationId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let currentWidth = canvas.clientWidth || 320;
    let currentHeight = canvas.clientHeight || 112;

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(260, rect.width || canvas.clientWidth || 320);
      const h = Math.max(90, rect.height || canvas.clientHeight || 112);

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      currentWidth = w;
      currentHeight = h;
    };

    resize();
    window.addEventListener("resize", resize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        resize();
      });
      resizeObserver.observe(containerRef.current);
    }

    const bufferLength = analyser ? analyser.frequencyBinCount : 64;
    const freqArray = new Uint8Array(bufferLength);
    const timeArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationId = requestAnimationFrame(draw);

      const dpr = window.devicePixelRatio || 1;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const width = currentWidth;
      const height = currentHeight;

      // Dark studio sweep background
      ctx.fillStyle = "rgba(8, 13, 28, 0.34)";
      ctx.fillRect(0, 0, width, height);

      // Subtle horizontal studio grid lines
      ctx.strokeStyle = "rgba(30, 41, 59, 0.5)";
      ctx.lineWidth = 1;
      for (const ratio of [0.25, 0.5, 0.75]) {
        ctx.beginPath();
        ctx.moveTo(0, height * ratio);
        ctx.lineTo(width, height * ratio);
        ctx.stroke();
      }

      let hasSignal = false;
      if (analyser) {
        analyser.getByteFrequencyData(freqArray);
        analyser.getByteTimeDomainData(timeArray);
        for (let i = 0; i < bufferLength; i++) {
          if (freqArray[i] > 4) {
            hasSignal = true;
            break;
          }
        }
      }

      if (analyser && (isPlaying || hasSignal)) {
        if (mode === "spectrum") {
          const barCount = Math.min(48, bufferLength);
          const barWidth = width / barCount;
          let x = 0;

          for (let i = 0; i < barCount; i++) {
            const percent = freqArray[i] / 255;
            const barHeight = Math.max(2, percent * height * 0.85);

            const gradient = ctx.createLinearGradient(0, height, 0, height - barHeight);
            gradient.addColorStop(0, "rgba(29, 78, 216, 0.95)");
            gradient.addColorStop(0.55, "rgba(59, 130, 246, 0.9)");
            gradient.addColorStop(1, "rgba(56, 189, 248, 0.98)");

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.roundRect(x + 1, height - barHeight, Math.max(2, barWidth - 3), barHeight, [3, 3, 0, 0]);
            ctx.fill();

            // Peak cap highlight
            if (percent > 0.08) {
              ctx.fillStyle = "rgba(186, 230, 253, 0.9)";
              ctx.fillRect(x + 1, height - barHeight - 2, Math.max(2, barWidth - 3), 1.5);
            }

            x += barWidth;
          }
        } else {
          // Oscilloscope real-time waveform
          ctx.shadowBlur = 10;
          ctx.shadowColor = "#38bdf8";
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          const sliceWidth = width / bufferLength;
          let x = 0;
          for (let i = 0; i < bufferLength; i++) {
            const v = timeArray[i] / 128.0;
            const y = (v * height) / 2;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            x += sliceWidth;
          }
          ctx.lineTo(width, height / 2);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      } else {
        // Calm idle sine pulse
        ctx.strokeStyle = "rgba(59, 130, 246, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        const now = Date.now();
        for (let i = 0; i < width; i += 3) {
          const y = height / 2 + Math.sin(i * 0.03 + now * 0.0028) * 10 * Math.sin(now * 0.001);
          ctx.lineTo(i, y);
        }
        ctx.stroke();

        ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
        ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";
        ctx.fillText("STUDIO MONITOR READY • PRESS PLAY OR RECORD", width / 2, height / 2 + 22);
      }

      ctx.restore();
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [analyser, isPlaying, mode]);

  return (
    <div
      ref={containerRef}
      id="dynamic-deviation-analyzer-card"
      className="w-full h-28 min-h-[112px] bg-slate-950 rounded-2xl border border-blue-900/40 overflow-hidden relative shadow-lg shadow-blue-950/40 shrink-0 select-none"
    >
      <div className="absolute top-2.5 left-3 px-2.5 py-1 rounded-full bg-slate-900/90 border border-blue-500/40 text-[10px] font-mono tracking-widest text-blue-400 font-bold flex items-center gap-1.5 shadow-md z-20">
        <Activity size={12} className={isPlaying ? "text-emerald-400 animate-pulse" : "text-blue-400"} />
        <span className={`w-2 h-2 rounded-full ${isPlaying ? "bg-emerald-400 animate-ping" : "bg-slate-600"}`}></span>
        <span>DYNAMIC ANALYZER</span>
      </div>

      <div className="absolute top-2.5 right-3 flex items-center gap-1.5 z-20">
        <button
          type="button"
          onClick={() => setMode((m) => (m === "spectrum" ? "oscilloscope" : "spectrum"))}
          className="text-[9px] font-mono text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 px-2 py-1 rounded-full border border-slate-700/80 flex items-center gap-1 cursor-pointer transition-colors"
          title="Switch analyzer view"
        >
          {mode === "spectrum" ? <BarChart3 size={11} className="text-sky-400" /> : <Waves size={11} className="text-sky-400" />}
          <span className="uppercase">{mode === "spectrum" ? "Spectrum" : "Scope"}</span>
        </button>
      </div>

      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};

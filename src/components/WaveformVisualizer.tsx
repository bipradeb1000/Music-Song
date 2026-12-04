import React, { useRef, useEffect } from "react";
import { Activity } from "lucide-react";

interface WaveformVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({ analyser, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationId = requestAnimationFrame(draw);

      const dpr = window.devicePixelRatio || 1;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const width = currentWidth;
      const height = currentHeight;

      // Dark background sweep to create trailing neon glow
      ctx.fillStyle = "rgba(10, 15, 30, 0.28)";
      ctx.fillRect(0, 0, width, height);

      let hasSignal = false;
      if (analyser) {
        analyser.getByteFrequencyData(dataArray);
        // Check if any frequency has a signal indicating active playing (threshold > 4 to filter quiet buzz)
        for (let i = 0; i < bufferLength; i++) {
          if (dataArray[i] > 4) {
            hasSignal = true;
            break;
          }
        }
      }

      if (analyser && (isPlaying || hasSignal)) {
        const barWidth = Math.max(2, (width / bufferLength) * 1.6);
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const percent = dataArray[i] / 255;
          const barHeight = Math.max(2, percent * height * 0.88);

          // Multi-color ocean blue to sky blue gradient
          const gradient = ctx.createLinearGradient(0, height, 0, height - barHeight);
          gradient.addColorStop(0, "rgba(29, 78, 216, 0.95)");  // Deep royal blue
          gradient.addColorStop(0.5, "rgba(37, 99, 235, 0.85)"); // vibrant blue
          gradient.addColorStop(1, "rgba(96, 165, 250, 0.95)");  // Neon light blue

          ctx.fillStyle = gradient;
          
          // Draw rounded bars
          ctx.beginPath();
          ctx.roundRect(x, height - barHeight, Math.max(1, barWidth - 2), barHeight, [3, 3, 0, 0]);
          ctx.fill();

          x += barWidth;
        }

        // Draw horizontal pulsing ambient line
        ctx.strokeStyle = "rgba(59, 130, 246, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        for (let i = 0; i < width; i += 8) {
          const val = dataArray[Math.floor((i / width) * bufferLength)] || 10;
          const offset = (val / 255) * 18 * Math.sin(i * 0.05 + Date.now() * 0.005);
          ctx.lineTo(i, height / 2 + offset);
        }
        ctx.stroke();

      } else {
        // Draw idle wave animation
        ctx.strokeStyle = "rgba(59, 130, 246, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        
        for (let i = 0; i < width; i++) {
          const y = height / 2 + Math.sin(i * 0.03 + Date.now() * 0.003) * 12 * Math.sin(Date.now() * 0.001);
          ctx.lineTo(i, y);
        }
        ctx.stroke();

        // Elegant centered status string
        ctx.fillStyle = "rgba(148, 163, 184, 0.75)";
        ctx.font = "11px jetbrainsMono, monospace";
        ctx.textAlign = "center";
        ctx.fillText("READY • TAP PLAY TO ANALYZE REALTIME DEVIATION", width / 2, height / 2 + 18);
      }

      ctx.restore();
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [analyser, isPlaying]);

  return (
    <div
      ref={containerRef}
      id="dynamic-deviation-analyzer-card"
      className="w-full h-28 min-h-[112px] bg-slate-950 rounded-2xl border border-blue-900/40 overflow-hidden relative shadow-lg shadow-blue-950/50 shrink-0 select-none"
    >
      <div className="absolute top-2.5 left-3 px-2.5 py-1 rounded-full bg-slate-900/90 border border-blue-500/40 text-[10px] font-mono tracking-widest text-blue-400 font-bold flex items-center gap-1.5 shadow-md shadow-slate-950 z-20">
        <Activity size={12} className={isPlaying ? "text-emerald-400 animate-pulse" : "text-blue-400"} />
        <span className={`w-2 h-2 rounded-full ${isPlaying ? "bg-emerald-400 animate-ping" : "bg-slate-600"}`}></span>
        DYNAMIC DEVIATION ANALYZER
      </div>
      <div className="absolute top-2.5 right-3 text-[9px] font-mono text-slate-500 z-20 hidden xs:inline bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
        {isPlaying ? "DSP 60Hz-14kHz" : "MONITOR LIVE"}
      </div>
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};

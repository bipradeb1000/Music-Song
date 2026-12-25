import { AudioClip, EqualizerSettings, DynamicAudioSettings, VoiceSettings } from "../types";

export interface VoiceNodes {
  dryGain: GainNode;
  wetGain: GainNode;
  // Noise cancellation
  noiseHP: BiquadFilterNode;
  noiseLP: BiquadFilterNode;
  // Vocal enhancement
  enhanceComp: DynamicsCompressorNode;
  enhancePresence: BiquadFilterNode;
  // Vocal filters
  toneFilter1: BiquadFilterNode;
  toneFilter2: BiquadFilterNode;
  toneDrive: GainNode;
  toneComp: DynamicsCompressorNode;
  toneDelay: DelayNode;
  toneDelayGain: GainNode;
  wetJunction: GainNode;
  // Echo settings
  echoDelay: DelayNode;
  echoFeedback: GainNode;
  echoWet: GainNode;
  // Reverb settings
  verbA: DelayNode;
  verbB: DelayNode;
  verbC: DelayNode;
  verbGainA: GainNode;
  verbGainB: GainNode;
  verbGainC: GainNode;
}

export type MasteringPreset = "transparent" | "warm_vinyl" | "club_punch" | "broadcast" | "acoustic_air";

export interface MasteringOptions {
  preset: MasteringPreset;
  normalize: boolean;
  outputGain: number; // 0.5 to 1.5
}

export interface AudioBufferStats {
  peakDb: number;
  rmsDb: number;
  peakLinear: number;
  duration: number;
  sampleRate: number;
  channels: number;
}

// Class to handle procedural sound synthesis and real-time audio playback nodes
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private lowFreqFilter: BiquadFilterNode | null = null;
  private midFreqFilter: BiquadFilterNode | null = null;
  private highFreqFilter: BiquadFilterNode | null = null;
  private surroundDelay: DelayNode | null = null;
  private surroundGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private masterRumbleFilter: BiquadFilterNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterSoftClipper: WaveShaperNode | null = null;
  private masterVolumeValue: number = 1.0;

  // Track playing sources with their individual processing nodes
  private activeSources: {
    id: string;
    source: AudioBufferSourceNode;
    gainNode: GainNode;
    panNode?: StereoPannerNode;
    surroundPanner?: StereoPannerNode;
    processedVoiceOut?: GainNode;
    eqFilters?: BiquadFilterNode[];
    lowShelf?: BiquadFilterNode;
    midPeak?: BiquadFilterNode;
    highShelf?: BiquadFilterNode;
    surroundGain?: GainNode;
    surroundDelay?: DelayNode;
    voiceNodes?: VoiceNodes;
  }[] = [];
  private isCurrentlyPlayingTimeline: boolean = false;
  private timelineStartTime: number = 0;
  private timelinePauseOffset: number = 0;
  private timelineTimer: any = null;

  constructor() {
    // Lazy initialization of AudioContext on user physical interaction
  }

  public getContext(): AudioContext {
    if (!this.ctx) {
      // @ts-ignore
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      try {
        // Balanced buffer sizing avoids Windows/Chrome callback underruns during multi-track + rapid synth play
        this.ctx = new AudioContextClass({ latencyHint: "balanced" });
      } catch {
        this.ctx = new AudioContextClass();
      }
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    if (!this.analyserNode) {
      try {
        const ctx = this.getContext();
        this.ensureMasterBus(ctx);
      } catch (err) {
        console.warn("Failed to lazy initialize master analyser Node", err);
      }
    }
    return this.analyserNode;
  }

  public getMasterInput(): AudioNode {
    const ctx = this.getContext();
    this.ensureMasterBus(ctx);
    return this.masterGain!;
  }

  private createSoftClipCurve(): Float32Array {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      if (Math.abs(x) <= 0.86) {
        curve[i] = x;
      } else {
        const sign = x < 0 ? -1 : 1;
        const excess = (Math.abs(x) - 0.86) / 0.14;
        curve[i] = sign * (0.86 + 0.11 * Math.tanh(excess * 1.35));
      }
    }
    return curve;
  }

  private ensureMasterBus(ctx: AudioContext) {
    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.masterVolumeValue * 0.88, ctx.currentTime);

      // Transparent 28 Hz sub-rumble & DC-offset filter for cleaner, fresher multi-track headroom
      this.masterRumbleFilter = ctx.createBiquadFilter();
      this.masterRumbleFilter.type = "highpass";
      this.masterRumbleFilter.frequency.setValueAtTime(28, ctx.currentTime);
      this.masterRumbleFilter.Q.setValueAtTime(0.707, ctx.currentTime);

      // Smooth soft-knee mastering limiter + transparent 2x oversampled soft clipper
      this.masterLimiter = ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.setValueAtTime(-2.5, ctx.currentTime);
      this.masterLimiter.knee.setValueAtTime(16, ctx.currentTime);
      this.masterLimiter.ratio.setValueAtTime(10, ctx.currentTime);
      this.masterLimiter.attack.setValueAtTime(0.003, ctx.currentTime);
      this.masterLimiter.release.setValueAtTime(0.16, ctx.currentTime);

      this.masterSoftClipper = ctx.createWaveShaper();
      this.masterSoftClipper.curve = this.createSoftClipCurve();
      this.masterSoftClipper.oversample = "2x";

      this.analyserNode = ctx.createAnalyser();
      this.analyserNode.fftSize = 128;

      this.masterGain.connect(this.masterRumbleFilter);
      this.masterRumbleFilter.connect(this.masterLimiter);
      this.masterLimiter.connect(this.masterSoftClipper);
      this.masterSoftClipper.connect(this.analyserNode);
      this.analyserNode.connect(ctx.destination);
    }
  }

  public setMasterVolume(vol: number) {
    this.masterVolumeValue = Math.max(0, Math.min(1.5, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolumeValue * 0.88, this.ctx.currentTime, 0.02);
    }
  }

  public getMasterVolume(): number {
    return this.masterVolumeValue;
  }

  public getCurrentPlayhead(): number {
    if (!this.isCurrentlyPlayingTimeline || !this.ctx) return this.timelinePauseOffset;
    return Math.max(0, this.ctx.currentTime - this.timelineStartTime);
  }

  public getIsPlaying(): boolean {
    return this.isCurrentlyPlayingTimeline;
  }

  public reverseAudioBuffer(buffer: AudioBuffer): AudioBuffer {
    const ctx = this.getContext();
    const reversed = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c);
      const dst = reversed.getChannelData(c);
      for (let i = 0, j = src.length - 1; i < src.length; i++, j--) {
        dst[i] = src[j];
      }
    }
    return reversed;
  }

  public computeWaveformPeaks(buffer: AudioBuffer, buckets: number = 84): number[] {
    const channel = buffer.getChannelData(0);
    const total = channel.length;
    if (total === 0) return new Array(buckets).fill(0.1);
    const step = Math.max(1, Math.floor(total / buckets));
    const peaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < buckets; i++) {
      const start = i * step;
      const end = Math.min(total, start + step);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 64));
      for (let j = start; j < end; j += stride) {
        const abs = Math.abs(channel[j]);
        if (abs > peak) peak = abs;
      }
      peaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    return peaks.map((p) => Math.max(0.06, Math.min(1, p / maxPeak)));
  }

  public playMetronomeClick(accent: boolean = false) {
    try {
      const ctx = this.getContext();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const busInput = this.getMasterInput();
      const now = ctx.currentTime + 0.004;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(accent ? 0.26 : 0.15, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(busInput);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // ignore audio context init errors
    }
  }

  // Generate high-quality procedural loops to avoid external asset dependency
  public generateProceduralBuffer(type: string, duration: number = 8.0, sampleRate: number = 44100): AudioBuffer {
    const ctx = this.getContext();
    const length = sampleRate * duration;
    const buffer = ctx.createBuffer(2, length, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    if (type === "Raga Drone") {
      // Procedural Sitar-like background drone chord
      const freq1 = 110.0; // A2
      const freq2 = 165.0; // E3 (Fifth)
      const freq3 = 220.0; // A3 (Octave)
      
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        // Warm saw-chord modulated with slowly sweeping low frequency LFOs
        const s1 = Math.sin(2 * Math.PI * freq1 * t + Math.sin(2 * Math.PI * 0.2 * t) * 0.1);
        const s2 = Math.sin(2 * Math.PI * freq2 * t + Math.cos(2 * Math.PI * 0.15 * t) * 0.15);
        const s3 = Math.sin(2 * Math.PI * freq3 * t);
        const noise = (Math.random() - 0.5) * 0.02 * Math.sin(2 * Math.PI * 5.0 * t); // subtle string buzz

        const val = (s1 * 0.4 + s2 * 0.3 + s3 * 0.2 + noise) * 0.25;
        // Apply smooth fade-in and fade-out
        let fade = 1.0;
        if (t < 0.8) fade = t / 0.8;
        if (t > duration - 0.8) fade = (duration - t) / 0.8;

        left[i] = val * fade;
        right[i] = val * 0.95 * fade; // subtle delay/difference
      }
    } else if (type === "Tabla Beat") {
      // Synthesis of classical teen-taal drum (Tabla) loop
      const bpm = 115;
      const beatLen = 60 / bpm; // duration of 1 beat
      
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const currentBeatIndex = Math.floor(t / beatLen) % 8;
        const timeInBeat = t % beatLen;

        let sampleVal = 0;

        // "Ghe" - Deep left-hand bass drum (1/4th of beats)
        if (currentBeatIndex === 0 || currentBeatIndex === 4 || currentBeatIndex === 6) {
          const bassFreq = 85 * (1.0 - timeInBeat * 3.5); // sliding pitch
          if (timeInBeat < 0.25) {
            sampleVal += Math.sin(2 * Math.PI * bassFreq * timeInBeat) * 0.4 * Math.exp(-timeInBeat * 12.0);
          }
        }

        // "Ta" - Sharp right-hand dry rim sound
        if (currentBeatIndex === 2 || currentBeatIndex === 3 || currentBeatIndex === 7) {
          const tapFreq = 380;
          if (timeInBeat < 0.1) {
            sampleVal += Math.sin(2 * Math.PI * tapFreq * timeInBeat) * 0.25 * Math.exp(-timeInBeat * 42.0);
            // snapping metallic click noise
            sampleVal += (Math.random() - 0.5) * 0.12 * Math.exp(-timeInBeat * 95.0);
          }
        }

        // Bass slap / "Na"
        if (currentBeatIndex === 1 || currentBeatIndex === 5) {
          const tapFreq = 260;
          if (timeInBeat < 0.15) {
            sampleVal += Math.sin(2 * Math.PI * tapFreq * timeInBeat) * 0.3 * Math.exp(-timeInBeat * 25.0);
          }
        }

        // Add background dynamic shakers
        const shakerTick = (t % (beatLen / 2));
        sampleVal += (Math.random() - 0.5) * 0.015 * Math.exp(-shakerTick * 80.0);

        let fade = 1.0;
        if (t < 0.2) fade = t / 0.2;
        if (t > duration - 0.2) fade = (duration - t) / 0.2;

        left[i] = sampleVal * fade;
        right[i] = sampleVal * fade;
      }
    } else if (type === "Punjabi Dhol") {
      // Energetic Punjabi 125BPM heavy double-tap loop
      const bpm = 125;
      const beatLen = 60 / bpm;

      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const timeInBeat = t % beatLen;
        const currentBeatIndex = Math.floor(t / beatLen) % 4;

        let val = 0;

        // Heavy bass thud "Dhumm"
        if (currentBeatIndex === 0 || currentBeatIndex === 2) {
          const slideF = 65 * Math.exp(-timeInBeat * 4);
          if (timeInBeat < 0.4) {
            val += Math.sin(2 * Math.PI * slideF * timeInBeat) * 0.55 * Math.exp(-timeInBeat * 8);
          }
        }

        // High snappy rim sound "Chadd"
        const rimTick = (t % (beatLen / 4));
        const subSubBeat = Math.floor(t / (beatLen / 4)) % 16;
        if (subSubBeat === 2 || subSubBeat === 3 || subSubBeat === 6 || subSubBeat === 9 || subSubBeat === 14) {
          val += (Math.random() - 0.5) * 0.22 * Math.exp(-rimTick * 140.0);
          val += Math.sin(2 * Math.PI * 550 * rimTick) * 0.1 * Math.exp(-rimTick * 70.0);
        }

        let fade = 1.0;
        if (t < 0.2) fade = t / 0.2;
        if (t > duration - 0.2) fade = (duration - t) / 0.2;

        left[i] = val * fade;
        right[i] = val * fade * 0.9 + (Math.random() - 0.5) * 0.01;
      }
    } else if (type === "Sufi Flute") {
      // Elegant classical flute solo pitch synthesized melodically
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        // Melodic line: changes notes over time in Bhairavi scale
        const phraseDuration = 2.0;
        const phraseIndex = Math.floor(t / phraseDuration) % 4;
        const timeInPhrase = t % phraseDuration;

        let baseFreq = 440; // A4
        if (phraseIndex === 0) baseFreq = 440; // A4
        else if (phraseIndex === 1) baseFreq = 494; // B4
        else if (phraseIndex === 2) baseFreq = 523; // C5
        else if (phraseIndex === 3) baseFreq = 587; // D5

        // Simple slide/glide from previous note
        if (timeInPhrase < 0.3) {
          let prevFreq = 440;
          if (phraseIndex === 1) prevFreq = 440;
          if (phraseIndex === 2) prevFreq = 494;
          if (phraseIndex === 3) prevFreq = 523;
          if (phraseIndex === 0) prevFreq = 587;
          
          const ratio = timeInPhrase / 0.3;
          baseFreq = prevFreq + (baseFreq - prevFreq) * ratio;
        }

        // Add natural breathy vibrato and LFO tremolo
        const vibrato = Math.sin(2 * Math.PI * 6.5 * t) * 4.0;
        const breathOsc = (Math.random() - 0.5) * 0.08 * Math.sin(2 * Math.PI * baseFreq * t);
        const wave = Math.sin(2 * Math.PI * (baseFreq + vibrato) * t);
        
        let sampleVal = (wave * 0.3 + breathOsc * 0.25);

        // Breath attack at start of note
        if (timeInPhrase < 0.15) {
          const attackRatio = timeInPhrase / 0.15;
          sampleVal *= attackRatio;
          sampleVal += (Math.random() - 0.5) * 0.05 * (1.0 - attackRatio);
        }

        // Note release at end of note
        if (timeInPhrase > phraseDuration - 0.25) {
          const releaseRatio = (phraseDuration - timeInPhrase) / 0.25;
          sampleVal *= releaseRatio;
        }

        let fade = 1.0;
        if (t < 0.2) fade = t / 0.2;
        if (t > duration - 0.2) fade = (duration - t) / 0.2;

        left[i] = sampleVal * fade;
        right[i] = sampleVal * fade;
      }
    } else if (type === "Lo-Fi Pad") {
      // Warm atmospheric Major 7th chord pad for modern chill / lo-fi tracks
      const freqs = [220.0, 277.18, 329.63, 415.30]; // A maj7
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const detune = Math.sin(2 * Math.PI * 0.35 * t) * 0.6;
        let val = 0;
        for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
          const f = freqs[fIdx] + detune * (fIdx % 2 === 0 ? 1 : -1);
          val += Math.sin(2 * Math.PI * f * t) * (0.28 - fIdx * 0.03);
        }
        const vinylDust = (Math.random() - 0.5) * 0.008;
        let fade = 1.0;
        if (t < 0.6) fade = t / 0.6;
        if (t > duration - 0.6) fade = (duration - t) / 0.6;
        left[i] = (val * 0.45 + vinylDust) * fade;
        right[i] = (val * 0.43 - vinylDust) * fade;
      }
    } else if (type === "Tanpura Drone") {
      // Rich harmonic Sa-Pa-Sa-Sa tanpura pluck cycles
      const cycleSec = 2.0;
      const notes = [110.0, 164.81, 220.0, 220.0];
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const posInCycle = t % cycleSec;
        let val = 0;
        notes.forEach((f, idx) => {
          const pluckOffset = idx * 0.45;
          const dt = (posInCycle - pluckOffset + cycleSec) % cycleSec;
          const env = Math.exp(-dt * 1.1) * (dt < 0.04 ? dt / 0.04 : 1);
          const tone =
            Math.sin(2 * Math.PI * f * t) * 0.55 +
            Math.sin(2 * Math.PI * f * 2 * t) * 0.25 +
            Math.sin(2 * Math.PI * f * 3 * t) * 0.14;
          val += tone * env;
        });
        let fade = 1.0;
        if (t < 0.4) fade = t / 0.4;
        if (t > duration - 0.5) fade = (duration - t) / 0.5;
        left[i] = val * 0.22 * fade;
        right[i] = val * 0.21 * fade;
      }
    } else if (type === "Trap 808 Beat") {
      const bpm = 120;
      const stepLen = 60 / bpm / 4; // 16th note
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const step = Math.floor(t / stepLen) % 16;
        const dt = t % stepLen;
        let val = 0;
        // 808 Kick on 0, 6, 10
        if (step === 0 || step === 6 || step === 10) {
          const kf = 58 * Math.exp(-dt * 6) + 28;
          val += Math.sin(2 * Math.PI * kf * dt) * 0.55 * Math.exp(-dt * 4);
        }
        // Snare/Clap on 4 and 12
        if (step === 4 || step === 12) {
          val += Math.sin(2 * Math.PI * 190 * dt) * 0.22 * Math.exp(-dt * 18);
          val += (Math.random() - 0.5) * 0.28 * Math.exp(-dt * 24);
        }
        // Crisp Hi-Hat every 2nd 16th + roll on 15
        if (step % 2 === 0 || step === 15) {
          val += (Math.random() - 0.5) * 0.12 * Math.exp(-dt * 65);
        }
        let fade = 1.0;
        if (t < 0.05) fade = t / 0.05;
        if (t > duration - 0.15) fade = (duration - t) / 0.15;
        left[i] = val * fade;
        right[i] = val * fade;
      }
    } else if (type === "Guitar Chords" || type === "Piano Chords") {
      // 4-bar uplifting progression (Am - F - C - G)
      const chords = [
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [261.63, 329.63, 392.0],
        [196.0, 246.94, 293.66],
      ];
      const barLen = 2.0;
      const isGuitar = type === "Guitar Chords";
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const bar = Math.floor(t / barLen) % 4;
        const dt = t % barLen;
        const chord = chords[bar];
        let val = 0;
        chord.forEach((f, idx) => {
          const strumDelay = isGuitar ? idx * 0.025 : 0;
          const noteT = Math.max(0, dt - strumDelay);
          if (dt >= strumDelay) {
            const env = Math.exp(-noteT * (isGuitar ? 2.1 : 1.4)) * (noteT < 0.015 ? noteT / 0.015 : 1);
            val += (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2 * t)) * env;
          }
        });
        let fade = 1.0;
        if (t < 0.05) fade = t / 0.05;
        if (t > duration - 0.3) fade = (duration - t) / 0.3;
        left[i] = val * 0.18 * fade;
        right[i] = val * 0.17 * fade;
      }
    } else {
      // Default: Pinkish acoustic sweeping noise pad
      let lastOut = 0.0;
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const white = Math.random() - 0.5;
        // LPF formulation
        lastOut = 0.992 * lastOut + 0.008 * white;
        let val = lastOut * 1.5 * Math.sin(2 * Math.PI * 1.5 * t);
        
        left[i] = val;
        right[i] = val;
      }
    }

    return buffer;
  }

  // Voice Effects Processor Node chain applying filters, noise gate, enhancement compression, reverb and feedback echo
  private applyVoiceEffectsChain(
    ctx: BaseAudioContext,
    inputNode: AudioNode,
    destination: AudioNode,
    voice: VoiceSettings | undefined,
    time: number
  ): AudioNode {
    if (!voice || !voice.isEnabled) {
      inputNode.connect(destination);
      return inputNode;
    }

    let finalNode = inputNode;

    // 1. Noise Cancellation Simulation (Highpass below 80hz, Lowpass above 11.5Khz to remove rumble and hiss)
    if (voice.noiseCancellation) {
      const rumFil = ctx.createBiquadFilter();
      rumFil.type = "highpass";
      rumFil.frequency.setValueAtTime(80, time);
      finalNode.connect(rumFil);
      finalNode = rumFil;

      const hissFil = ctx.createBiquadFilter();
      hissFil.type = "lowpass";
      hissFil.frequency.setValueAtTime(11500, time);
      finalNode.connect(hissFil);
      finalNode = hissFil;
    }

    // 2. Vocal Enhancement (Dynamics compressor + crystal presence boost)
    if (voice.vocalEnhancement) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-20, time);
      comp.knee.setValueAtTime(25, time);
      comp.ratio.setValueAtTime(4, time);
      comp.attack.setValueAtTime(0.005, time);
      comp.release.setValueAtTime(0.18, time);
      finalNode.connect(comp);
      finalNode = comp;

      const crystalPresence = ctx.createBiquadFilter();
      crystalPresence.type = "peaking";
      crystalPresence.frequency.setValueAtTime(3600, time);
      crystalPresence.Q.setValueAtTime(1.1, time);
      crystalPresence.gain.setValueAtTime(4.5, time);
      finalNode.connect(crystalPresence);
      finalNode = crystalPresence;
    }

    // 3. 10 Different Vocal & Singing Filters
    if (voice.filterType && voice.filterType !== "neutral" && voice.filterType !== "none") {
      switch (voice.filterType) {
        case "warm": {
          const warmPeak = ctx.createBiquadFilter();
          warmPeak.type = "peaking";
          warmPeak.frequency.setValueAtTime(200, time);
          warmPeak.Q.setValueAtTime(0.8, time);
          warmPeak.gain.setValueAtTime(4.0, time);
          finalNode.connect(warmPeak);
          
          const rollOff = ctx.createBiquadFilter();
          rollOff.type = "lowpass";
          rollOff.frequency.setValueAtTime(8000, time);
          warmPeak.connect(rollOff);
          finalNode = rollOff;
          break;
        }
        case "bright": {
          const brightShimmer = ctx.createBiquadFilter();
          brightShimmer.type = "peaking";
          brightShimmer.frequency.setValueAtTime(7200, time);
          brightShimmer.Q.setValueAtTime(1.0, time);
          brightShimmer.gain.setValueAtTime(5.5, time);
          finalNode.connect(brightShimmer);
          finalNode = brightShimmer;
          break;
        }
        case "deep": {
          const baritoneBoost = ctx.createBiquadFilter();
          baritoneBoost.type = "peaking";
          baritoneBoost.frequency.setValueAtTime(140, time);
          baritoneBoost.Q.setValueAtTime(0.7, time);
          baritoneBoost.gain.setValueAtTime(6.0, time);
          finalNode.connect(baritoneBoost);
          
          const presenceCut = ctx.createBiquadFilter();
          presenceCut.type = "peaking";
          presenceCut.frequency.setValueAtTime(2400, time);
          presenceCut.Q.setValueAtTime(0.5, time);
          presenceCut.gain.setValueAtTime(-2.0, time);
          baritoneBoost.connect(presenceCut);
          finalNode = presenceCut;
          break;
        }
        case "temple": {
          const templeBoost = ctx.createBiquadFilter();
          templeBoost.type = "highshelf";
          templeBoost.frequency.setValueAtTime(4500, time);
          templeBoost.gain.setValueAtTime(3.5, time);
          finalNode.connect(templeBoost);
          finalNode = templeBoost;
          break;
        }
        case "antique": {
          const antiqueBand = ctx.createBiquadFilter();
          antiqueBand.type = "bandpass";
          antiqueBand.frequency.setValueAtTime(1250, time);
          antiqueBand.Q.setValueAtTime(1.8, time);
          finalNode.connect(antiqueBand);
          finalNode = antiqueBand;
          break;
        }
        case "robot": {
          const res1 = ctx.createBiquadFilter();
          res1.type = "peaking";
          res1.frequency.setValueAtTime(190, time);
          res1.Q.setValueAtTime(18.0, time);
          res1.gain.setValueAtTime(12.0, time);
          finalNode.connect(res1);

          const res2 = ctx.createBiquadFilter();
          res2.type = "peaking";
          res2.frequency.setValueAtTime(380, time);
          res2.Q.setValueAtTime(18.0, time);
          res2.gain.setValueAtTime(12.0, time);
          res1.connect(res2);
          finalNode = res2;
          break;
        }
        case "cosmic": {
          const sweep = ctx.createBiquadFilter();
          sweep.type = "peaking";
          sweep.frequency.setValueAtTime(2500, time);
          sweep.Q.setValueAtTime(9.0, time);
          sweep.gain.setValueAtTime(11.0, time);
          finalNode.connect(sweep);
          finalNode = sweep;
          break;
        }
        case "megaphone": {
          const band = ctx.createBiquadFilter();
          band.type = "bandpass";
          band.frequency.setValueAtTime(980, time);
          band.Q.setValueAtTime(2.0, time);
          finalNode.connect(band);

          const drive = ctx.createGain();
          drive.gain.setValueAtTime(3.2, time);
          band.connect(drive);

          const compLimit = ctx.createDynamicsCompressor();
          compLimit.threshold.setValueAtTime(-5, time);
          compLimit.ratio.setValueAtTime(20, time);
          drive.connect(compLimit);
          finalNode = compLimit;
          break;
        }
        case "harmony": {
          const delayHarmNode = ctx.createDelay(0.1);
          delayHarmNode.delayTime.setValueAtTime(0.018, time);
          
          const combo = ctx.createGain();
          combo.gain.setValueAtTime(0.55, time);

          finalNode.connect(delayHarmNode);
          delayHarmNode.connect(combo);
          
          finalNode.connect(combo);
          finalNode = combo;
          break;
        }
        default:
          break;
      }
    }

    // 4. Echo Processing
    if (voice.echoLevel > 0) {
      const delayNode = ctx.createDelay(2.0);
      const feedbackNode = ctx.createGain();
      const wetGainNode = ctx.createGain();

      const delayDuration = 0.38;
      const feedbackAmount = (voice.echoLevel / 100) * 0.55;
      const wetPower = (voice.echoLevel / 100) * 0.75;

      delayNode.delayTime.setValueAtTime(delayDuration, time);
      feedbackNode.gain.setValueAtTime(feedbackAmount, time);
      wetGainNode.gain.setValueAtTime(wetPower, time);

      finalNode.connect(delayNode);
      delayNode.connect(feedbackNode);
      feedbackNode.connect(delayNode);
      delayNode.connect(wetGainNode);

      finalNode.connect(destination);
      wetGainNode.connect(destination);
    } else {
      finalNode.connect(destination);
    }

    // 5. Lush Singing Reverb Simulation
    if (voice.reverbAmount > 0) {
      const verbA = ctx.createDelay(1.0);
      const verbB = ctx.createDelay(1.0);
      const verbC = ctx.createDelay(1.0);

      verbA.delayTime.setValueAtTime(0.048, time);
      verbB.delayTime.setValueAtTime(0.072, time);
      verbC.delayTime.setValueAtTime(0.096, time);

      const wetLevel1 = ctx.createGain();
      const wetLevel2 = ctx.createGain();
      const wetLevel3 = ctx.createGain();

      const wetM = (voice.reverbAmount / 100);
      wetLevel1.gain.setValueAtTime(0.42 * wetM, time);
      wetLevel2.gain.setValueAtTime(0.38 * wetM, time);
      wetLevel3.gain.setValueAtTime(0.32 * wetM, time);

      finalNode.connect(verbA);
      finalNode.connect(verbB);
      finalNode.connect(verbC);

      verbA.connect(wetLevel1);
      verbB.connect(wetLevel2);
      verbC.connect(wetLevel3);

      wetLevel1.connect(destination);
      wetLevel2.connect(destination);
      wetLevel3.connect(destination);
    }

    return finalNode;
  }

  private createVoiceEffectsNodes(
    ctx: BaseAudioContext,
    time: number
  ): VoiceNodes {
    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();

    // NC Filters
    const noiseHP = ctx.createBiquadFilter();
    noiseHP.type = "highpass";
    noiseHP.frequency.setValueAtTime(20, time);

    const noiseLP = ctx.createBiquadFilter();
    noiseLP.type = "lowpass";
    noiseLP.frequency.setValueAtTime(22000, time);

    // Enhance Comp
    const enhanceComp = ctx.createDynamicsCompressor();
    enhanceComp.threshold.setValueAtTime(0, time);
    enhanceComp.knee.setValueAtTime(25, time);
    enhanceComp.ratio.setValueAtTime(1, time);
    enhanceComp.attack.setValueAtTime(0.005, time);
    enhanceComp.release.setValueAtTime(0.18, time);

    const enhancePresence = ctx.createBiquadFilter();
    enhancePresence.type = "peaking";
    enhancePresence.frequency.setValueAtTime(3600, time);
    enhancePresence.Q.setValueAtTime(1.1, time);
    enhancePresence.gain.setValueAtTime(0, time);

    // Vocal filters
    const toneFilter1 = ctx.createBiquadFilter();
    toneFilter1.type = "peaking";
    toneFilter1.frequency.setValueAtTime(1000, time);
    toneFilter1.gain.setValueAtTime(0, time);

    const toneFilter2 = ctx.createBiquadFilter();
    toneFilter2.type = "peaking";
    toneFilter2.frequency.setValueAtTime(1000, time);
    toneFilter2.gain.setValueAtTime(0, time);

    const toneDrive = ctx.createGain();
    toneDrive.gain.setValueAtTime(1.0, time);

    const toneComp = ctx.createDynamicsCompressor();
    toneComp.threshold.setValueAtTime(0, time);
    toneComp.ratio.setValueAtTime(1, time);

    const toneDelay = ctx.createDelay(0.1);
    toneDelay.delayTime.setValueAtTime(0.018, time);

    const toneDelayGain = ctx.createGain();
    toneDelayGain.gain.setValueAtTime(0.0, time);

    const wetJunction = ctx.createGain();
    wetJunction.gain.setValueAtTime(1.0, time);

    // Echo Delay Path
    const echoDelay = ctx.createDelay(2.0);
    echoDelay.delayTime.setValueAtTime(0.38, time);

    const echoFeedback = ctx.createGain();
    echoFeedback.gain.setValueAtTime(0.0, time);

    const echoWet = ctx.createGain();
    echoWet.gain.setValueAtTime(0.0, time);

    // Reverb Delay Path
    const verbA = ctx.createDelay(1.0);
    verbA.delayTime.setValueAtTime(0.048, time);
    const verbB = ctx.createDelay(1.0);
    verbB.delayTime.setValueAtTime(0.072, time);
    const verbC = ctx.createDelay(1.0);
    verbC.delayTime.setValueAtTime(0.096, time);

    const verbGainA = ctx.createGain();
    verbGainA.gain.setValueAtTime(0.0, time);
    const verbGainB = ctx.createGain();
    verbGainB.gain.setValueAtTime(0.0, time);
    const verbGainC = ctx.createGain();
    verbGainC.gain.setValueAtTime(0.0, time);

    return {
      dryGain,
      wetGain,
      noiseHP,
      noiseLP,
      enhanceComp,
      enhancePresence,
      toneFilter1,
      toneFilter2,
      toneDrive,
      toneComp,
      toneDelay,
      toneDelayGain,
      wetJunction,
      echoDelay,
      echoFeedback,
      echoWet,
      verbA,
      verbB,
      verbC,
      verbGainA,
      verbGainB,
      verbGainC,
    };
  }

  private connectVoiceNodesChain(
    input: AudioNode,
    output: AudioNode,
    n: VoiceNodes
  ) {
    // DRY path: input -> dryGain -> output
    input.connect(n.dryGain);
    n.dryGain.connect(output);

    // NC Path
    input.connect(n.noiseHP);
    n.noiseHP.connect(n.noiseLP);
    n.noiseLP.connect(n.enhanceComp);
    n.enhanceComp.connect(n.enhancePresence);
    n.enhancePresence.connect(n.toneFilter1);
    n.toneFilter1.connect(n.toneFilter2);

    // Splits for Dual-Voice:
    n.toneFilter2.connect(n.toneDrive);
    n.toneDrive.connect(n.toneComp);

    n.toneFilter2.connect(n.toneDelay);
    n.toneDelay.connect(n.toneDelayGain);

    n.toneComp.connect(n.wetJunction);
    n.toneDelayGain.connect(n.wetJunction);

    // Direct wet path to wetGain output
    n.wetJunction.connect(n.wetGain);

    // Echo pathway
    n.wetJunction.connect(n.echoDelay);
    n.echoDelay.connect(n.echoFeedback);
    n.echoFeedback.connect(n.echoDelay);
    n.echoDelay.connect(n.echoWet);
    n.echoWet.connect(n.wetGain);

    // Reverb pathways
    n.wetJunction.connect(n.verbA);
    n.wetJunction.connect(n.verbB);
    n.wetJunction.connect(n.verbC);

    n.verbA.connect(n.verbGainA);
    n.verbB.connect(n.verbGainB);
    n.verbC.connect(n.verbGainC);

    n.verbGainA.connect(n.wetGain);
    n.verbGainB.connect(n.wetGain);
    n.verbGainC.connect(n.wetGain);

    // Connect wetGain to final output!
    n.wetGain.connect(output);
  }

  private applyVoiceNodesParameters(
    voiceNodes: VoiceNodes,
    voice: VoiceSettings | undefined,
    time: number
  ) {
    const isEnabled = !!(voice && voice.isEnabled);
    
    // Set Dry/Wet balance cleanly
    voiceNodes.dryGain.gain.setTargetAtTime(isEnabled ? 0.0 : 1.0, time, 0.01);
    voiceNodes.wetGain.gain.setTargetAtTime(isEnabled ? 1.0 : 0.0, time, 0.01);

    if (!voice) return;

    // 1. Noise Cancellation
    if (voice.noiseCancellation) {
      voiceNodes.noiseHP.frequency.setTargetAtTime(80, time, 0.01);
      voiceNodes.noiseLP.frequency.setTargetAtTime(11500, time, 0.01);
    } else {
      voiceNodes.noiseHP.frequency.setTargetAtTime(20, time, 0.01);
      voiceNodes.noiseLP.frequency.setTargetAtTime(22000, time, 0.01);
    }

    // 2. Vocal Enhancement
    if (voice.vocalEnhancement) {
      voiceNodes.enhanceComp.threshold.setTargetAtTime(-20, time, 0.01);
      voiceNodes.enhanceComp.ratio.setTargetAtTime(4, time, 0.01);
      voiceNodes.enhancePresence.gain.setTargetAtTime(4.5, time, 0.01);
    } else {
      voiceNodes.enhanceComp.threshold.setTargetAtTime(0, time, 0.01);
      voiceNodes.enhanceComp.ratio.setTargetAtTime(1, time, 0.01);
      voiceNodes.enhancePresence.gain.setTargetAtTime(0, time, 0.01);
    }

    // 3. 10 Vocal & Singing Filters
    const type = voice.filterType || "neutral";
    
    // Reset to Flat bypass first (including Q so resonant filters never bleed across presets)
    voiceNodes.toneFilter1.type = "peaking";
    voiceNodes.toneFilter1.frequency.setTargetAtTime(1000, time, 0.01);
    voiceNodes.toneFilter1.Q.setTargetAtTime(1.0, time, 0.01);
    voiceNodes.toneFilter1.gain.setTargetAtTime(0, time, 0.01);

    voiceNodes.toneFilter2.type = "peaking";
    voiceNodes.toneFilter2.frequency.setTargetAtTime(1000, time, 0.01);
    voiceNodes.toneFilter2.Q.setTargetAtTime(1.0, time, 0.01);
    voiceNodes.toneFilter2.gain.setTargetAtTime(0, time, 0.01);

    voiceNodes.toneDrive.gain.setTargetAtTime(1.0, time, 0.01);
    voiceNodes.toneComp.threshold.setTargetAtTime(0, time, 0.01);
    voiceNodes.toneComp.ratio.setTargetAtTime(1, time, 0.01);
    voiceNodes.toneDelayGain.gain.setTargetAtTime(0.0, time, 0.01);

    switch (type) {
      case "warm":
        voiceNodes.toneFilter1.type = "peaking";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(200, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(0.8, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(4.0, time, 0.01);
        
        voiceNodes.toneFilter2.type = "lowpass";
        voiceNodes.toneFilter2.frequency.setTargetAtTime(8000, time, 0.01);
        break;
      case "bright":
        voiceNodes.toneFilter1.type = "peaking";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(7200, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(1.0, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(5.5, time, 0.01);
        break;
      case "deep":
        voiceNodes.toneFilter1.type = "peaking";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(140, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(0.7, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(6.0, time, 0.01);
        
        voiceNodes.toneFilter2.type = "peaking";
        voiceNodes.toneFilter2.frequency.setTargetAtTime(2400, time, 0.01);
        voiceNodes.toneFilter2.Q.setTargetAtTime(0.5, time, 0.01);
        voiceNodes.toneFilter2.gain.setTargetAtTime(-2.0, time, 0.01);
        break;
      case "temple":
        voiceNodes.toneFilter1.type = "highshelf";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(4500, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(3.5, time, 0.01);
        break;
      case "antique":
        voiceNodes.toneFilter1.type = "bandpass";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(1250, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(1.8, time, 0.01);
        break;
      case "robot":
        voiceNodes.toneFilter1.type = "peaking";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(190, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(18.0, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(12.0, time, 0.01);

        voiceNodes.toneFilter2.type = "peaking";
        voiceNodes.toneFilter2.frequency.setTargetAtTime(380, time, 0.01);
        voiceNodes.toneFilter2.Q.setTargetAtTime(18.0, time, 0.01);
        voiceNodes.toneFilter2.gain.setTargetAtTime(12.0, time, 0.01);
        break;
      case "cosmic":
        voiceNodes.toneFilter1.type = "peaking";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(2500, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(9.0, time, 0.01);
        voiceNodes.toneFilter1.gain.setTargetAtTime(11.0, time, 0.01);
        break;
      case "megaphone":
        voiceNodes.toneFilter1.type = "bandpass";
        voiceNodes.toneFilter1.frequency.setTargetAtTime(980, time, 0.01);
        voiceNodes.toneFilter1.Q.setTargetAtTime(2.0, time, 0.01);

        voiceNodes.toneDrive.gain.setTargetAtTime(3.2, time, 0.01);
        voiceNodes.toneComp.threshold.setTargetAtTime(-5, time, 0.01);
        voiceNodes.toneComp.ratio.setTargetAtTime(20, time, 0.01);
        break;
      case "harmony":
        voiceNodes.toneDrive.gain.setTargetAtTime(0.55, time, 0.01);
        voiceNodes.toneDelayGain.gain.setTargetAtTime(0.55, time, 0.01);
        break;
      default:
        break;
    }

    // 4. Echo Feedback Path
    const echoFeedbackAmount = voice.echoLevel > 0 ? (voice.echoLevel / 100) * 0.55 : 0;
    const echoWetPower = voice.echoLevel > 0 ? (voice.echoLevel / 100) * 0.75 : 0;

    voiceNodes.echoFeedback.gain.setTargetAtTime(echoFeedbackAmount, time, 0.01);
    voiceNodes.echoWet.gain.setTargetAtTime(echoWetPower, time, 0.01);

    // 5. Reverb Path
    const wetM = voice.reverbAmount / 100;
    voiceNodes.verbGainA.gain.setTargetAtTime(0.42 * wetM, time, 0.01);
    voiceNodes.verbGainB.gain.setTargetAtTime(0.38 * wetM, time, 0.01);
    voiceNodes.verbGainC.gain.setTargetAtTime(0.32 * wetM, time, 0.01);
  }

  // Helper to build a processing chain for a single source node with its specific Equalizer and Dynamic Audio settings.
  public buildClipAudioChain(
    source: AudioBufferSourceNode,
    trackGain: GainNode,
    eq: EqualizerSettings,
    dyn: DynamicAudioSettings,
    voiceOrDestination: VoiceSettings | AudioNode,
    optionalDestination?: AudioNode
  ) {
    const ctx = this.getContext();
    const now = ctx.currentTime;

    // Smart parsing for backwards compatibility with old 5-parameters call signatures
    let voice: VoiceSettings | undefined = undefined;
    let destination: AudioNode;

    if (voiceOrDestination instanceof AudioNode) {
      destination = voiceOrDestination;
    } else {
      voice = voiceOrDestination;
      destination = optionalDestination!;
    }

    source.connect(trackGain);
    let lastNode: AudioNode = trackGain;

    const eqFilters: BiquadFilterNode[] = [];
    const freqs = [60, 230, 910, 3600, 14000];
    const bands = [eq.hz60, eq.hz230, eq.hz910, eq.hz3600, eq.hz14000];
    const extraBass = eq.isBassBoost ? 6 : 0;

    freqs.forEach((f, idx) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "peaking";
      filter.Q.setValueAtTime(1.0, now);
      filter.frequency.setValueAtTime(f, now);
      
      let gainVal = bands[idx];
      if (eq.isEnabled) {
        if (idx === 0) gainVal += extraBass;
        if (idx === 1) gainVal += extraBass * 0.5;
      } else {
        gainVal = 0; // bypassed
      }
      
      gainVal = Math.max(-12, Math.min(12, gainVal));
      filter.gain.setValueAtTime(gainVal, now);

      lastNode.connect(filter);
      lastNode = filter;
      eqFilters.push(filter);
    });

    const gainToDb = (mult: number) => 20 * Math.log10(Math.max(0.01, mult));

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.setValueAtTime(250, now);
    lowShelf.gain.setValueAtTime(gainToDb(dyn.lowFreq), now);
    lastNode.connect(lowShelf);
    lastNode = lowShelf;

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = "peaking";
    midPeak.frequency.setValueAtTime(1500, now);
    midPeak.Q.setValueAtTime(0.5, now);
    midPeak.gain.setValueAtTime(gainToDb(dyn.medFreq), now);
    lastNode.connect(midPeak);
    lastNode = midPeak;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.setValueAtTime(4000, now);
    highShelf.gain.setValueAtTime(gainToDb(dyn.highFreq), now);
    lastNode.connect(highShelf);
    lastNode = highShelf;

    // We ALWAYS create the surround delay nodes so we can switch them ON/OFF dynamically
    const surroundDelay = ctx.createDelay(1.0);
    const surroundGain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(1.0, now);

    if (eq.isEnabled && eq.isSurroundSound) {
      surroundDelay.delayTime.setValueAtTime(0.025, now);
      surroundGain.gain.setValueAtTime(0.7, now);
    } else {
      surroundDelay.delayTime.setValueAtTime(0.005, now);
      surroundGain.gain.setValueAtTime(0.0, now);
    }

    // Connect vocal processing settings dynamically and then feed to master output & Haas delayed surround wideners
    const processedVoiceOut = ctx.createGain();
    processedVoiceOut.gain.setValueAtTime(1.0, now);
    
    // Create, connect, and configure real-time voice effects nodes
    const voiceNodes = this.createVoiceEffectsNodes(ctx, now);
    this.connectVoiceNodesChain(lastNode, processedVoiceOut, voiceNodes);
    this.applyVoiceNodesParameters(voiceNodes, voice, now);

    // Route fully processed signal to Destination and Haas delay
    processedVoiceOut.connect(destination);

    processedVoiceOut.connect(surroundDelay);
    surroundDelay.connect(surroundGain);
    surroundGain.connect(panner);
    panner.connect(destination);

    return {
      eqFilters,
      lowShelf,
      midPeak,
      highShelf,
      surroundDelay,
      surroundGain,
      surroundPanner: panner,
      processedVoiceOut,
      voiceNodes,
    };
  }

  // Update dynamic fader values in real-time during live playlist playback
  public updateActiveClipParams(
    clipId: string,
    eq: EqualizerSettings,
    dyn: DynamicAudioSettings,
    voice?: VoiceSettings,
    mix?: { volume?: number; pan?: number; isAudible?: boolean; speed?: number; pitchCents?: number }
  ) {
    const activeInfo = this.activeSources.find((s) => s.id === clipId);
    if (!activeInfo) return;

    const ctx = this.getContext();
    const now = ctx.currentTime;
    const safeDb = (g: number) => Math.max(-12, Math.min(12, g));
    const gainToDb = (mult: number) => 20 * Math.log10(Math.max(0.01, mult));

    if (mix) {
      const targetVol = mix.isAudible === false ? 0 : Math.max(0, Math.min(1.5, mix.volume ?? 1.0));
      activeInfo.gainNode.gain.setTargetAtTime(targetVol, now, 0.02);
      if (activeInfo.panNode && typeof mix.pan === "number") {
        activeInfo.panNode.pan.setTargetAtTime(Math.max(-1, Math.min(1, mix.pan)), now, 0.02);
      }
      if (typeof mix.speed === "number") {
        activeInfo.source.playbackRate.setTargetAtTime(Math.max(0.25, Math.min(4, mix.speed)), now, 0.02);
      }
      if (typeof mix.pitchCents === "number") {
        activeInfo.source.detune.setTargetAtTime(Math.max(-1200, Math.min(1200, mix.pitchCents)), now, 0.02);
      }
    }

    if (activeInfo.eqFilters && activeInfo.eqFilters.length === 5) {
      if (eq.isEnabled) {
        const extraBass = eq.isBassBoost ? 6 : 0;
        activeInfo.eqFilters[0].gain.setTargetAtTime(safeDb(eq.hz60 + extraBass), now, 0.05);
        activeInfo.eqFilters[1].gain.setTargetAtTime(safeDb(eq.hz230 + extraBass * 0.5), now, 0.05);
        activeInfo.eqFilters[2].gain.setTargetAtTime(safeDb(eq.hz910), now, 0.05);
        activeInfo.eqFilters[3].gain.setTargetAtTime(safeDb(eq.hz3600), now, 0.05);
        activeInfo.eqFilters[4].gain.setTargetAtTime(safeDb(eq.hz14000), now, 0.05);
      } else {
        activeInfo.eqFilters.forEach((f) => f.gain.setTargetAtTime(0, now, 0.05));
      }
    }

    if (activeInfo.lowShelf) {
      activeInfo.lowShelf.gain.setTargetAtTime(gainToDb(dyn.lowFreq), now, 0.05);
    }
    if (activeInfo.midPeak) {
      activeInfo.midPeak.gain.setTargetAtTime(gainToDb(dyn.medFreq), now, 0.05);
    }
    if (activeInfo.highShelf) {
      activeInfo.highShelf.gain.setTargetAtTime(gainToDb(dyn.highFreq), now, 0.05);
    }

    if (activeInfo.surroundGain && activeInfo.surroundDelay) {
      if (eq.isEnabled && eq.isSurroundSound) {
        activeInfo.surroundDelay.delayTime.setTargetAtTime(0.025, now, 0.05);
        activeInfo.surroundGain.gain.setTargetAtTime(0.7, now, 0.05);
      } else {
        activeInfo.surroundDelay.delayTime.setTargetAtTime(0.005, now, 0.05);
        activeInfo.surroundGain.gain.setTargetAtTime(0.0, now, 0.05);
      }
    }

    if (voice && activeInfo.voiceNodes) {
      this.applyVoiceNodesParameters(activeInfo.voiceNodes, voice, now);
    }
  }

  // Set up the simple, hardware-friendly master output stream routing
  public initializeRouteNodes(
    _eqSettings: EqualizerSettings,
    _dynamicAudioSettings: DynamicAudioSettings
  ) {
    const ctx = this.getContext();
    this.ensureMasterBus(ctx);
  }

  // Backwards compatibility method for simple direct update
  public updateAudioNodesParams(
    eq: EqualizerSettings,
    dyn: DynamicAudioSettings
  ) {
    // This is now handled independently per-clip, so this functions as a master fallback
  }

  // Play custom timeline clips
  // Play custom timeline clips with optional VoiceSettings support
  public playTimeline(
    clips: AudioClip[],
    eqSettings: EqualizerSettings,
    dynamicAudioSettings: DynamicAudioSettings,
    arg4: VoiceSettings | ((currentTime: number) => void),
    arg5?: ((currentTime: number) => void) | (() => void),
    arg6?: number | (() => void),
    arg7?: number,
    loopPlayback: boolean = false
  ) {
    this.stopPlayingTimeline();

    let voiceSettings: VoiceSettings | undefined = undefined;
    let onProgress: (currentTime: number) => void;
    let onEnded: () => void;
    let startPos = 0;

    if (typeof arg4 === "function") {
      onProgress = arg4;
      onEnded = arg5 as () => void;
      startPos = typeof arg6 === "number" ? arg6 : 0;
    } else {
      voiceSettings = arg4;
      onProgress = arg5 as (currentTime: number) => void;
      onEnded = arg6 as () => void;
      startPos = arg7 || 0;
    }

    const ctx = this.getContext();
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    this.initializeRouteNodes(eqSettings, dynamicAudioSettings);

    const timelineLen = this.getTimelineLength(clips);
    if (timelineLen <= 0) {
      onEnded();
      return;
    }
    if (startPos >= timelineLen) {
      if (loopPlayback) startPos = 0;
      else {
        onEnded();
        return;
      }
    }

    const anchorTime = ctx.currentTime + 0.006;
    this.isCurrentlyPlayingTimeline = true;
    this.timelineStartTime = anchorTime - startPos;
    this.timelinePauseOffset = startPos;

    const hasSolo = clips.some((c) => c.solo);

    clips.forEach((clip) => {
      const clipStartOnTimeline = clip.startOffset;
      const clipDurationOnTimeline = clip.durationInCut / clip.speed;
      const clipEndOnTimeline = clipStartOnTimeline + clipDurationOnTimeline;

      if (clipEndOnTimeline <= startPos) {
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = clip.buffer;
      source.playbackRate.value = clip.speed;
      if (typeof clip.pitchCents === "number" && clip.pitchCents !== 0) {
        source.detune.value = clip.pitchCents;
      }

      const isAudible = hasSolo ? Boolean(clip.solo && !clip.muted) : !clip.muted;
      const clipVol = isAudible ? Math.max(0, Math.min(1.5, clip.volume ?? 1.0)) : 0;

      const trackGain = ctx.createGain();
      const panNode = ctx.createStereoPanner();
      panNode.pan.setValueAtTime(Math.max(-1, Math.min(1, clip.pan ?? 0)), anchorTime);

      // Calculate where inside clip to start playing based on current playing offset
      let delayToPlay = 0; // seconds from anchor to call start()
      let startOffsetInClip = clip.startInCut; // offset inside actual clip sample array

      if (clipStartOnTimeline >= startPos) {
        delayToPlay = clipStartOnTimeline - startPos;
      } else {
        const elapsedInsideClipOnTimeline = startPos - clipStartOnTimeline;
        startOffsetInClip += elapsedInsideClipOnTimeline * clip.speed;
      }

      const absStart = anchorTime + delayToPlay;
      const fadeIn = Math.min(clip.fadeIn || 0, clipDurationOnTimeline * 0.45);
      const fadeOut = Math.min(clip.fadeOut || 0, clipDurationOnTimeline * 0.45);
      const absEnd = anchorTime + Math.max(0.015, clipEndOnTimeline - Math.max(startPos, clipStartOnTimeline));

      if (fadeIn > 0.005 && clipStartOnTimeline >= startPos) {
        trackGain.gain.setValueAtTime(0.0001, absStart);
        trackGain.gain.linearRampToValueAtTime(clipVol, absStart + fadeIn);
      } else {
        // 5ms anti-click ramp so mid-clip seeks/resumes start cleanly
        trackGain.gain.setValueAtTime(0.0001, absStart);
        trackGain.gain.linearRampToValueAtTime(clipVol, absStart + 0.005);
      }
      const safeFadeOut = fadeOut > 0 ? fadeOut : Math.min(0.004, clipDurationOnTimeline * 0.1);
      if (safeFadeOut > 0 && absEnd - safeFadeOut > absStart + 0.005) {
        trackGain.gain.setValueAtTime(clipVol, absEnd - safeFadeOut);
        trackGain.gain.linearRampToValueAtTime(0.0001, absEnd);
      }

      // Resolve specific clip settings, fall back to defaults if not added yet
      const eq = clip.equalizer || eqSettings;
      const dyn = clip.dynamicAudio || dynamicAudioSettings;
      const voice = clip.voiceSettings || voiceSettings;

      panNode.connect(this.masterGain!);
      // Build chain and get processing nodes with voice settings
      const nodes = this.buildClipAudioChain(source, trackGain, eq, dyn, voice || {
        isEnabled: false,
        filterType: "neutral",
        reverbAmount: 0,
        echoLevel: 0,
        noiseCancellation: false,
        vocalEnhancement: false
      }, panNode);

      const remainingBufferDur = remainingDurationInCut(clip, startOffsetInClip);
      if (remainingBufferDur > 0.001) {
        source.start(absStart, startOffsetInClip, remainingBufferDur);
      }

      this.activeSources.push({
        id: clip.id,
        source,
        gainNode: trackGain,
        panNode,
        ...nodes
      });
    });

    const checkInterval = 85; // Balanced UI refresh cadence prevents main-thread lag during playback
    this.timelineTimer = setInterval(() => {
      const currentPos = ctx.currentTime - this.timelineStartTime;
      if (currentPos >= timelineLen - 0.015) {
        if (loopPlayback) {
          this.playTimeline(
            clips,
            eqSettings,
            dynamicAudioSettings,
            voiceSettings || {
              isEnabled: false,
              filterType: "neutral",
              reverbAmount: 0,
              echoLevel: 0,
              noiseCancellation: false,
              vocalEnhancement: false,
            },
            onProgress,
            onEnded,
            0,
            true
          );
          onProgress(0);
        } else {
          this.stopPlayingTimeline();
          onEnded();
        }
      } else {
        onProgress(currentPos);
      }
    }, checkInterval);
  }

  private disconnectActiveEntry(entry: AudioEngine["activeSources"][number]) {
    const safeDisc = (node?: AudioNode) => {
      if (!node) return;
      try {
        node.disconnect();
      } catch {}
    };
    safeDisc(entry.source);
    safeDisc(entry.gainNode);
    safeDisc(entry.panNode);
    safeDisc(entry.surroundPanner);
    safeDisc(entry.processedVoiceOut);
    safeDisc(entry.lowShelf);
    safeDisc(entry.midPeak);
    safeDisc(entry.highShelf);
    safeDisc(entry.surroundDelay);
    safeDisc(entry.surroundGain);
    entry.eqFilters?.forEach((f) => safeDisc(f));
    if (entry.voiceNodes) {
      Object.values(entry.voiceNodes).forEach((n) => safeDisc(n as AudioNode));
    }
  }

  public stopPlayingTimeline() {
    this.isCurrentlyPlayingTimeline = false;
    clearInterval(this.timelineTimer);
    const toStop = this.activeSources;
    this.activeSources = [];
    if (toStop.length === 0) return;

    const now = this.ctx ? this.ctx.currentTime : 0;
    toStop.forEach((entry) => {
      try {
        if (this.ctx) {
          entry.gainNode.gain.cancelScheduledValues(now);
          entry.gainNode.gain.setValueAtTime(Math.max(0.0001, entry.gainNode.gain.value), now);
          entry.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.012);
          entry.source.stop(now + 0.016);
        } else {
          entry.source.stop();
        }
      } catch {}
    });

    setTimeout(() => {
      toStop.forEach((entry) => this.disconnectActiveEntry(entry));
    }, 45);
  }

  // Length calculation helper
  public getTimelineLength(clips: AudioClip[]): number {
    if (clips.length === 0) return 0;
    return Math.max(...clips.map((c) => c.startOffset + c.durationInCut / c.speed));
  }

  // Slices/Splits a clip on the timeline
  public splitClip(clips: AudioClip[], clipId: string, splitPoint: number): AudioClip[] {
    const clipIndex = clips.findIndex((c) => c.id === clipId);
    if (clipIndex === -1) return clips;

    const clip = clips[clipIndex];
    if (splitPoint <= clip.startOffset || splitPoint >= (clip.startOffset + clip.durationInCut / clip.speed)) {
      return clips; // Split is out of bounds
    }

    const elapsedOnTimeline = splitPoint - clip.startOffset;
    const elapsedInClip = elapsedOnTimeline * clip.speed;

    // Clip 1: Left segment
    const clipLeft: AudioClip = {
      ...clip,
      id: `${clip.id}-left-${Date.now()}`,
      durationInCut: elapsedInClip,
    };

    // Clip 2: Right segment
    const clipRight: AudioClip = {
      ...clip,
      id: `${clip.id}-right-${Date.now()}`,
      startOffset: splitPoint,
      startInCut: clip.startInCut + elapsedInClip,
      durationInCut: clip.durationInCut - elapsedInClip,
    };

    const newClips = [...clips];
    newClips.splice(clipIndex, 1, clipLeft, clipRight);
    return newClips;
  }

  // Create a single consolidated raw stereo audio compound buffer from active channel components (Baking)
  public async bakeAndCompileTimeline(
    clips: AudioClip[],
    eqSettings: EqualizerSettings,
    dynamicAudioSettings: DynamicAudioSettings,
    voiceSettings?: VoiceSettings
  ): Promise<AudioBuffer> {
    const totalDuration = this.getTimelineLength(clips) || 2.0; // clamp empty to 2.0s
    const sampleRate = 44100;
    
    // Web Audio Offline Audio Context handles hardware-independent audio baking/compositing wonderfully!
    // @ts-ignore
    const OfflineCtxClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const offlineCtx = new OfflineCtxClass(2, Math.max(1, Math.ceil(sampleRate * totalDuration)), sampleRate);

    // Offline equivalent of master output node + 28 Hz DC/rumble filter + limiter + soft clipper (matches live bus)
    const offlineMasterGain = offlineCtx.createGain();
    offlineMasterGain.gain.setValueAtTime(this.masterVolumeValue * 0.88, 0);

    const offlineRumbleFilter = offlineCtx.createBiquadFilter();
    offlineRumbleFilter.type = "highpass";
    offlineRumbleFilter.frequency.setValueAtTime(28, 0);
    offlineRumbleFilter.Q.setValueAtTime(0.707, 0);

    const offlineLimiter = offlineCtx.createDynamicsCompressor();
    offlineLimiter.threshold.setValueAtTime(-2.5, 0);
    offlineLimiter.knee.setValueAtTime(16, 0);
    offlineLimiter.ratio.setValueAtTime(10, 0);
    offlineLimiter.attack.setValueAtTime(0.003, 0);
    offlineLimiter.release.setValueAtTime(0.16, 0);

    const offlineSoftClipper = offlineCtx.createWaveShaper();
    offlineSoftClipper.curve = this.createSoftClipCurve();
    offlineSoftClipper.oversample = "2x";

    offlineMasterGain.connect(offlineRumbleFilter);
    offlineRumbleFilter.connect(offlineLimiter);
    offlineLimiter.connect(offlineSoftClipper);
    offlineSoftClipper.connect(offlineCtx.destination);

    const hasSolo = clips.some((c) => c.solo);

    // Render each clip with its individual processing pipeline to the offline context
    clips.forEach((clip) => {
      const isAudible = hasSolo ? Boolean(clip.solo && !clip.muted) : !clip.muted;
      if (!isAudible) return;

      const source = offlineCtx.createBufferSource();
      source.buffer = clip.buffer;
      source.playbackRate.setValueAtTime(clip.speed, 0);
      if (typeof clip.pitchCents === "number" && clip.pitchCents !== 0) {
        source.detune.setValueAtTime(clip.pitchCents, 0);
      }

      const clipVol = Math.max(0, Math.min(1.5, clip.volume ?? 1.0));
      const clipOutDur = clip.durationInCut / clip.speed;
      const fadeIn = Math.min(clip.fadeIn || 0, clipOutDur * 0.45);
      const fadeOut = Math.min(clip.fadeOut || 0, clipOutDur * 0.45);

      const trackGain = offlineCtx.createGain();
      const safeFadeIn = fadeIn > 0 ? fadeIn : Math.min(0.004, clipOutDur * 0.1);
      const safeFadeOut = fadeOut > 0 ? fadeOut : Math.min(0.004, clipOutDur * 0.1);
      if (safeFadeIn > 0) {
        trackGain.gain.setValueAtTime(0.0001, clip.startOffset);
        trackGain.gain.linearRampToValueAtTime(clipVol, clip.startOffset + safeFadeIn);
      } else {
        trackGain.gain.setValueAtTime(clipVol, 0);
      }
      if (safeFadeOut > 0 && clipOutDur - safeFadeOut > safeFadeIn) {
        trackGain.gain.setValueAtTime(clipVol, clip.startOffset + clipOutDur - safeFadeOut);
        trackGain.gain.linearRampToValueAtTime(0.0001, clip.startOffset + clipOutDur);
      }

      const panNode = offlineCtx.createStereoPanner();
      panNode.pan.setValueAtTime(Math.max(-1, Math.min(1, clip.pan ?? 0)), 0);
      panNode.connect(offlineMasterGain);

      // Resolve specific clip settings, fall back to defaults
      const eq = clip.equalizer || eqSettings;
      const dyn = clip.dynamicAudio || dynamicAudioSettings;
      const voice = clip.voiceSettings || voiceSettings;

      source.connect(trackGain);
      let lastNode: AudioNode = trackGain;

      // 5-band equalizer processing per track layer
      const freqs = [60, 230, 910, 3600, 14000];
      const bands = [eq.hz60, eq.hz230, eq.hz910, eq.hz3600, eq.hz14000];
      const extraBass = eq.isBassBoost ? 6 : 0;

      freqs.forEach((f, idx) => {
        const filter = offlineCtx.createBiquadFilter();
        filter.type = "peaking";
        filter.Q.setValueAtTime(1.0, 0);
        filter.frequency.setValueAtTime(f, 0);
        
        let gainVal = bands[idx];
        if (eq.isEnabled) {
          if (idx === 0) gainVal += extraBass;
          if (idx === 1) gainVal += extraBass * 0.5;
        } else {
          gainVal = 0;
        }

        gainVal = Math.max(-12, Math.min(12, gainVal));
        filter.gain.setValueAtTime(gainVal, 0);

        lastNode.connect(filter);
        lastNode = filter;
      });

      const gainToDb = (mult: number) => 20 * Math.log10(Math.max(0.01, mult));

      // Dynamic Low Shelf
      const lowShelf = offlineCtx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.setValueAtTime(250, 0);
      lowShelf.gain.setValueAtTime(gainToDb(dyn.lowFreq), 0);
      lastNode.connect(lowShelf);
      lastNode = lowShelf;

      // Dynamic Mid Peak
      const midPeak = offlineCtx.createBiquadFilter();
      midPeak.type = "peaking";
      midPeak.frequency.setValueAtTime(1500, 0);
      midPeak.Q.setValueAtTime(0.5, 0);
      midPeak.gain.setValueAtTime(gainToDb(dyn.medFreq), 0);
      lastNode.connect(midPeak);
      lastNode = midPeak;

      // Dynamic High Shelf
      const highShelf = offlineCtx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.setValueAtTime(4000, 0);
      highShelf.gain.setValueAtTime(gainToDb(dyn.highFreq), 0);
      lastNode.connect(highShelf);
      lastNode = highShelf;

      // Direct route to master output
      const processedVoiceOut = offlineCtx.createGain();
      processedVoiceOut.gain.setValueAtTime(1.0, 0);

      this.applyVoiceEffectsChain(offlineCtx, lastNode, processedVoiceOut, voice, 0);

      processedVoiceOut.connect(panNode);

      // Haas surround delay path if activated
      if (eq.isEnabled && eq.isSurroundSound) {
        const offDelay = offlineCtx.createDelay(1.0);
        offDelay.delayTime.setValueAtTime(0.025, 0);

        const offSurroundGain = offlineCtx.createGain();
        offSurroundGain.gain.setValueAtTime(0.7, 0);

        const panner = offlineCtx.createStereoPanner();
        panner.pan.setValueAtTime(1.0, 0);

        processedVoiceOut.connect(offDelay);
        offDelay.connect(offSurroundGain);
        offSurroundGain.connect(panner);
        panner.connect(offlineMasterGain);
      }

      // Start timing: duration is in source buffer seconds (playbackRate handles speed scaling)
      source.start(
        clip.startOffset,
        clip.startInCut,
        clip.durationInCut
      );
    });

    return await offlineCtx.startRendering();
  }

  public analyzeBufferStats(buffer: AudioBuffer): AudioBufferStats {
    let peak = 0;
    let sumSq = 0;
    let totalSamples = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      totalSamples += data.length;
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
        sumSq += data[i] * data[i];
      }
    }
    const rms = totalSamples > 0 ? Math.sqrt(sumSq / totalSamples) : 0;
    const toDb = (val: number) => (val <= 0.00001 ? -96 : Math.max(-96, 20 * Math.log10(val)));
    return {
      peakDb: Number(toDb(peak).toFixed(1)),
      rmsDb: Number(toDb(rms).toFixed(1)),
      peakLinear: peak,
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      channels: buffer.numberOfChannels,
    };
  }

  public async applyMasteringOffline(
    buffer: AudioBuffer,
    options: MasteringOptions
  ): Promise<AudioBuffer> {
    const sampleRate = buffer.sampleRate;
    const channels = buffer.numberOfChannels;
    // @ts-ignore
    const OfflineCtxClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const offlineCtx = new OfflineCtxClass(channels, buffer.length, sampleRate);

    const source = offlineCtx.createBufferSource();
    source.buffer = buffer;

    // Optional Peak Normalization gain calculation (target -0.5 dBFS = 0.944)
    let normMult = 1.0;
    if (options.normalize) {
      const stats = this.analyzeBufferStats(buffer);
      if (stats.peakLinear > 0.001) {
        normMult = Math.min(4.0, 0.944 / stats.peakLinear);
      }
    }

    const inputGain = offlineCtx.createGain();
    inputGain.gain.setValueAtTime(normMult * Math.max(0.5, Math.min(1.5, options.outputGain)), 0);

    let lastNode: AudioNode = inputGain;
    source.connect(inputGain);

    // Preset Mastering EQ Curve
    if (options.preset === "warm_vinyl") {
      const lowWarm = offlineCtx.createBiquadFilter();
      lowWarm.type = "lowshelf";
      lowWarm.frequency.setValueAtTime(160, 0);
      lowWarm.gain.setValueAtTime(2.5, 0);
      const airRoll = offlineCtx.createBiquadFilter();
      airRoll.type = "lowpass";
      airRoll.frequency.setValueAtTime(13500, 0);
      lastNode.connect(lowWarm);
      lowWarm.connect(airRoll);
      lastNode = airRoll;
    } else if (options.preset === "club_punch") {
      const subBoost = offlineCtx.createBiquadFilter();
      subBoost.type = "lowshelf";
      subBoost.frequency.setValueAtTime(95, 0);
      subBoost.gain.setValueAtTime(4.0, 0);
      const midScoop = offlineCtx.createBiquadFilter();
      midScoop.type = "peaking";
      midScoop.frequency.setValueAtTime(650, 0);
      midScoop.Q.setValueAtTime(1.0, 0);
      midScoop.gain.setValueAtTime(-1.5, 0);
      const crispAir = offlineCtx.createBiquadFilter();
      crispAir.type = "highshelf";
      crispAir.frequency.setValueAtTime(8500, 0);
      crispAir.gain.setValueAtTime(3.5, 0);
      lastNode.connect(subBoost);
      subBoost.connect(midScoop);
      midScoop.connect(crispAir);
      lastNode = crispAir;
    } else if (options.preset === "broadcast") {
      const rumbleCut = offlineCtx.createBiquadFilter();
      rumbleCut.type = "highpass";
      rumbleCut.frequency.setValueAtTime(35, 0);
      const vocalPres = offlineCtx.createBiquadFilter();
      vocalPres.type = "peaking";
      vocalPres.frequency.setValueAtTime(3200, 0);
      vocalPres.Q.setValueAtTime(0.9, 0);
      vocalPres.gain.setValueAtTime(2.5, 0);
      lastNode.connect(rumbleCut);
      rumbleCut.connect(vocalPres);
      lastNode = vocalPres;
    } else if (options.preset === "acoustic_air") {
      const body = offlineCtx.createBiquadFilter();
      body.type = "peaking";
      body.frequency.setValueAtTime(240, 0);
      body.Q.setValueAtTime(0.8, 0);
      body.gain.setValueAtTime(1.5, 0);
      const shimmer = offlineCtx.createBiquadFilter();
      shimmer.type = "highshelf";
      shimmer.frequency.setValueAtTime(6000, 0);
      shimmer.gain.setValueAtTime(3.0, 0);
      lastNode.connect(body);
      body.connect(shimmer);
      lastNode = shimmer;
    }

    // Final Mastering Brickwall-style Soft Limiter
    const limiter = offlineCtx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(options.preset === "broadcast" ? -6.0 : -1.8, 0);
    limiter.knee.setValueAtTime(4, 0);
    limiter.ratio.setValueAtTime(16, 0);
    limiter.attack.setValueAtTime(0.002, 0);
    limiter.release.setValueAtTime(0.12, 0);

    lastNode.connect(limiter);
    limiter.connect(offlineCtx.destination);

    source.start(0);
    const rendered = await offlineCtx.startRendering();

    // True-peak safety ceiling at -0.3 dBFS (0.966) so mastered output never clips above 0 dBFS
    let maxAbs = 0;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const ch = rendered.getChannelData(c);
      for (let i = 0; i < ch.length; i++) {
        const a = Math.abs(ch[i]);
        if (a > maxAbs) maxAbs = a;
      }
    }
    if (maxAbs > 0.966) {
      const scale = 0.966 / maxAbs;
      for (let c = 0; c < rendered.numberOfChannels; c++) {
        const ch = rendered.getChannelData(c);
        for (let i = 0; i < ch.length; i++) {
          ch[i] *= scale;
        }
      }
    }

    return rendered;
  }

  // Standard 100% RIFF-compliant WAV compilation with embedded ID3v2.3 metadata (TIT2, TPE1, USLT, APIC)
  public encodeWavWithID3Lyrics(
    buffer: AudioBuffer,
    title: string,
    lyrics: string,
    coverDataUrl?: string,
    artistName?: string
  ): Blob {
    const numOfChan = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // Uncompressed integer PCM
    const bitDepth = 16;

    // Step 1: Pack 16-bit audio data
    const resultChannelData = [];
    const samplesLength = buffer.length;
    for (let c = 0; c < numOfChan; c++) {
      resultChannelData.push(buffer.getChannelData(c));
    }

    const dataBuffer = new ArrayBuffer(samplesLength * numOfChan * 2);
    const dataView = new DataView(dataBuffer);
    let offset = 0;

    for (let i = 0; i < samplesLength; i++) {
      for (let c = 0; c < numOfChan; c++) {
        let sample = resultChannelData[c][i];
        sample = Math.max(-1.0, Math.min(1.0, sample));
        const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        dataView.setInt16(offset, intSample, true);
        offset += 2;
      }
    }

    // Step 2: Build ID3v2.3 frames (TIT2 Title, TPE1 Artist, USLT Lyrics, APIC Cover Art)
    const buildTextFrame = (frameId: string, value: string): Uint8Array => {
      const txtBytes = stringToUtf16BEWithBOM(value);
      const contentSize = 1 + txtBytes.length;
      const frame = new Uint8Array(10 + contentSize);
      writeStringToBytes(frame, 0, frameId);
      writeUint32BE(frame, 4, contentSize);
      frame[10] = 0x01; // UTF-16 with BOM
      frame.set(txtBytes, 11);
      return frame;
    };

    const tit2FrameBytes = buildTextFrame("TIT2", title || "Untitled");
    const tpe1FrameBytes = buildTextFrame("TPE1", artistName || "Music & Song Studio");

    const lyricsBytes = stringToUtf16BEWithBOM(lyrics || "");
    const usltContentSize = 1 + 3 + 2 + lyricsBytes.length;
    const usltFrameBytes = new Uint8Array(10 + usltContentSize);
    writeStringToBytes(usltFrameBytes, 0, "USLT");
    writeUint32BE(usltFrameBytes, 4, usltContentSize);
    usltFrameBytes[10] = 0x01;
    writeStringToBytes(usltFrameBytes, 11, "eng");
    usltFrameBytes[14] = 0x00;
    usltFrameBytes[15] = 0x00;
    usltFrameBytes.set(lyricsBytes, 16);

    const framesToCombine: Uint8Array[] = [tit2FrameBytes, tpe1FrameBytes, usltFrameBytes];

    if (coverDataUrl) {
      const coverFrame = buildApicFrame(coverDataUrl, 0x03, "Front Cover");
      if (coverFrame) framesToCombine.push(coverFrame);
    }

    let totalTagFramesSize = 0;
    for (const frame of framesToCombine) totalTagFramesSize += frame.length;

    const id3TagBytes = new Uint8Array(10 + totalTagFramesSize);
    writeStringToBytes(id3TagBytes, 0, "ID3");
    id3TagBytes[3] = 0x03;
    writeSynchsafeUInt32(id3TagBytes, 6, totalTagFramesSize);

    let offsetInTag = 10;
    for (const frame of framesToCombine) {
      id3TagBytes.set(frame, offsetInTag);
      offsetInTag += frame.length;
    }

    // Step 3: Build valid RIFF WAV container starting at byte 0 with "RIFF" -> "WAVE" -> "fmt " -> "ID3 " -> "data"
    const id3PaddingLength = id3TagBytes.length % 2;
    const id3ChunkHeaderSize = 8;
    const dataChunkHeaderSize = 8;
    const riffHeaderAndFmtChunkSize = 36;

    const totalRiffLength =
      4 +
      24 +
      id3ChunkHeaderSize +
      id3TagBytes.length +
      id3PaddingLength +
      dataChunkHeaderSize +
      dataBuffer.byteLength;

    const wavHeaderBuffer = new ArrayBuffer(riffHeaderAndFmtChunkSize + id3ChunkHeaderSize);
    const wavView = new DataView(wavHeaderBuffer);

    writeStringToDataView(wavView, 0, "RIFF");
    wavView.setUint32(4, totalRiffLength, true);
    writeStringToDataView(wavView, 8, "WAVE");

    writeStringToDataView(wavView, 12, "fmt ");
    wavView.setUint32(16, 16, true);
    wavView.setUint16(20, format, true);
    wavView.setUint16(22, numOfChan, true);
    wavView.setUint32(24, sampleRate, true);
    wavView.setUint32(28, sampleRate * numOfChan * (bitDepth / 8), true);
    wavView.setUint16(32, numOfChan * (bitDepth / 8), true);
    wavView.setUint16(34, bitDepth, true);

    writeStringToDataView(wavView, 36, "ID3 ");
    wavView.setUint32(40, id3TagBytes.length, true);

    const dataChunkHeaderBuffer = new ArrayBuffer(dataChunkHeaderSize);
    const dataChunkHeaderView = new DataView(dataChunkHeaderBuffer);
    writeStringToDataView(dataChunkHeaderView, 0, "data");
    dataChunkHeaderView.setUint32(4, dataBuffer.byteLength, true);

    const parts: (ArrayBuffer | Uint8Array)[] = [wavHeaderBuffer, id3TagBytes];
    if (id3PaddingLength > 0) parts.push(new Uint8Array(1));
    parts.push(dataChunkHeaderBuffer);
    parts.push(dataBuffer);

    return new Blob(parts, { type: "audio/wav" });
  }
}

// Helper to convert data URL containing base64 data back to raw byte buffer for ID3 metadata embedding
function dataURLToBytes(dataUrl: string): { mimeType: string; bytes: Uint8Array } | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length !== 2) return null;
    const meta = parts[0];
    const mimeMatch = meta.match(/data:(image\/[a-z0-9\-+.]+);base64/i);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const base64Str = parts[1];
    
    const binaryStr = atob(base64Str);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return { mimeType, bytes };
  } catch (e) {
    console.error("Failed to decode base64 data URL to bytes", e);
    return null;
  }
}

// Builds the raw byte structure for an ID3v2 APIC (Attached Picture) metadata header frame
function buildApicFrame(imageDataUrl: string, picType: number, description: string): Uint8Array | null {
  if (!imageDataUrl) return null;
  
  const decoded = dataURLToBytes(imageDataUrl);
  if (!decoded) return null;
  
  const { mimeType, bytes: picBytes } = decoded;
  const mimeBytes = stringToLatin1Bytes(mimeType);
  const descBytes = stringToLatin1Bytes(description);
  
  const headerSize = 10;
  // Content size: 1 byte (encoding: 0 for ISO-8859-1) + mimeBytes.length + 1 null byte + 1 byte (picType) + descBytes.length + 1 null byte + picture body bytes
  const apicContentSize = 1 + mimeBytes.length + 1 + 1 + descBytes.length + 1 + picBytes.length;
  
  const apicFrameBytes = new Uint8Array(headerSize + apicContentSize);
  
  // Tag ID "APIC"
  writeStringToBytes(apicFrameBytes, 0, "APIC");
  
  // Frame size excluding the frame header itself
  writeUint32BE(apicFrameBytes, 4, apicContentSize);
  
  // Custom flags (00 00)
  apicFrameBytes[8] = 0x00;
  apicFrameBytes[9] = 0x00;
  
  let contentOffset = headerSize;
  
  // Text encoding (0: ISO-8859-1 / Latin1)
  apicFrameBytes[contentOffset] = 0x00;
  contentOffset += 1;
  
  // MIME string + Null term
  apicFrameBytes.set(mimeBytes, contentOffset);
  contentOffset += mimeBytes.length;
  apicFrameBytes[contentOffset] = 0x00;
  contentOffset += 1;
  
  // Picture type byte (e.g., 0x03 for front cover, 0x04 for back cover)
  apicFrameBytes[contentOffset] = picType;
  contentOffset += 1;
  
  // Description string + Null term
  apicFrameBytes.set(descBytes, contentOffset);
  contentOffset += descBytes.length;
  apicFrameBytes[contentOffset] = 0x00;
  contentOffset += 1;
  
  // Physical picture bytes
  apicFrameBytes.set(picBytes, contentOffset);
  
  return apicFrameBytes;
}

// Math/duration helpers (all offsets in source buffer seconds)
function remainingDurationInCut(clip: AudioClip, currentOffset: number): number {
  const elapsedInsideBuffer = Math.max(0, currentOffset - clip.startInCut);
  const remainingInClip = clip.durationInCut - elapsedInsideBuffer;
  return Math.max(0, remainingInClip);
}

// Binary conversion helpers
function stringToUtf16BEWithBOM(str: string): Uint8Array {
  const bytes = new Uint8Array(2 + str.length * 2);
  bytes[0] = 0xFE;
  bytes[1] = 0xFF;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    bytes[2 + i * 2] = (code >> 8) & 0xff;
    bytes[2 + i * 2 + 1] = code & 0xff;
  }
  return bytes;
}

function stringToLatin1Bytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const charCode = str.charCodeAt(i);
    bytes[i] = charCode < 256 ? charCode : 63; // fallback to '?' for non-ansi
  }
  return bytes;
}

function stringToUtf8Bytes(str: string): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

function writeStringToBytes(target: Uint8Array, offset: number, value: string) {
  for (let i = 0; i < value.length; i++) {
    target[offset + i] = value.charCodeAt(i);
  }
}

function writeStringToDataView(view: DataView, offset: number, value: string) {
  for (let i = 0; i < value.length; i++) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

function writeUint32BE(target: Uint8Array, offset: number, value: number) {
  target[offset] = (value >> 24) & 0xff;
  target[offset + 1] = (value >> 16) & 0xff;
  target[offset + 2] = (value >> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function writeSynchsafeUInt32(target: Uint8Array, offset: number, value: number) {
  // ID3 uses 7-bit bytes to denote sizes to prevent emulator glitches
  target[offset] = (value >> 21) & 0x7f;
  target[offset + 1] = (value >> 14) & 0x7f;
  target[offset + 2] = (value >> 7) & 0x7f;
  target[offset + 3] = value & 0x7f;
}

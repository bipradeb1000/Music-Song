# MUSIC & SONG EDITOR

A modern, responsive **Multi-Track Web Digital Audio Workstation (DAW)** and **Mastering Suite** built with React, TypeScript, Web Audio API, Tailwind CSS, Express, and Google Gemini.

- **Live App (Netlify)**: https://musong.netlify.app/
- **Live App (Vercel)**: https://music-song-zeta.vercel.app/
- **Repository**: https://github.com/bipradeb1000/Music-Song

Designed to work effortlessly on both desktop and mobile devices (with installable PWA support), **MUSIC & SONG EDITOR** lets anyone compose, record vocals, play 65 synthesized instruments with Sargam (`SA-RE-GA`) & 16-step sequencing, edit multi-track timelines with instant live playback updates, watch the built-in Desktop & Mobile AI Video Tour, generate structured lyrics, and export studio-quality WAV files with embedded ID3v2 lyrics and cover art.

---

## Features

### Multi-Track DAW Workstation
- **Persistent Studio Workspace**: Custom project titles stay saved across reloads (`localStorage`), with instant one-click access to the **Desktop (`16:9`) & Mobile (`9:16`) AI Video Tour** (`10` step-by-step interactive chapters, English voice & subtitles, and `.webm` clip export) by clicking the header app logo.
- **Visual Waveform Timeline & Instant Live Resync**: Precomputed waveform peaks per layer, clickable time ruler, live playhead cursor, horizontal drag-to-move, **Loop**, **Snap Grid**, timeline zoom (`1x`–`3x`), and **Split at Playhead** — every slider, toggle, trim, or reverse edit updates active playback immediately.
- **Per-Layer Mixing & Pitch Control**: Inline rename, **Mute (`M`) / Solo (`S`)**, volume (`0%`–`150%`), stereo pan (`L`/`C`/`R`), playback speed (`0.5x`–`2.0x`), pitch shift (`-12` to `+12 st`), trim start/length, fade-in/fade-out envelopes, reverse, and layer duplication.
- **50-Step Audio-Safe Undo / Redo**: Non-destructive edit history across clip edits, sliders, EQ, dynamics, and vocal FX.
- **Live Microphone Recorder**: Capture vocals or acoustic instruments directly onto the timeline with an optional built-in **Metronome (`50–200 BPM`)**.
- **1-Click Quick Loops & Demo Fusion**: Instant synthesized loops (*Sitar Drone*, *Tabla Beat*, *Punjabi Dhol*, *Sufi Flute*, *Lo-Fi Pad*, *Tanpura Drone*, *Trap 808 Beat*, *Guitar Chords*, *Piano Chords*) or a full multi-track fusion demo.

### Real-Time DSP & Mastering Engine
- **Dynamic Deviation Analyzer**: Live FFT spectrum bars and real-time oscilloscope toggle.
- **5-Band Graphic Equalizer**: `60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz` (`-12dB` to `+12dB`), plus **Bass Boost** and **Haas Surround** stereo widening.
- **3-Band Dynamic Shaping**: Independent Low, Mid, and High frequency multipliers.
- **Vocal & Voice FX**: 10 tone filters (*Warm Analog*, *Bright Shimmer*, *Baritone Deep*, *Temple Echo*, *Antique Radio*, *Vocoder Robot*, *Cosmic Phaser*, *Megaphone*, *Doubler Harmony*, *Neutral*), Singing Reverb, Spatial Echo, Noise Gate, and Vocal Presence Compressor.
- **Master Bus Limiter**: Built-in soft-knee compressor/limiter on both real-time playback and offline `OfflineAudioContext` rendering to prevent clipping.

### 65 Virtual & Classical Instruments Studio
- **5 Categories + Instant Search**: Keys & Mallets, Bass & Pads, Strings, Drums & Percussion, and Wind & Brass — featuring *Grand Piano*, *Rhodes Electric*, *Pipe Organ*, *808 Sub Bass*, *Warm Analog Pad*, *Classical Sitar*, *Classical Tabla*, *Bansuri Flute*, *Taiko Cinema Drum*, *Bongo & Conga Kit*, *Santoor*, *Tanpura*, *Steel Handpan*, and more.
- **Expressive Playing Systems**: Zero-latency pointer swipe/glissando & keyboard hotkeys, **Single / Chord / Arp** play modes, **Sustain Pedal**, **Octave Shift (`-1 / 0 / +1`)**, toggleable **`SA-RE-GA` Sargam labels**, **6 Musical Scales** (*Chromatic, Major, Raga Bhairavi, Raga Yaman, Pentatonic, Maqam Hijaz*), scale-aware strings with **Strum All**, and **1-Click Beat Grooves** (*TeenTaal, Bhangra, 808 Trap*).
- **16-Step Beat Sequencer, Quantize & Acoustic Spaces**: Programmable 16-step pattern sequencer, rhythmic quantization, Dry/Concert Hall/Temple Reverb/Cosmic Echo spaces, note recording, and one-click timeline mixdown.

### Mastering, AI Lyrics & ID3v2 Export
- **Mastering Console**: 5 mastering presets (*Transparent Studio*, *Warm Analog*, *Club Punch*, *Broadcast Loud*, *Acoustic Air*), Peak Normalization (`-0.5 dBFS`), Master Drive, real-time Peak/RMS dB telemetry, and an interactive waveform scrubber.
- **AI Lyrics Studio**: Powered by Google Gemini (`gemini-3.6-flash`) with selectable language/style presets and moods — plus a built-in **Smart Template Composer** that works offline without an API key.
- **RIFF-Compliant ID3v2 Export**: Compiles offline 44.1 kHz 16-bit Stereo PCM `.wav` files with standard RIFF headers and embedded **ID3v2.3** `TIT2` (Title), `TPE1` (Artist), `USLT` (Unsynchronized Lyrics), and `APIC` (Cover Art) metadata tags, plus `.txt` lyrics export.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause timeline |
| `S` | Split selected clip at playhead |
| `Ctrl / ⌘ + Z` | Undo last action |
| `Ctrl / ⌘ + Y` (or `Ctrl + Shift + Z`) | Redo action |
| `Delete` / `Backspace` | Delete selected layer |
| `A–L` & `W–P` | Play keyboard notes inside Instrument Rack |

---

## Quick Start

### Prerequisites
- **Node.js 20+** (or **Bun 1.1+**)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables (optional for AI Lyrics)
Copy `.env.example` to `.env` and add your Gemini API key if you want server-side AI lyrics generation:
```bash
cp .env.example .env
```
```env
GEMINI_API_KEY="your_gemini_api_key_here"
GEMINI_MODEL="gemini-3.6-flash"
PORT=3000
```
> Everything else (DAW editing, mic recording, 65 virtual instruments, DSP effects, Smart Template lyrics, AI Video Tour, and WAV mastering) works 100% locally in the browser even without a Gemini API key.

### 3. Run in development
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Type-check & production build
```bash
npm run lint
npm run build
npm start
```

---

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Audio Engine**: Native Web Audio API (`AudioContext`, `OfflineAudioContext`, `BiquadFilterNode`, `DynamicsCompressorNode`, `StereoPannerNode`, `AnalyserNode`)
- **Backend**: Node.js, Express 4, `@google/genai`

---

## License
Distributed under the MIT License. See [LICENSE](LICENSE) for details.

// Studio Instrument Definitions, Scales, Sargam Mapping & Web Audio Synthesis Engine

export interface CustomInstrument {
  id: string;
  name: string;
  emoji: string;
  category: "keyboard" | "strings" | "wind" | "percussion" | "bass_pad";
  color: string;
  desc: string;
}

export type ScalePreset = "chromatic" | "major" | "bhairavi" | "yaman" | "pentatonic" | "maqam";
export type AcousticSpacePreset = "dry" | "concert" | "temple" | "space";
export type HarmonicBoosterPreset = "none" | "bass" | "sparkles" | "warmth";

export interface SynthOptions {
  acousticSpace: AcousticSpacePreset;
  harmonicBooster: HarmonicBoosterPreset;
  synthReleaseMult: number;
  vibratoRate: number;
  stereoChorus?: boolean;
}

export const INSTRUMENTS_LIST: CustomInstrument[] = [
  // Keyboards & Tuned Mallets
  { id: "grand_piano", name: "Grand Piano", emoji: "🎹", category: "keyboard", color: "from-blue-600 to-indigo-600", desc: "Concert grand piano with warm hammer resonance" },
  { id: "rhodes_ep", name: "Rhodes Electric", emoji: "🎹", category: "keyboard", color: "from-indigo-500 to-cyan-600", desc: "Classic warm bell-tine electric stage piano" },
  { id: "cosmic_synth", name: "Cosmic Synth", emoji: "🎛️", category: "keyboard", color: "from-purple-600 to-pink-600", desc: "Detuned analog triple-oscillator synth lead" },
  { id: "ragas_lead_synth", name: "Ragas Synth Lead", emoji: "✨", category: "keyboard", color: "from-violet-600 to-fuchsia-700", desc: "Expressive lead synth tailored for melodic sweeps" },
  { id: "indian_harmonium", name: "Harmonium", emoji: "🪗", category: "keyboard", color: "from-yellow-600 to-amber-800", desc: "Traditional bellows-pumped reed organ" },
  { id: "classic_accordion", name: "Accordion", emoji: "🪗", category: "keyboard", color: "from-red-500 to-rose-600", desc: "Romantic vintage European pleat reeds" },
  { id: "pipe_organ", name: "Pipe Organ", emoji: "⛪", category: "keyboard", color: "from-amber-700 to-stone-800", desc: "Rich multi-drawbar cathedral pipe organ" },
  { id: "church_bellows", name: "Harmonium Bass", emoji: "🎹", category: "keyboard", color: "from-stone-700 to-stone-900", desc: "Deep continuous bass reed drone keyboard" },
  { id: "amber_marimba", name: "Amber Marimba", emoji: "🪜", category: "keyboard", color: "from-amber-700 to-yellow-900", desc: "Warm resonant wooden bar mallets" },
  { id: "chill_vibraphone", name: "Vibraphone", emoji: "🔔", category: "keyboard", color: "from-teal-500 to-cyan-600", desc: "Smooth metallic vibraphone bells with motor tremolo" },
  { id: "thumb_kalimba", name: "Thumb Kalimba", emoji: "🎯", category: "keyboard", color: "from-emerald-600 to-lime-600", desc: "Intimate African thumb piano tines" },
  { id: "music_box", name: "Lo-Fi Music Box", emoji: "🎼", category: "keyboard", color: "from-pink-500 to-rose-600", desc: "Crystalline vintage lo-fi chime keys" },
  { id: "jal_tarang", name: "Jal Tarang", emoji: "🥣", category: "keyboard", color: "from-teal-400 to-cyan-600", desc: "Chiming ceramic water bowls struck with sticks" },
  { id: "steel_handpan", name: "Steel Handpan", emoji: "🛸", category: "keyboard", color: "from-slate-600 to-indigo-900", desc: "Ethereal harmonic hanging space drum" },

  // Bass & Atmospheric Pads
  { id: "sub_808_bass", name: "808 Sub Bass", emoji: "🔊", category: "bass_pad", color: "from-rose-600 to-slate-900", desc: "Deep punchy sub-bass with harmonic saturation" },
  { id: "slap_bass", name: "Electric Bass", emoji: "🎸", category: "bass_pad", color: "from-cyan-600 to-blue-800", desc: "Snappy plucked studio electric bass guitar" },
  { id: "analog_pad", name: "Warm Analog Pad", emoji: "🌌", category: "bass_pad", color: "from-indigo-600 to-purple-800", desc: "Lush slow-attack polyphonic atmospheric pad" },
  { id: "synth_arp_pad", name: "Dream Shimmer Pad", emoji: "💫", category: "bass_pad", color: "from-sky-500 to-violet-700", desc: "Airy ambient shimmer pad for cinematic layers" },

  // Strings (Plucked & Bowed)
  { id: "acoustic_guitar", name: "Acoustic Guitar", emoji: "🎸", category: "strings", color: "from-amber-600 to-orange-700", desc: "Bright and woody nylon acoustic strings" },
  { id: "clean_elec_guitar", name: "Clean Electric Guitar", emoji: "🎸", category: "strings", color: "from-sky-600 to-blue-700", desc: "Warm studio electric guitar with subtle shimmer" },
  { id: "indian_sitar", name: "Classical Sitar", emoji: "🪕", category: "strings", color: "from-amber-500 to-yellow-600", desc: "Traditional jawari bridge resonance & sympathetic buzz" },
  { id: "saraswati_veena", name: "Saraswati Veena", emoji: "🪕", category: "strings", color: "from-amber-700 to-orange-800", desc: "Deep ancient Carnatic stringed resonance" },
  { id: "rudra_veena", name: "Rudra Veena", emoji: "🪕", category: "strings", color: "from-red-800 to-orange-900", desc: "Deep resonant chordophone with gourd sustain" },
  { id: "classical_sarod", name: "Classical Sarod", emoji: "🪕", category: "strings", color: "from-stone-600 to-slate-800", desc: "Fretless metal-plate wooden plucked lute" },
  { id: "santoor_pad", name: "Kashmiri Santoor", emoji: "🎼", category: "strings", color: "from-cyan-600 to-blue-700", desc: "Chiming mallet-struck 100-string dulcimer" },
  { id: "indian_tanpura", name: "Tanpura Drone", emoji: "🪕", category: "strings", color: "from-teal-600 to-emerald-800", desc: "Hypnotic Sa-Pa-Sa drone accompaniment" },
  { id: "symphony_violin", name: "Symphony Violin", emoji: "🎻", category: "strings", color: "from-red-600 to-amber-700", desc: "Expressive orchestral bowed solo violin" },
  { id: "cello_ensemble", name: "Cello Ensemble", emoji: "🎻", category: "strings", color: "from-rose-700 to-amber-900", desc: "Deep rich bowed orchestral cello section" },
  { id: "indian_esraj", name: "Esraj Bow", emoji: "🎻", category: "strings", color: "from-rose-600 to-red-800", desc: "Soulful bowed Indian hybrid lute" },
  { id: "indian_dilruba", name: "Dilruba Solo", emoji: "🎻", category: "strings", color: "from-pink-700 to-purple-800", desc: "Expressive bowed string from devotional traditions" },
  { id: "celestial_harp", name: "Celestial Harp", emoji: "🎼", category: "strings", color: "from-sky-500 to-indigo-600", desc: "Flowing concert harp strings sweep" },
  { id: "folk_mandolin", name: "Folk Mandolin", emoji: "🎼", category: "strings", color: "from-rose-600 to-amber-800", desc: "Plucky doubled-string tremolo folk accents" },
  { id: "classical_rebab", name: "Afghan Rebab", emoji: "🪕", category: "strings", color: "from-stone-700 to-amber-900", desc: "Plucked wooden double-chamber folk lute" },
  { id: "baul_ektara", name: "Baul Ektara", emoji: "🪕", category: "strings", color: "from-amber-500 to-yellow-700", desc: "Single-string mystic Bengali folk plucker" },
  { id: "gopi_yantra", name: "Gopi Yantra", emoji: "🪕", category: "strings", color: "from-orange-500 to-red-700", desc: "Traditional one-string bamboo fork plucker" },
  { id: "indian_bulbul", name: "Bulbul Tarang", emoji: "🎹", category: "strings", color: "from-cyan-500 to-blue-600", desc: "Key-plucked Indian banjo with drone strings" },
  { id: "mystic_dotara", name: "Folk Dotara", emoji: "🪕", category: "strings", color: "from-yellow-600 to-orange-700", desc: "Four-stringed plucked rhythm lute" },

  // Wind & Brass
  { id: "bansuri_flute", name: "Bansuri Flute", emoji: "🌬️", category: "wind", color: "from-emerald-500 to-teal-700", desc: "Organic breathy bamboo flute with vibrato" },
  { id: "carnatic_pulangoil", name: "Pulangoil Flute", emoji: "🌬️", category: "wind", color: "from-emerald-600 to-teal-800", desc: "South Indian bamboo flute with warm low tone" },
  { id: "pan_flute", name: "Andean Pan Flute", emoji: "🌬️", category: "wind", color: "from-teal-500 to-emerald-700", desc: "Airy multi-pipe pan flute with soft breath attack" },
  { id: "shepard_flute", name: "Shepherd Pipe", emoji: "🌬️", category: "wind", color: "from-lime-600 to-emerald-700", desc: "Bright pastoral wooden recorder flute" },
  { id: "warm_clarinet", name: "Wood Clarinet", emoji: "🎷", category: "wind", color: "from-amber-700 to-stone-800", desc: "Warm odd-harmonic hollow woodwind clarinet" },
  { id: "festive_shehnai", name: "Festive Shehnai", emoji: "📯", category: "wind", color: "from-amber-700 to-yellow-900", desc: "Celebratory classical double-reed wind" },
  { id: "temple_nadaswaram", name: "Nadaswaram", emoji: "📯", category: "wind", color: "from-yellow-800 to-amber-900", desc: "Powerful South Indian temple double-reed horn" },
  { id: "snake_pungi", name: "Folk Pungi", emoji: "📯", category: "wind", color: "from-yellow-700 to-amber-800", desc: "Traditional folk reed pipe with continuous drone" },
  { id: "jazz_trumpet", name: "Jazz Trumpet", emoji: "🎺", category: "wind", color: "from-yellow-500 to-amber-600", desc: "Bright open brass horn melody" },
  { id: "sultry_sax", name: "Sultry Saxophone", emoji: "🎷", category: "wind", color: "from-yellow-600 to-orange-600", desc: "Smooth brass woodwind jazz tones" },
  { id: "sacred_shankha", name: "Sacred Conch", emoji: "🐚", category: "wind", color: "from-slate-400 to-blue-600", desc: "Ritual shell horn with deep spiritual resonance" },
  { id: "rajasthani_morchang", name: "Rajasthani Morchang", emoji: "🎵", category: "wind", color: "from-slate-500 to-slate-700", desc: "Jaw harp plucked with resonant wah modulation" },

  // Percussion & Drums
  { id: "classical_tabla", name: "Classical Tabla", emoji: "🥁", category: "percussion", color: "from-yellow-700 to-amber-900", desc: "North Indian Bayan & Dayan strikes (Dha, Ghe, Ta)" },
  { id: "punjabi_dhol", name: "Punjabi Dhol", emoji: "🛢️", category: "percussion", color: "from-orange-600 to-red-600", desc: "Festive double-sided bhangra barrel drum" },
  { id: "drum_machine", name: "808 Drum Grid", emoji: "🔋", category: "percussion", color: "from-slate-700 to-zinc-900", desc: "Punchy electronic kicks, snares, hats & claps" },
  { id: "taiko_drum", name: "Taiko Cinema Drum", emoji: "🥁", category: "percussion", color: "from-red-700 to-slate-900", desc: "Massive cinematic ensemble war drum & rim" },
  { id: "bongo_conga", name: "Bongo & Conga Kit", emoji: "🪘", category: "percussion", color: "from-orange-500 to-amber-700", desc: "Crisp hand-struck Latin bongo & conga grooves" },
  { id: "indian_dholak", name: "Folk Dholak", emoji: "🥁", category: "percussion", color: "from-amber-700 to-yellow-800", desc: "Two-headed North Indian folk hand drum" },
  { id: "indian_mridangam", name: "Carnatic Mridangam", emoji: "🪘", category: "percussion", color: "from-orange-700 to-amber-900", desc: "Primary rhythmic accompaniment in Carnatic music" },
  { id: "indian_pakhawaj", name: "Temple Pakhawaj", emoji: "🥁", category: "percussion", color: "from-yellow-800 to-red-900", desc: "Deep barrel-shaped classical court percussion" },
  { id: "indian_ghatam", name: "Clay Ghatam", emoji: "🏺", category: "percussion", color: "from-amber-600 to-orange-800", desc: "Earthenware clay pot hand percussion" },
  { id: "indian_kanjira", name: "South Kanjira", emoji: "🥁", category: "percussion", color: "from-zinc-700 to-slate-900", desc: "Frame drum with crisp jingles & bass slaps" },
  { id: "indian_ghungroo", name: "Ankle Ghungroo", emoji: "🔔", category: "percussion", color: "from-yellow-500 to-yellow-600", desc: "Rhythmic bronze ankle bell clusters" },
  { id: "indian_manjira", name: "Manjira Cymbals", emoji: "🪙", category: "percussion", color: "from-amber-400 to-yellow-600", desc: "Bright tuned brass prayer hand cymbals" },
  { id: "yakshagana_maddale", name: "Maddale Drum", emoji: "🥁", category: "percussion", color: "from-rose-800 to-red-900", desc: "Traditional Yakshagana theatre folk drum" },
  { id: "tamil_murasu", name: "Tamil Murasu", emoji: "🥁", category: "percussion", color: "from-red-700 to-stone-900", desc: "Deep war kettle drum of Southern India" },
  { id: "shiva_udukkai", name: "Shiva Udukkai", emoji: "🪘", category: "percussion", color: "from-yellow-900 to-orange-900", desc: "Hourglass squeeze-drum with pitch bends" },
  { id: "khol_mridanga", name: "Bengal Khol", emoji: "🥁", category: "percussion", color: "from-stone-500 to-amber-800", desc: "Clay double-headed devotional kirtan drum" },
];

export const KEYBOARD_KEYS = [
  { keyName: "C4", sargam: "Sa", isBlack: false, hotkey: "A" },
  { keyName: "C#4", sargam: "re", isBlack: true, hotkey: "W" },
  { keyName: "D4", sargam: "Re", isBlack: false, hotkey: "S" },
  { keyName: "D#4", sargam: "ga", isBlack: true, hotkey: "E" },
  { keyName: "E4", sargam: "Ga", isBlack: false, hotkey: "D" },
  { keyName: "F4", sargam: "Ma", isBlack: false, hotkey: "F" },
  { keyName: "F#4", sargam: "Ma#", isBlack: true, hotkey: "T" },
  { keyName: "G4", sargam: "Pa", isBlack: false, hotkey: "G" },
  { keyName: "G#4", sargam: "dha", isBlack: true, hotkey: "Y" },
  { keyName: "A4", sargam: "Dha", isBlack: false, hotkey: "H" },
  { keyName: "A#4", sargam: "ni", isBlack: true, hotkey: "U" },
  { keyName: "B4", sargam: "Ni", isBlack: false, hotkey: "J" },
  { keyName: "C5", sargam: "Sa'", isBlack: false, hotkey: "K" },
  { keyName: "C#5", sargam: "re'", isBlack: true, hotkey: "O" },
  { keyName: "D5", sargam: "Re'", isBlack: false, hotkey: "L" },
  { keyName: "D#5", sargam: "ga'", isBlack: true, hotkey: "P" },
  { keyName: "E5", sargam: "Ga'", isBlack: false, hotkey: ";" },
];

export const STRING_FRETS = [
  { note: "C4", label: "String 1 (Sa Low)", mult: 0.5, hotkey: "1" },
  { note: "G4", label: "String 2 (Pa Low)", mult: 0.5, hotkey: "2" },
  { note: "C4", label: "String 3 (Sa Mid)", mult: 1.0, hotkey: "3" },
  { note: "D4", label: "String 4 (Re)", mult: 1.0, hotkey: "4" },
  { note: "E4", label: "String 5 (Ga)", mult: 1.0, hotkey: "5" },
  { note: "F4", label: "String 6 (Ma)", mult: 1.0, hotkey: "6" },
  { note: "G4", label: "String 7 (Pa)", mult: 1.0, hotkey: "7" },
  { note: "C5", label: "String 8 (Tar Sa)", mult: 1.0, hotkey: "8" },
];

export function getNoteFrequencyWithScale(
  octaveNote: string,
  octaveShift: number,
  pitchScalePreset: ScalePreset
): number {
  const chromatic: Record<string, number> = {
    C4: 261.63, "C#4": 277.18, D4: 293.66, "D#4": 311.13, E4: 329.63,
    F4: 349.23, "F#4": 369.99, G4: 391.13, "G#4": 415.30, A4: 440.00,
    "A#4": 466.16, B4: 493.88, C5: 523.25, "C#5": 554.37, D5: 587.33,
    "D#5": 622.25, E5: 659.25,
  };

  const rawFreq = chromatic[octaveNote] || 440.0;
  const octMult = Math.pow(2, octaveShift);

  if (pitchScalePreset === "chromatic" || pitchScalePreset === "major") {
    return rawFreq * octMult;
  }
  if (pitchScalePreset === "bhairavi") {
    const map: Record<string, number> = {
      C4: 261.63, "C#4": 272.0, D4: 277.18, "D#4": 311.13, E4: 311.13,
      F4: 349.23, "F#4": 349.23, G4: 391.13, "G#4": 408.0, A4: 415.30,
      "A#4": 466.16, B4: 466.16, C5: 523.25, "C#5": 544.0, D5: 554.37,
      "D#5": 622.25, E5: 622.25,
    };
    return (map[octaveNote] || rawFreq) * octMult;
  }
  if (pitchScalePreset === "yaman") {
    const map: Record<string, number> = {
      C4: 261.63, "C#4": 293.66, D4: 293.66, "D#4": 329.63, E4: 329.63,
      F4: 369.99, "F#4": 369.99, G4: 391.13, "G#4": 440.00, A4: 440.00,
      "A#4": 493.88, B4: 493.88, C5: 523.25, "C#5": 587.33, D5: 587.33,
      "D#5": 659.25, E5: 659.25,
    };
    return (map[octaveNote] || rawFreq) * octMult;
  }
  if (pitchScalePreset === "pentatonic") {
    const map: Record<string, number> = {
      C4: 261.63, "C#4": 261.63, D4: 293.66, "D#4": 293.66, E4: 329.63,
      F4: 391.13, "F#4": 391.13, G4: 391.13, "G#4": 440.00, A4: 440.00,
      "A#4": 440.00, B4: 523.25, C5: 523.25, "C#5": 523.25, D5: 587.33,
      "D#5": 587.33, E5: 659.25,
    };
    return (map[octaveNote] || rawFreq) * octMult;
  }
  // maqam
  const map: Record<string, number> = {
    C4: 261.63, "C#4": 277.18, D4: 285.5, "D#4": 311.13, E4: 329.63,
    F4: 349.23, "F#4": 369.99, G4: 391.13, "G#4": 415.30, A4: 425.2,
    "A#4": 466.16, B4: 493.88, C5: 523.25, "C#5": 554.37, D5: 570.0,
    "D#5": 622.25, E5: 659.25,
  };
  return (map[octaveNote] || rawFreq) * octMult;
}

export function getPercussionPadsForInstrument(instId: string) {
  if (instId === "drum_machine" || instId === "taiko_drum") {
    return [
      { name: "Sub Kick Boom", type: "808_kick", noteName: "KICK", hotkey: "1" },
      { name: "Crisp Snare", type: "808_snare", noteName: "SNARE", hotkey: "2" },
      { name: "Closed Hi-Hat", type: "808_hat", noteName: "HAT", hotkey: "3" },
      { name: "Studio Clap", type: "808_clap", noteName: "CLAP", hotkey: "4" },
      { name: "Deep Low Tom", type: "dhol_low", noteName: "LOW TOM", hotkey: "5" },
      { name: "High Rim Tom", type: "dhol_high", noteName: "HI TOM", hotkey: "6" },
      { name: "Heavy Bass Hit", type: "ghe", noteName: "BOOM", hotkey: "7" },
      { name: "Sharp Rimshot", type: "ta", noteName: "RIM", hotkey: "8" },
      { name: "Open Bell Hit", type: "bell", noteName: "BELL", hotkey: "9" },
      { name: "Soft Shaker", type: "shaker", noteName: "SHAKE", hotkey: "0" },
      { name: "Sustained Gong", type: "tin", noteName: "OPEN", hotkey: "-" },
      { name: "Accent Punch", type: "dha", noteName: "PUNCH", hotkey: "=" },
    ];
  }
  if (instId === "bongo_conga") {
    return [
      { name: "Low Conga Open", type: "ghe", noteName: "LOW CONGA", hotkey: "1" },
      { name: "High Bongo Open", type: "dha", noteName: "HI BONGO", hotkey: "2" },
      { name: "Conga Slap", type: "ta", noteName: "SLAP", hotkey: "3" },
      { name: "Muffled Tap", type: "tin", noteName: "MUTE", hotkey: "4" },
      { name: "Deep Tumba", type: "dhol_low", noteName: "TUMBA", hotkey: "5" },
      { name: "Quinto Rim", type: "dhol_high", noteName: "QUINTO", hotkey: "6" },
      { name: "Cabasa Shaker", type: "shaker", noteName: "SHAKER", hotkey: "7" },
      { name: "Cowbell Hit", type: "bell", noteName: "COWBELL", hotkey: "8" },
      { name: "Hand Clap", type: "808_clap", noteName: "PALM", hotkey: "9" },
      { name: "Heel Bass", type: "808_kick", noteName: "HEEL", hotkey: "0" },
      { name: "Finger Roll", type: "808_snare", noteName: "ROLL", hotkey: "-" },
      { name: "Hi-Hat Chick", type: "808_hat", noteName: "CHICK", hotkey: "=" },
    ];
  }
  return [
    { name: "Dha (Open Bass+Rim)", type: "dha", noteName: "DHA", hotkey: "1" },
    { name: "Ghe (Deep Bayan)", type: "ghe", noteName: "GHE", hotkey: "2" },
    { name: "Ta (Sharp Rim)", type: "ta", noteName: "TA", hotkey: "3" },
    { name: "Tin (Open Ring)", type: "tin", noteName: "TIN", hotkey: "4" },
    { name: "Dhol Boom (Low)", type: "dhol_low", noteName: "BOOM", hotkey: "5" },
    { name: "Dhol Tak (High)", type: "dhol_high", noteName: "TAK", hotkey: "6" },
    { name: "Sub Kick Punch", type: "808_kick", noteName: "KICK", hotkey: "7" },
    { name: "Snare Snap", type: "808_snare", noteName: "SNARE", hotkey: "8" },
    { name: "Hi-Hat Tick", type: "808_hat", noteName: "HAT", hotkey: "9" },
    { name: "Hand Clap", type: "808_clap", noteName: "CLAP", hotkey: "0" },
    { name: "Tuned Temple Bell", type: "bell", noteName: "BELL", hotkey: "-" },
    { name: "Rim Shaker", type: "shaker", noteName: "SHAKE", hotkey: "=" },
  ];
}

let cachedNoiseBuffer: AudioBuffer | null = null;
const getNoiseBuffer = (ctx: BaseAudioContext): AudioBuffer => {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const size = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
};

export function getInstrumentDecayFactor(id: string): number {
  switch (id) {
    case "grand_piano":
    case "rhodes_ep": return 1.8;
    case "cosmic_synth":
    case "ragas_lead_synth":
    case "analog_pad":
    case "synth_arp_pad": return 2.2;
    case "church_bellows":
    case "pipe_organ": return 2.4;
    case "classic_accordion": return 1.4;
    case "indian_harmonium": return 1.9;
    case "jal_tarang":
    case "music_box": return 1.1;
    case "thumb_kalimba": return 0.9;
    case "amber_marimba": return 0.75;
    case "chill_vibraphone": return 2.5;
    case "steel_handpan": return 2.4;
    case "sub_808_bass": return 1.3;
    case "slap_bass": return 0.9;
    case "folk_mandolin": return 0.85;
    case "celestial_harp": return 2.8;
    case "mystic_dotara": return 1.15;
    case "acoustic_guitar":
    case "clean_elec_guitar": return 1.75;
    case "indian_sitar": return 2.8;
    case "rudra_veena": return 2.6;
    case "santoor_pad": return 2.2;
    case "saraswati_veena":
    case "classical_sarod":
    case "classical_rebab":
    case "indian_bulbul": return 1.6;
    case "indian_tanpura": return 3.2;
    case "baul_ektara":
    case "gopi_yantra": return 1.25;
    case "symphony_violin":
    case "cello_ensemble":
    case "indian_esraj":
    case "indian_dilruba": return 2.4;
    case "shepard_flute": return 1.25;
    case "bansuri_flute":
    case "carnatic_pulangoil":
    case "pan_flute":
    case "warm_clarinet": return 1.75;
    case "festive_shehnai":
    case "temple_nadaswaram":
    case "snake_pungi": return 1.8;
    case "jazz_trumpet":
    case "sultry_sax": return 1.6;
    case "sacred_shankha": return 3.0;
    case "rajasthani_morchang": return 0.9;
    default: return 1.2;
  }
}

export function getPercussionDecay(id: string): number {
  switch (id) {
    case "tamil_murasu":
    case "taiko_drum": return 1.4;
    case "indian_manjira": return 2.4;
    case "indian_ghungroo": return 0.55;
    case "indian_ghatam": return 0.45;
    case "shiva_udukkai": return 0.42;
    case "drum_machine": return 0.95;
    case "classical_tabla": return 0.78;
    default: return 0.65;
  }
}

interface ActiveVoiceHandle {
  id: number;
  steal: () => void;
}

interface SynthBusState {
  compInput: GainNode;
  boostFilter: BiquadFilterNode;
  polyTrimGain: GainNode;
  outputGain: GainNode;
  chorusSend: GainNode;
  spaceSends: Record<"hall" | "temple" | "space", GainNode>;
  currentDest: AudioNode | null;
  lastBooster: HarmonicBoosterPreset | null;
}

const MAX_LIVE_VOICES = 14;
const synthBusMap = new WeakMap<BaseAudioContext, SynthBusState>();
const activeVoicesMap = new WeakMap<BaseAudioContext, ActiveVoiceHandle[]>();
let nextVoiceHandleId = 1;

function isLiveAudioContext(ctx: BaseAudioContext): ctx is AudioContext {
  return !("startRendering" in ctx);
}

function resolveSafeStartTime(ctx: BaseAudioContext, scheduledStartTime?: number): number {
  if (isLiveAudioContext(ctx)) {
    const floorTime = ctx.currentTime + 0.005;
    return scheduledStartTime !== undefined ? Math.max(floorTime, scheduledStartTime) : floorTime;
  }
  return Math.max(0, scheduledStartTime ?? 0);
}

function createSoftClipCurve(): Float32Array {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Linear up to +/-0.82, smooth asymptotic ceiling under +/-0.96
    if (Math.abs(x) <= 0.82) {
      curve[i] = x;
    } else {
      const sign = x < 0 ? -1 : 1;
      const excess = (Math.abs(x) - 0.82) / 0.18;
      curve[i] = sign * (0.82 + 0.14 * Math.tanh(excess * 1.4));
    }
  }
  return curve;
}

let sharedSoftClipCurve: Float32Array | null = null;

function createSpaceSend(
  ctx: BaseAudioContext,
  target: AudioNode,
  delayTimeSec: number,
  feedbackGainVal: number,
  wetLevel: number,
  filterCutoffHz: number
): GainNode {
  const sendGain = ctx.createGain();
  sendGain.gain.value = 1.0;

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 120;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterCutoffHz;

  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = delayTimeSec;

  const feedback = ctx.createGain();
  feedback.gain.value = feedbackGainVal;

  const wetOut = ctx.createGain();
  wetOut.gain.value = wetLevel;

  sendGain.connect(hp);
  hp.connect(filter);
  filter.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wetOut);
  wetOut.connect(target);

  return sendGain;
}

function getOrCreateSynthBus(ctx: BaseAudioContext, destination: AudioNode): SynthBusState {
  const existing = synthBusMap.get(ctx);
  if (existing) {
    if (existing.currentDest !== destination) {
      try {
        existing.outputGain.disconnect();
      } catch {}
      existing.outputGain.connect(destination);
      existing.currentDest = destination;
    }
    return existing;
  }

  const compInput = ctx.createGain();
  compInput.gain.value = 1.0;

  const boostFilter = ctx.createBiquadFilter();
  boostFilter.type = "peaking";
  boostFilter.frequency.value = 1000;
  boostFilter.gain.value = 0;

  const polyTrimGain = ctx.createGain();
  polyTrimGain.gain.value = 1.0;

  // Single shared soft-knee synth bus compressor so fast polyphony never clips or pumps
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -5.5;
  comp.knee.value = 14;
  comp.ratio.value = 6;
  comp.attack.value = 0.003;
  comp.release.value = 0.14;

  // Transparent safety soft-clipper
  const shaper = ctx.createWaveShaper();
  if (!sharedSoftClipCurve) {
    sharedSoftClipCurve = createSoftClipCurve();
  }
  shaper.curve = sharedSoftClipCurve;
  shaper.oversample = "2x";

  const outputGain = ctx.createGain();
  outputGain.gain.value = 1.0;

  compInput.connect(boostFilter);
  boostFilter.connect(polyTrimGain);
  polyTrimGain.connect(comp);
  comp.connect(shaper);
  shaper.connect(outputGain);
  outputGain.connect(destination);

  // Single shared Stereo Chorus micro-delay send
  const chorusSend = ctx.createGain();
  chorusSend.gain.value = 1.0;
  const chorusDelay = ctx.createDelay(0.1);
  chorusDelay.delayTime.value = 0.016;
  const chorusWet = ctx.createGain();
  chorusWet.gain.value = 0.22;
  const chorusPanner = ctx.createStereoPanner();
  chorusPanner.pan.value = 0.45;
  chorusSend.connect(chorusDelay);
  chorusDelay.connect(chorusWet);
  chorusWet.connect(chorusPanner);
  chorusPanner.connect(compInput);

  // Shared Acoustic Spaces (bounded feedback & highpassed wet return)
  const spaceSends: Record<"hall" | "temple" | "space", GainNode> = {
    hall: createSpaceSend(ctx, compInput, 0.24, 0.20, 0.18, 2400),
    temple: createSpaceSend(ctx, compInput, 0.42, 0.28, 0.24, 1400),
    space: createSpaceSend(ctx, compInput, 0.56, 0.35, 0.28, 4800),
  };

  const state: SynthBusState = {
    compInput,
    boostFilter,
    polyTrimGain,
    outputGain,
    chorusSend,
    spaceSends,
    currentDest: destination,
    lastBooster: null,
  };
  synthBusMap.set(ctx, state);
  return state;
}

function updateBusPolyTrim(ctx: BaseAudioContext, bus: SynthBusState) {
  if (!isLiveAudioContext(ctx)) return;
  const queue = activeVoicesMap.get(ctx);
  const count = queue ? queue.length : 0;
  const targetTrim = count <= 2 ? 1.0 : Math.max(0.38, 1 / Math.sqrt(count - 1));
  bus.polyTrimGain.gain.setTargetAtTime(targetTrim, ctx.currentTime, 0.015);
}

function registerLiveVoice(ctx: BaseAudioContext, bus: SynthBusState, stealFn: () => void): () => void {
  if (!isLiveAudioContext(ctx)) return () => {};
  let queue = activeVoicesMap.get(ctx);
  if (!queue) {
    queue = [];
    activeVoicesMap.set(ctx, queue);
  }
  while (queue.length >= MAX_LIVE_VOICES) {
    const oldest = queue.shift();
    if (oldest) {
      try {
        oldest.steal();
      } catch {}
    }
  }
  const id = nextVoiceHandleId++;
  queue.push({ id, steal: stealFn });
  updateBusPolyTrim(ctx, bus);

  return () => {
    const cur = activeVoicesMap.get(ctx);
    if (!cur) return;
    const idx = cur.findIndex((v) => v.id === id);
    if (idx !== -1) {
      cur.splice(idx, 1);
      updateBusPolyTrim(ctx, bus);
    }
  };
}

function routeInstrumentMaster(
  ctx: BaseAudioContext,
  inputNode: AudioNode,
  destination: AudioNode,
  time: number,
  opts: SynthOptions
): { voiceBusOut: GainNode; bus: SynthBusState } {
  const bus = getOrCreateSynthBus(ctx, destination);

  if (bus.lastBooster !== opts.harmonicBooster) {
    bus.lastBooster = opts.harmonicBooster;
    const now = isLiveAudioContext(ctx) ? ctx.currentTime : time;
    if (opts.harmonicBooster === "bass") {
      bus.boostFilter.type = "lowshelf";
      bus.boostFilter.frequency.setValueAtTime(100, now);
      bus.boostFilter.gain.setValueAtTime(5.0, now);
    } else if (opts.harmonicBooster === "sparkles") {
      bus.boostFilter.type = "highshelf";
      bus.boostFilter.frequency.setValueAtTime(5500, now);
      bus.boostFilter.gain.setValueAtTime(4.5, now);
    } else if (opts.harmonicBooster === "warmth") {
      bus.boostFilter.type = "peaking";
      bus.boostFilter.frequency.setValueAtTime(800, now);
      bus.boostFilter.Q.setValueAtTime(1.1, now);
      bus.boostFilter.gain.setValueAtTime(4.0, now);
    } else {
      bus.boostFilter.type = "peaking";
      bus.boostFilter.gain.setValueAtTime(0, now);
    }
  }

  const voiceBusOut = ctx.createGain();
  voiceBusOut.gain.setValueAtTime(1.0, time);
  inputNode.connect(voiceBusOut);

  voiceBusOut.connect(bus.compInput);
  if (opts.stereoChorus) {
    voiceBusOut.connect(bus.chorusSend);
  }
  if (opts.acousticSpace !== "dry") {
    const spaceSend = bus.spaceSends[opts.acousticSpace];
    if (spaceSend) {
      voiceBusOut.connect(spaceSend);
    }
  }

  return { voiceBusOut, bus };
}

export function synthesizeInstrumentNote(
  ctx: BaseAudioContext,
  frequency: number,
  instId: string,
  opts: SynthOptions,
  destinationNodeRef: AudioNode | null = null,
  scheduledStartTime?: number,
  sustainScale: number = 1.0
): () => void {
  const time = resolveSafeStartTime(ctx, scheduledStartTime);
  const gainNode = ctx.createGain();
  const filterNode = ctx.createBiquadFilter();

  const connectorNode = destinationNodeRef || ctx.destination;
  const { voiceBusOut, bus } = routeInstrumentMaster(ctx, gainNode, connectorNode, time, opts);

  const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const reg = <T extends OscillatorNode | AudioBufferSourceNode>(node: T): T => {
    sources.push(node);
    return node;
  };

  const decayScale = (opts.synthReleaseMult / 1.2) * sustainScale;
  const activeVibRate = opts.vibratoRate;
  const maxDuration = getInstrumentDecayFactor(instId) * decayScale;

  // Smooth anti-click 4ms attack envelope helper
  const setPunchEnvelope = (peakGain: number, totalDur: number, attackSec: number = 0.005) => {
    const endT = time + Math.max(attackSec + 0.05, totalDur);
    gainNode.gain.setValueAtTime(0.0001, time);
    gainNode.gain.linearRampToValueAtTime(peakGain, time + attackSec);
    gainNode.gain.exponentialRampToValueAtTime(0.001, endT);
  };

  if (instId === "grand_piano" || instId === "music_box") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const osc3 = reg(ctx.createOscillator());
    const hammer = reg(ctx.createOscillator());
    const hammerGain = ctx.createGain();

    osc1.type = instId === "music_box" ? "sine" : "triangle";
    osc1.frequency.setValueAtTime(instId === "music_box" ? frequency * 2 : frequency, time);
    osc2.type = instId === "music_box" ? "sine" : "sawtooth";
    osc2.frequency.setValueAtTime((instId === "music_box" ? frequency * 4 : frequency * 2) + 0.25, time);
    osc3.type = "sine";
    osc3.frequency.setValueAtTime(frequency * 3.0, time);

    hammer.type = "sine";
    hammer.frequency.setValueAtTime(frequency * 6.0, time);
    hammerGain.gain.setValueAtTime(0.08, time);
    hammerGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(frequency * (instId === "music_box" ? 6 : 4.5), time);
    filterNode.frequency.exponentialRampToValueAtTime(frequency * 1.4, time + 0.9 * decayScale);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.28, time);
    const osc3Gain = ctx.createGain();
    osc3Gain.gain.setValueAtTime(0.08, time);

    osc1.connect(filterNode);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filterNode);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filterNode);
    hammer.connect(hammerGain);
    hammerGain.connect(filterNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.32, (instId === "music_box" ? 1.1 : 1.8) * decayScale, 0.004);
    osc1.start(time); osc2.start(time); osc3.start(time); hammer.start(time);
  } else if (instId === "rhodes_ep") {
    const carrier = reg(ctx.createOscillator());
    const tine = reg(ctx.createOscillator());
    const tineGain = ctx.createGain();
    const trem = reg(ctx.createOscillator());
    const tremGain = ctx.createGain();

    carrier.type = "sine";
    carrier.frequency.setValueAtTime(frequency, time);
    tine.type = "sine";
    tine.frequency.setValueAtTime(frequency * 4.0, time);
    tineGain.gain.setValueAtTime(0.14, time);
    tineGain.gain.exponentialRampToValueAtTime(0.002, time + 0.25);

    trem.frequency.setValueAtTime(4.5, time);
    tremGain.gain.setValueAtTime(0.04, time);
    tremGain.gain.exponentialRampToValueAtTime(0.0001, time + 1.5 * decayScale);
    trem.connect(tremGain);
    tremGain.connect(gainNode.gain);

    carrier.connect(gainNode);
    tine.connect(tineGain);
    tineGain.connect(gainNode);

    setPunchEnvelope(0.34, 1.8 * decayScale, 0.005);
    carrier.start(time); tine.start(time); trem.start(time);
  } else if (instId === "pipe_organ") {
    const harmonics = [0.5, 1, 2, 3, 4];
    const amps = [0.16, 0.28, 0.2, 0.1, 0.08];
    harmonics.forEach((h, idx) => {
      const osc = reg(ctx.createOscillator());
      const g = ctx.createGain();
      osc.type = idx < 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(frequency * h, time);
      g.gain.setValueAtTime(amps[idx], time);
      osc.connect(g);
      g.connect(gainNode);
      osc.start(time);
    });
    setPunchEnvelope(0.28, 2.4 * decayScale, 0.06);
  } else if (instId === "analog_pad" || instId === "synth_arp_pad") {
    const o1 = reg(ctx.createOscillator());
    const o2 = reg(ctx.createOscillator());
    const o3 = reg(ctx.createOscillator());
    o1.type = "sawtooth"; o1.frequency.setValueAtTime(frequency * 0.996, time);
    o2.type = "sawtooth"; o2.frequency.setValueAtTime(frequency * 1.004, time);
    o3.type = instId === "synth_arp_pad" ? "sine" : "triangle";
    o3.frequency.setValueAtTime(instId === "synth_arp_pad" ? frequency * 2.0 : frequency * 0.5, time);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(380, time);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "synth_arp_pad" ? 3400 : 1800, time + 0.45 * decayScale);
    filterNode.Q.setValueAtTime(2.0, time);

    o1.connect(filterNode); o2.connect(filterNode); o3.connect(filterNode);
    filterNode.connect(gainNode);
    setPunchEnvelope(0.24, 2.2 * decayScale, 0.22 * decayScale);
    o1.start(time); o2.start(time); o3.start(time);
  } else if (instId === "sub_808_bass" || instId === "slap_bass") {
    const sub = reg(ctx.createOscillator());
    const punch = reg(ctx.createOscillator());
    const baseF = frequency * 0.25;

    sub.type = instId === "sub_808_bass" ? "sine" : "sawtooth";
    sub.frequency.setValueAtTime(instId === "sub_808_bass" ? baseF * 1.35 : baseF, time);
    if (instId === "sub_808_bass") sub.frequency.exponentialRampToValueAtTime(baseF, time + 0.09);

    punch.type = "triangle";
    punch.frequency.setValueAtTime(baseF * 2.0, time);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(instId === "slap_bass" ? 0.35 : 0.14, time);
    pGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(instId === "slap_bass" ? 1600 : 420, time);
    filterNode.frequency.exponentialRampToValueAtTime(220, time + 0.45 * decayScale);

    sub.connect(filterNode); punch.connect(pGain); pGain.connect(filterNode);
    filterNode.connect(gainNode);

    const dec = (instId === "sub_808_bass" ? 1.3 : 0.9) * decayScale;
    setPunchEnvelope(0.45, dec, 0.004);
    sub.start(time); punch.start(time);
  } else if (instId === "cosmic_synth" || instId === "ragas_lead_synth") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const osc3 = reg(ctx.createOscillator());
    const lfo = reg(ctx.createOscillator());
    const lfoGain = ctx.createGain();

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency - 2.2, time);
    osc2.type = "square"; osc2.frequency.setValueAtTime(frequency + 2.2, time);
    osc3.type = "sawtooth"; osc3.frequency.setValueAtTime(frequency * 0.5, time);

    lfo.frequency.setValueAtTime(instId === "cosmic_synth" ? activeVibRate * 0.75 : activeVibRate * 1.25, time);
    lfoGain.gain.setValueAtTime(instId === "cosmic_synth" ? 140 : 75, time);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(280, time);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "cosmic_synth" ? 3000 : 2200, time + 0.15 * decayScale);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "cosmic_synth" ? 320 : 900, time + 1.5 * decayScale);
    filterNode.Q.setValueAtTime(instId === "cosmic_synth" ? 5.5 : 3.5, time);

    lfo.connect(lfoGain); lfoGain.connect(filterNode.frequency);
    osc1.connect(filterNode); osc2.connect(filterNode); osc3.connect(filterNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.24, 2.0 * decayScale, 0.035);
    lfo.start(time); osc1.start(time); osc2.start(time); osc3.start(time);
  } else if (instId === "indian_harmonium" || instId === "church_bellows" || instId === "classic_accordion") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const osc3 = reg(ctx.createOscillator());
    const vibrator = reg(ctx.createOscillator());
    const vibGain = ctx.createGain();

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency - 1.4, time);
    osc2.type = "sawtooth"; osc2.frequency.setValueAtTime(frequency + 1.4, time);
    osc3.type = "triangle"; osc3.frequency.setValueAtTime(frequency * 0.5, time);

    vibrator.frequency.setValueAtTime(4.8, time);
    vibGain.gain.setValueAtTime(0.045, time);
    vibGain.gain.exponentialRampToValueAtTime(0.0001, time + maxDuration * 0.85);
    vibrator.connect(vibGain); vibGain.connect(gainNode.gain);

    filterNode.type = "bandpass";
    filterNode.frequency.setValueAtTime(instId === "church_bellows" ? 600 : instId === "classic_accordion" ? 1400 : 1000, time);
    filterNode.Q.setValueAtTime(1.8, time);

    osc1.connect(filterNode); osc2.connect(filterNode); osc3.connect(filterNode);
    filterNode.connect(gainNode);

    const decayTime = (instId === "church_bellows" ? 2.4 : instId === "classic_accordion" ? 1.4 : 1.9) * decayScale;
    setPunchEnvelope(0.24, decayTime, 0.09 * decayScale);
    vibrator.start(time); osc1.start(time); osc2.start(time); osc3.start(time);
  } else if (instId === "amber_marimba" || instId === "thumb_kalimba" || instId === "jal_tarang") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const chime = reg(ctx.createOscillator());
    const chimeGain = ctx.createGain();

    osc1.type = "sine"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = instId === "amber_marimba" ? "triangle" : "sine";
    osc2.frequency.setValueAtTime(instId === "amber_marimba" ? frequency * 3.0 : instId === "thumb_kalimba" ? frequency * 5.0 : frequency * 4.0, time);

    chime.type = "sine"; chime.frequency.setValueAtTime(frequency * 8.0, time);
    chimeGain.gain.setValueAtTime(0.14, time);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(instId === "amber_marimba" ? 1800 : instId === "thumb_kalimba" ? 2500 : 4000, time);

    osc1.connect(filterNode); osc2.connect(filterNode);
    chime.connect(chimeGain); chimeGain.connect(filterNode);
    filterNode.connect(gainNode);

    const decayTime = (instId === "jal_tarang" ? 1.0 : instId === "thumb_kalimba" ? 0.9 : 0.75) * decayScale;
    setPunchEnvelope(0.36, decayTime, 0.003);
    osc1.start(time); osc2.start(time); chime.start(time);
  } else if (instId === "chill_vibraphone") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const tremolo = reg(ctx.createOscillator());
    const tremoloGain = ctx.createGain();

    osc1.type = "sine"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "sine"; osc2.frequency.setValueAtTime(frequency * 2.0, time);
    tremolo.frequency.setValueAtTime(activeVibRate, time);
    tremoloGain.gain.setValueAtTime(0.08, time);
    tremoloGain.gain.exponentialRampToValueAtTime(0.0001, time + 2.1 * decayScale);
    tremolo.connect(tremoloGain); tremoloGain.connect(gainNode.gain);

    filterNode.type = "lowpass"; filterNode.frequency.setValueAtTime(3000, time);
    osc1.connect(filterNode); osc2.connect(filterNode); filterNode.connect(gainNode);

    setPunchEnvelope(0.36, 2.5 * decayScale, 0.004);
    tremolo.start(time); osc1.start(time); osc2.start(time);
  } else if (instId === "steel_handpan") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const osc3 = reg(ctx.createOscillator());
    const slap = reg(ctx.createOscillator());
    const slapGain = ctx.createGain();

    osc1.type = "sine"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "triangle"; osc2.frequency.setValueAtTime(frequency * 1.5, time);
    osc3.type = "sine"; osc3.frequency.setValueAtTime(frequency * 3.0, time);
    slap.type = "sine"; slap.frequency.setValueAtTime(frequency * 6.5, time);
    slapGain.gain.setValueAtTime(0.12, time);
    slapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    filterNode.type = "lowpass"; filterNode.frequency.setValueAtTime(2200, time);
    osc1.connect(filterNode); osc2.connect(filterNode); osc3.connect(filterNode);
    slap.connect(slapGain); slapGain.connect(filterNode); filterNode.connect(gainNode);

    setPunchEnvelope(0.38, 2.4 * decayScale, 0.004);
    osc1.start(time); osc2.start(time); osc3.start(time); slap.start(time);
  } else if (
    instId === "acoustic_guitar" ||
    instId === "clean_elec_guitar" ||
    instId === "celestial_harp" ||
    instId === "folk_mandolin" ||
    instId === "mystic_dotara"
  ) {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const pluck = reg(ctx.createOscillator());
    const pluckGain = ctx.createGain();

    osc1.type = instId === "celestial_harp" ? "sine" : "triangle";
    osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = instId === "acoustic_guitar" || instId === "clean_elec_guitar" ? "sawtooth" : "sine";
    osc2.frequency.setValueAtTime(instId === "clean_elec_guitar" ? frequency * 1.003 : frequency * 2.0, time);

    pluck.type = "sine"; pluck.frequency.setValueAtTime(frequency * 5.0, time);
    pluckGain.gain.setValueAtTime(instId === "celestial_harp" ? 0.05 : 0.14, time);
    pluckGain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    const resonanceGain = ctx.createGain();
    resonanceGain.gain.setValueAtTime(instId === "celestial_harp" ? 0.08 : 0.18, time);

    // Physical string damping sweep: bright pluck decaying to warm fundamental
    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(instId === "celestial_harp" ? 3600 : 3200, time);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "celestial_harp" ? 1200 : 850, time + 0.7 * decayScale);

    osc1.connect(filterNode); osc2.connect(resonanceGain); resonanceGain.connect(filterNode);
    pluck.connect(pluckGain); pluckGain.connect(filterNode); filterNode.connect(gainNode);

    if (instId === "folk_mandolin") {
      const oscOverlap = reg(ctx.createOscillator());
      oscOverlap.type = "triangle";
      oscOverlap.frequency.setValueAtTime(frequency * 1.01, time + 0.07 * decayScale);
      oscOverlap.connect(filterNode);
      oscOverlap.start(time + 0.07 * decayScale);
      setPunchEnvelope(0.34, 0.85 * decayScale, 0.003);
    } else {
      const decayTime = (instId === "celestial_harp" ? 2.8 : instId === "mystic_dotara" ? 1.15 : 1.75) * decayScale;
      setPunchEnvelope(0.32, decayTime, 0.003);
    }
    osc1.start(time); osc2.start(time); pluck.start(time);
  } else if (
    instId === "indian_sitar" ||
    instId === "saraswati_veena" ||
    instId === "classical_sarod" ||
    instId === "classical_rebab" ||
    instId === "indian_bulbul" ||
    instId === "santoor_pad" ||
    instId === "rudra_veena"
  ) {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const buzzy = reg(ctx.createOscillator());
    const sympathetic = reg(ctx.createOscillator());

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "triangle"; osc2.frequency.setValueAtTime(frequency * 2.0, time);
    buzzy.type = "sawtooth"; buzzy.frequency.setValueAtTime(frequency * 3.0 - 0.8, time);
    sympathetic.type = "sine"; sympathetic.frequency.setValueAtTime(frequency * 4.0, time);

    const buzzGain = ctx.createGain();
    buzzGain.gain.setValueAtTime(instId === "indian_sitar" ? 0.25 : 0.16, time);
    const symGain = ctx.createGain();
    symGain.gain.setValueAtTime(0.1, time);

    filterNode.type = "peaking";
    filterNode.frequency.setValueAtTime(
      instId === "indian_sitar"
        ? 1800
        : instId === "saraswati_veena"
          ? 950
          : instId === "classical_sarod" || instId === "classical_rebab"
            ? 1350
            : instId === "rudra_veena"
              ? 650
              : instId === "santoor_pad"
                ? 2600
                : 1600,
      time
    );
    filterNode.Q.setValueAtTime(4.5, time);
    filterNode.gain.setValueAtTime(10, time);

    osc1.connect(filterNode); osc2.connect(filterNode);
    buzzy.connect(buzzGain); buzzGain.connect(filterNode);
    sympathetic.connect(symGain); symGain.connect(filterNode);
    filterNode.connect(gainNode);

    const decValue =
      (instId === "indian_sitar" ? 2.8 : instId === "rudra_veena" ? 2.6 : instId === "santoor_pad" ? 2.2 : 1.6) *
      decayScale;
    setPunchEnvelope(0.28, decValue, 0.004);
    osc1.start(time); osc2.start(time); buzzy.start(time); sympathetic.start(time);
  } else if (instId === "indian_tanpura") {
    const oSa1 = reg(ctx.createOscillator());
    const oPa = reg(ctx.createOscillator());
    const oSa2 = reg(ctx.createOscillator());
    const oSaH = reg(ctx.createOscillator());

    oSa1.type = "sawtooth"; oSa1.frequency.setValueAtTime(frequency * 0.5, time);
    oPa.type = "sawtooth"; oPa.frequency.setValueAtTime(frequency * 0.75, time);
    oSa2.type = "triangle"; oSa2.frequency.setValueAtTime(frequency, time);
    oSaH.type = "sawtooth"; oSaH.frequency.setValueAtTime(frequency * 1.5, time);

    filterNode.type = "peaking";
    filterNode.frequency.setValueAtTime(1500, time);
    filterNode.Q.setValueAtTime(4.0, time);
    filterNode.gain.setValueAtTime(9, time);

    oSa1.connect(filterNode); oPa.connect(filterNode); oSa2.connect(filterNode); oSaH.connect(filterNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.22, 3.2 * decayScale, 0.18 * decayScale);
    oSa1.start(time); oPa.start(time); oSa2.start(time); oSaH.start(time);
  } else if (instId === "baul_ektara" || instId === "gopi_yantra") {
    const osc = reg(ctx.createOscillator());
    const over = reg(ctx.createOscillator());
    osc.type = "triangle"; over.type = "sawtooth";
    osc.frequency.setValueAtTime(frequency * 0.85, time);
    osc.frequency.linearRampToValueAtTime(frequency * 1.32, time + 0.24 * decayScale);
    osc.frequency.exponentialRampToValueAtTime(frequency, time + 0.65 * decayScale);
    over.frequency.setValueAtTime(frequency * 1.7, time);
    over.frequency.linearRampToValueAtTime(frequency * 2.64, time + 0.24 * decayScale);
    over.frequency.exponentialRampToValueAtTime(frequency * 2.0, time + 0.65 * decayScale);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.08, time);
    filterNode.type = "lowpass"; filterNode.frequency.setValueAtTime(1250, time);

    osc.connect(filterNode); over.connect(overGain); overGain.connect(filterNode); filterNode.connect(gainNode);
    setPunchEnvelope(0.32, 1.25 * decayScale, 0.004);
    osc.start(time); over.start(time);
  } else if (instId === "symphony_violin" || instId === "cello_ensemble" || instId === "indian_esraj" || instId === "indian_dilruba") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const noise = reg(ctx.createBufferSource());
    const noiseFilter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    const baseFreq = instId === "cello_ensemble" ? frequency * 0.5 : frequency;
    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(baseFreq, time);
    osc2.type = "triangle"; osc2.frequency.setValueAtTime(baseFreq * 2.0 + 0.5, time);

    noise.buffer = getNoiseBuffer(ctx);
    noise.loop = true;
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(instId === "cello_ensemble" ? 1800 : 3200, time);
    noiseFilter.Q.setValueAtTime(4.0, time);
    noiseGain.gain.setValueAtTime(0.001, time);
    noiseGain.gain.linearRampToValueAtTime(0.045, time + 0.08 * decayScale);
    noiseGain.gain.linearRampToValueAtTime(0.001, time + 0.45 * decayScale);

    const vibrato = reg(ctx.createOscillator());
    const vibGain = ctx.createGain();
    vibrato.frequency.setValueAtTime(activeVibRate, time);
    vibGain.gain.setValueAtTime(instId === "cello_ensemble" ? 4.0 : 6.0, time);
    vibrato.connect(vibGain); vibGain.connect(osc1.frequency); vibGain.connect(osc2.frequency);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(instId === "cello_ensemble" ? 950 : instId === "indian_esraj" ? 1100 : 1650, time);

    osc1.connect(filterNode); osc2.connect(filterNode);
    noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(gainNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.24, 2.4 * decayScale, 0.15 * decayScale);
    vibrato.start(time); osc1.start(time); osc2.start(time); noise.start(time);
  } else if (instId.includes("flute") || instId === "carnatic_pulangoil" || instId === "shepard_flute" || instId === "warm_clarinet") {
    const osc = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const breath = reg(ctx.createBufferSource());
    const breathGain = ctx.createGain();
    const breathFilter = ctx.createBiquadFilter();

    osc.type = instId === "warm_clarinet" ? "square" : "sine";
    osc.frequency.setValueAtTime(frequency * 0.95, time);
    osc.frequency.exponentialRampToValueAtTime(frequency, time + 0.09 * decayScale);

    osc2.type = "sine";
    osc2.frequency.setValueAtTime(instId === "warm_clarinet" ? frequency * 3.0 : frequency * 2.0, time);
    const secondaryGain = ctx.createGain();
    secondaryGain.gain.setValueAtTime(instId === "shepard_flute" ? 0.04 : 0.1, time);

    breath.buffer = getNoiseBuffer(ctx);
    breath.loop = true;
    breathFilter.type = "bandpass";
    breathFilter.frequency.setValueAtTime(instId === "pan_flute" ? 2600 : 2000, time);
    breathFilter.Q.setValueAtTime(3.0, time);
    breathGain.gain.setValueAtTime(instId === "pan_flute" ? 0.075 : 0.04, time);
    breathGain.gain.exponentialRampToValueAtTime(0.008, time + 0.5 * decayScale);

    const vibrato = reg(ctx.createOscillator());
    const vibGain = ctx.createGain();
    vibrato.frequency.setValueAtTime(activeVibRate * 0.95, time);
    vibGain.gain.setValueAtTime(3.8, time);
    vibrato.connect(vibGain); vibGain.connect(osc.frequency);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(instId === "warm_clarinet" ? 1300 : 4200, time);

    osc.connect(filterNode); osc2.connect(secondaryGain); secondaryGain.connect(filterNode);
    filterNode.connect(gainNode);
    breath.connect(breathFilter); breathFilter.connect(breathGain); breathGain.connect(gainNode);

    const decayTime = (instId === "shepard_flute" ? 1.25 : 1.75) * decayScale;
    setPunchEnvelope(0.24, decayTime, 0.08 * decayScale);
    vibrato.start(time); osc.start(time); osc2.start(time); breath.start(time);
  } else if (instId === "festive_shehnai" || instId === "temple_nadaswaram" || instId === "snake_pungi") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const drone = reg(ctx.createOscillator());

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "sawtooth"; osc2.frequency.setValueAtTime(frequency * 1.018, time);
    if (instId === "snake_pungi") {
      drone.type = "triangle"; drone.frequency.setValueAtTime(frequency * 0.5, time);
    }

    filterNode.type = "peaking";
    filterNode.frequency.setValueAtTime(instId === "festive_shehnai" ? 2400 : instId === "snake_pungi" ? 1300 : 2800, time);
    filterNode.Q.setValueAtTime(4.0, time);
    filterNode.gain.setValueAtTime(10, time);

    const vibrato = reg(ctx.createOscillator());
    const vibGain = ctx.createGain();
    vibrato.frequency.setValueAtTime(activeVibRate * 1.25, time);
    vibGain.gain.setValueAtTime(0.045, time);
    vibGain.gain.exponentialRampToValueAtTime(0.0001, time + 1.5 * decayScale);
    vibrato.connect(vibGain); vibGain.connect(gainNode.gain);

    osc1.connect(filterNode); osc2.connect(filterNode);
    if (instId === "snake_pungi") {
      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.08, time);
      drone.connect(droneGain); droneGain.connect(gainNode);
    }
    filterNode.connect(gainNode);

    setPunchEnvelope(0.22, 1.8 * decayScale, 0.07 * decayScale);
    vibrato.start(time); osc1.start(time); osc2.start(time);
    if (instId === "snake_pungi") drone.start(time);
  } else if (instId === "jazz_trumpet" || instId === "sultry_sax") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const sub = reg(ctx.createOscillator());

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "sawtooth"; osc2.frequency.setValueAtTime(frequency * 2.0 + 1.0, time);
    sub.type = "triangle"; sub.frequency.setValueAtTime(frequency * 0.5, time);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(180, time);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "jazz_trumpet" ? 2400 : 1500, time + 0.14 * decayScale);
    filterNode.frequency.exponentialRampToValueAtTime(instId === "jazz_trumpet" ? 950 : 650, time + 0.7 * decayScale);
    filterNode.Q.setValueAtTime(2.5, time);

    osc1.connect(filterNode); osc2.connect(filterNode); sub.connect(filterNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.24, 1.6 * decayScale, 0.07 * decayScale);
    osc1.start(time); osc2.start(time); sub.start(time);
  } else if (instId === "sacred_shankha") {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const lowBass = reg(ctx.createOscillator());

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency * 0.5, time);
    osc2.type = "triangle"; osc2.frequency.setValueAtTime(frequency * 1.5, time);
    lowBass.type = "sine"; lowBass.frequency.setValueAtTime(frequency * 0.25, time);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(120, time);
    filterNode.frequency.exponentialRampToValueAtTime(680, time + 0.45 * decayScale);
    filterNode.Q.setValueAtTime(3.0, time);

    osc1.connect(filterNode); osc2.connect(filterNode); lowBass.connect(filterNode);
    filterNode.connect(gainNode);

    setPunchEnvelope(0.3, 3.0 * decayScale, 0.35 * decayScale);
    osc1.start(time); osc2.start(time); lowBass.start(time);
  } else {
    const osc1 = reg(ctx.createOscillator());
    const osc2 = reg(ctx.createOscillator());
    const sweeps = reg(ctx.createOscillator());
    const sweepGain = ctx.createGain();

    osc1.type = "sawtooth"; osc1.frequency.setValueAtTime(frequency, time);
    osc2.type = "sawtooth"; osc2.frequency.setValueAtTime(frequency * 3.0, time);
    sweeps.frequency.setValueAtTime(5.2, time);
    sweepGain.gain.setValueAtTime(750, time);

    filterNode.type = "bandpass";
    filterNode.frequency.setValueAtTime(1100, time);
    filterNode.Q.setValueAtTime(4.0, time);

    sweeps.connect(sweepGain); sweepGain.connect(filterNode.frequency);
    osc1.connect(filterNode); osc2.connect(filterNode); filterNode.connect(gainNode);

    setPunchEnvelope(0.3, 0.9 * decayScale, 0.004);
    sweeps.start(time); osc1.start(time); osc2.start(time);
  }

  const stopTime = time + maxDuration + 0.5;
  let cleanedUp = false;
  let unregisterVoice: () => void = () => {};

  const cleanupVoice = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unregisterVoice();
    try { voiceBusOut.disconnect(); } catch {}
    try { gainNode.disconnect(); } catch {}
    try { filterNode.disconnect(); } catch {}
    sources.forEach((src) => {
      try { src.disconnect(); } catch {}
    });
  };

  const stopWithFade = () => {
    if (cleanedUp) return;
    const now = ctx.currentTime;
    try {
      voiceBusOut.gain.cancelScheduledValues(now);
      voiceBusOut.gain.setValueAtTime(Math.max(0.0001, voiceBusOut.gain.value), now);
      voiceBusOut.gain.linearRampToValueAtTime(0.0001, now + 0.018);
      sources.forEach((src) => {
        try { src.stop(now + 0.022); } catch {}
      });
    } catch {}
    setTimeout(cleanupVoice, 28);
  };

  unregisterVoice = registerLiveVoice(ctx, bus, stopWithFade);

  sources.forEach((src) => {
    try { src.stop(stopTime); } catch {}
  });
  if (isLiveAudioContext(ctx) && sources.length > 0) {
    sources[0].onended = cleanupVoice;
  }

  return stopWithFade;
}

export function synthesizePercussionHit(
  ctx: BaseAudioContext,
  drumType: string,
  instId: string,
  opts: SynthOptions,
  destinationNodeRef: AudioNode | null = null,
  scheduledStartTime?: number
): () => void {
  const time = resolveSafeStartTime(ctx, scheduledStartTime);
  const gainNode = ctx.createGain();
  const filterNode = ctx.createBiquadFilter();

  const dest = destinationNodeRef || ctx.destination;
  const { voiceBusOut, bus } = routeInstrumentMaster(ctx, gainNode, dest, time, opts);

  const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const reg = <T extends OscillatorNode | AudioBufferSourceNode>(node: T): T => {
    sources.push(node);
    return node;
  };

  const maxDuration = getPercussionDecay(instId);

  const setHitEnvelope = (peak: number, decay: number) => {
    gainNode.gain.setValueAtTime(0.0001, time);
    gainNode.gain.linearRampToValueAtTime(peak, time + 0.003);
    gainNode.gain.exponentialRampToValueAtTime(0.001, time + decay);
  };

  if (instId === "tamil_murasu" || instId === "taiko_drum") {
    const oscLow = reg(ctx.createOscillator());
    const oscMid = reg(ctx.createOscillator());
    const thudNoise = reg(ctx.createBufferSource());
    const noiseFilter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    const isRim = drumType === "ta" || drumType === "dhol_high" || drumType === "808_hat";
    const bassFreq = isRim ? 160 : drumType === "ghe" || drumType === "dhol_low" || drumType === "808_kick" ? 55 : 95;

    oscLow.type = "sine";
    oscLow.frequency.setValueAtTime(bassFreq * 1.6, time);
    oscLow.frequency.exponentialRampToValueAtTime(bassFreq, time + 0.16);

    oscMid.type = "triangle";
    oscMid.frequency.setValueAtTime(bassFreq * 2.4, time);
    oscMid.frequency.exponentialRampToValueAtTime(bassFreq * 1.1, time + 0.22);

    thudNoise.buffer = getNoiseBuffer(ctx);
    noiseFilter.type = isRim ? "bandpass" : "lowpass";
    noiseFilter.frequency.setValueAtTime(isRim ? 1200 : 180, time);
    noiseGain.gain.setValueAtTime(0.18, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(isRim ? 1600 : 320, time);

    oscLow.connect(filterNode); oscMid.connect(filterNode);
    thudNoise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(gainNode);
    filterNode.connect(gainNode);

    setHitEnvelope(0.55, isRim ? 0.35 : 1.35);
    oscLow.start(time); oscMid.start(time); thudNoise.start(time);
  } else if (instId === "bongo_conga") {
    const skin = reg(ctx.createOscillator());
    const slap = reg(ctx.createBufferSource());
    const slapF = ctx.createBiquadFilter();
    const slapG = ctx.createGain();

    const base =
      drumType === "ghe" || drumType === "808_kick"
        ? 145
        : drumType === "dhol_low"
          ? 195
          : drumType === "dha"
            ? 290
            : 410;

    skin.type = "triangle";
    skin.frequency.setValueAtTime(base * 1.25, time);
    skin.frequency.exponentialRampToValueAtTime(base, time + 0.06);

    slap.buffer = getNoiseBuffer(ctx);
    slapF.type = "bandpass"; slapF.frequency.setValueAtTime(1600, time);
    slapG.gain.setValueAtTime(drumType === "ta" || drumType === "shaker" ? 0.22 : 0.08, time);
    slapG.gain.exponentialRampToValueAtTime(0.001, time + 0.06);

    skin.connect(gainNode); slap.connect(slapF); slapF.connect(slapG); slapG.connect(gainNode);
    setHitEnvelope(0.42, 0.32);
    skin.start(time); slap.start(time);
  } else if (instId === "shiva_udukkai") {
    const fund = reg(ctx.createOscillator());
    const chime = reg(ctx.createOscillator());
    fund.type = "triangle"; chime.type = "sine";
    const uFreq = drumType === "ghe" || drumType === "dhol_low" ? 170 : 310;
    fund.frequency.setValueAtTime(uFreq * 0.75, time);
    fund.frequency.exponentialRampToValueAtTime(uFreq * 1.6, time + 0.08);
    fund.frequency.exponentialRampToValueAtTime(uFreq * 0.95, time + 0.22);
    chime.frequency.setValueAtTime(uFreq * 2.8, time);
    chime.frequency.exponentialRampToValueAtTime(uFreq * 3.4, time + 0.08);
    fund.connect(gainNode); chime.connect(gainNode);
    setHitEnvelope(0.42, 0.38);
    fund.start(time); chime.start(time);
  } else if (instId === "indian_ghungroo") {
    const freqs = [3250, 4580, 6120, 8200];
    const brassGain = ctx.createGain();
    brassGain.gain.setValueAtTime(0.14, time);
    freqs.forEach((f) => {
      const b = reg(ctx.createOscillator());
      b.type = "sine"; b.frequency.setValueAtTime(f, time);
      b.connect(brassGain); b.start(time);
    });
    const shakeNoise = reg(ctx.createBufferSource());
    const shakeFilter = ctx.createBiquadFilter();
    const shakeGain = ctx.createGain();
    shakeNoise.buffer = getNoiseBuffer(ctx);
    shakeFilter.type = "highpass"; shakeFilter.frequency.setValueAtTime(7500, time);
    shakeGain.gain.setValueAtTime(0.22, time);
    shakeGain.gain.exponentialRampToValueAtTime(0.002, time + 0.24);
    brassGain.connect(gainNode);
    shakeNoise.connect(shakeFilter); shakeFilter.connect(shakeGain); shakeGain.connect(gainNode);
    setHitEnvelope(0.42, 0.5);
    shakeNoise.start(time);
  } else if (instId === "indian_manjira") {
    const freqs = [2650, 4290, 6300, 2652];
    const mixGain = ctx.createGain();
    mixGain.gain.setValueAtTime(0.16, time);
    freqs.forEach((f) => {
      const o = reg(ctx.createOscillator());
      o.type = "sine"; o.frequency.setValueAtTime(f, time);
      o.connect(mixGain); o.start(time);
    });
    mixGain.connect(gainNode);
    setHitEnvelope(0.4, 2.3);
  } else if (instId === "indian_ghatam") {
    const bodyThud = reg(ctx.createOscillator());
    const mouthUudu = reg(ctx.createOscillator());
    const ghatFreq = drumType === "ghe" || drumType === "dhol_low" ? 145 : 520;
    bodyThud.type = "triangle"; bodyThud.frequency.setValueAtTime(ghatFreq, time);
    mouthUudu.type = "sine"; mouthUudu.frequency.setValueAtTime(75, time);
    const uunduGain = ctx.createGain();
    uunduGain.gain.setValueAtTime(drumType === "ghe" ? 0.42 : 0.08, time);
    uunduGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    filterNode.type = "bandpass"; filterNode.frequency.setValueAtTime(950, time); filterNode.Q.setValueAtTime(3.2, time);
    bodyThud.connect(filterNode); mouthUudu.connect(uunduGain); uunduGain.connect(gainNode); filterNode.connect(gainNode);
    setHitEnvelope(0.42, 0.22);
    bodyThud.start(time); mouthUudu.start(time);
  } else if (instId === "drum_machine") {
    if (drumType === "808_kick" || drumType === "ghe" || drumType === "dhol_low") {
      const subFund = reg(ctx.createOscillator());
      const subPunch = reg(ctx.createOscillator());
      subFund.type = "sine"; subFund.frequency.setValueAtTime(64, time);
      subFund.frequency.exponentialRampToValueAtTime(30, time + 0.25);
      subPunch.type = "triangle"; subPunch.frequency.setValueAtTime(150, time);
      subPunch.frequency.exponentialRampToValueAtTime(48, time + 0.05);
      const punchGain = ctx.createGain();
      punchGain.gain.setValueAtTime(0.32, time);
      punchGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      subFund.connect(gainNode); subPunch.connect(punchGain); punchGain.connect(gainNode);
      setHitEnvelope(0.58, 0.82);
      subFund.start(time); subPunch.start(time);
    } else if (drumType === "808_snare" || drumType === "ta" || drumType === "dhol_high") {
      const coreTone = reg(ctx.createOscillator());
      const snapNoise = reg(ctx.createBufferSource());
      const noiseFilter = ctx.createBiquadFilter();
      coreTone.type = "triangle"; coreTone.frequency.setValueAtTime(185, time);
      coreTone.frequency.exponentialRampToValueAtTime(120, time + 0.08);
      snapNoise.buffer = getNoiseBuffer(ctx);
      noiseFilter.type = "bandpass"; noiseFilter.frequency.setValueAtTime(1800, time); noiseFilter.Q.setValueAtTime(1.4, time);
      coreTone.connect(gainNode); snapNoise.connect(noiseFilter); noiseFilter.connect(gainNode);
      setHitEnvelope(0.42, 0.36);
      coreTone.start(time); snapNoise.start(time);
    } else if (drumType === "808_clap") {
      const noise = reg(ctx.createBufferSource());
      const noiseFilter = ctx.createBiquadFilter();
      noise.buffer = getNoiseBuffer(ctx);
      noiseFilter.type = "bandpass"; noiseFilter.frequency.setValueAtTime(1150, time); noiseFilter.Q.setValueAtTime(1.0, time);
      noise.connect(noiseFilter); noiseFilter.connect(gainNode);
      gainNode.gain.setValueAtTime(0.001, time);
      gainNode.gain.linearRampToValueAtTime(0.34, time + 0.012);
      gainNode.gain.exponentialRampToValueAtTime(0.02, time + 0.055);
      gainNode.gain.linearRampToValueAtTime(0.3, time + 0.075);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
      noise.start(time);
    } else if (drumType === "bell") {
      const bell = reg(ctx.createOscillator());
      bell.type = "sine"; bell.frequency.setValueAtTime(840, time);
      bell.connect(gainNode);
      setHitEnvelope(0.32, 0.45);
      bell.start(time);
    } else {
      const hatNoise = reg(ctx.createBufferSource());
      const filterHat = ctx.createBiquadFilter();
      hatNoise.buffer = getNoiseBuffer(ctx);
      filterHat.type = "highpass"; filterHat.frequency.setValueAtTime(8800, time);
      hatNoise.connect(filterHat); filterHat.connect(gainNode);
      setHitEnvelope(0.24, 0.1);
      hatNoise.start(time);
    }
  } else if (instId === "classical_tabla") {
    if (drumType === "ghe" || drumType === "808_kick" || drumType === "dhol_low") {
      const oscLow = reg(ctx.createOscillator());
      const oscSlide = reg(ctx.createOscillator());
      oscLow.type = "sine"; oscLow.frequency.setValueAtTime(68, time);
      oscLow.frequency.exponentialRampToValueAtTime(125, time + 0.22);
      oscSlide.type = "sine"; oscSlide.frequency.setValueAtTime(136, time);
      oscSlide.frequency.exponentialRampToValueAtTime(255, time + 0.22);
      const slideGain = ctx.createGain();
      slideGain.gain.setValueAtTime(0.14, time);
      oscSlide.connect(slideGain); slideGain.connect(gainNode); oscLow.connect(gainNode);
      setHitEnvelope(0.48, 0.52);
      oscLow.start(time); oscSlide.start(time);
    } else if (drumType === "dha") {
      const bayanBase = reg(ctx.createOscillator());
      const dayanTuned = reg(ctx.createOscillator());
      const dayanSecond = reg(ctx.createOscillator());
      bayanBase.type = "sine"; bayanBase.frequency.setValueAtTime(70, time);
      bayanBase.frequency.exponentialRampToValueAtTime(110, time + 0.2);
      dayanTuned.type = "sine"; dayanTuned.frequency.setValueAtTime(293.66, time);
      dayanSecond.type = "sine"; dayanSecond.frequency.setValueAtTime(587.32, time);
      const secGain = ctx.createGain(); secGain.gain.setValueAtTime(0.12, time);
      filterNode.type = "peaking"; filterNode.frequency.setValueAtTime(1250, time);
      filterNode.Q.setValueAtTime(4.0, time); filterNode.gain.setValueAtTime(9, time);
      bayanBase.connect(gainNode); dayanTuned.connect(filterNode);
      dayanSecond.connect(secGain); secGain.connect(filterNode); filterNode.connect(gainNode);
      setHitEnvelope(0.44, 0.55);
      bayanBase.start(time); dayanTuned.start(time); dayanSecond.start(time);
    } else if (drumType === "tin" || drumType === "bell") {
      const coreRing = reg(ctx.createOscillator());
      const secondaryRing = reg(ctx.createOscillator());
      coreRing.type = "sine"; coreRing.frequency.setValueAtTime(329.63, time);
      secondaryRing.type = "sine"; secondaryRing.frequency.setValueAtTime(988.89, time);
      const extraGain = ctx.createGain(); extraGain.gain.setValueAtTime(0.08, time);
      filterNode.type = "peaking"; filterNode.frequency.setValueAtTime(1318, time);
      filterNode.Q.setValueAtTime(4.5, time); filterNode.gain.setValueAtTime(10, time);
      coreRing.connect(filterNode); secondaryRing.connect(extraGain);
      extraGain.connect(filterNode); filterNode.connect(gainNode);
      setHitEnvelope(0.38, 0.72);
      coreRing.start(time); secondaryRing.start(time);
    } else {
      const sharpTap = reg(ctx.createOscillator());
      const rimClick = reg(ctx.createOscillator());
      sharpTap.type = "triangle"; sharpTap.frequency.setValueAtTime(460, time);
      rimClick.type = "sine"; rimClick.frequency.setValueAtTime(920, time);
      const clickGain = ctx.createGain(); clickGain.gain.setValueAtTime(0.12, time);
      sharpTap.connect(gainNode); rimClick.connect(clickGain); clickGain.connect(gainNode);
      setHitEnvelope(0.38, 0.16);
      sharpTap.start(time); rimClick.start(time);
    }
  } else {
    const isDhol = instId.includes("dhol");
    const isMridangam = instId.includes("mridangam") || instId.includes("maddale");
    const isKhol = instId.includes("khol");
    const isKanjira = instId.includes("kanjira");

    if (drumType === "ghe" || drumType === "dhol_low" || drumType === "808_kick" || drumType === "dha") {
      const bassOsc = reg(ctx.createOscillator());
      const bassHarmonic = reg(ctx.createOscillator());
      const dFreq = isDhol ? 80 : isMridangam ? 92 : isKhol ? 102 : isKanjira ? 130 : 72;
      bassOsc.type = "sine"; bassOsc.frequency.setValueAtTime(dFreq * 1.55, time);
      bassOsc.frequency.exponentialRampToValueAtTime(dFreq, time + 0.13);
      bassHarmonic.type = "triangle"; bassHarmonic.frequency.setValueAtTime(dFreq * 2.5, time);
      const harmGain = ctx.createGain(); harmGain.gain.setValueAtTime(0.08, time);
      bassOsc.connect(gainNode); bassHarmonic.connect(harmGain); harmGain.connect(gainNode);
      setHitEnvelope(0.48, 0.48);
      bassOsc.start(time); bassHarmonic.start(time);
    } else {
      const slapOsc = reg(ctx.createOscillator());
      const skinNoisy = reg(ctx.createBufferSource());
      const noiseFilter = ctx.createBiquadFilter();
      const noiseGain = ctx.createGain();
      const dFreq = isKhol ? 540 : isMridangam ? 260 : isKanjira ? 460 : 390;
      slapOsc.type = "triangle"; slapOsc.frequency.setValueAtTime(dFreq, time);
      skinNoisy.buffer = getNoiseBuffer(ctx);
      noiseFilter.type = isKanjira ? "highpass" : "bandpass";
      noiseFilter.frequency.setValueAtTime(isKanjira ? 5200 : dFreq * 3.5, time);
      noiseGain.gain.setValueAtTime(isKanjira ? 0.22 : 0.12, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      slapOsc.connect(gainNode); skinNoisy.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(gainNode);
      setHitEnvelope(0.4, 0.22);
      slapOsc.start(time); skinNoisy.start(time);
    }
  }

  const stopTime = time + maxDuration + 0.4;
  let cleanedUp = false;
  let unregisterHit: () => void = () => {};

  const cleanupHit = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unregisterHit();
    try { voiceBusOut.disconnect(); } catch {}
    try { gainNode.disconnect(); } catch {}
    try { filterNode.disconnect(); } catch {}
    sources.forEach((src) => {
      try { src.disconnect(); } catch {}
    });
  };

  const stopWithFade = () => {
    if (cleanedUp) return;
    const now = ctx.currentTime;
    try {
      voiceBusOut.gain.cancelScheduledValues(now);
      voiceBusOut.gain.setValueAtTime(Math.max(0.0001, voiceBusOut.gain.value), now);
      voiceBusOut.gain.linearRampToValueAtTime(0.0001, now + 0.015);
      sources.forEach((src) => {
        try { src.stop(now + 0.02); } catch {}
      });
    } catch {}
    setTimeout(cleanupHit, 25);
  };

  unregisterHit = registerLiveVoice(ctx, bus, stopWithFade);

  sources.forEach((src) => {
    try { src.stop(stopTime); } catch {}
  });
  if (isLiveAudioContext(ctx) && sources.length > 0) {
    sources[0].onended = cleanupHit;
  }

  return stopWithFade;
}

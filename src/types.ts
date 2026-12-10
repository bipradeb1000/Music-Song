export interface AudioClip {
  id: string;
  name: string;
  trackId: string;
  buffer: AudioBuffer;
  duration: number; // total buffer duration in seconds
  startOffset: number; // timeline start position in seconds
  startInCut: number; // crop start position inside buffer (seconds)
  durationInCut: number; // crop duration inside buffer (seconds)
  speed: number; // playback rate factor (0.5 to 2.0)
  pitchCents?: number; // semitone/cent pitch shift (-1200 to +1200)
  reversed?: boolean; // whether clip audio is reversed
  volume?: number; // clip gain multiplier (0 to 1.5, default 1.0)
  pan?: number; // stereo pan (-1 left to +1 right, default 0)
  muted?: boolean; // mute track in mix
  solo?: boolean; // solo track in mix
  fadeIn?: number; // fade-in duration in seconds
  fadeOut?: number; // fade-out duration in seconds
  waveformPeaks?: number[]; // cached normalized 0..1 peak envelope for UI rendering
  color?: string; // optional accent color identifier
  equalizer?: EqualizerSettings;
  dynamicAudio?: DynamicAudioSettings;
  voiceSettings?: VoiceSettings;
}

export interface VoiceSettings {
  isEnabled: boolean;
  filterType: string; // "neutral", "warm", "bright", "deep", "temple", "antique", "robot", "cosmic", "megaphone", "harmony"
  reverbAmount: number; // 0 to 100
  echoLevel: number; // 0 to 100
  noiseCancellation: boolean;
  vocalEnhancement: boolean;
}

export interface TrackChannel {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface EqualizerSettings {
  isEnabled: boolean;
  hz60: number; // gain dB -12 to 12
  hz230: number;
  hz910: number;
  hz3600: number;
  hz14000: number;
  isBassBoost: boolean;
  isSurroundSound: boolean;
}

export interface DynamicAudioSettings {
  lowFreq: number; // volume multiplier (0 to 1.5)
  medFreq: number; // volume multiplier (0 to 1.5)
  highFreq: number; // volume multiplier (0 to 1.5)
}

export interface SongPreset {
  id: string;
  title: string;
  language: string;
  subgenre: string;
}

export const EQ_PRESETS: { id: string; name: string; eq: EqualizerSettings }[] = [
  {
    id: "flat",
    name: "Flat Studio",
    eq: { isEnabled: true, hz60: 0, hz230: 0, hz910: 0, hz3600: 0, hz14000: 0, isBassBoost: false, isSurroundSound: false },
  },
  {
    id: "bass_heavy",
    name: "Deep Bass",
    eq: { isEnabled: true, hz60: 7, hz230: 4, hz910: -1, hz3600: 1, hz14000: 2, isBassBoost: true, isSurroundSound: false },
  },
  {
    id: "vocal_clarity",
    name: "Vocal Clarity",
    eq: { isEnabled: true, hz60: -4, hz230: -1, hz910: 3, hz3600: 5, hz14000: 4, isBassBoost: false, isSurroundSound: false },
  },
  {
    id: "warm_acoustic",
    name: "Warm Acoustic",
    eq: { isEnabled: true, hz60: 2, hz230: 3, hz910: 1, hz3600: 1, hz14000: -1, isBassBoost: false, isSurroundSound: true },
  },
  {
    id: "pop_master",
    name: "Modern Pop",
    eq: { isEnabled: true, hz60: 4, hz230: 1, hz910: -1, hz3600: 3, hz14000: 5, isBassBoost: false, isSurroundSound: true },
  },
  {
    id: "lofi_vintage",
    name: "Lo-Fi Radio",
    eq: { isEnabled: true, hz60: 2, hz230: 4, hz910: 2, hz3600: -4, hz14000: -9, isBassBoost: false, isSurroundSound: false },
  },
];

export const INDIAN_LANGUAGES = [
  { code: "english", name: "English (Modern Studio)" },
  { code: "hindi", name: "Hindi (Hinglish)" },
  { code: "bengali", name: "Bengali (Benglish)" },
  { code: "punjabi", name: "Punjabi (Romanized)" },
  { code: "tamil", name: "Tamil (Romanized)" },
  { code: "telugu", name: "Telugu (Romanized)" },
  { code: "kannada", name: "Kannada (Romanized)" },
  { code: "marathi", name: "Marathi (Romanized)" },
  { code: "gujarati", name: "Gujarati (Romanized)" },
];

export const LYRIC_MOODS = [
  "Romantic & Melodic",
  "Soulful & Sufi",
  "Energetic & Festive",
  "Chill Lo-Fi & Nostalgic",
  "Devotional & Peaceful",
  "Cinematic & Epic",
  "Heartbreak & Emotional",
  "Upbeat Pop & Dance",
];

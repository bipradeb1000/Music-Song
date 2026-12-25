export type LibraryTrackSource = "timeline" | "device";

export interface SharedFromInfo {
  accountId: string;
  email: string;
  sharedAt: number;
}

export interface LibraryTrackMeta {
  id: string;
  name: string;
  trackId: string;
  source: LibraryTrackSource;
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  duration: number;
  sampleRate: number;
  channels: number;
  createdAt: number;
  order?: number;
  waveformPeaks: number[];
  sharedFrom?: SharedFromInfo;
}

export interface LibraryTrackRecord extends LibraryTrackMeta {
  blob: Blob;
}

const LEGACY_DB_NAME = "music_song_editor_library_v1";
const DB_VERSION = 1;
const STORE_NAME = "tracks";

let activeAccountDbScope: string | null = null;

function getActiveDbName(): string {
  if (activeAccountDbScope && /^\d{10}$/.test(activeAccountDbScope)) {
    return `music_song_editor_library_acct_${activeAccountDbScope}`;
  }
  return LEGACY_DB_NAME;
}

// In-memory Blob URL cache so tapping Play on ANY Library song starts INSTANTLY (no 44MB decodeAudioData stall)
const objectUrlCache = new Map<string, string>();

export function clearLibraryObjectUrlCache() {
  for (const url of objectUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
  objectUrlCache.clear();
}

export function setActiveLibraryAccount(accountId: string | null) {
  if (activeAccountDbScope !== accountId) {
    clearLibraryObjectUrlCache();
    activeAccountDbScope = accountId;
  }
}

export function deleteAccountLibraryDatabase(accountId: string): Promise<void> {
  if (activeAccountDbScope === accountId) {
    clearLibraryObjectUrlCache();
  }
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve();
      return;
    }
    const dbName = `music_song_editor_library_acct_${accountId}`;
    const req = indexedDB.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }
    const request = indexedDB.open(getActiveDbName(), DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open Library database."));
  });
}

/**
 * Reads any pre-login local tracks from the legacy single-device store once so a
 * returning local user never loses tracks when upgrading to account sync.
 */
export async function listLegacyLibraryTracks(): Promise<LibraryTrackRecord[]> {
  if (typeof indexedDB === "undefined") return [];
  return new Promise((resolve) => {
    const req = indexedDB.open(LEGACY_DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.close();
        resolve([]);
        return;
      }
      const tx = db.transaction(STORE_NAME, "readonly");
      const getAll = tx.objectStore(STORE_NAME).getAll();
      getAll.onsuccess = () => resolve((getAll.result || []) as LibraryTrackRecord[]);
      getAll.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    };
    req.onerror = () => resolve([]);
  });
}

export async function clearLegacyLibraryDatabase(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(LEGACY_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function stripBlob(record: LibraryTrackRecord): LibraryTrackMeta {
  const { blob: _blob, ...meta } = record;
  return meta;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeFileName(name: string): string {
  const cleaned = (name || "track")
    .trim()
    .replace(/[^a-z0-9\-_ ]+/gi, "")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 64) || "track";
}

export function inferAudioExtension(file: File): string {
  const extMatch = file.name.match(/\.([a-z0-9]{2,5})$/i);
  if (extMatch) return extMatch[1].toLowerCase();
  if (file.type.includes("mpeg") || file.type.includes("mp3")) return "mp3";
  if (file.type.includes("ogg")) return "ogg";
  if (file.type.includes("flac")) return "flac";
  if (file.type.includes("aac") || file.type.includes("mp4") || file.type.includes("m4a")) return "m4a";
  if (file.type.includes("webm")) return "webm";
  return "wav";
}

/**
 * Encodes a Web Audio AudioBuffer into a standard 16-bit PCM RIFF/WAVE Blob
 * so saved timeline layers can be downloaded and played anywhere offline.
 */
export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

/**
 * Chunked async WAV encoder that reports exact real progress (0..1) and yields
 * to the UI thread so large multi-minute tracks never freeze the browser.
 */
export async function encodeAudioBufferToWavBlobAsync(
  buffer: AudioBuffer,
  onProgress?: (ratio: number) => void
): Promise<Blob> {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  const chunkSize = 65536;
  let offset = 44;
  for (let start = 0; start < numFrames; start += chunkSize) {
    const end = Math.min(numFrames, start + chunkSize);
    for (let i = start; i < end; i++) {
      for (let c = 0; c < numChannels; c++) {
        const sample = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    if (onProgress && numFrames > 0) {
      onProgress(end / numFrames);
    }
    if (end < numFrames) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

/**
 * Reads a File into an ArrayBuffer while reporting real byte-read progress (0..1).
 */
export async function readFileArrayBufferWithProgress(
  file: File,
  onProgress?: (ratio: number) => void
): Promise<ArrayBuffer> {
  if (typeof file.stream === "function") {
    const reader = file.stream().getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    const total = Math.max(1, file.size);

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(Math.min(1, loaded / total));
      }
    }

    const out = new Uint8Array(loaded);
    let pos = 0;
    for (const chunk of chunks) {
      out.set(chunk, pos);
      pos += chunk.byteLength;
    }
    return out.buffer;
  }

  onProgress?.(0.5);
  const buf = await file.arrayBuffer();
  onProgress?.(1);
  return buf;
}

/**
 * Extracts a trimmed/reversed/speed-aware copy of a clip's active audio buffer
 * so saving a timeline layer preserves its exact edited cut.
 */
export function sliceAudioBufferForClip(
  ctx: AudioContext,
  buffer: AudioBuffer,
  startInCut: number,
  durationInCut: number
): AudioBuffer {
  const sampleRate = buffer.sampleRate;
  const startFrame = Math.max(0, Math.min(buffer.length - 1, Math.floor(startInCut * sampleRate)));
  const maxFrames = Math.max(1, buffer.length - startFrame);
  const frameCount = Math.max(1, Math.min(maxFrames, Math.floor(durationInCut * sampleRate)));

  if (startFrame === 0 && frameCount === buffer.length) {
    return buffer;
  }

  const out = ctx.createBuffer(buffer.numberOfChannels, frameCount, sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    out.getChannelData(c).set(buffer.getChannelData(c).subarray(startFrame, startFrame + frameCount));
  }
  return out;
}

export function revokeLibraryObjectUrl(id: string) {
  const existing = objectUrlCache.get(id);
  if (existing) {
    try {
      URL.revokeObjectURL(existing);
    } catch {}
    objectUrlCache.delete(id);
  }
}

export async function getLibraryObjectUrl(id: string): Promise<string | null> {
  const cached = objectUrlCache.get(id);
  if (cached) return cached;
  const record = await getLibraryTrack(id);
  if (!record) return null;
  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(id, url);
  return url;
}

export async function listLibraryTracks(): Promise<LibraryTrackMeta[]> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = (req.result || []) as LibraryTrackRecord[];
      rows.sort((a, b) => {
        const ao = typeof a.order === "number" ? a.order : Number.MAX_SAFE_INTEGER;
        const bo = typeof b.order === "number" ? b.order : Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return b.createdAt - a.createdAt;
      });
      // Warm object URLs in memory cleanly for instant play taps
      for (const row of rows) {
        if (!objectUrlCache.has(row.id) && row.blob) {
          objectUrlCache.set(row.id, URL.createObjectURL(row.blob));
        }
      }
      resolve(rows.map(stripBlob));
    };
    req.onerror = () => reject(req.error || new Error("Failed to read Library tracks."));
    tx.oncomplete = () => db.close();
  });
}

export async function saveLibraryTrack(record: LibraryTrackRecord): Promise<LibraryTrackMeta> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => {
      revokeLibraryObjectUrl(record.id);
      if (record.blob) {
        objectUrlCache.set(record.id, URL.createObjectURL(record.blob));
      }
      resolve(stripBlob(record));
    };
    req.onerror = () => reject(req.error || new Error("Failed to save track to Library."));
    tx.oncomplete = () => db.close();
  });
}

export async function updateLibraryTrackOrders(orderedIds: string[]): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    orderedIds.forEach((id, idx) => {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const record = getReq.result as LibraryTrackRecord | undefined;
        if (record) {
          store.put({ ...record, order: idx });
        }
      };
    });
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to persist track order."));
  });
}

export async function getLibraryTrack(id: string): Promise<LibraryTrackRecord | null> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as LibraryTrackRecord) || null);
    req.onerror = () => reject(req.error || new Error("Failed to load track from Library."));
    tx.oncomplete = () => db.close();
  });
}

export async function updateLibraryTrackMeta(
  id: string,
  patch: Partial<Pick<LibraryTrackMeta, "name" | "order" | "sharedFrom">>
): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const record = getReq.result as LibraryTrackRecord | undefined;
      if (record) {
        store.put({ ...record, ...patch });
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to update track metadata."));
  });
}

export async function renameLibraryTrack(id: string, nextName: string): Promise<LibraryTrackMeta | null> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const record = getReq.result as LibraryTrackRecord | undefined;
      if (!record) {
        resolve(null);
        return;
      }
      const updated: LibraryTrackRecord = {
        ...record,
        name: nextName.trim() || record.name,
      };
      const putReq = store.put(updated);
      putReq.onsuccess = () => resolve(stripBlob(updated));
      putReq.onerror = () => reject(putReq.error || new Error("Failed to rename track."));
    };
    getReq.onerror = () => reject(getReq.error || new Error("Failed to locate track."));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteLibraryTrack(id: string): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => {
      revokeLibraryObjectUrl(id);
      resolve();
    };
    req.onerror = () => reject(req.error || new Error("Failed to delete track from Library."));
    tx.oncomplete = () => db.close();
  });
}

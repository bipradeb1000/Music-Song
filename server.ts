import express, { Request, Response, NextFunction } from "express";
import http from "http";
import fs from "fs";
import path from "path";
import tls from "tls";
import dotenv from "dotenv";

// Merge OS system CA certificates into Node's default trust store (fixes UNABLE_TO_VERIFY_LEAF_SIGNATURE
// on Windows/enterprise networks where Node's bundled CAs omit a local root certificate).
try {
  const tlsAny = tls as unknown as {
    getCACertificates?: (type: "default" | "system") => string[];
    setDefaultCACertificates?: (certs: string[]) => void;
  };
  if (typeof tlsAny.getCACertificates === "function" && typeof tlsAny.setDefaultCACertificates === "function") {
    const defaultCas = tlsAny.getCACertificates("default");
    const systemCas = tlsAny.getCACertificates("system");
    if (systemCas.length > 0) {
      tlsAny.setDefaultCACertificates([...defaultCas, ...systemCas]);
    }
  }
} catch (caErr) {
  console.warn("Could not load system CA certificates:", caErr);
}
import { GoogleGenAI } from "@google/genai";
import {
  AccountRecord,
  isEmailOtpConfigured,
  isGoogleOAuthConfigured,
  isDevOtpPreviewAllowed,
  normalizeEmail,
  createEmailOtpChallenge,
  verifyEmailLoginOtp,
  verifyChangeEmailOtp,
  createGoogleOAuthUrl,
  completeGoogleOAuthCallback,
  consumeGoogleOAuthTicket,
  getAccountByToken,
  revokeSessionToken,
  deleteAccountCompletely,
  listCloudTracks,
  getCloudTrack,
  upsertCloudTrackMeta,
  markCloudTrackAudioUploaded,
  renameCloudTrack,
  reorderCloudTracks,
  deleteCloudTrack,
  ensureAccountTracksDir,
  getSafeTrackAudioPath,
  createSyncRequest,
  getSyncOverview,
  respondSyncRequest,
  unsyncAccount,
  shareTracksToAccount,
  getShareOverview,
  respondShareRequest,
  setSenderApprovalRequirement,
  onRealtimeEvent,
} from "./server/authStore";

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const MAX_TRACK_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB per audio file

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (aiClient) return aiClient;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "MY_GEMINI_API_KEY") {
    return null;
  }
  aiClient = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "music-song-studio",
      },
    },
  });
  return aiClient;
}

app.use(express.json({ limit: "2mb" }));

interface AuthenticatedRequest extends Request {
  account?: AccountRecord;
  authToken?: string;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return "";
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ code: "UNAUTHORIZED", error: "Login required." });
    return;
  }
  const account = getAccountByToken(token);
  if (!account) {
    res.status(401).json({ code: "SESSION_EXPIRED", error: "Session expired. Please log in again." });
    return;
  }
  req.account = account;
  req.authToken = token;
  next();
}

function sendApiError(res: Response, err: unknown, fallback = "Request failed.") {
  const e = err as Error & { code?: string; status?: number; retryAfterSeconds?: number };
  const status = typeof e?.status === "number" ? e.status : 500;
  res.status(status).json({
    code: e?.code || "INTERNAL_ERROR",
    error: e?.message || fallback,
    ...(typeof e?.retryAfterSeconds === "number" ? { retryAfterSeconds: e.retryAfterSeconds } : {}),
  });
}

function getRequestOrigin(req: Request): string {
  const configured = process.env.APP_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = typeof protoHeader === "string" ? protoHeader.split(",")[0].trim() : req.protocol || "http";
  const hostHeader = req.headers["x-forwarded-host"];
  const host =
    typeof hostHeader === "string" ? hostHeader.split(",")[0].trim() : req.get("host") || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

// Health and capability status endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(getGeminiClient()),
    model: GEMINI_MODEL,
    emailOtpConfigured: isEmailOtpConfigured(),
    googleOAuthConfigured: isGoogleOAuthConfigured(),
    devOtpPreview: !isEmailOtpConfigured() && isDevOtpPreviewAllowed(),
  });
});

// ==================== EMAIL OTP AUTH ROUTES ====================

app.post("/api/auth/email/request-otp", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        error: "Please enter a valid email address.",
      });
      return;
    }
    const challenge = await createEmailOtpChallenge({
      purpose: "login",
      email,
    });
    res.json({
      ok: true,
      email,
      ...challenge,
    });
  } catch (err) {
    sendApiError(res, err, "Could not send Email OTP.");
  }
});

app.post("/api/auth/email/verify-otp", (req, res) => {
  try {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
    const otp = typeof req.body?.otp === "string" ? req.body.otp.replace(/\D/g, "") : "";
    const deviceLabel = typeof req.body?.deviceLabel === "string" ? req.body.deviceLabel : undefined;

    if (!challengeId || otp.length !== 6) {
      res.status(400).json({
        code: "INVALID_OTP_INPUT",
        error: "Please enter the 6-digit OTP sent to your email.",
      });
      return;
    }

    const result = verifyEmailLoginOtp(challengeId, otp, deviceLabel);
    res.json({
      ok: true,
      token: result.token,
      account: result.account,
      isNewAccount: result.isNewAccount,
    });
  } catch (err) {
    sendApiError(res, err, "Could not verify Email OTP.");
  }
});

// ==================== GOOGLE OAUTH 2.0 ROUTES ====================

app.post("/api/auth/google/start", (req, res) => {
  try {
    const mode = req.body?.mode === "change_email" ? "change_email" : "login";
    let accountId: string | undefined;

    if (mode === "change_email") {
      const token = extractBearerToken(req);
      const account = getAccountByToken(token);
      if (!account) {
        res.status(401).json({ code: "UNAUTHORIZED", error: "Please log in first to change your Google account." });
        return;
      }
      accountId = account.id;
    }

    const origin = getRequestOrigin(req);
    const redirectUri = (
      process.env.GOOGLE_REDIRECT_URI?.trim() || `${origin}/api/auth/google/callback`
    ).replace(/\/+$/, "");
    const returnUrl = `${origin}/`;

    const url = createGoogleOAuthUrl({
      purpose: mode,
      accountId,
      redirectUri,
      returnUrl,
    });
    res.json({ ok: true, url });
  } catch (err) {
    sendApiError(res, err, "Could not start Google OAuth.");
  }
});

app.get("/api/auth/google/callback", async (req, res) => {
  const oauthErr = typeof req.query.error === "string" ? req.query.error : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const origin = getRequestOrigin(req);

  if (oauthErr) {
    res.redirect(`${origin}/#oauth_error=${encodeURIComponent(`Google sign-in cancelled (${oauthErr}).`)}`);
    return;
  }
  if (!state || !code) {
    res.redirect(`${origin}/#oauth_error=${encodeURIComponent("Missing OAuth state or authorization code.")}`);
    return;
  }

  try {
    const result = await completeGoogleOAuthCallback({
      state,
      code,
      deviceLabel: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined,
    });
    res.redirect(`${result.returnUrl}#oauth_ticket=${encodeURIComponent(result.ticket)}`);
  } catch (err) {
    const causeMsg =
      err instanceof Error && (err as { cause?: { message?: string } }).cause?.message
        ? ` (${(err as { cause?: { message?: string } }).cause!.message})`
        : "";
    const message = (err instanceof Error ? err.message : "Google OAuth sign-in failed.") + causeMsg;
    console.error("Google OAuth callback error:", err);
    res.redirect(`${origin}/#oauth_error=${encodeURIComponent(message)}`);
  }
});

app.post("/api/auth/google/exchange", (req, res) => {
  const ticket = typeof req.body?.ticket === "string" ? req.body.ticket.trim() : "";
  if (!ticket) {
    res.status(400).json({ code: "INVALID_TICKET", error: "Missing OAuth login ticket." });
    return;
  }
  const data = consumeGoogleOAuthTicket(ticket);
  if (!data) {
    res.status(400).json({ code: "EXPIRED_TICKET", error: "OAuth login ticket expired. Please sign in again." });
    return;
  }
  res.json({
    ok: true,
    purpose: data.purpose,
    token: data.token,
    account: data.account,
    isNewAccount: data.isNewAccount,
  });
});

// ==================== ACCOUNT MANAGEMENT ROUTES ====================

app.get("/api/account/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ ok: true, account: req.account });
});

app.post("/api/account/logout", requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authToken) revokeSessionToken(req.authToken);
  res.json({ ok: true });
});

app.post("/api/account/change-email/request-otp", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        error: "Please enter a valid new email address.",
      });
      return;
    }
    const challenge = await createEmailOtpChallenge({
      purpose: "change_email",
      accountId: req.account!.id,
      email,
    });
    res.json({
      ok: true,
      email,
      ...challenge,
    });
  } catch (err) {
    sendApiError(res, err, "Could not send Email OTP to the new address.");
  }
});

app.post("/api/account/change-email/verify-otp", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
    const otp = typeof req.body?.otp === "string" ? req.body.otp.replace(/\D/g, "") : "";
    if (!challengeId || otp.length !== 6) {
      res.status(400).json({
        code: "INVALID_OTP_INPUT",
        error: "Please enter the 6-digit OTP sent to your new email.",
      });
      return;
    }
    const updated = verifyChangeEmailOtp(req.account!.id, challengeId, otp);
    res.json({ ok: true, account: updated });
  } catch (err) {
    sendApiError(res, err, "Could not verify new email address.");
  }
});

app.delete("/api/account", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const deleted = deleteAccountCompletely(req.account!.id);
    if (!deleted) {
      res.status(404).json({ code: "ACCOUNT_NOT_FOUND", error: "Account not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendApiError(res, err, "Could not delete account.");
  }
});

// ==================== CLOUD LIBRARY SYNC ROUTES ====================

app.get("/api/library/tracks", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const tracks = listCloudTracks(req.account!.id);
    res.json({ ok: true, tracks });
  } catch (err) {
    sendApiError(res, err, "Could not load account library.");
  }
});

app.post("/api/library/tracks", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body ?? {};
    if (typeof body.id !== "string" || !body.id.trim()) {
      res.status(400).json({ code: "INVALID_TRACK", error: "Track id is required." });
      return;
    }
    const meta = upsertCloudTrackMeta(req.account!.id, {
      id: body.id.trim(),
      name: typeof body.name === "string" ? body.name : "Untitled Track",
      trackId: typeof body.trackId === "string" ? body.trackId : "user",
      source: body.source === "timeline" ? "timeline" : "device",
      mimeType: typeof body.mimeType === "string" ? body.mimeType : "audio/wav",
      fileExt: typeof body.fileExt === "string" ? body.fileExt : "wav",
      sizeBytes: Number(body.sizeBytes) || 0,
      duration: Number(body.duration) || 0,
      sampleRate: Number(body.sampleRate) || 44100,
      channels: Number(body.channels) || 2,
      createdAt: Number(body.createdAt) || Date.now(),
      order: typeof body.order === "number" ? body.order : undefined,
      waveformPeaks: Array.isArray(body.waveformPeaks) ? body.waveformPeaks : [],
    });
    res.json({ ok: true, track: meta });
  } catch (err) {
    sendApiError(res, err, "Could not save track metadata.");
  }
});

app.put("/api/library/tracks/:trackId/audio", requireAuth, (req: AuthenticatedRequest, res) => {
  const accountId = req.account!.id;
  const trackId = req.params.trackId;
  const meta = getCloudTrack(accountId, trackId);
  if (!meta) {
    res.status(404).json({ code: "TRACK_NOT_FOUND", error: "Save track metadata before uploading audio." });
    return;
  }

  let filePath: string | null = null;
  try {
    ensureAccountTracksDir(accountId);
    filePath = getSafeTrackAudioPath(accountId, meta.id, meta.fileExt);
  } catch {
    filePath = null;
  }
  if (!filePath) {
    res.status(400).json({ code: "INVALID_PATH", error: "Invalid track path." });
    return;
  }

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.part`;
  const writeStream = fs.createWriteStream(tmpPath);
  let bytesReceived = 0;
  let aborted = false;

  const cleanup = () => {
    try {
      writeStream.destroy();
    } catch {}
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
  };

  req.on("data", (chunk: Buffer) => {
    if (aborted) return;
    bytesReceived += chunk.length;
    if (bytesReceived > MAX_TRACK_UPLOAD_BYTES) {
      aborted = true;
      cleanup();
      if (!res.headersSent) {
        res.status(413).json({ code: "FILE_TOO_LARGE", error: "Audio file exceeds 150 MB limit." });
      }
      req.destroy();
    }
  });

  req.on("aborted", () => {
    if (aborted) return;
    aborted = true;
    cleanup();
  });

  req.pipe(writeStream);

  writeStream.on("error", (err) => {
    if (aborted) return;
    aborted = true;
    cleanup();
    console.error("Failed writing uploaded audio:", err);
    if (!res.headersSent) {
      res.status(500).json({ code: "UPLOAD_WRITE_ERROR", error: "Failed to store audio file." });
    }
  });

  writeStream.on("finish", () => {
    if (aborted) return;
    try {
      fs.renameSync(tmpPath, filePath!);
      const updated = markCloudTrackAudioUploaded(accountId, meta.id, bytesReceived);
      res.json({ ok: true, track: updated });
    } catch (err) {
      cleanup();
      sendApiError(res, err, "Failed finalizing uploaded audio.");
    }
  });
});

app.get("/api/library/tracks/:trackId/audio", requireAuth, (req: AuthenticatedRequest, res) => {
  const accountId = req.account!.id;
  const trackId = req.params.trackId;
  const meta = getCloudTrack(accountId, trackId);
  if (!meta || !meta.hasAudio) {
    res.status(404).json({ code: "TRACK_NOT_FOUND", error: "Track audio not found." });
    return;
  }
  const filePath = getSafeTrackAudioPath(accountId, meta.id, meta.fileExt);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ code: "AUDIO_FILE_MISSING", error: "Audio binary is missing on server." });
    return;
  }
  const stat = fs.statSync(filePath);
  res.setHeader("Content-Type", meta.mimeType || "audio/wav");
  res.setHeader("Content-Length", String(stat.size));
  res.setHeader("Cache-Control", "private, max-age=3600");
  fs.createReadStream(filePath).pipe(res);
});

app.patch("/api/library/tracks/:trackId", requireAuth, (req: AuthenticatedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  const updated = renameCloudTrack(req.account!.id, req.params.trackId, name);
  if (!updated) {
    res.status(404).json({ code: "TRACK_NOT_FOUND", error: "Track not found." });
    return;
  }
  res.json({ ok: true, track: updated });
});

app.post("/api/library/reorder", requireAuth, (req: AuthenticatedRequest, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds)
    ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === "string")
    : [];
  reorderCloudTracks(req.account!.id, orderedIds);
  res.json({ ok: true });
});

app.delete("/api/library/tracks/:trackId", requireAuth, (req: AuthenticatedRequest, res) => {
  const ok = deleteCloudTrack(req.account!.id, req.params.trackId);
  if (!ok) {
    res.status(404).json({ code: "TRACK_NOT_FOUND", error: "Track not found." });
    return;
  }
  res.json({ ok: true });
});

// ==================== REALTIME SSE EVENTS STREAM ====================

const sseClients = new Map<string, Set<Response>>();

onRealtimeEvent((accountIds, event, payload) => {
  const frame = `event: ${event}\ndata: ${JSON.stringify({ event, ...payload, ts: Date.now() })}\n\n`;
  for (const accountId of accountIds) {
    const clients = sseClients.get(accountId);
    if (!clients) continue;
    for (const clientRes of clients) {
      try {
        clientRes.write(frame);
      } catch {
        clients.delete(clientRes);
      }
    }
  }
});

app.get("/api/events", (req, res) => {
  const queryToken = typeof req.query.token === "string" ? req.query.token.trim() : "";
  const token = queryToken || extractBearerToken(req);
  const account = getAccountByToken(token);
  if (!account) {
    res.status(401).json({ code: "UNAUTHORIZED", error: "Login required." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, accountId: account.id })}\n\n`);

  let set = sseClients.get(account.id);
  if (!set) {
    set = new Set<Response>();
    sseClients.set(account.id, set);
  }
  set.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    const activeSet = sseClients.get(account.id);
    if (activeSet) {
      activeSet.delete(res);
      if (activeSet.size === 0) sseClients.delete(account.id);
    }
  });
});

// ==================== ACCOUNT-TO-ACCOUNT SYNC ROUTES ====================

app.get("/api/sync/status", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json({ ok: true, ...getSyncOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not load sync status.");
  }
});

app.post("/api/sync/request", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const mode = req.body?.mode === "email" ? "email" : "id";
    const value = typeof req.body?.value === "string" ? req.body.value : "";
    const request = createSyncRequest(req.account!.id, mode, value);
    res.json({ ok: true, request });
  } catch (err) {
    sendApiError(res, err, "Could not create sync request.");
  }
});

app.post("/api/sync/respond", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const requestId = typeof req.body?.requestId === "string" ? req.body.requestId.trim() : "";
    const action = req.body?.action === "accept" ? "accept" : "reject";
    const request = respondSyncRequest(req.account!.id, requestId, action);
    res.json({ ok: true, request, ...getSyncOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not respond to sync request.");
  }
});

app.post("/api/sync/unsync", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const changed = unsyncAccount(req.account!.id);
    res.json({ ok: true, changed, ...getSyncOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not unsync library.");
  }
});

// ==================== SONG SHARE & APPROVAL ROUTES ====================

app.get("/api/share/status", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json({ ok: true, ...getShareOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not load share status.");
  }
});

app.post("/api/share/send", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const mode = req.body?.mode === "email" ? "email" : "id";
    const value = typeof req.body?.value === "string" ? req.body.value : "";
    const trackIds = Array.isArray(req.body?.trackIds)
      ? req.body.trackIds.filter((id: unknown): id is string => typeof id === "string")
      : [];
    const result = shareTracksToAccount(req.account!.id, mode, value, trackIds);
    res.json({ ok: true, ...result });
  } catch (err) {
    sendApiError(res, err, "Could not share songs.");
  }
});

app.post("/api/share/respond", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const requestId = typeof req.body?.requestId === "string" ? req.body.requestId.trim() : "";
    const action = req.body?.action === "accept" ? "accept" : "reject";
    const request = respondShareRequest(req.account!.id, requestId, action);
    res.json({ ok: true, request, ...getShareOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not respond to share request.");
  }
});

app.post("/api/share/sender-approval", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const senderAccountId =
      typeof req.body?.senderAccountId === "string" ? req.body.senderAccountId.trim() : "";
    const requireApproval = Boolean(req.body?.requireApproval);
    setSenderApprovalRequirement(req.account!.id, senderAccountId, requireApproval);
    res.json({ ok: true, ...getShareOverview(req.account!.id) });
  } catch (err) {
    sendApiError(res, err, "Could not update sender approval setting.");
  }
});

// ==================== AI LYRICS GENERATION ROUTE ====================

app.post("/api/lyrics/generate", async (req, res) => {
  try {
    const { songTitle, language, mood, instruments } = req.body ?? {};
    const safeTitle = typeof songTitle === "string" ? songTitle.slice(0, 120) : "Untitled Melody";
    const safeLanguage = typeof language === "string" ? language.slice(0, 80) : "English";
    const safeMood = typeof mood === "string" ? mood.slice(0, 80) : "Ethereal & Melodic";
    const safeInstruments = Array.isArray(instruments)
      ? instruments.filter((i): i is string => typeof i === "string").slice(0, 16)
      : [];

    const client = getGeminiClient();
    if (!client) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        error:
          "GEMINI_API_KEY is not configured on the server. Add it to .env or use the built-in Lyric Template Composer.",
      });
      return;
    }

    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Write professional, creative, and evocative song lyrics for a song that the user is currently finalizing in their digital music studio based on these parameters:
- Song Title: "${safeTitle}"
- Language & Aesthetic: ${safeLanguage}
- Lyric Vibe/Mood: ${safeMood}
- Arranged Instruments: ${safeInstruments.length > 0 ? safeInstruments.join(", ") : "Acoustic & Classical Ensemble"}

Please structure the output cleanly as standard lyric stanzas with bracketed labels:
[Intro]
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Outro]

Provide ONLY the raw lyrical text directly without any extra assistant preambles, introductory thoughts, conversational notes, or markdown backtick code blocks.`,
    });

    const generatedText = (response.text || "").trim();
    if (!generatedText) {
      res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
      return;
    }

    res.json({ lyrics: generatedText });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to generate lyrics.";
    console.error("Lyrics generation failure:", error);
    res.status(500).json({ error: message });
  }
});

// Setup Vite middleware or static serving
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ code: "NOT_FOUND", error: "API route not found." });
        return;
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Music & Song Studio running at http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode`
    );
    console.log(
      `Auth status -> Email OTP: ${
        isEmailOtpConfigured()
          ? "configured"
          : isDevOtpPreviewAllowed()
            ? "DEV OTP PREVIEW"
            : "NOT configured"
      } | Google OAuth: ${isGoogleOAuthConfigured() ? "configured" : "NOT configured"}`
    );
  });
}

setupServer();

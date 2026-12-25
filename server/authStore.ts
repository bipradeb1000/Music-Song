import crypto from "crypto";
import fs from "fs";
import net from "net";
import path from "path";
import tls from "tls";

export interface AccountRecord {
  id: string; // Random unique 10-digit numeric string (1000000000–9999999999)
  email: string; // Normalized lowercase email address
  googleSub?: string; // Linked Google OAuth subject ID (if connected)
  displayName?: string;
  avatarUrl?: string;
  authProvider: "email" | "google";
  syncGroupId?: string;
  requireApprovalSenders?: string[]; // Sender accountIds that require Accept/Reject popup
  createdAt: number;
  updatedAt: number;
}

export interface SharedFromInfo {
  accountId: string;
  email: string;
  sharedAt: number;
}

export interface SessionRecord {
  tokenHash: string;
  accountId: string;
  createdAt: number;
  lastUsedAt: number;
  deviceLabel?: string;
}

export interface CloudTrackMeta {
  id: string;
  accountId: string;
  originKey?: string; // Stable key for deduplicating synced/shared copies
  name: string;
  trackId: string;
  source: "timeline" | "device";
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  duration: number;
  sampleRate: number;
  channels: number;
  createdAt: number;
  updatedAt: number;
  order?: number;
  waveformPeaks: number[];
  hasAudio: boolean;
  sharedFrom?: SharedFromInfo;
}

export interface SyncGroupRecord {
  id: string;
  memberIds: string[];
  createdAt: number;
}

export interface SyncRequestRecord {
  id: string;
  fromAccountId: string;
  fromEmail: string;
  toAccountId: string;
  toEmail: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
  respondedAt?: number;
}

export interface StagedSharedTrack {
  id: string;
  name: string;
  trackId: string;
  source: "timeline" | "device";
  mimeType: string;
  fileExt: string;
  sizeBytes: number;
  duration: number;
  sampleRate: number;
  channels: number;
  waveformPeaks: number[];
  stagedFileName: string;
}

export interface ShareRequestRecord {
  id: string;
  fromAccountId: string;
  fromEmail: string;
  toAccountId: string;
  toEmail: string;
  tracks: StagedSharedTrack[];
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
  respondedAt?: number;
}

interface DatabaseSchema {
  version: number;
  accounts: AccountRecord[];
  sessions: SessionRecord[];
  tracks: CloudTrackMeta[];
  syncGroups: SyncGroupRecord[];
  syncRequests: SyncRequestRecord[];
  shareRequests: ShareRequestRecord[];
}

interface EmailOtpChallenge {
  challengeId: string;
  purpose: "login" | "change_email";
  accountId?: string;
  email: string;
  otpHash: string;
  attempts: number;
  expiresAt: number;
  createdAt: number;
}

interface GoogleOAuthState {
  state: string;
  purpose: "login" | "change_email";
  accountId?: string;
  redirectUri: string;
  returnUrl: string;
  expiresAt: number;
}

interface GoogleOAuthTicket {
  ticket: string;
  purpose: "login" | "change_email";
  token?: string;
  account: AccountRecord;
  isNewAccount?: boolean;
  expiresAt: number;
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const DB_PATH = path.join(DATA_DIR, "db.json");
const TRACKS_DIR = path.join(DATA_DIR, "tracks");
const SHARE_STAGING_DIR = path.join(DATA_DIR, "share_staging");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
const MAX_OTP_ATTEMPTS = 5;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OAUTH_TICKET_TTL_MS = 2 * 60 * 1000;

const otpChallenges = new Map<string, EmailOtpChallenge>();
const emailLastSentAt = new Map<string, number>();
const oauthStates = new Map<string, GoogleOAuthState>();
const oauthTickets = new Map<string, GoogleOAuthTicket>();

// ==================== REALTIME SSE EVENT BUS ====================
export type RealtimeEventType = "library:changed" | "sync:changed" | "share:changed";
type RealtimeListener = (accountIds: string[], event: RealtimeEventType, payload?: Record<string, unknown>) => void;
const realtimeListeners = new Set<RealtimeListener>();

export function onRealtimeEvent(listener: RealtimeListener): () => void {
  realtimeListeners.add(listener);
  return () => {
    realtimeListeners.delete(listener);
  };
}

function emitRealtimeEvent(accountIds: string[], event: RealtimeEventType, payload?: Record<string, unknown>) {
  const uniqueIds = Array.from(new Set(accountIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  for (const listener of realtimeListeners) {
    try {
      listener(uniqueIds, event, payload);
    } catch {}
  }
}

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(TRACKS_DIR, { recursive: true });
  fs.mkdirSync(SHARE_STAGING_DIR, { recursive: true });
}

function defaultDb(): DatabaseSchema {
  return {
    version: 3,
    accounts: [],
    sessions: [],
    tracks: [],
    syncGroups: [],
    syncRequests: [],
    shareRequests: [],
  };
}

let dbCache: DatabaseSchema | null = null;

function loadDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  ensureDirectories();
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const validAccounts = Array.isArray(parsed.accounts)
        ? parsed.accounts.filter(
            (a): a is AccountRecord =>
              Boolean(a && typeof a.id === "string" && typeof a.email === "string" && a.email.includes("@"))
          )
        : [];
      const validIds = new Set(validAccounts.map((a) => a.id));
      dbCache = {
        version: 3,
        accounts: validAccounts,
        sessions: Array.isArray(parsed.sessions)
          ? parsed.sessions.filter((s) => s && validIds.has(s.accountId))
          : [],
        tracks: Array.isArray(parsed.tracks)
          ? parsed.tracks.filter((t) => t && validIds.has(t.accountId))
          : [],
        syncGroups: Array.isArray(parsed.syncGroups) ? parsed.syncGroups : [],
        syncRequests: Array.isArray(parsed.syncRequests) ? parsed.syncRequests : [],
        shareRequests: Array.isArray(parsed.shareRequests) ? parsed.shareRequests : [],
      };
      return dbCache;
    }
  } catch (err) {
    console.error("Failed reading db.json, starting fresh:", err);
  }
  dbCache = defaultDb();
  persistDb(dbCache);
  return dbCache;
}

function persistDb(db: DatabaseSchema) {
  ensureDirectories();
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

export function generateUniqueAccountId(existingIds: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const id = String(crypto.randomInt(1_000_000_000, 10_000_000_000));
    if (!existingIds.has(id)) return id;
  }
  while (true) {
    const id = String(crypto.randomInt(1_000_000_000, 10_000_000_000));
    if (!existingIds.has(id)) return id;
  }
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export function isEmailOtpConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isDevOtpPreviewAllowed(): boolean {
  return process.env.ALLOW_DEV_OTP_PREVIEW?.trim().toLowerCase() === "true";
}

function cleanupExpired() {
  const now = Date.now();
  for (const [id, ch] of otpChallenges.entries()) {
    if (ch.expiresAt <= now) otpChallenges.delete(id);
  }
  for (const [st, val] of oauthStates.entries()) {
    if (val.expiresAt <= now) oauthStates.delete(st);
  }
  for (const [tk, val] of oauthTickets.entries()) {
    if (val.expiresAt <= now) oauthTickets.delete(tk);
  }
}

// Minimal built-in RFC 5321 SMTP client (supports SMTPS port 465 & STARTTLS port 587)
async function sendMailViaSmtp(params: {
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.trim().toLowerCase() === "true"
    : port === 465;

  const readResponse = (socket: net.Socket | tls.TLSSocket): Promise<string> =>
    new Promise((resolve, reject) => {
      let buffer = "";
      const onData = (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        const lines = buffer.split(/\r?\n/);
        for (const line of lines) {
          if (/^\d{3} /.test(line)) {
            cleanup();
            resolve(buffer);
            return;
          }
        }
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const onClose = () => {
        cleanup();
        reject(new Error("SMTP connection closed unexpectedly."));
      };
      const cleanup = () => {
        socket.removeListener("data", onData);
        socket.removeListener("error", onError);
        socket.removeListener("close", onClose);
      };
      socket.on("data", onData);
      socket.on("error", onError);
      socket.on("close", onClose);
    });

  const sendCmd = async (
    socket: net.Socket | tls.TLSSocket,
    cmd: string,
    expectedPrefix: string
  ) => {
    socket.write(`${cmd}\r\n`);
    const resp = await readResponse(socket);
    if (!resp.startsWith(expectedPrefix)) {
      throw new Error(`SMTP error (${cmd.split(" ")[0]}): ${resp.trim()}`);
    }
    return resp;
  };

  let socket: net.Socket | tls.TLSSocket = await new Promise((resolve, reject) => {
    const s = secure
      ? tls.connect({ host, port, servername: host }, () => resolve(s))
      : net.connect({ host, port }, () => resolve(s));
    s.setTimeout(15000, () => {
      s.destroy();
      reject(new Error("SMTP connection timed out."));
    });
    s.once("error", reject);
  });

  try {
    const greeting = await readResponse(socket);
    if (!greeting.startsWith("220")) throw new Error(`SMTP greeting error: ${greeting.trim()}`);

    const ehloHost = host.includes(".") ? host : "localhost.localdomain";
    await sendCmd(socket, `EHLO ${ehloHost}`, "250");

    if (!secure) {
      await sendCmd(socket, "STARTTLS", "220");
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const tlsSock = tls.connect({ socket, servername: host }, () => resolve(tlsSock));
        tlsSock.once("error", reject);
      });
      await sendCmd(socket, `EHLO ${ehloHost}`, "250");
    }

    await sendCmd(socket, "AUTH LOGIN", "334");
    await sendCmd(socket, Buffer.from(user, "utf8").toString("base64"), "334");
    await sendCmd(socket, Buffer.from(pass, "utf8").toString("base64"), "235");

    const fromAddr = params.from.match(/<([^>]+)>/)?.[1]?.trim() || params.from.trim();
    const rawDisplay = params.from.includes("<")
      ? params.from.slice(0, params.from.indexOf("<")).trim().replace(/^"|"$/g, "")
      : "";
    const safeDisplay = rawDisplay ? `"${rawDisplay.replace(/["\\]/g, "")}" ` : "";
    const safeFromHeader = `${safeDisplay}<${fromAddr}>`;
    const domainPart = fromAddr.split("@")[1] || "gmail.com";
    const msgId = `<${crypto.randomBytes(12).toString("hex")}.${Date.now()}@${domainPart}>`;
    const safeSubject = /^[\x20-\x7E]*$/.test(params.subject)
      ? params.subject
      : `=?UTF-8?B?${Buffer.from(params.subject, "utf8").toString("base64")}?=`;

    const toCrlf = (s: string) => s.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");

    await sendCmd(socket, `MAIL FROM:<${fromAddr}>`, "250");
    await sendCmd(socket, `RCPT TO:<${params.to}>`, "250");
    await sendCmd(socket, "DATA", "354");

    const boundary = `mse_${crypto.randomBytes(12).toString("hex")}`;
    const msg = [
      `From: ${safeFromHeader}`,
      `Reply-To: ${safeFromHeader}`,
      `To: <${params.to}>`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${msgId}`,
      `Subject: ${safeSubject}`,
      `Auto-Submitted: auto-generated`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset="UTF-8"`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      toCrlf(params.text),
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      toCrlf(params.html),
      ``,
      `--${boundary}--`,
      `.`,
      ``,
    ].join("\r\n");

    socket.write(msg);
    const dataResp = await readResponse(socket);
    if (!dataResp.startsWith("250")) {
      throw new Error(`SMTP DATA rejected: ${dataResp.trim()}`);
    }
    console.log(`[SMTP] Delivered email to ${params.to}: ${dataResp.trim()}`);
    try {
      await sendCmd(socket, "QUIT", "221");
    } catch {}
  } finally {
    try {
      socket.end();
    } catch {}
  }
}

export async function sendEmailOtpMessage(
  email: string,
  otp: string,
  purpose: "login" | "change_email"
): Promise<{ delivered: boolean; mode: "email" | "dev_preview" }> {
  const from = (process.env.EMAIL_FROM || process.env.SMTP_USER || "").trim();
  const subject =
    purpose === "change_email"
      ? `${otp} is your email verification code`
      : `${otp} is your Music & Song Editor verification code`;
  const text = [
    `Hello,`,
    ``,
    purpose === "change_email"
      ? `You requested to update the email address linked to your Music & Song Editor account.`
      : `You requested a sign-in code for your Music & Song Editor account.`,
    ``,
    `Your 6-digit verification code is: ${otp}`,
    ``,
    `This code expires in 5 minutes and can only be used once.`,
    `If you did not request this code, you can safely ignore this message.`,
    ``,
    `Best regards,`,
    `Music & Song Editor`,
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Verification Code</title></head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1e293b;">
  <div style="max-width:480px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px 24px;">
    <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#0f172a;">Music &amp; Song Editor</p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">
      ${purpose === "change_email" ? "Use the verification code below to confirm your new email address:" : "Use the verification code below to sign in to your account:"}
    </p>
    <div style="margin:0 0 18px;padding:14px 16px;background-color:#f1f5f9;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#0f172a;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">
      ${otp}
    </div>
    <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#475569;">
      This code expires in 5 minutes and can only be used once.
    </p>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
      If you did not request this code, you can safely ignore this email.
    </p>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0 12px;" />
    <p style="margin:0;font-size:12px;color:#64748b;">Best regards,<br />Music &amp; Song Editor</p>
  </div>
</body>
</html>`;

  if (isResendConfigured()) {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        text,
        html,
      }),
    });
    if (!resp.ok) {
      let detail = `Resend API HTTP ${resp.status}`;
      try {
        const json = (await resp.json()) as { message?: string };
        if (json?.message) detail = json.message;
      } catch {}
      const err = new Error(`Failed to send Email OTP: ${detail}`) as Error & {
        code?: string;
        status?: number;
      };
      err.code = "EMAIL_SEND_FAILED";
      err.status = 502;
      throw err;
    }
    return { delivered: true, mode: "email" };
  }

  if (isSmtpConfigured()) {
    try {
      await sendMailViaSmtp({ to: email, from, subject, text, html });
      return { delivered: true, mode: "email" };
    } catch (smtpErr: unknown) {
      const msg = smtpErr instanceof Error ? smtpErr.message : "SMTP send error";
      const err = new Error(`Failed to send Email OTP: ${msg}`) as Error & {
        code?: string;
        status?: number;
      };
      err.code = "EMAIL_SEND_FAILED";
      err.status = 502;
      throw err;
    }
  }

  if (isDevOtpPreviewAllowed()) {
    console.warn(`[DEV OTP PREVIEW] Email OTP for ${email}: ${otp}`);
    return { delivered: false, mode: "dev_preview" };
  }

  const err = new Error(
    "Email OTP service is not configured on this server. Configure Resend (RESEND_API_KEY, EMAIL_FROM) or SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM) in .env."
  ) as Error & { code?: string; status?: number };
  err.code = "EMAIL_NOT_CONFIGURED";
  err.status = 503;
  throw err;
}

export async function createEmailOtpChallenge(params: {
  purpose: "login" | "change_email";
  accountId?: string;
  email: string;
}): Promise<{
  challengeId: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  mode: "email" | "dev_preview";
  devOtp?: string;
}> {
  cleanupExpired();
  const db = loadDb();

  if (params.purpose === "change_email") {
    const existing = db.accounts.find(
      (a) => a.email === params.email && a.id !== params.accountId
    );
    if (existing) {
      const err = new Error("This email address is already linked to another account.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "EMAIL_ALREADY_IN_USE";
      err.status = 409;
      throw err;
    }
    const self = db.accounts.find((a) => a.id === params.accountId);
    if (self && self.email === params.email) {
      const err = new Error("That is already your current email address.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "SAME_EMAIL";
      err.status = 400;
      throw err;
    }
  }

  const now = Date.now();
  const lastSent = emailLastSentAt.get(params.email) || 0;
  const elapsed = now - lastSent;
  if (elapsed < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
    const err = new Error(`Please wait ${waitSec}s before requesting another email OTP.`) as Error & {
      code?: string;
      status?: number;
      retryAfterSeconds?: number;
    };
    err.code = "RATE_LIMITED";
    err.status = 429;
    err.retryAfterSeconds = waitSec;
    throw err;
  }

  const challengeId = crypto.randomBytes(18).toString("base64url");
  const otp = String(crypto.randomInt(100000, 1000000));
  const delivery = await sendEmailOtpMessage(params.email, otp, params.purpose);

  otpChallenges.set(challengeId, {
    challengeId,
    purpose: params.purpose,
    accountId: params.accountId,
    email: params.email,
    otpHash: sha256(`${challengeId}:${otp}`),
    attempts: 0,
    createdAt: now,
    expiresAt: now + OTP_TTL_MS,
  });
  emailLastSentAt.set(params.email, now);

  return {
    challengeId,
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    resendAfterSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    mode: delivery.mode,
    ...(delivery.mode === "dev_preview" ? { devOtp: otp } : {}),
  };
}

function consumeChallenge(
  challengeId: string,
  otp: string,
  expectedPurpose: "login" | "change_email",
  expectedAccountId?: string
): EmailOtpChallenge {
  cleanupExpired();
  const ch = otpChallenges.get(challengeId);
  if (!ch || ch.purpose !== expectedPurpose) {
    const err = new Error("OTP session expired or invalid. Please request a new OTP.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "INVALID_CHALLENGE";
    err.status = 400;
    throw err;
  }
  if (expectedPurpose === "change_email" && ch.accountId !== expectedAccountId) {
    const err = new Error("OTP challenge does not belong to this account.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "INVALID_CHALLENGE";
    err.status = 403;
    throw err;
  }
  if (ch.expiresAt <= Date.now()) {
    otpChallenges.delete(challengeId);
    const err = new Error("OTP has expired. Please request a new OTP.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "OTP_EXPIRED";
    err.status = 400;
    throw err;
  }

  const candidateHash = sha256(`${challengeId}:${otp.trim()}`);
  if (!timingSafeHexEqual(ch.otpHash, candidateHash)) {
    ch.attempts += 1;
    if (ch.attempts >= MAX_OTP_ATTEMPTS) {
      otpChallenges.delete(challengeId);
      const err = new Error("Too many wrong OTP attempts. Please request a new OTP.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "MAX_ATTEMPTS";
      err.status = 429;
      throw err;
    }
    const left = MAX_OTP_ATTEMPTS - ch.attempts;
    const err = new Error(`Incorrect OTP. ${left} attempt${left === 1 ? "" : "s"} remaining.`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = "WRONG_OTP";
    err.status = 401;
    throw err;
  }

  otpChallenges.delete(challengeId);
  return ch;
}

function createSession(db: DatabaseSchema, accountId: string, deviceLabel?: string): string {
  const now = Date.now();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  db.sessions.push({
    tokenHash: sha256(rawToken),
    accountId,
    createdAt: now,
    lastUsedAt: now,
    deviceLabel: deviceLabel?.slice(0, 120),
  });
  return rawToken;
}

export function verifyEmailLoginOtp(
  challengeId: string,
  otp: string,
  deviceLabel?: string
): { token: string; account: AccountRecord; isNewAccount: boolean } {
  const ch = consumeChallenge(challengeId, otp, "login");
  const db = loadDb();
  const now = Date.now();

  let account = db.accounts.find((a) => a.email === ch.email);
  let isNewAccount = false;

  if (!account) {
    isNewAccount = true;
    const existingIds = new Set(db.accounts.map((a) => a.id));
    account = {
      id: generateUniqueAccountId(existingIds),
      email: ch.email,
      authProvider: "email",
      createdAt: now,
      updatedAt: now,
    };
    db.accounts.push(account);
  } else {
    account.updatedAt = now;
  }

  const token = createSession(db, account.id, deviceLabel);
  persistDb(db);
  return { token, account, isNewAccount };
}

export function verifyChangeEmailOtp(
  accountId: string,
  challengeId: string,
  otp: string
): AccountRecord {
  const ch = consumeChallenge(challengeId, otp, "change_email", accountId);
  const db = loadDb();

  const conflict = db.accounts.find((a) => a.email === ch.email && a.id !== accountId);
  if (conflict) {
    const err = new Error("This email address is already linked to another account.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "EMAIL_ALREADY_IN_USE";
    err.status = 409;
    throw err;
  }

  const account = db.accounts.find((a) => a.id === accountId);
  if (!account) {
    const err = new Error("Account not found.") as Error & { code?: string; status?: number };
    err.code = "ACCOUNT_NOT_FOUND";
    err.status = 404;
    throw err;
  }

  account.email = ch.email;
  account.authProvider = "email";
  account.updatedAt = Date.now();
  persistDb(db);
  return account;
}

// ==================== GOOGLE OAUTH 2.0 ====================

export function createGoogleOAuthUrl(params: {
  purpose: "login" | "change_email";
  accountId?: string;
  redirectUri: string;
  returnUrl: string;
}): string {
  cleanupExpired();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    const err = new Error(
      "Google OAuth is not configured on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env."
    ) as Error & { code?: string; status?: number };
    err.code = "GOOGLE_OAUTH_NOT_CONFIGURED";
    err.status = 503;
    throw err;
  }

  const state = crypto.randomBytes(24).toString("base64url");
  oauthStates.set(state, {
    state,
    purpose: params.purpose,
    accountId: params.accountId,
    redirectUri: params.redirectUri,
    returnUrl: params.returnUrl,
    expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
  });

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export async function completeGoogleOAuthCallback(params: {
  state: string;
  code: string;
  deviceLabel?: string;
}): Promise<{ returnUrl: string; ticket: string }> {
  cleanupExpired();
  const stateRecord = oauthStates.get(params.state);
  if (!stateRecord || stateRecord.expiresAt <= Date.now()) {
    throw new Error("OAuth session expired or invalid. Please try again.");
  }
  oauthStates.delete(params.state);

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth is not configured on this server.");
  }

  const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: stateRecord.redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  if (!tokenResp.ok) {
    throw new Error(`Google token exchange failed (HTTP ${tokenResp.status}).`);
  }
  const tokenJson = (await tokenResp.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error("Google did not return an access token.");
  }

  const userResp = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!userResp.ok) {
    throw new Error(`Failed reading Google profile (HTTP ${userResp.status}).`);
  }
  const profile = (await userResp.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  const email = normalizeEmail(profile.email);
  if (!email || !profile.sub || profile.email_verified === false) {
    throw new Error("Your Google account must have a verified email address.");
  }

  const db = loadDb();
  const now = Date.now();
  const ticket = crypto.randomBytes(24).toString("base64url");

  if (stateRecord.purpose === "change_email" && stateRecord.accountId) {
    const conflict = db.accounts.find(
      (a) =>
        (a.email === email || (profile.sub && a.googleSub === profile.sub)) &&
        a.id !== stateRecord.accountId
    );
    if (conflict) {
      throw new Error("That Google account / email is already linked to another Music Studio account.");
    }
    const account = db.accounts.find((a) => a.id === stateRecord.accountId);
    if (!account) throw new Error("Account not found.");
    account.email = email;
    account.googleSub = profile.sub;
    account.displayName = profile.name?.slice(0, 80) || account.displayName;
    account.avatarUrl = profile.picture?.slice(0, 300) || account.avatarUrl;
    account.authProvider = "google";
    account.updatedAt = now;
    persistDb(db);

    oauthTickets.set(ticket, {
      ticket,
      purpose: "change_email",
      account,
      expiresAt: now + OAUTH_TICKET_TTL_MS,
    });
    return { returnUrl: stateRecord.returnUrl, ticket };
  }

  // Login or auto-register via Google
  let account = db.accounts.find((a) => a.googleSub === profile.sub || a.email === email);
  let isNewAccount = false;
  if (!account) {
    isNewAccount = true;
    const existingIds = new Set(db.accounts.map((a) => a.id));
    account = {
      id: generateUniqueAccountId(existingIds),
      email,
      googleSub: profile.sub,
      displayName: profile.name?.slice(0, 80),
      avatarUrl: profile.picture?.slice(0, 300),
      authProvider: "google",
      createdAt: now,
      updatedAt: now,
    };
    db.accounts.push(account);
  } else {
    account.email = email;
    account.googleSub = profile.sub;
    account.displayName = profile.name?.slice(0, 80) || account.displayName;
    account.avatarUrl = profile.picture?.slice(0, 300) || account.avatarUrl;
    account.updatedAt = now;
  }

  const sessionToken = createSession(db, account.id, params.deviceLabel);
  persistDb(db);

  oauthTickets.set(ticket, {
    ticket,
    purpose: "login",
    token: sessionToken,
    account,
    isNewAccount,
    expiresAt: now + OAUTH_TICKET_TTL_MS,
  });
  return { returnUrl: stateRecord.returnUrl, ticket };
}

export function consumeGoogleOAuthTicket(ticket: string): GoogleOAuthTicket | null {
  cleanupExpired();
  const item = oauthTickets.get(ticket);
  if (!item || item.expiresAt <= Date.now()) return null;
  oauthTickets.delete(ticket);
  return item;
}

// ==================== SESSIONS & ACCOUNT CRUD ====================

export function getAccountByToken(rawToken: string): AccountRecord | null {
  if (!rawToken) return null;
  const db = loadDb();
  const hash = sha256(rawToken);
  const session = db.sessions.find((s) => s.tokenHash === hash);
  if (!session) return null;
  return db.accounts.find((a) => a.id === session.accountId) || null;
}

export function revokeSessionToken(rawToken: string): void {
  if (!rawToken) return;
  const db = loadDb();
  const hash = sha256(rawToken);
  const prevLen = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.tokenHash !== hash);
  if (db.sessions.length !== prevLen) persistDb(db);
}

export function deleteAccountCompletely(accountId: string): boolean {
  const db = loadDb();
  const exists = db.accounts.some((a) => a.id === accountId);
  if (!exists) return false;

  db.accounts = db.accounts.filter((a) => a.id !== accountId);
  db.sessions = db.sessions.filter((s) => s.accountId !== accountId);
  db.tracks = db.tracks.filter((t) => t.accountId !== accountId);
  db.syncRequests = db.syncRequests.filter(
    (r) => r.fromAccountId !== accountId && r.toAccountId !== accountId
  );
  db.shareRequests = db.shareRequests.filter(
    (r) => r.fromAccountId !== accountId && r.toAccountId !== accountId
  );
  for (const g of db.syncGroups) {
    if (g.memberIds.includes(accountId)) {
      g.memberIds = g.memberIds.filter((id) => id !== accountId);
    }
  }
  db.syncGroups = db.syncGroups.filter((g) => {
    if (g.memberIds.length < 2) {
      for (const id of g.memberIds) {
        const member = db.accounts.find((a) => a.id === id);
        if (member && member.syncGroupId === g.id) delete member.syncGroupId;
      }
      return false;
    }
    return true;
  });
  persistDb(db);

  const dir = getSafeAccountTracksDir(accountId);
  if (dir && fs.existsSync(dir)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (err) {
      console.error("Failed removing account audio directory:", err);
    }
  }
  return true;
}

// ==================== CLOUD TRACK STORAGE ====================

function isSafeId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{4,100}$/.test(id);
}

function isSafeExt(ext: string): string {
  const cleaned = (ext || "wav").toLowerCase().replace(/[^a-z0-9]/g, "");
  return cleaned.length >= 2 && cleaned.length <= 6 ? cleaned : "wav";
}

function getSafeAccountTracksDir(accountId: string): string | null {
  if (!/^\d{10}$/.test(accountId)) return null;
  const resolved = path.resolve(TRACKS_DIR, accountId);
  if (!resolved.startsWith(TRACKS_DIR + path.sep)) return null;
  return resolved;
}

export function getSafeTrackAudioPath(
  accountId: string,
  trackId: string,
  fileExt: string
): string | null {
  const dir = getSafeAccountTracksDir(accountId);
  if (!dir || !isSafeId(trackId)) return null;
  const ext = isSafeExt(fileExt);
  const full = path.resolve(dir, `${trackId}.${ext}`);
  if (!full.startsWith(dir + path.sep)) return null;
  return full;
}

export function ensureAccountTracksDir(accountId: string): string {
  const dir = getSafeAccountTracksDir(accountId);
  if (!dir) throw new Error("Invalid account ID.");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function listCloudTracks(accountId: string): CloudTrackMeta[] {
  const db = loadDb();
  const list = db.tracks.filter((t) => t.accountId === accountId && t.hasAudio);
  list.sort((a, b) => {
    const ao = typeof a.order === "number" ? a.order : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.order === "number" ? b.order : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return b.createdAt - a.createdAt;
  });
  return list;
}

export function getCloudTrack(accountId: string, trackId: string): CloudTrackMeta | null {
  const db = loadDb();
  return db.tracks.find((t) => t.accountId === accountId && t.id === trackId) || null;
}

export function upsertCloudTrackMeta(
  accountId: string,
  meta: {
    id: string;
    name: string;
    trackId: string;
    source: "timeline" | "device";
    mimeType: string;
    fileExt: string;
    sizeBytes: number;
    duration: number;
    sampleRate: number;
    channels: number;
    createdAt: number;
    order?: number;
    waveformPeaks: number[];
  }
): CloudTrackMeta {
  if (!isSafeId(meta.id)) {
    throw new Error("Invalid track ID format.");
  }
  const db = loadDb();
  const now = Date.now();
  const existingIdx = db.tracks.findIndex((t) => t.accountId === accountId && t.id === meta.id);
  const existing = existingIdx >= 0 ? db.tracks[existingIdx] : null;
  const record: CloudTrackMeta = {
    id: meta.id,
    accountId,
    name: (meta.name || "Untitled Track").trim().slice(0, 100),
    trackId: (meta.trackId || "user").slice(0, 40),
    source: meta.source === "timeline" ? "timeline" : "device",
    mimeType: (meta.mimeType || "audio/wav").slice(0, 80),
    fileExt: isSafeExt(meta.fileExt),
    sizeBytes: Number.isFinite(meta.sizeBytes) ? Math.max(0, Math.round(meta.sizeBytes)) : 0,
    duration: Number.isFinite(meta.duration) ? Math.max(0, meta.duration) : 0,
    sampleRate: Number.isFinite(meta.sampleRate) ? Math.max(8000, Math.round(meta.sampleRate)) : 44100,
    channels: Number.isFinite(meta.channels) ? Math.min(8, Math.max(1, Math.round(meta.channels))) : 2,
    createdAt: Number.isFinite(meta.createdAt) ? meta.createdAt : now,
    updatedAt: now,
    order: typeof meta.order === "number" ? meta.order : existing?.order,
    waveformPeaks: Array.isArray(meta.waveformPeaks)
      ? meta.waveformPeaks.filter((n) => Number.isFinite(n)).slice(0, 96)
      : [],
    hasAudio: existing?.hasAudio ?? false,
  };
  if (existingIdx >= 0) db.tracks[existingIdx] = record;
  else db.tracks.push(record);
  persistDb(db);
  return record;
}

export function markCloudTrackAudioUploaded(
  accountId: string,
  trackId: string,
  actualSizeBytes: number
): CloudTrackMeta | null {
  const db = loadDb();
  const track = db.tracks.find((t) => t.accountId === accountId && t.id === trackId);
  if (!track) return null;
  track.hasAudio = true;
  track.sizeBytes = actualSizeBytes;
  track.originKey = track.originKey || `${track.name.trim().toLowerCase()}|${track.sizeBytes}|${track.duration.toFixed(1)}`;
  if (typeof track.order !== "number") {
    const minOrder = db.tracks
      .filter((t) => t.accountId === accountId && t.hasAudio && typeof t.order === "number")
      .reduce((min, t) => Math.min(min, t.order!), 0);
    track.order = minOrder - 1;
  }
  track.updatedAt = Date.now();
  const peers = getSyncPeerIds(db, accountId);
  mirrorTrackUpsertToSyncPeers(db, accountId, track);
  persistDb(db);
  emitRealtimeEvent([accountId, ...peers], "library:changed", { reason: "upload", trackId: track.id });
  return track;
}

export function renameCloudTrack(
  accountId: string,
  trackId: string,
  nextName: string
): CloudTrackMeta | null {
  const db = loadDb();
  const track = db.tracks.find((t) => t.accountId === accountId && t.id === trackId);
  if (!track) return null;
  const trimmed = nextName.trim().slice(0, 100);
  if (!trimmed) return track;
  const oldKey = track.originKey || trackDedupKey(track);
  track.name = trimmed;
  track.updatedAt = Date.now();
  const peers = getSyncPeerIds(db, accountId);
  for (const peerId of peers) {
    const peerTrack = db.tracks.find(
      (t) => t.accountId === peerId && (t.id === track.id || (t.originKey && t.originKey === oldKey))
    );
    if (peerTrack) {
      peerTrack.name = trimmed;
      peerTrack.updatedAt = Date.now();
    }
  }
  persistDb(db);
  emitRealtimeEvent([accountId, ...peers], "library:changed", { reason: "rename", trackId: track.id });
  return track;
}

export function reorderCloudTracks(accountId: string, orderedIds: string[]): void {
  const db = loadDb();
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, idx) => orderMap.set(id, idx));
  let changed = false;
  for (const track of db.tracks) {
    if (track.accountId !== accountId) continue;
    const nextOrder = orderMap.get(track.id);
    if (nextOrder !== undefined && track.order !== nextOrder) {
      track.order = nextOrder;
      track.updatedAt = Date.now();
      changed = true;
    }
  }
  const peers = getSyncPeerIds(db, accountId);
  if (peers.length > 0) {
    const sourceKeyOrder = orderedIds
      .map((id) => db.tracks.find((t) => t.accountId === accountId && t.id === id))
      .filter((t): t is CloudTrackMeta => Boolean(t))
      .map((t) => ({ id: t.id, key: t.originKey || trackDedupKey(t) }));
    for (const peerId of peers) {
      for (const peerTrack of db.tracks) {
        if (peerTrack.accountId !== peerId) continue;
        const idx = sourceKeyOrder.findIndex(
          (entry) => entry.id === peerTrack.id || entry.key === (peerTrack.originKey || trackDedupKey(peerTrack))
        );
        if (idx !== -1 && peerTrack.order !== idx) {
          peerTrack.order = idx;
          peerTrack.updatedAt = Date.now();
          changed = true;
        }
      }
    }
  }
  if (changed) {
    persistDb(db);
    emitRealtimeEvent([accountId, ...peers], "library:changed", { reason: "reorder" });
  }
}

export function deleteCloudTrack(accountId: string, trackId: string): boolean {
  const db = loadDb();
  const track = db.tracks.find((t) => t.accountId === accountId && t.id === trackId);
  if (!track) return false;
  const key = track.originKey || trackDedupKey(track);
  db.tracks = db.tracks.filter((t) => !(t.accountId === accountId && t.id === trackId));

  const filePath = getSafeTrackAudioPath(accountId, track.id, track.fileExt);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      console.error("Failed removing track audio file:", err);
    }
  }

  // Mirror delete to synced peer accounts
  const peers = getSyncPeerIds(db, accountId);
  for (const peerId of peers) {
    const peerMatches = db.tracks.filter(
      (t) => t.accountId === peerId && (t.id === trackId || (t.originKey || trackDedupKey(t)) === key)
    );
    for (const pm of peerMatches) {
      const pFile = getSafeTrackAudioPath(peerId, pm.id, pm.fileExt);
      if (pFile && fs.existsSync(pFile)) {
        try {
          fs.unlinkSync(pFile);
        } catch {}
      }
    }
    db.tracks = db.tracks.filter(
      (t) => !(t.accountId === peerId && (t.id === trackId || (t.originKey || trackDedupKey(t)) === key))
    );
  }

  persistDb(db);
  emitRealtimeEvent([accountId, ...peers], "library:changed", { reason: "delete", trackId });
  return true;
}

// ==================== ACCOUNT LOOKUP ====================

function trackDedupKey(t: Pick<CloudTrackMeta, "name" | "sizeBytes" | "duration">): string {
  return `${t.name.trim().toLowerCase()}|${t.sizeBytes}|${t.duration.toFixed(1)}`;
}

function getSyncPeerIds(db: DatabaseSchema, accountId: string): string[] {
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc?.syncGroupId) return [];
  const group = db.syncGroups.find((g) => g.id === acc.syncGroupId);
  if (!group) return [];
  return group.memberIds.filter((id) => id !== accountId);
}

function copyTrackToAccount(
  db: DatabaseSchema,
  srcAccountId: string,
  srcTrack: CloudTrackMeta,
  destAccountId: string,
  opts?: { preserveId?: boolean; sharedFrom?: SharedFromInfo }
): CloudTrackMeta | null {
  const srcPath = getSafeTrackAudioPath(srcAccountId, srcTrack.id, srcTrack.fileExt);
  if (!srcPath || !fs.existsSync(srcPath)) return null;

  const key = srcTrack.originKey || trackDedupKey(srcTrack);
  const existing = db.tracks.find(
    (t) => t.accountId === destAccountId && t.hasAudio && (t.originKey || trackDedupKey(t)) === key
  );
  if (existing && !opts?.sharedFrom) return existing;

  const candidateId =
    opts?.preserveId && !db.tracks.some((t) => t.accountId === destAccountId && t.id === srcTrack.id)
      ? srcTrack.id
      : `t-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;

  ensureAccountTracksDir(destAccountId);
  const destPath = getSafeTrackAudioPath(destAccountId, candidateId, srcTrack.fileExt);
  if (!destPath) return null;
  fs.copyFileSync(srcPath, destPath);

  const now = Date.now();
  const cloned: CloudTrackMeta = {
    ...srcTrack,
    id: candidateId,
    accountId: destAccountId,
    originKey: key,
    createdAt: opts?.sharedFrom ? now : srcTrack.createdAt,
    updatedAt: now,
    hasAudio: true,
    sharedFrom: opts?.sharedFrom ?? srcTrack.sharedFrom,
  };
  db.tracks.push(cloned);
  return cloned;
}

function mirrorTrackUpsertToSyncPeers(
  db: DatabaseSchema,
  srcAccountId: string,
  srcTrack: CloudTrackMeta
) {
  const peers = getSyncPeerIds(db, srcAccountId);
  for (const peerId of peers) {
    copyTrackToAccount(db, srcAccountId, srcTrack, peerId, { preserveId: true });
  }
}

function mergeSyncGroupTracks(db: DatabaseSchema, groupId: string) {
  const group = db.syncGroups.find((g) => g.id === groupId);
  if (!group) return;
  const members = group.memberIds.filter((id) => db.accounts.some((a) => a.id === id));
  const snapshotTracks = db.tracks.filter((t) => members.includes(t.accountId) && t.hasAudio);

  // Deduplicate by originKey or (name, sizeBytes, duration)
  const seenKeys = new Set<string>();
  const uniqueSources: CloudTrackMeta[] = [];
  for (const tr of snapshotTracks) {
    const key = tr.originKey || trackDedupKey(tr);
    tr.originKey = key;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueSources.push(tr);
    }
  }

  for (const memberId of members) {
    for (const src of uniqueSources) {
      if (src.accountId === memberId) continue;
      copyTrackToAccount(db, src.accountId, src, memberId, { preserveId: true });
    }
  }
}

export function resolveTargetAccount(
  mode: "id" | "email",
  value: string,
  excludeAccountId?: string
): AccountRecord {
  const db = loadDb();
  const trimmed = (value || "").trim();
  let target: AccountRecord | undefined;

  if (mode === "id") {
    if (!/^\d{10}$/.test(trimmed)) {
      const err = new Error("Invalid ID. Please enter a valid 10-digit Account ID.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "INVALID_TARGET";
      err.status = 400;
      throw err;
    }
    target = db.accounts.find((a) => a.id === trimmed);
    if (!target) {
      const err = new Error("Invalid ID. No account exists with that 10-digit ID.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "TARGET_NOT_FOUND";
      err.status = 404;
      throw err;
    }
  } else {
    const email = normalizeEmail(trimmed);
    if (!email) {
      const err = new Error("Invalid email address format.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "INVALID_TARGET";
      err.status = 400;
      throw err;
    }
    target = db.accounts.find((a) => a.email === email);
    if (!target) {
      const err = new Error("Invalid email. No account is registered with that email.") as Error & {
        code?: string;
        status?: number;
      };
      err.code = "TARGET_NOT_FOUND";
      err.status = 404;
      throw err;
    }
  }

  if (excludeAccountId && target.id === excludeAccountId) {
    const err = new Error("You cannot target your own account.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "SELF_TARGET";
    err.status = 400;
    throw err;
  }

  return target;
}

// ==================== ACCOUNT-TO-ACCOUNT SYNC API ====================

export function createSyncRequest(
  fromAccountId: string,
  mode: "id" | "email",
  value: string
): SyncRequestRecord {
  const db = loadDb();
  const fromAcc = db.accounts.find((a) => a.id === fromAccountId);
  if (!fromAcc) {
    const err = new Error("Account not found.") as Error & { code?: string; status?: number };
    err.code = "ACCOUNT_NOT_FOUND";
    err.status = 404;
    throw err;
  }
  const toAcc = resolveTargetAccount(mode, value, fromAccountId);

  if (fromAcc.syncGroupId && fromAcc.syncGroupId === toAcc.syncGroupId) {
    const err = new Error("Your library is already synced with this account.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "ALREADY_SYNCED";
    err.status = 409;
    throw err;
  }

  const existingPending = db.syncRequests.find(
    (r) =>
      r.status === "pending" &&
      ((r.fromAccountId === fromAccountId && r.toAccountId === toAcc.id) ||
        (r.fromAccountId === toAcc.id && r.toAccountId === fromAccountId))
  );
  if (existingPending) {
    const err = new Error("A sync request is already pending with this account.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "REQUEST_PENDING";
    err.status = 409;
    throw err;
  }

  const req: SyncRequestRecord = {
    id: `syncreq-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`,
    fromAccountId: fromAcc.id,
    fromEmail: fromAcc.email,
    toAccountId: toAcc.id,
    toEmail: toAcc.email,
    status: "pending",
    createdAt: Date.now(),
  };
  db.syncRequests.unshift(req);
  persistDb(db);
  emitRealtimeEvent([fromAcc.id, toAcc.id], "sync:changed", { reason: "request", requestId: req.id });
  return req;
}

export function getSyncOverview(accountId: string) {
  const db = loadDb();
  const acc = db.accounts.find((a) => a.id === accountId);
  const peers: Array<{ id: string; email: string }> = [];
  if (acc?.syncGroupId) {
    const group = db.syncGroups.find((g) => g.id === acc.syncGroupId);
    if (group) {
      for (const id of group.memberIds) {
        if (id === accountId) continue;
        const m = db.accounts.find((a) => a.id === id);
        if (m) peers.push({ id: m.id, email: m.email });
      }
    }
  }
  const incomingPending = db.syncRequests.filter(
    (r) => r.toAccountId === accountId && r.status === "pending"
  );
  const outgoing = db.syncRequests
    .filter((r) => r.fromAccountId === accountId)
    .slice(0, 20);
  return {
    isSynced: peers.length > 0,
    syncGroupId: acc?.syncGroupId || null,
    peers,
    incomingPending,
    outgoing,
  };
}

export function respondSyncRequest(
  accountId: string,
  requestId: string,
  action: "accept" | "reject"
): SyncRequestRecord {
  const db = loadDb();
  const req = db.syncRequests.find((r) => r.id === requestId && r.toAccountId === accountId);
  if (!req || req.status !== "pending") {
    const err = new Error("Sync request not found or already answered.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "REQUEST_NOT_FOUND";
    err.status = 404;
    throw err;
  }

  req.respondedAt = Date.now();
  if (action === "reject") {
    req.status = "rejected";
    persistDb(db);
    emitRealtimeEvent([req.fromAccountId, req.toAccountId], "sync:changed", { reason: "rejected", requestId: req.id });
    return req;
  }

  const fromAcc = db.accounts.find((a) => a.id === req.fromAccountId);
  const toAcc = db.accounts.find((a) => a.id === req.toAccountId);
  if (!fromAcc || !toAcc) {
    const err = new Error("One of the accounts no longer exists.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "ACCOUNT_NOT_FOUND";
    err.status = 404;
    throw err;
  }

  // Merge or create Sync Group
  let groupId = fromAcc.syncGroupId || toAcc.syncGroupId;
  if (!groupId) {
    groupId = `syncgrp-${crypto.randomBytes(6).toString("hex")}`;
    db.syncGroups.push({
      id: groupId,
      memberIds: [fromAcc.id, toAcc.id],
      createdAt: Date.now(),
    });
  } else {
    const targetGroup = db.syncGroups.find((g) => g.id === groupId);
    const otherGroupId =
      fromAcc.syncGroupId === groupId ? toAcc.syncGroupId : fromAcc.syncGroupId;
    if (otherGroupId && otherGroupId !== groupId) {
      const otherGroup = db.syncGroups.find((g) => g.id === otherGroupId);
      if (otherGroup && targetGroup) {
        for (const mid of otherGroup.memberIds) {
          if (!targetGroup.memberIds.includes(mid)) targetGroup.memberIds.push(mid);
          const ma = db.accounts.find((a) => a.id === mid);
          if (ma) ma.syncGroupId = groupId;
        }
      }
      db.syncGroups = db.syncGroups.filter((g) => g.id !== otherGroupId);
    }
    if (targetGroup) {
      if (!targetGroup.memberIds.includes(fromAcc.id)) targetGroup.memberIds.push(fromAcc.id);
      if (!targetGroup.memberIds.includes(toAcc.id)) targetGroup.memberIds.push(toAcc.id);
    }
  }

  fromAcc.syncGroupId = groupId;
  toAcc.syncGroupId = groupId;
  req.status = "accepted";

  // Merge libraries: same music stays, different music copied to each synced library!
  mergeSyncGroupTracks(db, groupId);
  const groupMembers = db.syncGroups.find((g) => g.id === groupId)?.memberIds || [fromAcc.id, toAcc.id];
  persistDb(db);
  emitRealtimeEvent(groupMembers, "sync:changed", { reason: "accepted", requestId: req.id });
  emitRealtimeEvent(groupMembers, "library:changed", { reason: "sync_merge" });
  return req;
}

export function unsyncAccount(accountId: string): boolean {
  const db = loadDb();
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc?.syncGroupId) return false;

  const groupId = acc.syncGroupId;
  const affectedMembers = [accountId];
  delete acc.syncGroupId;

  const group = db.syncGroups.find((g) => g.id === groupId);
  if (group) {
    affectedMembers.push(...group.memberIds);
    group.memberIds = group.memberIds.filter((id) => id !== accountId);
    if (group.memberIds.length < 2) {
      for (const id of group.memberIds) {
        const m = db.accounts.find((a) => a.id === id);
        if (m && m.syncGroupId === groupId) delete m.syncGroupId;
      }
      db.syncGroups = db.syncGroups.filter((g) => g.id !== groupId);
    }
  }
  persistDb(db);
  emitRealtimeEvent(affectedMembers, "sync:changed", { reason: "unsync" });
  return true;
}

// ==================== SONG SHARE & PER-SENDER APPROVAL ====================

function getSafeShareStagingDir(requestId: string): string | null {
  if (!isSafeId(requestId)) return null;
  const full = path.resolve(SHARE_STAGING_DIR, requestId);
  if (!full.startsWith(SHARE_STAGING_DIR + path.sep)) return null;
  return full;
}

export function shareTracksToAccount(
  fromAccountId: string,
  mode: "id" | "email",
  value: string,
  trackIds: string[]
): {
  status: "delivered" | "pending_approval";
  count: number;
  toAccount: { id: string; email: string };
  request?: ShareRequestRecord;
} {
  const db = loadDb();
  const fromAcc = db.accounts.find((a) => a.id === fromAccountId);
  if (!fromAcc) {
    const err = new Error("Account not found.") as Error & { code?: string; status?: number };
    err.code = "ACCOUNT_NOT_FOUND";
    err.status = 404;
    throw err;
  }
  const toAcc = resolveTargetAccount(mode, value, fromAccountId);
  const srcTracks = trackIds
    .map((tid) => db.tracks.find((t) => t.accountId === fromAccountId && t.id === tid && t.hasAudio))
    .filter((t): t is CloudTrackMeta => Boolean(t));

  if (srcTracks.length === 0) {
    const err = new Error("Please select at least one synced song to share.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "NO_TRACKS";
    err.status = 400;
    throw err;
  }

  const requiresApproval = Boolean(toAcc.requireApprovalSenders?.includes(fromAcc.id));
  const now = Date.now();

  if (requiresApproval) {
    const reqId = `sharereq-${now.toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    const stageDir = getSafeShareStagingDir(reqId)!;
    fs.mkdirSync(stageDir, { recursive: true });

    const stagedTracks: StagedSharedTrack[] = [];
    for (const tr of srcTracks) {
      const srcPath = getSafeTrackAudioPath(fromAccountId, tr.id, tr.fileExt);
      if (!srcPath || !fs.existsSync(srcPath)) continue;
      const ext = isSafeExt(tr.fileExt);
      const stagedFileName = `${crypto.randomBytes(6).toString("hex")}.${ext}`;
      fs.copyFileSync(srcPath, path.join(stageDir, stagedFileName));
      stagedTracks.push({
        id: tr.id,
        name: tr.name,
        trackId: tr.trackId,
        source: tr.source,
        mimeType: tr.mimeType,
        fileExt: ext,
        sizeBytes: tr.sizeBytes,
        duration: tr.duration,
        sampleRate: tr.sampleRate,
        channels: tr.channels,
        waveformPeaks: tr.waveformPeaks || [],
        stagedFileName,
      });
    }

    const req: ShareRequestRecord = {
      id: reqId,
      fromAccountId: fromAcc.id,
      fromEmail: fromAcc.email,
      toAccountId: toAcc.id,
      toEmail: toAcc.email,
      tracks: stagedTracks,
      status: "pending",
      createdAt: now,
    };
    db.shareRequests.unshift(req);
    persistDb(db);
    emitRealtimeEvent([fromAcc.id, toAcc.id], "share:changed", { reason: "request", requestId: req.id });
    return {
      status: "pending_approval",
      count: stagedTracks.length,
      toAccount: { id: toAcc.id, email: toAcc.email },
      request: req,
    };
  }

  // Instant delivery into recipient's Library (+ sync peers if recipient is synced!)
  const sharedFrom: SharedFromInfo = {
    accountId: fromAcc.id,
    email: fromAcc.email,
    sharedAt: now,
  };
  let deliveredCount = 0;
  for (const tr of srcTracks) {
    const added = copyTrackToAccount(db, fromAccountId, tr, toAcc.id, { sharedFrom });
    if (added) {
      deliveredCount++;
      mirrorTrackUpsertToSyncPeers(db, toAcc.id, added);
    }
  }
  const toPeers = getSyncPeerIds(db, toAcc.id);
  persistDb(db);
  emitRealtimeEvent([fromAcc.id, toAcc.id, ...toPeers], "share:changed", { reason: "delivered" });
  emitRealtimeEvent([toAcc.id, ...toPeers], "library:changed", { reason: "share_received" });
  return {
    status: "delivered",
    count: deliveredCount,
    toAccount: { id: toAcc.id, email: toAcc.email },
  };
}

export function getShareOverview(accountId: string) {
  const db = loadDb();
  const acc = db.accounts.find((a) => a.id === accountId);
  const approvalSet = new Set(acc?.requireApprovalSenders || []);

  const incomingPending = db.shareRequests.filter(
    (r) => r.toAccountId === accountId && r.status === "pending"
  );
  const outgoing = db.shareRequests
    .filter((r) => r.fromAccountId === accountId)
    .slice(0, 20);

  const senderStats = new Map<string, { id: string; email: string; trackCount: number; requireApproval: boolean }>();
  for (const tr of db.tracks) {
    if (tr.accountId !== accountId || !tr.hasAudio || !tr.sharedFrom) continue;
    const s = tr.sharedFrom;
    const cur = senderStats.get(s.accountId) || {
      id: s.accountId,
      email: s.email,
      trackCount: 0,
      requireApproval: approvalSet.has(s.accountId),
    };
    cur.trackCount += 1;
    senderStats.set(s.accountId, cur);
  }
  for (const senderId of approvalSet) {
    if (!senderStats.has(senderId)) {
      const sAcc = db.accounts.find((a) => a.id === senderId);
      if (sAcc) {
        senderStats.set(senderId, {
          id: sAcc.id,
          email: sAcc.email,
          trackCount: 0,
          requireApproval: true,
        });
      }
    }
  }

  return {
    incomingPending,
    outgoing,
    receivedSenders: Array.from(senderStats.values()),
  };
}

export function respondShareRequest(
  accountId: string,
  requestId: string,
  action: "accept" | "reject"
): ShareRequestRecord {
  const db = loadDb();
  const req = db.shareRequests.find((r) => r.id === requestId && r.toAccountId === accountId);
  if (!req || req.status !== "pending") {
    const err = new Error("Share request not found or already answered.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = "REQUEST_NOT_FOUND";
    err.status = 404;
    throw err;
  }

  const stageDir = getSafeShareStagingDir(req.id);
  req.respondedAt = Date.now();

  if (action === "accept") {
    const now = Date.now();
    ensureAccountTracksDir(accountId);
    const sharedFrom: SharedFromInfo = {
      accountId: req.fromAccountId,
      email: req.fromEmail,
      sharedAt: now,
    };

    for (const st of req.tracks) {
      if (!stageDir) continue;
      const srcFile = path.join(stageDir, st.stagedFileName);
      if (!fs.existsSync(srcFile)) continue;
      const newTrackId = `t-${now.toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
      const destFile = getSafeTrackAudioPath(accountId, newTrackId, st.fileExt);
      if (!destFile) continue;
      fs.copyFileSync(srcFile, destFile);

      const newMeta: CloudTrackMeta = {
        id: newTrackId,
        accountId,
        originKey: `${st.name.trim().toLowerCase()}|${st.sizeBytes}|${st.duration.toFixed(1)}`,
        name: st.name,
        trackId: st.trackId,
        source: st.source,
        mimeType: st.mimeType,
        fileExt: st.fileExt,
        sizeBytes: st.sizeBytes,
        duration: st.duration,
        sampleRate: st.sampleRate,
        channels: st.channels,
        createdAt: now,
        updatedAt: now,
        waveformPeaks: st.waveformPeaks || [],
        hasAudio: true,
        sharedFrom,
      };
      db.tracks.push(newMeta);
      mirrorTrackUpsertToSyncPeers(db, accountId, newMeta);
    }
    req.status = "accepted";
  } else {
    req.status = "rejected";
  }

  if (stageDir && fs.existsSync(stageDir)) {
    try {
      fs.rmSync(stageDir, { recursive: true, force: true });
    } catch {}
  }

  persistDb(db);
  const affected = [req.fromAccountId, req.toAccountId, ...getSyncPeerIds(db, accountId)];
  emitRealtimeEvent(affected, "share:changed", { reason: action, requestId: req.id });
  if (action === "accept") {
    emitRealtimeEvent([accountId, ...getSyncPeerIds(db, accountId)], "library:changed", { reason: "share_accepted" });
  }
  return req;
}

export function setSenderApprovalRequirement(
  accountId: string,
  senderAccountId: string,
  requireApproval: boolean
): string[] {
  const db = loadDb();
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc) {
    const err = new Error("Account not found.") as Error & { code?: string; status?: number };
    err.code = "ACCOUNT_NOT_FOUND";
    err.status = 404;
    throw err;
  }
  const set = new Set(acc.requireApprovalSenders || []);
  if (requireApproval) set.add(senderAccountId);
  else set.delete(senderAccountId);
  acc.requireApprovalSenders = Array.from(set);
  acc.updatedAt = Date.now();
  persistDb(db);
  emitRealtimeEvent([accountId], "share:changed", { reason: "approval_updated" });
  return acc.requireApprovalSenders;
}

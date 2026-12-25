import type { LibraryTrackMeta, LibraryTrackRecord } from "./libraryStore";

export interface UserAccount {
  id: string; // Random 10-digit numeric ID
  email: string;
  googleSub?: string;
  displayName?: string;
  avatarUrl?: string;
  authProvider: "email" | "google";
  createdAt: number;
  updatedAt: number;
}

export interface StoredAccountSession {
  token: string;
  account: UserAccount;
}

export interface OtpRequestResult {
  challengeId: string;
  email: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  mode: "email" | "dev_preview";
  devOtp?: string;
}

export interface ApiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  emailOtpConfigured: boolean;
  googleOAuthConfigured: boolean;
  devOtpPreview: boolean;
}

export class ApiError extends Error {
  code: string;
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, code: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const ACTIVE_TOKEN_KEY = "music_song_editor_active_token_v2";
const SAVED_SESSIONS_KEY = "music_song_editor_saved_sessions_v2";

export function getActiveSessionToken(): string {
  try {
    return localStorage.getItem(ACTIVE_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setActiveSessionToken(token: string) {
  try {
    if (token) localStorage.setItem(ACTIVE_TOKEN_KEY, token);
    else localStorage.removeItem(ACTIVE_TOKEN_KEY);
  } catch {}
}

export function getSavedSessions(): StoredAccountSession[] {
  try {
    const raw = localStorage.getItem(SAVED_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is StoredAccountSession =>
        Boolean(
          s &&
            typeof s.token === "string" &&
            s.account &&
            typeof s.account.id === "string" &&
            typeof s.account.email === "string"
        )
    );
  } catch {
    return [];
  }
}

export function upsertSavedSession(session: StoredAccountSession) {
  const list = getSavedSessions().filter((s) => s.account.id !== session.account.id);
  list.unshift(session);
  try {
    localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {}
  setActiveSessionToken(session.token);
}

export function removeSavedSession(accountIdOrToken: string) {
  const list = getSavedSessions().filter(
    (s) => s.account.id !== accountIdOrToken && s.token !== accountIdOrToken
  );
  try {
    localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(list));
  } catch {}
}

export function updateSavedSessionAccount(account: UserAccount) {
  const list = getSavedSessions().map((s) =>
    s.account.id === account.id ? { ...s, account } : s
  );
  try {
    localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(list));
  } catch {}
}

async function apiJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const authToken = token !== undefined ? token : getActiveSessionToken();
  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  let resp: Response;
  try {
    resp = await fetch(path, { ...options, headers });
  } catch {
    throw new ApiError("Could not reach the studio server. Check your internet connection.", "NETWORK_ERROR", 0);
  }

  let data: any = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    throw new ApiError(
      data?.error || `Request failed (HTTP ${resp.status}).`,
      data?.code || "HTTP_ERROR",
      resp.status,
      data?.retryAfterSeconds
    );
  }

  return data as T;
}

export function fetchHealthStatus(): Promise<ApiHealthStatus> {
  return apiJson<ApiHealthStatus>("/api/health", { method: "GET" }, "");
}

// ==================== EMAIL OTP ====================

export function requestEmailLoginOtp(email: string): Promise<OtpRequestResult> {
  return apiJson<OtpRequestResult>(
    "/api/auth/email/request-otp",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
    ""
  );
}

export function verifyEmailLoginOtp(
  challengeId: string,
  otp: string
): Promise<{ token: string; account: UserAccount; isNewAccount: boolean }> {
  const deviceLabel =
    typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 100) : "Web Browser";
  return apiJson(
    "/api/auth/email/verify-otp",
    {
      method: "POST",
      body: JSON.stringify({ challengeId, otp, deviceLabel }),
    },
    ""
  );
}

// ==================== GOOGLE OAUTH ====================

export function startGoogleOAuth(mode: "login" | "change_email"): Promise<{ url: string }> {
  return apiJson<{ url: string }>(
    "/api/auth/google/start",
    {
      method: "POST",
      body: JSON.stringify({ mode }),
    },
    mode === "login" ? "" : undefined
  );
}

export function exchangeGoogleOAuthTicket(
  ticket: string
): Promise<{
  purpose: "login" | "change_email";
  token?: string;
  account: UserAccount;
  isNewAccount?: boolean;
}> {
  return apiJson(
    "/api/auth/google/exchange",
    {
      method: "POST",
      body: JSON.stringify({ ticket }),
    },
    ""
  );
}

// ==================== ACCOUNT CRUD ====================

export function fetchCurrentAccount(token?: string): Promise<{ account: UserAccount }> {
  return apiJson("/api/account/me", { method: "GET" }, token);
}

export function logoutAccountApi(token?: string): Promise<{ ok: boolean }> {
  return apiJson("/api/account/logout", { method: "POST" }, token);
}

export function requestChangeEmailOtp(email: string): Promise<OtpRequestResult> {
  return apiJson<OtpRequestResult>("/api/account/change-email/request-otp", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function verifyChangeEmailOtp(
  challengeId: string,
  otp: string
): Promise<{ ok: boolean; account: UserAccount }> {
  return apiJson("/api/account/change-email/verify-otp", {
    method: "POST",
    body: JSON.stringify({ challengeId, otp }),
  });
}

export function deleteAccountApi(): Promise<{ ok: boolean }> {
  return apiJson("/api/account", { method: "DELETE" });
}

// ==================== CLOUD LIBRARY SYNC ====================

export interface CloudTrackDto extends LibraryTrackMeta {
  accountId: string;
  updatedAt: number;
  hasAudio: boolean;
}

export function listCloudTracksApi(): Promise<{ tracks: CloudTrackDto[] }> {
  return apiJson("/api/library/tracks", { method: "GET" });
}

export async function uploadTrackToCloud(
  record: LibraryTrackRecord,
  onProgress?: (ratio: number) => void
): Promise<CloudTrackDto> {
  const token = getActiveSessionToken();
  if (!token) throw new ApiError("Not authenticated.", "UNAUTHORIZED", 401);

  await apiJson("/api/library/tracks", {
    method: "POST",
    body: JSON.stringify({
      id: record.id,
      name: record.name,
      trackId: record.trackId,
      source: record.source,
      mimeType: record.mimeType,
      fileExt: record.fileExt,
      sizeBytes: record.blob.size,
      duration: record.duration,
      sampleRate: record.sampleRate,
      channels: record.channels,
      createdAt: record.createdAt,
      order: record.order,
      waveformPeaks: record.waveformPeaks,
    }),
  });

  return new Promise<CloudTrackDto>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/library/tracks/${encodeURIComponent(record.id)}/audio`, true);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", record.mimeType || "application/octet-stream");

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(1, ev.loaded / ev.total));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && parsed?.track) {
          onProgress?.(1);
          resolve(parsed.track as CloudTrackDto);
        } else {
          reject(
            new ApiError(
              parsed?.error || `Upload failed (HTTP ${xhr.status}).`,
              parsed?.code || "UPLOAD_FAILED",
              xhr.status
            )
          );
        }
      } catch {
        reject(new ApiError(`Upload failed (HTTP ${xhr.status}).`, "UPLOAD_FAILED", xhr.status));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError("Network error while uploading audio to cloud.", "NETWORK_ERROR", 0));
    };

    xhr.send(record.blob);
  });
}

export async function downloadCloudTrackBlob(
  trackId: string,
  mimeType: string,
  expectedSizeBytes: number,
  onProgress?: (ratio: number) => void
): Promise<Blob> {
  const token = getActiveSessionToken();
  if (!token) throw new ApiError("Not authenticated.", "UNAUTHORIZED", 401);

  const resp = await fetch(`/api/library/tracks/${encodeURIComponent(trackId)}/audio`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new ApiError(`Failed downloading track audio (HTTP ${resp.status}).`, "DOWNLOAD_FAILED", resp.status);
  }

  const total = Number(resp.headers.get("Content-Length")) || expectedSizeBytes || 0;
  if (resp.body && typeof resp.body.getReader === "function" && total > 0) {
    const reader = resp.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(Math.min(1, loaded / total));
      }
    }
    return new Blob(chunks as BlobPart[], { type: mimeType || "audio/wav" });
  }

  const blob = await resp.blob();
  onProgress?.(1);
  return blob;
}

export function renameCloudTrackApi(trackId: string, name: string): Promise<{ ok: boolean }> {
  return apiJson(`/api/library/tracks/${encodeURIComponent(trackId)}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export function reorderCloudTracksApi(orderedIds: string[]): Promise<{ ok: boolean }> {
  return apiJson("/api/library/reorder", {
    method: "POST",
    body: JSON.stringify({ orderedIds }),
  });
}

export function deleteCloudTrackApi(trackId: string): Promise<{ ok: boolean }> {
  return apiJson(`/api/library/tracks/${encodeURIComponent(trackId)}`, {
    method: "DELETE",
  });
}

// ==================== ACCOUNT-TO-ACCOUNT SYNC ====================

export interface SyncRequestDto {
  id: string;
  fromAccountId: string;
  fromEmail: string;
  toAccountId: string;
  toEmail: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
  respondedAt?: number;
}

export interface SyncOverviewDto {
  isSynced: boolean;
  syncGroupId: string | null;
  peers: Array<{ id: string; email: string }>;
  incomingPending: SyncRequestDto[];
  outgoing: SyncRequestDto[];
}

export function getSyncOverviewApi(): Promise<SyncOverviewDto> {
  return apiJson("/api/sync/status", { method: "GET" });
}

export function sendSyncRequestApi(
  mode: "id" | "email",
  value: string
): Promise<{ ok: boolean; request: SyncRequestDto }> {
  return apiJson("/api/sync/request", {
    method: "POST",
    body: JSON.stringify({ mode, value }),
  });
}

export function respondSyncRequestApi(
  requestId: string,
  action: "accept" | "reject"
): Promise<SyncOverviewDto> {
  return apiJson("/api/sync/respond", {
    method: "POST",
    body: JSON.stringify({ requestId, action }),
  });
}

export function unsyncLibraryApi(): Promise<SyncOverviewDto> {
  return apiJson("/api/sync/unsync", { method: "POST" });
}

// ==================== SONG SHARE & APPROVAL ====================

export interface ShareRequestTrackDto {
  id: string;
  name: string;
  duration: number;
  sizeBytes: number;
  fileExt: string;
}

export interface ShareRequestDto {
  id: string;
  fromAccountId: string;
  fromEmail: string;
  toAccountId: string;
  toEmail: string;
  tracks: ShareRequestTrackDto[];
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
  respondedAt?: number;
}

export interface ReceivedSenderDto {
  id: string;
  email: string;
  trackCount: number;
  requireApproval: boolean;
}

export interface ShareOverviewDto {
  incomingPending: ShareRequestDto[];
  outgoing: ShareRequestDto[];
  receivedSenders: ReceivedSenderDto[];
}

export function getShareOverviewApi(): Promise<ShareOverviewDto> {
  return apiJson("/api/share/status", { method: "GET" });
}

export function shareTracksApi(
  mode: "id" | "email",
  value: string,
  trackIds: string[]
): Promise<{
  ok: boolean;
  status: "delivered" | "pending_approval";
  count: number;
  toAccount: { id: string; email: string };
}> {
  return apiJson("/api/share/send", {
    method: "POST",
    body: JSON.stringify({ mode, value, trackIds }),
  });
}

export function respondShareRequestApi(
  requestId: string,
  action: "accept" | "reject"
): Promise<ShareOverviewDto> {
  return apiJson("/api/share/respond", {
    method: "POST",
    body: JSON.stringify({ requestId, action }),
  });
}

export function setSenderApprovalApi(
  senderAccountId: string,
  requireApproval: boolean
): Promise<ShareOverviewDto> {
  return apiJson("/api/share/sender-approval", {
    method: "POST",
    body: JSON.stringify({ senderAccountId, requireApproval }),
  });
}

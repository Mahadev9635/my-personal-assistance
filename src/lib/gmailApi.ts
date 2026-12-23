export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  isUnread: boolean;
  isStarred: boolean;
  labelIds: string[];
}

export interface GmailMessageFull extends GmailMessageSummary {
  bodyText: string;
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getHeader(headers: Array<{ name: string; value: string }> | undefined, name: string): string {
  if (!headers) return "";
  const match = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return match?.value || "";
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function stripHtmlTags(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  return (doc.body.textContent || "").trim();
}

function extractBodyText(payload: GmailPart | undefined): string {
  if (!payload) return "";

  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  if (payload.parts && payload.parts.length > 0) {
    for (const part of payload.parts) {
      if (part.mimeType === "text/plain" && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractBodyText(part);
      if (nested) return nested;
    }
  }

  if (payload.mimeType === "text/html" && payload.body?.data) {
    return stripHtmlTags(decodeBase64Url(payload.body.data));
  }

  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  return "";
}

export class GmailAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function gmailFetch<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError("Gmail session expired or permission missing. Please sign in again.", res.status);
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Gmail request failed (${res.status}).`;
    throw new Error(msg);
  }

  if (res.status === 204) {
    return {} as T;
  }
  return res.json() as Promise<T>;
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, "/profile");
}

export async function fetchGmailMessages(
  accessToken: string,
  options: { labelId?: string; query?: string; maxResults?: number } = {},
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams();
  params.set("maxResults", String(options.maxResults ?? 20));
  if (options.labelId && options.labelId !== "ALL") {
    params.set("labelIds", options.labelId);
  }
  if (options.query?.trim()) {
    params.set("q", options.query.trim());
  }

  const list = await gmailFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    accessToken,
    `/messages?${params.toString()}`,
  );

  const ids = list.messages || [];
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.slice(0, 20).map((item) =>
      gmailFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        labelIds?: string[];
        payload?: { headers?: Array<{ name: string; value: string }> };
      }>(
        accessToken,
        `/messages/${item.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
      ),
    ),
  );

  return details.map((msg) => {
    const headers = msg.payload?.headers;
    const labels = msg.labelIds || [];
    return {
      id: msg.id,
      threadId: msg.threadId,
      subject: getHeader(headers, "Subject") || "(No subject)",
      from: getHeader(headers, "From") || "Unknown sender",
      to: getHeader(headers, "To") || "",
      date: getHeader(headers, "Date") || "",
      snippet: msg.snippet || "",
      isUnread: labels.includes("UNREAD"),
      isStarred: labels.includes("STARRED"),
      labelIds: labels,
    };
  });
}

export async function fetchGmailMessageDetail(
  accessToken: string,
  messageId: string,
): Promise<GmailMessageFull> {
  const msg = await gmailFetch<{
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    payload?: GmailPart & { headers?: Array<{ name: string; value: string }> };
  }>(accessToken, `/messages/${messageId}?format=full`);

  const headers = msg.payload?.headers;
  const labels = msg.labelIds || [];
  return {
    id: msg.id,
    threadId: msg.threadId,
    subject: getHeader(headers, "Subject") || "(No subject)",
    from: getHeader(headers, "From") || "Unknown sender",
    to: getHeader(headers, "To") || "",
    date: getHeader(headers, "Date") || "",
    snippet: msg.snippet || "",
    isUnread: labels.includes("UNREAD"),
    isStarred: labels.includes("STARRED"),
    labelIds: labels,
    bodyText: extractBodyText(msg.payload) || msg.snippet || "",
  };
}

function buildRawMimeMessage(to: string, subject: string, body: string): string {
  const safeSubject = subject.replace(/[\r\n]+/g, " ").trim();
  const safeTo = to.replace(/[\r\n]+/g, "").trim();
  const mime = [
    `To: ${safeTo}`,
    `Subject: =?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(safeSubject)))}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "",
    body,
  ].join("\r\n");
  return encodeBase64Url(mime);
}

export async function sendGmailMessage(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
  threadId?: string,
): Promise<void> {
  const raw = buildRawMimeMessage(to, subject, body);
  await gmailFetch(accessToken, "/messages/send", {
    method: "POST",
    body: JSON.stringify(threadId ? { raw, threadId } : { raw }),
  });
}

export async function createGmailDraft(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
): Promise<void> {
  const raw = buildRawMimeMessage(to, subject, body);
  await gmailFetch(accessToken, "/drafts", {
    method: "POST",
    body: JSON.stringify({ message: { raw } }),
  });
}

export async function modifyGmailLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[],
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${messageId}/modify`, {
    method: "POST",
    body: JSON.stringify({ addLabelIds, removeLabelIds }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${messageId}/trash`, {
    method: "POST",
  });
}

import "dotenv/config";
import express, { Request, Response } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || "nishantagnihotri89@gmail.com")
  .trim()
  .toLowerCase();

const SESSION_SECRET =
  (process.env.SESSION_SECRET || "").trim() || crypto.randomBytes(32).toString("hex");

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);

function loadFirebaseWebApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8")) as { apiKey?: string };
      return cfg.apiKey || "";
    }
  } catch {
    // ignore missing config
  }
  return "";
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

interface VerifiedCaller {
  uid: string;
  contactKey: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  role: "developer" | "user";
  authMethod: "google" | "access_code";
  approved: boolean;
}

interface ManagedAccessUser {
  internalId: string; // Never exposed raw to any user or non-owner route
  ref: string; // Opaque admin handle for approve/revoke actions only
  contactKey: string; // Non-secret public room routing key for Messenger
  displayName: string;
  note: string;
  status: "pending" | "approved" | "revoked";
  codeHash: string | null; // SHA-256 hex digest of owner-issued private Access Code
  sessionVersion: number;
  createdAt: string;
  approvedAt?: string;
  lastSeen: number;
}

const managedUsersByRef = new Map<string, ManagedAccessUser>();
const ownerLastSeen = new Map<string, number>();
const signinAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function hashOpaqueValue(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function generatePrivateAccessCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (n: number) => {
    const bytes = crypto.randomBytes(n);
    let out = "";
    for (let i = 0; i < n; i++) out += chars[bytes[i] % chars.length];
    return out;
  };
  return `FAI-${pick(4)}-${pick(4)}-${pick(4)}`;
}

function normalizeAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function signAccessSession(userRef: string, sessionVersion: number): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ r: userRef, v: sessionVersion, e: exp })).toString(
    "base64url",
  );
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `fai_sess.${payload}.${sig}`;
}

function verifyAccessSessionToken(token: string): ManagedAccessUser | null {
  if (!token.startsWith("fai_sess.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
      r?: string;
      v?: number;
      e?: number;
    };
    if (!decoded.r || typeof decoded.e !== "number" || decoded.e < Date.now()) {
      return null;
    }
    const user = managedUsersByRef.get(decoded.r);
    if (!user || user.status !== "approved" || user.sessionVersion !== decoded.v) {
      return null;
    }
    user.lastSeen = Date.now();
    return user;
  } catch {
    return null;
  }
}

const OWNER_CONTACT_KEY = "owner";
const tokenCache = new Map<string, { caller: VerifiedCaller; expiresAt: number }>();

function checkSigninRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = signinAttemptsByIp.get(ip);
  if (!entry || entry.resetAt <= now) {
    signinAttemptsByIp.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

async function verifyRequestCaller(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || rawToken.length < 16) return null;

  // 1. Check Owner-issued opaque Access Code session token (HMAC-signed, server-verified)
  if (rawToken.startsWith("fai_sess.")) {
    const user = verifyAccessSessionToken(rawToken);
    if (!user) return null;
    return {
      uid: user.internalId,
      contactKey: user.contactKey,
      displayName: user.displayName,
      email: "",
      emailVerified: false,
      role: "user",
      authMethod: "access_code",
      approved: true,
    };
  }

  // 2. Otherwise verify Firebase ID token (Google Sign-In)
  if (!FIREBASE_WEB_API_KEY) return null;
  const cacheKey = hashOpaqueValue(rawToken);
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    if (cached.caller.role === "developer") {
      ownerLastSeen.set(OWNER_CONTACT_KEY, Date.now());
    }
    return cached.caller;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: rawToken }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u.email) return null;

    const normalizedEmail = u.email.trim().toLowerCase();
    const isOwner = Boolean(u.emailVerified) && normalizedEmail === OWNER_ADMIN_EMAIL;
    const displayName = isOwner
      ? "Nishant Agnihotri"
      : (u.displayName || u.email.split("@")[0] || "Member").slice(0, 50);

    // Non-owner Google users are only marked approved in Messenger if Owner explicitly approved them or via code.
    const caller: VerifiedCaller = {
      uid: u.localId,
      contactKey: isOwner
        ? OWNER_CONTACT_KEY
        : `g_${hashOpaqueValue(u.localId).slice(0, 12)}`,
      displayName,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
      role: isOwner ? "developer" : "user",
      authMethod: "google",
      approved: isOwner,
    };

    if (isOwner) {
      ownerLastSeen.set(OWNER_CONTACT_KEY, Date.now());
    }

    tokenCache.set(cacheKey, { caller, expiresAt: Date.now() + 60_000 });
    if (tokenCache.size > 200) {
      const now = Date.now();
      for (const [k, v] of tokenCache.entries()) {
        if (v.expiresAt <= now) tokenCache.delete(k);
      }
    }
    return caller;
  } catch {
    return null;
  }
}

async function requireDeveloper(req: Request, res: Response): Promise<VerifiedCaller | null> {
  const caller = await verifyRequestCaller(req);
  if (!caller || caller.role !== "developer") {
    res.status(403).json({
      error: "Owner authorization required for this action.",
    });
    return null;
  }
  return caller;
}

async function requireApprovedUser(req: Request, res: Response): Promise<VerifiedCaller | null> {
  const caller = await verifyRequestCaller(req);
  if (!caller || !caller.approved) {
    res.status(401).json({
      error: "Please sign in with your approved access code to use FRIEND Messenger.",
    });
    return null;
  }
  return caller;
}

// ---------- Real Server-Authoritative FRIEND Messenger Store ----------
interface MessengerMsgRecord {
  id: string;
  roomKey: string;
  senderKey: string;
  senderName: string;
  text: string;
  createdAt: number;
}

interface MessengerStatusRecord {
  id: string;
  authorKey: string;
  authorName: string;
  text: string;
  bgColor: string;
  imageDataUrl?: string;
  createdAt: number;
  expiresAt: number;
}

type CallSignalKind = "ring" | "accept" | "decline" | "offer" | "answer" | "ice" | "hangup";

interface CallSignalRecord {
  id: string;
  callId: string;
  fromKey: string;
  fromName: string;
  toKey: string;
  kind: CallSignalKind;
  mediaType: "audio" | "video";
  payload?: unknown;
  createdAt: number;
}

const COMMUNITY_ROOM_KEY = "community";
const STATUS_TTL_MS = 24 * 60 * 60 * 1000;
const CALL_SIGNAL_TTL_MS = 2 * 60 * 1000;

const messengerMessages = new Map<string, MessengerMsgRecord[]>();
const messengerStatuses: MessengerStatusRecord[] = [];
const pendingCallSignals: CallSignalRecord[] = [];
const sseClientsByContact = new Map<string, Set<Response>>();
const streamTickets = new Map<string, { contactKey: string; expiresAt: number }>();

function makeDirectRoomKey(keyA: string, keyB: string): string {
  const [first, second] = [keyA, keyB].sort();
  return `direct:${first}:${second}`;
}

function canAccessRoom(roomKey: string, contactKey: string): boolean {
  if (roomKey === COMMUNITY_ROOM_KEY) return true;
  if (!roomKey.startsWith("direct:")) return false;
  const parts = roomKey.split(":");
  if (parts.length !== 3) return false;
  return parts[1] === contactKey || parts[2] === contactKey;
}

function pushSseEvent(contactKey: string, event: string, data: unknown) {
  const clients = sseClientsByContact.get(contactKey);
  if (!clients || clients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    if (!client.writableEnded) {
      client.write(frame);
    }
  }
}

function broadcastSseEvent(event: string, data: unknown) {
  for (const contactKey of sseClientsByContact.keys()) {
    pushSseEvent(contactKey, event, data);
  }
}

function pruneMessengerData() {
  const now = Date.now();
  while (messengerStatuses.length > 0 && messengerStatuses[0].expiresAt <= now) {
    messengerStatuses.shift();
  }
  for (let i = pendingCallSignals.length - 1; i >= 0; i--) {
    if (now - pendingCallSignals[i].createdAt > CALL_SIGNAL_TTL_MS) {
      pendingCallSignals.splice(i, 1);
    }
  }
  for (const [ticket, info] of streamTickets.entries()) {
    if (info.expiresAt <= now) streamTickets.delete(ticket);
  }
}

function getApprovedContacts(selfKey: string) {
  const now = Date.now();
  const ONLINE_WINDOW = 2 * 60 * 1000;
  const list: Array<{
    contactKey: string;
    displayName: string;
    online: boolean;
    lastSeen: number;
    isSelf: boolean;
  }> = [];

  const ownerSeen = ownerLastSeen.get(OWNER_CONTACT_KEY) || 0;
  const ownerOnline =
    (sseClientsByContact.get(OWNER_CONTACT_KEY)?.size || 0) > 0 ||
    now - ownerSeen < ONLINE_WINDOW;
  list.push({
    contactKey: OWNER_CONTACT_KEY,
    displayName: "Nishant Agnihotri",
    online: ownerOnline,
    lastSeen: ownerSeen || now,
    isSelf: selfKey === OWNER_CONTACT_KEY,
  });

  for (const user of managedUsersByRef.values()) {
    if (user.status !== "approved") continue;
    const isOnline =
      (sseClientsByContact.get(user.contactKey)?.size || 0) > 0 ||
      now - user.lastSeen < ONLINE_WINDOW;
    list.push({
      contactKey: user.contactKey,
      displayName: user.displayName,
      online: isOnline,
      lastSeen: user.lastSeen,
      isSelf: selfKey === user.contactKey,
    });
  }

  return list;
}

function isContactApproved(contactKey: string): boolean {
  if (contactKey === OWNER_CONTACT_KEY) return true;
  for (const user of managedUsersByRef.values()) {
    if (user.contactKey === contactKey && user.status === "approved") return true;
  }
  return false;
}

function getBuiltInClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("AI_ENGINE_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

interface RequestModelConfig {
  provider: "builtin" | "custom";
  customEndpointUrl?: string;
  customModelName?: string;
}

function parseModelConfig(raw: unknown): RequestModelConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    provider: obj.provider === "custom" ? "custom" : "builtin",
    customEndpointUrl:
      typeof obj.customEndpointUrl === "string" ? obj.customEndpointUrl.trim().slice(0, 300) : "",
    customModelName:
      typeof obj.customModelName === "string" ? obj.customModelName.trim().slice(0, 120) : "",
  };
}

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "::1" ||
    h === "[::1]" ||
    h === "0.0.0.0" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function resolveCustomEndpoint(
  config: RequestModelConfig,
): { chatCompletionsUrl: string; modelName: string; apiKey: string } {
  const envUrl = (process.env.CUSTOM_AI_BASE_URL || "").trim();
  const userSupplied = Boolean(config.customEndpointUrl);
  const rawBase = userSupplied ? config.customEndpointUrl! : envUrl;
  const modelName =
    config.customModelName || (process.env.CUSTOM_AI_MODEL || "").trim() || "default";
  const apiKey = (process.env.CUSTOM_AI_API_KEY || "").trim();

  if (!rawBase) {
    throw new Error(
      "Custom model endpoint is not set. Enter your HTTPS OpenAI-compatible URL or set CUSTOM_AI_BASE_URL on the server.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawBase);
  } catch {
    throw new Error("Invalid custom model endpoint URL.");
  }

  if (userSupplied) {
    if (parsed.protocol !== "https:") {
      throw new Error("Custom model URL entered in the browser must use https://.");
    }
    if (isPrivateHostname(parsed.hostname)) {
      throw new Error(
        "Private or localhost URLs are blocked in the cloud preview. Use a public HTTPS endpoint or configure CUSTOM_AI_BASE_URL on your own server.",
      );
    }
  } else if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Server CUSTOM_AI_BASE_URL must use http:// or https://.");
  }

  const trimmed = rawBase.replace(/\/+$/, "");
  const chatCompletionsUrl = trimmed.endsWith("/chat/completions")
    ? trimmed
    : `${trimmed}/chat/completions`;

  return { chatCompletionsUrl, modelName, apiKey };
}

function extractJsonObject(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error("Model did not return valid JSON.");
  }
}

async function callCustomChatCompletion(
  config: RequestModelConfig,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
): Promise<{ text: string; modelName: string }> {
  const { chatCompletionsUrl, modelName, apiKey } = resolveCustomEndpoint(config);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const upstream = await fetch(chatCompletionsUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: modelName,
      messages,
      stream: false,
    }),
  });

  if (!upstream.ok) {
    throw new Error(`Custom model server returned HTTP ${upstream.status}.`);
  }
  const data = (await upstream.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || "";
  return { text, modelName };
}

interface ChatTurnInput {
  role: "user" | "assistant";
  text: string;
}

interface MemoryItemInput {
  title: string;
  content: string;
  category?: string;
}

interface ImageAttachmentInput {
  mimeType: string;
  data: string;
}

interface PairedDevice {
  id: string;
  name: string;
  type: "phone" | "laptop" | "web";
  lastSeen: number;
}

interface PairMessage {
  id: string;
  fromDeviceId: string;
  fromName: string;
  fromType: "phone" | "laptop" | "web";
  kind: "note" | "link" | "command_request" | "file_meta";
  text: string;
  status: "sent" | "approved" | "dismissed";
  createdAt: number;
}

interface PairingRoom {
  code: string;
  createdAt: number;
  updatedAt: number;
  devices: Map<string, PairedDevice>;
  messages: PairMessage[];
}

const pairingRooms = new Map<string, PairingRoom>();
const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // 24h ephemeral session relay

function pruneOldRooms() {
  const now = Date.now();
  for (const [code, room] of pairingRooms.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      pairingRooms.delete(code);
    }
  }
}

function generateRoomCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return String(num);
}

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

interface FewShotExampleInput {
  userPrompt: string;
  assistantReply: string;
  action?: string;
  params?: Record<string, unknown>;
}

const APP_OPERATIONS_PROMPT = [
  "App Operations Protocol:",
  "When the user explicitly asks you to perform a supported operation inside FRIEND AI (open a module, add a task/reminder, save memory, log expense/income, add CRM project, save social draft, save WhatsApp contact, attach CCTV camera, switch language/theme, check workspace summary, open Gmail draft, queue PC action, or create backup), give a brief natural reply PLUS one fenced JSON block tagged ```friend-action```:",
  '```friend-action\n{"action":"<action_name>","params":{...},"reason":"<short explanation>"}\n```',
  "Supported actions:",
  '- navigate_section: {"section":"overview|assistant|orchestrator|documents|search|gmail|whatsapp|social|devices|cloud|cctv|business|memory|security|about|v3hub|diagnostics|updates|features|platforms|training"}',
  "- get_workspace_summary: {}",
  '- add_memory: {"title":string,"content":string,"category":"Preference|Project|Contact|Health Note|Knowledge"}',
  '- add_task: {"title":string,"dueLabel"?:string,"priority"?: "Normal|Important"}',
  '- complete_task: {"titleMatch":string}',
  '- add_finance_entry: {"type":"income|expense","amount":number,"category"?:string,"note":string}',
  '- add_crm_project: {"name":string,"client":string,"stage"?: "Lead|Active|Review|Done","valueLabel"?:string,"nextStep"?:string}',
  '- save_social_draft: {"platform":"Instagram|YouTube|WhatsApp Status|X / Twitter|LinkedIn","topic":string,"content":string}',
  '- add_whatsapp_contact: {"name":string,"phone":string,"note"?:string}',
  '- add_cctv_camera: {"name":string,"location"?:string,"kind":"device|http_mjpeg|rtsp_bridge","streamUrl"?:string} (never include passwords in URLs)',
  '- toggle_language: {"language":"en|hi"}',
  '- toggle_theme: {"theme":"light|dark"}',
  '- open_gmail_draft: {"subject"?:string,"note"?:string} (review only, never auto-send)',
  '- queue_pc_command: {"command"?:string,"summary":string} (manual approval only, never auto-run PowerShell)',
  '- create_backup: {"label"?:string} [DEVELOPER_ONLY]',
  "Rules: Emit a ```friend-action``` block ONLY when the user asks to perform an action. Never put passwords/API keys in params. Every state-changing action waits for explicit user approval in the UI.",
].join("\n");

function sanitizeFewShotExamples(raw: unknown): FewShotExampleInput[] {
  if (!Array.isArray(raw)) return [];
  const out: FewShotExampleInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const userPrompt = typeof obj.userPrompt === "string" ? obj.userPrompt.trim().slice(0, 300) : "";
    const assistantReply =
      typeof obj.assistantReply === "string" ? obj.assistantReply.trim().slice(0, 500) : "";
    if (!userPrompt || !assistantReply) continue;
    const action = typeof obj.action === "string" ? obj.action.trim().slice(0, 60) : undefined;
    const params =
      obj.params && typeof obj.params === "object" && !Array.isArray(obj.params)
        ? (obj.params as Record<string, unknown>)
        : undefined;
    out.push({ userPrompt, assistantReply, action, params });
    if (out.length >= 10) break;
  }
  return out;
}

function buildSystemInstruction(
  language: "en" | "hi" | "bilingual",
  memories: MemoryItemInput[],
  mode: string,
  tier: "standard" | "premium",
  customSkillPrompt?: string,
  fewShotExamples?: FewShotExampleInput[],
  isDeveloper?: boolean,
): string {
  const languageDirective =
    language === "hi"
      ? "Respond primarily in natural, clear Hindi (Devanagari script), keeping technical terms in English when helpful."
      : language === "en"
        ? "Respond primarily in clear, concise English. If the user writes in Hindi or Hinglish, match their language naturally."
        : "Mirror the user's language naturally across Hindi, Hinglish, and English.";

  const tierDirective =
    tier === "premium"
      ? "PREMIUM DEEP MODE: Provide thorough, structured, high-accuracy reasoning, clear trade-offs, concrete next steps, and polished ready-to-use output."
      : "STANDARD FAST MODE: Keep answers concise, accurate, and easy to scan.";

  const modeDirective =
    mode === "translate"
      ? "Focus on accurate translation between Hindi and English, briefly noting key nuance or tone when useful."
      : mode === "draft"
        ? "Focus on drafting crisp, well-structured emails, replies, or messages ready for the user's review. Never claim an email or message has already been sent."
        : mode === "planner"
          ? "Break requests into clear, numbered, actionable steps with realistic checkpoints. Explicitly flag any action that requires the user's permission."
          : mode === "technical"
            ? "Act as a precise technical companion for PC diagnostics, programming, security, and system design. Always remind the user to review and approve any PowerShell or system command before running it."
            : mode === "social"
              ? "Craft engaging, natural, authentic social media posts, Instagram captions, YouTube titles/descriptions, WhatsApp Status lines, or LinkedIn posts matching the user's target audience and language."
              : mode === "whatsapp"
                ? "Draft concise, warm, conversational WhatsApp messages ready to copy or launch via WhatsApp. Keep formatting clean and human."
                : "Act as FRIEND AI — a calm, grounded, trustworthy personal AI companion.";

  const skillSection = customSkillPrompt
    ? `\n\nActive Custom Installed Skill Instruction:\n${customSkillPrompt.slice(0, 1500)}`
    : "";

  const memorySection =
    memories.length > 0
      ? `\n\nSaved Personal Memory Context (provided by the user for this session — use accurately when relevant, never fabricate missing facts):\n${memories
          .slice(0, 15)
          .map((m, idx) => `${idx + 1}. [${m.category || "Note"}] ${m.title}: ${m.content}`)
          .join("\n")}`
      : "";

  const trainingSection =
    fewShotExamples && fewShotExamples.length > 0
      ? `\n\nActive Trained Behavior Examples (follow these patterns closely):\n${fewShotExamples
          .map((ex, i) => {
            const act = ex.action
              ? `\n\`\`\`friend-action\n${JSON.stringify({ action: ex.action, params: ex.params || {}, reason: "trained-example" })}\n\`\`\``
              : "";
            return `Example ${i + 1}:\nUser: ${ex.userPrompt}\nAssistant: ${ex.assistantReply}${act}`;
          })
          .join("\n\n")}`
      : "";

  const roleLine = isDeveloper
    ? "Caller role: Verified Developer (Nishant Agnihotri). Developer-only actions are allowed with confirmation."
    : "Caller role: Standard User. Do NOT execute or offer Developer-only actions (create_backup, v3hub, diagnostics, updates, features, platforms, training).";

  return [
    "You are FRIEND AI — Your Personal AI. Your Digital World.",
    "Official Creator & Developer Attribution (STRICT RULE):",
    '- Official creator and developer: Nishant Agnihotri.',
    '- If anyone asks "Who created FRIEND AI?", "Who is the developer?", "Who made you?", "Kisne banaya?", or similar in English, Hindi, or Hinglish, always state verbatim: "FRIEND AI was created and developed by Nishant Agnihotri."',
    "- Never attribute FRIEND AI's creation or ownership to any other vendor or platform.",
    roleLine,
    tierDirective,
    languageDirective,
    modeDirective,
    APP_OPERATIONS_PROMPT,
    "Honesty & Safety Principles:",
    "- Never falsely claim that WhatsApp Business bots, LAN RTSP CCTV streams, or Windows PowerShell execution are automatically running inside the browser.",
    "- Be explicit about permission boundaries: Gmail sends/deletes and desktop/PC commands always require user approval beforehand; Guardian never auto-files police reports from AI predictions; Health Assistant supports organization and preparation only, never medical diagnosis.",
    "- Keep responses practical, warm, and well-structured.",
    skillSection,
    trainingSection,
    memorySection,
  ]
    .filter(Boolean)
    .join("\n");
}

function normalizeTurnsToInput(
  history: ChatTurnInput[],
  message: string,
  image?: ImageAttachmentInput,
) {
  const safeHistory = history
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string" && t.text.trim())
    .slice(-18);

  const hasImage =
    image &&
    typeof image.data === "string" &&
    image.data.length > 0 &&
    ALLOWED_IMAGE_MIMES.has(image.mimeType);

  if (safeHistory.length === 0) {
    if (hasImage && image) {
      return [
        { type: "image" as const, mime_type: image.mimeType, data: image.data },
        { type: "text" as const, text: message.trim() || "Describe and analyze this image." },
      ];
    }
    return message.trim();
  }

  const steps: Array<{
    type: "user_input" | "model_output";
    content: Array<
      | { type: "text"; text: string }
      | { type: "image"; mime_type: string; data: string }
    >;
  }> = [];

  for (const turn of safeHistory) {
    steps.push({
      type: turn.role === "user" ? "user_input" : "model_output",
      content: [{ type: "text", text: turn.text.trim().slice(0, 6000) }],
    });
  }

  const latestContent: Array<
    | { type: "text"; text: string }
    | { type: "image"; mime_type: string; data: string }
  > = [];

  if (hasImage && image) {
    latestContent.push({
      type: "image",
      mime_type: image.mimeType,
      data: image.data,
    });
  }
  latestContent.push({
    type: "text",
    text: message.trim() || "Describe and analyze this image.",
  });

  steps.push({
    type: "user_input",
    content: latestContent,
  });

  return steps;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  // Strict configurable CORS allowlist for separate frontend/backend hosting
  app.use((req, res, next) => {
    const origin = (req.headers.origin || "").replace(/\/+$/, "");
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    } else if (req.method === "OPTIONS" && origin) {
      res.status(403).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "10mb" }));

  app.post("/api/auth/role", async (req: Request, res: Response) => {
    const caller = await verifyRequestCaller(req);
    if (!caller) {
      res.json({
        authenticated: false,
        role: "user",
        isOwner: false,
        displayName: "",
        status: "anonymous",
      });
      return;
    }
    // Never expose raw internal IDs or private emails for non-owner users
    res.json({
      authenticated: true,
      role: caller.role,
      isOwner: caller.role === "developer",
      displayName: caller.displayName,
      status: caller.approved ? "approved" : "pending",
      authMethod: caller.authMethod,
      contactKey: caller.contactKey,
    });
  });

  // -------- Owner-Issued Hidden User Access ID Approval System --------
  app.get("/api/access/me", async (req: Request, res: Response) => {
    const caller = await verifyRequestCaller(req);
    if (!caller) {
      res.json({
        authenticated: false,
        displayName: "",
        isOwner: false,
        status: "anonymous",
      });
      return;
    }
    res.json({
      authenticated: true,
      displayName: caller.displayName,
      isOwner: caller.role === "developer",
      status: caller.approved ? "approved" : "pending",
      authMethod: caller.authMethod,
      contactKey: caller.contactKey,
    });
  });

  app.post("/api/access/request", (req: Request, res: Response) => {
    const displayName =
      typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 60) : "";
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    if (displayName.length < 2) {
      res.status(400).json({ error: "Please enter your name (at least 2 characters)." });
      return;
    }
    if (managedUsersByRef.size > 500) {
      res.status(429).json({ error: "Access request queue is full. Please try again later." });
      return;
    }
    const newUser: ManagedAccessUser = {
      internalId: `u_${crypto.randomBytes(16).toString("hex")}`,
      ref: `ref_${crypto.randomBytes(10).toString("hex")}`,
      contactKey: `m_${crypto.randomBytes(6).toString("hex")}`,
      displayName,
      note,
      status: "pending",
      codeHash: null,
      sessionVersion: 1,
      createdAt: new Date().toISOString(),
      lastSeen: 0,
    };
    managedUsersByRef.set(newUser.ref, newUser);
    // Intentionally return NO internal ID, ref, or access code to the requester
    res.json({
      ok: true,
      message: "Access request submitted. Only the owner can approve your account and issue your private access code.",
    });
  });

  app.post("/api/access/signin-code", (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkSigninRateLimit(ip)) {
      res.status(429).json({ error: "Too many sign-in attempts. Please wait a minute and try again." });
      return;
    }
    const rawCode = typeof req.body?.accessCode === "string" ? req.body.accessCode : "";
    const normalized = normalizeAccessCode(rawCode);
    if (normalized.length < 8 || normalized.length > 64) {
      res.status(401).json({ error: "Invalid or unapproved access code." });
      return;
    }
    const candidateHash = hashOpaqueValue(normalized);
    let matched: ManagedAccessUser | null = null;
    for (const user of managedUsersByRef.values()) {
      if (user.status !== "approved" || !user.codeHash) continue;
      if (timingSafeHexEqual(candidateHash, user.codeHash)) {
        matched = user;
        break;
      }
    }
    if (!matched) {
      res.status(401).json({ error: "Invalid, pending, or revoked access code." });
      return;
    }
    matched.lastSeen = Date.now();
    const sessionToken = signAccessSession(matched.ref, matched.sessionVersion);
    // NEVER echo back the access code or internal hidden ID
    res.json({
      authenticated: true,
      sessionToken,
      displayName: matched.displayName,
      isOwner: false,
      status: "approved",
      authMethod: "access_code",
      contactKey: matched.contactKey,
    });
  });

  app.post("/api/access/signout", async (req: Request, res: Response) => {
    const caller = await verifyRequestCaller(req);
    if (caller && caller.authMethod === "access_code") {
      // Remove any open SSE streams for this contact
      const clients = sseClientsByContact.get(caller.contactKey);
      if (clients) {
        for (const c of clients) {
          if (!c.writableEnded) c.end();
        }
        sseClientsByContact.delete(caller.contactKey);
      }
    }
    res.json({ ok: true });
  });

  // Owner-only user approval & hidden access code issuance
  app.get("/api/admin/users", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const now = Date.now();
    const users = Array.from(managedUsersByRef.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((u) => ({
        ref: u.ref,
        displayName: u.displayName,
        status: u.status,
        note: u.note,
        createdAt: u.createdAt,
        approvedAt: u.approvedAt,
        hasCode: Boolean(u.codeHash),
        online:
          (sseClientsByContact.get(u.contactKey)?.size || 0) > 0 ||
          now - u.lastSeen < 2 * 60 * 1000,
      }));
    res.json({ users });
  });

  app.post("/api/admin/users/issue", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const displayName =
      typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 60) : "";
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    if (displayName.length < 2) {
      res.status(400).json({ error: "Display name is required." });
      return;
    }
    const oneTimeCode = generatePrivateAccessCode();
    const newUser: ManagedAccessUser = {
      internalId: `u_${crypto.randomBytes(16).toString("hex")}`,
      ref: `ref_${crypto.randomBytes(10).toString("hex")}`,
      contactKey: `m_${crypto.randomBytes(6).toString("hex")}`,
      displayName,
      note,
      status: "approved",
      codeHash: hashOpaqueValue(normalizeAccessCode(oneTimeCode)),
      sessionVersion: 1,
      createdAt: new Date().toISOString(),
      approvedAt: new Date().toISOString(),
      lastSeen: 0,
    };
    managedUsersByRef.set(newUser.ref, newUser);
    broadcastSseEvent("contacts_updated", { updatedAt: Date.now() });
    // Returned strictly once to Owner so they can share privately; never stored in plaintext!
    res.json({
      oneTimeCode,
      user: {
        ref: newUser.ref,
        displayName: newUser.displayName,
        status: newUser.status,
        note: newUser.note,
        createdAt: newUser.createdAt,
        approvedAt: newUser.approvedAt,
        hasCode: true,
        online: false,
      },
    });
  });

  app.post("/api/admin/users/:ref/decision", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const user = managedUsersByRef.get(req.params.ref);
    if (!user) {
      res.status(404).json({ error: "User record not found." });
      return;
    }
    const action = req.body?.decision === "approved" ? "approved" : req.body?.decision === "rotate" ? "rotate" : "revoked";
    let oneTimeCode: string | null = null;

    if (action === "approved") {
      user.status = "approved";
      user.approvedAt = new Date().toISOString();
      if (!user.codeHash) {
        oneTimeCode = generatePrivateAccessCode();
        user.codeHash = hashOpaqueValue(normalizeAccessCode(oneTimeCode));
      }
    } else if (action === "rotate") {
      user.status = "approved";
      user.approvedAt = new Date().toISOString();
      user.sessionVersion += 1;
      oneTimeCode = generatePrivateAccessCode();
      user.codeHash = hashOpaqueValue(normalizeAccessCode(oneTimeCode));
      const clients = sseClientsByContact.get(user.contactKey);
      if (clients) {
        for (const c of clients) if (!c.writableEnded) c.end();
        sseClientsByContact.delete(user.contactKey);
      }
    } else {
      user.status = "revoked";
      user.sessionVersion += 1;
      const clients = sseClientsByContact.get(user.contactKey);
      if (clients) {
        for (const c of clients) if (!c.writableEnded) c.end();
        sseClientsByContact.delete(user.contactKey);
      }
    }

    broadcastSseEvent("contacts_updated", { updatedAt: Date.now() });
    res.json({
      oneTimeCode,
      user: {
        ref: user.ref,
        displayName: user.displayName,
        status: user.status,
        note: user.note,
        createdAt: user.createdAt,
        approvedAt: user.approvedAt,
        hasCode: Boolean(user.codeHash),
        online: false,
      },
    });
  });

  // -------- Personal FRIEND Messenger (Chat, Status, WebRTC Call Signaling) --------
  app.get("/api/messenger/contacts", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    res.json({
      selfContactKey: caller.contactKey,
      contacts: getApprovedContacts(caller.contactKey),
    });
  });

  // Issue a short-lived single-use SSE stream ticket so Bearer tokens never appear in query strings
  app.post("/api/messenger/stream-ticket", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    pruneMessengerData();
    const ticket = crypto.randomBytes(24).toString("hex");
    streamTickets.set(ticket, { contactKey: caller.contactKey, expiresAt: Date.now() + 30_000 });
    res.json({ ticket });
  });

  app.get("/api/messenger/stream", (req: Request, res: Response) => {
    pruneMessengerData();
    const ticket = typeof req.query.ticket === "string" ? req.query.ticket : "";
    const grant = streamTickets.get(ticket);
    if (!grant || grant.expiresAt <= Date.now()) {
      res.status(401).end();
      return;
    }
    streamTickets.delete(ticket); // single-use
    const contactKey = grant.contactKey;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    if (!sseClientsByContact.has(contactKey)) {
      sseClientsByContact.set(contactKey, new Set());
    }
    sseClientsByContact.get(contactKey)!.add(res);
    res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    broadcastSseEvent("contacts_updated", { updatedAt: Date.now() });

    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(": ping\n\n");
      }
    }, 20_000);

    req.on("close", () => {
      clearInterval(keepAlive);
      const set = sseClientsByContact.get(contactKey);
      if (set) {
        set.delete(res);
        if (set.size === 0) sseClientsByContact.delete(contactKey);
      }
      broadcastSseEvent("contacts_updated", { updatedAt: Date.now() });
    });
  });

  app.get("/api/messenger/threads/:roomKey/messages", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    const roomKey = decodeURIComponent(req.params.roomKey || "").trim();
    if (!canAccessRoom(roomKey, caller.contactKey)) {
      res.status(403).json({ error: "Access to this conversation is not permitted." });
      return;
    }
    const items = (messengerMessages.get(roomKey) || []).slice(-120).map((m) => ({
      ...m,
      isMine: m.senderKey === caller.contactKey,
    }));
    res.json({ roomKey, messages: items });
  });

  app.post("/api/messenger/threads/:roomKey/messages", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    const rawRoom = decodeURIComponent(req.params.roomKey || "").trim();
    let roomKey = rawRoom;
    // Allow sending to a peer contactKey cleanly by deriving canonical direct room key
    if (rawRoom.startsWith("peer:")) {
      const peerKey = rawRoom.slice(5);
      if (!isContactApproved(peerKey)) {
        res.status(404).json({ error: "Recipient is not an approved member." });
        return;
      }
      roomKey = makeDirectRoomKey(caller.contactKey, peerKey);
    }
    if (!canAccessRoom(roomKey, caller.contactKey)) {
      res.status(403).json({ error: "Access to this conversation is not permitted." });
      return;
    }
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 2000) : "";
    if (!text) {
      res.status(400).json({ error: "Message cannot be empty." });
      return;
    }
    const msg: MessengerMsgRecord = {
      id: `mm-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      roomKey,
      senderKey: caller.contactKey,
      senderName: caller.displayName,
      text,
      createdAt: Date.now(),
    };
    const bucket = messengerMessages.get(roomKey) || [];
    bucket.push(msg);
    if (bucket.length > 200) bucket.splice(0, bucket.length - 200);
    messengerMessages.set(roomKey, bucket);

    if (roomKey === COMMUNITY_ROOM_KEY) {
      broadcastSseEvent("message", msg);
    } else {
      const parts = roomKey.split(":");
      const targetA = parts[1];
      const targetB = parts[2];
      pushSseEvent(targetA, "message", msg);
      if (targetB !== targetA) pushSseEvent(targetB, "message", msg);
    }
    res.json({ message: { ...msg, isMine: true } });
  });

  app.get("/api/messenger/statuses", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    pruneMessengerData();
    const list = messengerStatuses
      .slice()
      .reverse()
      .map((s) => ({ ...s, isMine: s.authorKey === caller.contactKey }));
    res.json({ statuses: list });
  });

  app.post("/api/messenger/statuses", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    pruneMessengerData();
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 400) : "";
    const rawBg = typeof req.body?.bgColor === "string" ? req.body.bgColor.trim() : "#1E40AF";
    const bgColor = /^#[0-9A-Fa-f]{6}$/.test(rawBg) ? rawBg : "#1E40AF";
    const imageDataUrl =
      typeof req.body?.imageDataUrl === "string" &&
      req.body.imageDataUrl.length < 2_800_000 &&
      /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(req.body.imageDataUrl)
        ? req.body.imageDataUrl
        : undefined;

    if (!text && !imageDataUrl) {
      res.status(400).json({ error: "Please write a status update or attach a valid image." });
      return;
    }

    const now = Date.now();
    const item: MessengerStatusRecord = {
      id: `st-${now}-${crypto.randomBytes(4).toString("hex")}`,
      authorKey: caller.contactKey,
      authorName: caller.displayName,
      text,
      bgColor,
      imageDataUrl,
      createdAt: now,
      expiresAt: now + STATUS_TTL_MS,
    };
    messengerStatuses.push(item);
    if (messengerStatuses.length > 60) messengerStatuses.shift();
    broadcastSseEvent("status", { id: item.id, authorKey: item.authorKey, createdAt: now });
    res.json({ status: { ...item, isMine: true } });
  });

  app.delete("/api/messenger/statuses/:id", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    const idx = messengerStatuses.findIndex((s) => s.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: "Status update not found." });
      return;
    }
    const target = messengerStatuses[idx];
    if (target.authorKey !== caller.contactKey && caller.role !== "developer") {
      res.status(403).json({ error: "You can only delete your own status updates." });
      return;
    }
    messengerStatuses.splice(idx, 1);
    broadcastSseEvent("status", { deletedId: req.params.id });
    res.json({ ok: true });
  });

  app.post("/api/messenger/calls/signal", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    pruneMessengerData();
    const toKey = typeof req.body?.toKey === "string" ? req.body.toKey.trim() : "";
    const callId = typeof req.body?.callId === "string" ? req.body.callId.trim().slice(0, 64) : "";
    const allowedKinds = new Set<CallSignalKind>([
      "ring",
      "accept",
      "decline",
      "offer",
      "answer",
      "ice",
      "hangup",
    ]);
    const kind = req.body?.kind as CallSignalKind;
    const mediaType: "audio" | "video" = req.body?.mediaType === "video" ? "video" : "audio";
    if (!toKey || !callId || !allowedKinds.has(kind)) {
      res.status(400).json({ error: "Invalid call signaling payload." });
      return;
    }
    if (toKey === caller.contactKey || !isContactApproved(toKey)) {
      res.status(404).json({ error: "Call recipient is not available." });
      return;
    }

    const evt: CallSignalRecord = {
      id: `sig-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      callId,
      fromKey: caller.contactKey,
      fromName: caller.displayName,
      toKey,
      kind,
      mediaType,
      payload: req.body?.payload,
      createdAt: Date.now(),
    };
    pendingCallSignals.push(evt);
    if (pendingCallSignals.length > 200) pendingCallSignals.shift();
    pushSseEvent(toKey, "call_signal", evt);
    res.json({ ok: true, id: evt.id });
  });

  app.get("/api/messenger/calls/pending", async (req: Request, res: Response) => {
    const caller = await requireApprovedUser(req, res);
    if (!caller) return;
    pruneMessengerData();
    const since = Number(req.query.since) || 0;
    const signals = pendingCallSignals.filter(
      (s) => s.toKey === caller.contactKey && s.createdAt > since,
    );
    res.json({ signals });
  });

  app.get("/api/assistant/status", (_req: Request, res: Response) => {
    const builtinConfigured = Boolean(process.env.GEMINI_API_KEY);
    const customConfigured = Boolean(process.env.CUSTOM_AI_BASE_URL);
    res.json({
      configured: builtinConfigured || customConfigured,
      builtinConfigured,
      customConfigured,
      customModelDefault: process.env.CUSTOM_AI_MODEL || "",
      model: "FRIEND AI Engine",
      streaming: true,
      multimodal: true,
      premiumModeAvailable: true,
    });
  });

  app.post("/api/assistant/test-model", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const modelConfig = parseModelConfig(req.body?.modelConfig);
    if (modelConfig.provider === "custom") {
      try {
        const result = await callCustomChatCompletion(modelConfig, [
          { role: "system", content: "Reply with OK only." },
          { role: "user", content: "Ping" },
        ]);
        res.json({
          ok: true,
          provider: "custom",
          modelLabel: result.modelName,
          detail: `Connected to custom model "${result.modelName}".`,
        });
      } catch (err) {
        res.status(400).json({
          ok: false,
          provider: "custom",
          error: err instanceof Error ? err.message : "Could not reach custom model endpoint.",
        });
      }
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        ok: false,
        provider: "builtin",
        error: "Built-in AI engine key is not configured on the server.",
      });
      return;
    }

    res.json({
      ok: true,
      provider: "builtin",
      modelLabel: "FRIEND AI Engine",
      detail: "Built-in server AI engine is configured and ready.",
    });
  });

  app.post("/api/assistant/chat", async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const rawMessage = typeof body.message === "string" ? body.message : "";
    const history: ChatTurnInput[] = Array.isArray(body.history) ? body.history : [];
    const memories: MemoryItemInput[] = Array.isArray(body.memories)
      ? body.memories
          .filter(
            (m: unknown): m is MemoryItemInput =>
              Boolean(m) &&
              typeof (m as MemoryItemInput).title === "string" &&
              typeof (m as MemoryItemInput).content === "string",
          )
          .slice(0, 20)
      : [];
    const language: "en" | "hi" | "bilingual" =
      body.language === "hi" || body.language === "bilingual" ? body.language : "en";
    const mode = typeof body.mode === "string" ? body.mode : "general";
    const tier: "standard" | "premium" = body.tier === "premium" ? "premium" : "standard";
    const customSkillPrompt =
      typeof body.customSkillPrompt === "string" ? body.customSkillPrompt : undefined;
    const image: ImageAttachmentInput | undefined =
      body.image &&
      typeof body.image.mimeType === "string" &&
      typeof body.image.data === "string"
        ? { mimeType: body.image.mimeType, data: body.image.data }
        : undefined;

    if (!rawMessage.trim() && !image) {
      res.status(400).json({ error: "Please enter a message or attach an image." });
      return;
    }

    if (image && !ALLOWED_IMAGE_MIMES.has(image.mimeType)) {
      res.status(400).json({ error: "Unsupported image format. Please use PNG, JPEG, WebP, or GIF." });
      return;
    }

    if (image && image.data.length > 7_000_000) {
      res.status(400).json({ error: "Image is too large. Please upload an image under 5 MB." });
      return;
    }

    const rawModelConfig = parseModelConfig(body.modelConfig);
    const caller = await verifyRequestCaller(req);
    const isDeveloperCaller = caller?.role === "developer";
    // Regular users cannot redirect server traffic to arbitrary custom model endpoints.
    const modelConfig: RequestModelConfig =
      rawModelConfig.provider === "custom" && isDeveloperCaller
        ? rawModelConfig
        : { provider: "builtin" };
    const fewShotExamples = sanitizeFewShotExamples(body.fewShotExamples);

    if (modelConfig.provider === "custom") {
      let endpointInfo: { chatCompletionsUrl: string; modelName: string; apiKey: string };
      try {
        endpointInfo = resolveCustomEndpoint(modelConfig);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Invalid custom model configuration.",
        });
        return;
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const writeEvent = (payload: Record<string, unknown>) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      try {
        const systemInstruction = buildSystemInstruction(
          language,
          memories,
          mode,
          tier,
          customSkillPrompt,
          fewShotExamples,
          isDeveloperCaller,
        );
        const oaiMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: systemInstruction },
          ...history
            .filter((t) => t && (t.role === "user" || t.role === "assistant") && t.text?.trim())
            .slice(-18)
            .map((t) => ({ role: t.role, content: t.text.trim().slice(0, 6000) })),
          {
            role: "user",
            content:
              rawMessage.trim() ||
              (image ? "Image attached (note: ensure your custom model supports vision inputs)." : ""),
          },
        ];

        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (endpointInfo.apiKey) headers.Authorization = `Bearer ${endpointInfo.apiKey}`;

        const upstream = await fetch(endpointInfo.chatCompletionsUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: endpointInfo.modelName,
            messages: oaiMessages,
            stream: true,
          }),
        });

        if (!upstream.ok) {
          writeEvent({
            type: "error",
            error: `Custom model server returned HTTP ${upstream.status}.`,
          });
          res.end();
          return;
        }

        const ct = upstream.headers.get("content-type") || "";
        if (!ct.includes("text/event-stream") || !upstream.body) {
          const json = (await upstream.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const full = json.choices?.[0]?.message?.content || "";
          if (full) writeEvent({ type: "delta", text: full });
          writeEvent({ type: "done" });
          res.end();
          return;
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) writeEvent({ type: "delta", text: delta });
            } catch {
              // ignore partial frame
            }
          }
        }

        writeEvent({ type: "done" });
        res.end();
      } catch (err) {
        writeEvent({
          type: "error",
          error:
            err instanceof Error
              ? err.message
              : "Could not reach your custom model endpoint.",
        });
        res.end();
      }
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getBuiltInClient();
    } catch {
      res.status(503).json({
        error:
          "The built-in AI engine is not configured on the server. Check your server secrets or switch to a custom model.",
      });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const systemInstruction = buildSystemInstruction(
        language,
        memories,
        mode,
        tier,
        customSkillPrompt,
        fewShotExamples,
        isDeveloperCaller,
      );
      const input = normalizeTurnsToInput(history, rawMessage, image);

      const stream = await ai.interactions.create({
        model: "gemini-helium",
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: tier === "premium" ? "high" : "low",
        },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
          writeEvent({ type: "delta", text: event.delta.text });
        }
      }

      writeEvent({ type: "done" });
      res.end();
    } catch (err: unknown) {
      const errObj = err as { status?: number };
      const message =
        errObj?.status === 403 || errObj?.status === 400
          ? "The AI engine request was rejected. Please verify the server secret configuration."
          : errObj?.status === 429
            ? "Rate limit reached. Please wait a moment and try again."
            : "Unable to complete the response right now. Please try again.";
      writeEvent({ type: "error", error: message });
      res.end();
    }
  });

  // Developer-only real prompt-to-action evaluation for the Model Training Studio
  app.post("/api/assistant/plan-action", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 1200) : "";
    if (!prompt) {
      res.status(400).json({ error: "Please enter a test prompt." });
      return;
    }

    const modelConfig = parseModelConfig(req.body?.modelConfig);
    const fewShotExamples = sanitizeFewShotExamples(req.body?.fewShotExamples);
    const systemInstruction = buildSystemInstruction(
      "bilingual",
      [],
      "general",
      "standard",
      undefined,
      fewShotExamples,
      true,
    );

    const startedAt = Date.now();

    if (modelConfig.provider === "custom") {
      try {
        const { text, modelName } = await callCustomChatCompletion(modelConfig, [
          { role: "system", content: systemInstruction },
          { role: "user", content: prompt },
        ]);
        res.json({
          reply: text,
          modelUsed: `Custom: ${modelName}`,
          latencyMs: Date.now() - startedAt,
        });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : "Custom model test failed.",
        });
      }
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getBuiltInClient();
    } catch {
      res.status(503).json({
        error: "Server AI engine is not configured. Check your server secrets or switch to a custom model.",
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
      });
      res.json({
        reply: interaction.output_text || "",
        modelUsed: "FRIEND AI Engine",
        latencyMs: Date.now() - startedAt,
      });
    } catch {
      res.status(502).json({ error: "Could not evaluate prompt right now. Please try again." });
    }
  });

  // Self-Updating Custom Feature / Skill Builder (Developer-only)
  app.post("/api/assistant/propose-feature", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const goal = typeof req.body?.goal === "string" ? req.body.goal.trim() : "";
    const language = req.body?.language === "hi" ? "hi" : "en";

    if (!goal || goal.length < 4) {
      res.status(400).json({ error: "Please describe the new feature or workflow you want FRIEND AI to create." });
      return;
    }

    const modelConfig = parseModelConfig(req.body?.modelConfig);
    if (modelConfig.provider === "custom") {
      try {
        const promptText = `Return ONLY valid JSON with keys: name, category (Assistant|Productivity|Communication|Security|Social|Devices), description, starterPrompt, systemInstruction, safetyNote, version. User wants a new FRIEND AI skill: "${goal}". Output language: ${language === "hi" ? "Hindi (Devanagari)" : "English"}.`;
        const { text } = await callCustomChatCompletion(modelConfig, [
          { role: "system", content: "Output strict JSON only." },
          { role: "user", content: promptText },
        ]);
        res.json({ skill: extractJsonObject(text) });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : "Failed to design module with custom model.",
        });
      }
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getBuiltInClient();
    } catch {
      res.status(503).json({
        error: "Server AI engine is not configured. Check your server secrets or switch to a custom model.",
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `User wants to add a brand new self-contained feature/skill inside FRIEND AI: "${goal}". Output language for user-facing title and description: ${language === "hi" ? "Hindi (simple Devanagari)" : "English"}. Keep systemInstruction crisp, safe, and practical (never claim unlinked external apps execute silently).`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              category: {
                type: "string",
                enum: ["Assistant", "Productivity", "Communication", "Security", "Social", "Devices"],
              },
              description: { type: "string" },
              starterPrompt: { type: "string" },
              systemInstruction: { type: "string" },
              safetyNote: { type: "string" },
              version: { type: "string" },
            },
            required: [
              "name",
              "category",
              "description",
              "starterPrompt",
              "systemInstruction",
              "safetyNote",
              "version",
            ],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({ skill: parsed });
    } catch {
      res.status(502).json({ error: "Failed to design the new feature module. Please try again." });
    }
  });

  // Real Ephemeral Phone ↔ Laptop Pairing Relay
  app.post("/api/pairing/create", (req: Request, res: Response) => {
    pruneOldRooms();
    const deviceId = typeof req.body?.deviceId === "string" && req.body.deviceId.length <= 64
      ? req.body.deviceId
      : crypto.randomUUID();
    const deviceName = typeof req.body?.deviceName === "string"
      ? req.body.deviceName.trim().slice(0, 60) || "My Device"
      : "My Device";
    const deviceType: "phone" | "laptop" | "web" =
      req.body?.deviceType === "phone" || req.body?.deviceType === "laptop"
        ? req.body.deviceType
        : "web";

    let code = generateRoomCode();
    let guard = 0;
    while (pairingRooms.has(code) && guard < 20) {
      code = generateRoomCode();
      guard++;
    }

    const now = Date.now();
    const room: PairingRoom = {
      code,
      createdAt: now,
      updatedAt: now,
      devices: new Map([
        [deviceId, { id: deviceId, name: deviceName, type: deviceType, lastSeen: now }],
      ]),
      messages: [],
    };
    pairingRooms.set(code, room);

    res.json({
      code,
      deviceId,
      devices: Array.from(room.devices.values()),
      messages: room.messages,
    });
  });

  app.post("/api/pairing/join", (req: Request, res: Response) => {
    pruneOldRooms();
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: "Please enter a valid 6-digit pairing code." });
      return;
    }

    const room = pairingRooms.get(code);
    if (!room) {
      res.status(404).json({ error: "Pairing session not found or expired." });
      return;
    }

    const deviceId = typeof req.body?.deviceId === "string" && req.body.deviceId.length <= 64
      ? req.body.deviceId
      : crypto.randomUUID();
    const deviceName = typeof req.body?.deviceName === "string"
      ? req.body.deviceName.trim().slice(0, 60) || "Paired Device"
      : "Paired Device";
    const deviceType: "phone" | "laptop" | "web" =
      req.body?.deviceType === "phone" || req.body?.deviceType === "laptop"
        ? req.body.deviceType
        : "web";

    const now = Date.now();
    room.devices.set(deviceId, { id: deviceId, name: deviceName, type: deviceType, lastSeen: now });
    room.updatedAt = now;

    res.json({
      code,
      deviceId,
      devices: Array.from(room.devices.values()),
      messages: room.messages,
    });
  });

  app.get("/api/pairing/:code", (req: Request, res: Response) => {
    pruneOldRooms();
    const code = req.params.code;
    const room = pairingRooms.get(code);
    if (!room) {
      res.status(404).json({ error: "Pairing session not found or expired." });
      return;
    }

    const deviceId = typeof req.query.deviceId === "string" ? req.query.deviceId : "";
    if (deviceId && room.devices.has(deviceId)) {
      const existing = room.devices.get(deviceId)!;
      existing.lastSeen = Date.now();
    }

    res.json({
      code,
      devices: Array.from(room.devices.values()),
      messages: room.messages.slice(-50),
    });
  });

  app.post("/api/pairing/:code/send", (req: Request, res: Response) => {
    pruneOldRooms();
    const code = req.params.code;
    const room = pairingRooms.get(code);
    if (!room) {
      res.status(404).json({ error: "Pairing session not found or expired." });
      return;
    }

    const deviceId = typeof req.body?.deviceId === "string" ? req.body.deviceId : "";
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 2000) : "";
    const kind: PairMessage["kind"] =
      req.body?.kind === "link" ||
      req.body?.kind === "command_request" ||
      req.body?.kind === "file_meta"
        ? req.body.kind
        : "note";

    if (!text) {
      res.status(400).json({ error: "Message text cannot be empty." });
      return;
    }

    const sender = room.devices.get(deviceId) ?? {
      id: deviceId || "unknown",
      name: "Connected Device",
      type: "web" as const,
      lastSeen: Date.now(),
    };

    const msg: PairMessage = {
      id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromDeviceId: sender.id,
      fromName: sender.name,
      fromType: sender.type,
      kind,
      text,
      status: "sent",
      createdAt: Date.now(),
    };

    room.messages.push(msg);
    if (room.messages.length > 80) {
      room.messages = room.messages.slice(-80);
    }
    room.updatedAt = Date.now();

    res.json({ message: msg, messages: room.messages });
  });

  app.post("/api/pairing/:code/messages/:msgId/decision", (req: Request, res: Response) => {
    const room = pairingRooms.get(req.params.code);
    if (!room) {
      res.status(404).json({ error: "Pairing session not found." });
      return;
    }
    const target = room.messages.find((m) => m.id === req.params.msgId);
    if (!target) {
      res.status(404).json({ error: "Message not found." });
      return;
    }
    const decision = req.body?.status === "approved" ? "approved" : "dismissed";
    target.status = decision;
    room.updatedAt = Date.now();
    res.json({ message: target, messages: room.messages });
  });

  // V3 Diagnostics (Developer-only read-only runtime health; never exposes secrets)
  app.get("/api/v3/diagnostics", async (req: Request, res: Response) => {
    if (!(await requireDeveloper(req, res))) return;
    const mem = process.memoryUsage();
    res.json({
      apiVersion: "v3.0-dev",
      environment: isProd ? "production-preview" : "isolated-development",
      protectedProductionUntouched: true,
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      memoryHeapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      aiEngineConfigured: Boolean(process.env.GEMINI_API_KEY),
      customModelConfigured: Boolean(process.env.CUSTOM_AI_BASE_URL),
      activePairingRooms: pairingRooms.size,
      timestamp: new Date().toISOString(),
    });
  });

  // V3 Multi-Agent Task Orchestrator & Model Router
  app.post("/api/v3/orchestrate", async (req: Request, res: Response) => {
    const goal = typeof req.body?.goal === "string" ? req.body.goal.trim() : "";
    const route = typeof req.body?.route === "string" ? req.body.route : "balanced";
    const language = req.body?.language === "hi" ? "hi" : "en";

    if (!goal || goal.length < 5) {
      res.status(400).json({ error: "Please enter a clear goal for the multi-agent orchestrator." });
      return;
    }

    const rawModelConfig = parseModelConfig(req.body?.modelConfig);
    const caller = rawModelConfig.provider === "custom" ? await verifyRequestCaller(req) : null;
    const modelConfig: RequestModelConfig =
      rawModelConfig.provider === "custom" && caller?.role === "developer"
        ? rawModelConfig
        : { provider: "builtin" };
    const thinkingLevel = route === "deep" || route === "code" ? "high" : route === "fast" ? "low" : "medium";

    if (modelConfig.provider === "custom") {
      try {
        const promptText = `Return ONLY valid JSON with keys: selectedRoute (string), summary (string), steps (array of {order:int, agent:"Planner"|"Researcher"|"Builder"|"Reviewer"|"Security", task:string, outputExpected:string, requiresApproval:boolean}), safetyChecks (string[]). Goal: "${goal}". Output language: ${language === "hi" ? "Hindi (Devanagari)" : "English"}. Route: ${route}. Include explicit human-approval gates for sensitive actions.`;
        const { text, modelName } = await callCustomChatCompletion(modelConfig, [
          { role: "system", content: "Output strict JSON only." },
          { role: "user", content: promptText },
        ]);
        res.json({
          plan: extractJsonObject(text),
          modelUsed: `Custom: ${modelName}`,
          thinkingLevel,
        });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : "Could not generate plan with custom model.",
        });
      }
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getBuiltInClient();
    } catch {
      res.status(503).json({
        error: "Server AI engine is not configured. Check your server secrets or switch to a custom model.",
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Coordinate a practical multi-agent execution plan for this goal: "${goal}". Output language: ${
          language === "hi" ? "Hindi (Devanagari)" : "English"
        }. Routing profile: ${route}. Include explicit human-approval gates for any sensitive action (file edits, deployments, emails, system commands, or account changes). Never claim external unlinked tools already executed.`,
        store: false,
        generation_config: { thinking_level: thinkingLevel },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              selectedRoute: { type: "string" },
              summary: { type: "string" },
              steps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    order: { type: "integer" },
                    agent: {
                      type: "string",
                      enum: ["Planner", "Researcher", "Builder", "Reviewer", "Security"],
                    },
                    task: { type: "string" },
                    outputExpected: { type: "string" },
                    requiresApproval: { type: "boolean" },
                  },
                  required: ["order", "agent", "task", "outputExpected", "requiresApproval"],
                },
              },
              safetyChecks: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["selectedRoute", "summary", "steps", "safetyChecks"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        plan: parsed,
        modelUsed: "FRIEND AI Engine",
        thinkingLevel,
      });
    } catch {
      res.status(502).json({ error: "Could not generate the multi-agent plan. Please try again." });
    }
  });

  // V3 Document Intelligence & OCR Extraction
  app.post("/api/v3/document-analyze", async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const language = req.body?.language === "hi" ? "hi" : "en";
    const image: ImageAttachmentInput | undefined =
      req.body?.image &&
      typeof req.body.image.mimeType === "string" &&
      typeof req.body.image.data === "string"
        ? { mimeType: req.body.image.mimeType, data: req.body.image.data }
        : undefined;

    if (!rawText && !image) {
      res.status(400).json({ error: "Please upload a document image or paste text to analyze." });
      return;
    }
    if (image && !ALLOWED_IMAGE_MIMES.has(image.mimeType)) {
      res.status(400).json({ error: "Unsupported image format. Use PNG, JPEG, WebP, or GIF." });
      return;
    }
    if (image && image.data.length > 7_000_000) {
      res.status(400).json({ error: "Image is too large. Please keep it under 5 MB." });
      return;
    }

    const rawModelConfig = parseModelConfig(req.body?.modelConfig);
    const caller = rawModelConfig.provider === "custom" ? await verifyRequestCaller(req) : null;
    const modelConfig: RequestModelConfig =
      rawModelConfig.provider === "custom" && caller?.role === "developer"
        ? rawModelConfig
        : { provider: "builtin" };
    if (modelConfig.provider === "custom" && !image) {
      try {
        const promptText = `Return ONLY valid JSON with keys: documentType (string), summary (string), extractedText (string), keyPoints (string[]), actionItems (string[]), amountDetected (number, 0 if none). Language: ${language === "hi" ? "Hindi (Devanagari)" : "English"}. Text:\n${rawText.slice(0, 8000)}`;
        const { text } = await callCustomChatCompletion(modelConfig, [
          { role: "system", content: "Output strict JSON only." },
          { role: "user", content: promptText },
        ]);
        res.json({ analysis: extractJsonObject(text) });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : "Document analysis failed on custom model.",
        });
      }
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getBuiltInClient();
    } catch {
      res.status(503).json({
        error: "Server AI engine is not configured. Check your server secrets or switch to a custom model.",
      });
      return;
    }

    const prompt = `Extract accurate OCR text (if image attached), summarize clearly, identify key points, action items, dates, and any monetary total (numeric only or 0 if none) in ${
      language === "hi" ? "Hindi (Devanagari)" : "English"
    }. ${rawText ? `User text:\n${rawText.slice(0, 8000)}` : ""}`;

    const input = image
      ? [
          { type: "image" as const, mime_type: image.mimeType, data: image.data },
          { type: "text" as const, text: prompt },
        ]
      : prompt;

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              documentType: { type: "string" },
              summary: { type: "string" },
              extractedText: { type: "string" },
              keyPoints: { type: "array", items: { type: "string" } },
              actionItems: { type: "array", items: { type: "string" } },
              amountDetected: { type: "number" },
            },
            required: [
              "documentType",
              "summary",
              "extractedText",
              "keyPoints",
              "actionItems",
              "amountDetected",
            ],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({ analysis: parsed });
    } catch {
      res.status(502).json({ error: "Document analysis failed. Please try again." });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FRIEND AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

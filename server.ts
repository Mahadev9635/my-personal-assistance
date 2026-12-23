import "dotenv/config";
import express, { Request, Response } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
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

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function buildSystemInstruction(
  language: "en" | "hi" | "bilingual",
  memories: MemoryItemInput[],
  mode: string,
): string {
  const languageDirective =
    language === "hi"
      ? "Respond primarily in natural, clear Hindi (Devanagari script), keeping technical terms in English when helpful."
      : language === "en"
        ? "Respond primarily in clear, concise English. If the user writes in Hindi or Hinglish, match their language naturally."
        : "Mirror the user's language naturally across Hindi, Hinglish, and English.";

  const modeDirective =
    mode === "translate"
      ? "Focus on accurate translation between Hindi and English, briefly noting key nuance or tone when useful."
      : mode === "draft"
        ? "Focus on drafting crisp, well-structured emails, replies, or messages ready for the user's review. Never claim an email or message has already been sent."
        : mode === "planner"
          ? "Break requests into clear, numbered, actionable steps with realistic checkpoints. Explicitly flag any action that requires the user's permission."
          : mode === "technical"
            ? "Act as a precise technical companion for PC diagnostics, programming, security, and system design. Always remind the user to review and approve any PowerShell or system command before running it."
            : "Act as FRIEND AI — a calm, grounded, trustworthy personal AI companion.";

  const memorySection =
    memories.length > 0
      ? `\n\nSaved Personal Memory Context (provided by the user for this session — use accurately when relevant, never fabricate missing facts):\n${memories
          .slice(0, 15)
          .map((m, idx) => `${idx + 1}. [${m.category || "Note"}] ${m.title}: ${m.content}`)
          .join("\n")}`
      : "";

  return [
    "You are FRIEND AI — Your Personal AI. Your Digital World.",
    languageDirective,
    modeDirective,
    "Honesty & Safety Principles:",
    "- Never falsely claim that external integrations (Gmail, WhatsApp, Telegram, Google Calendar, Smart Home hardware, CCTV/Guardian, Windows PowerShell execution, Cloud Sync, or Android OTP) are live-connected right now inside this web workspace.",
    "- Be explicit about permission boundaries: desktop/PC commands always require user approval beforehand; Guardian never auto-files police reports from AI predictions; Health Assistant supports organization and preparation only, never medical diagnosis.",
    "- Keep responses structured, warm, practical, and easy to scan without fluff.",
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
    .slice(-16);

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
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/assistant/status", (_req: Request, res: Response) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: "gemini-helium",
      streaming: true,
      multimodal: true,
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

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch {
      res.status(503).json({
        error:
          "Assistant service is not configured. Please check your GEMINI_API_KEY in Settings > Secrets.",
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
      const systemInstruction = buildSystemInstruction(language, memories, mode);
      const input = normalizeTurnsToInput(history, rawMessage, image);

      const stream = await ai.interactions.create({
        model: "gemini-helium",
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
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
      const errObj = err as { status?: number; message?: string };
      const message =
        errObj?.status === 403 || errObj?.status === 400
          ? "The assistant request was rejected. Please verify the API key configuration in Settings > Secrets."
          : errObj?.status === 429
            ? "Rate limit reached. Please wait a moment and try again."
            : "Unable to complete the response right now. Please try again.";
      writeEvent({ type: "error", error: message });
      res.end();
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

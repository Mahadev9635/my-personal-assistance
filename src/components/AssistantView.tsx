import {
  CheckCircle2,
  Image as ImageIcon,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { UI_TEXT } from "../data/translations";
import { OPERATION_BY_NAME, parseFriendActionBlocks } from "../lib/appOperations";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import {
  ChatMessage,
  CustomSkill,
  FriendActionInstance,
  Language,
  MemoryItem,
  ModelProviderConfig,
  NavSection,
  TrainingExample,
} from "../types";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type AssistantMode =
  | "general"
  | "translate"
  | "draft"
  | "planner"
  | "technical"
  | "social"
  | "whatsapp";

interface AssistantViewProps {
  language: Language;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  memories: MemoryItem[];
  customSkills: CustomSkill[];
  pendingPrompt: {
    text: string;
    mode: AssistantMode;
    skillId?: string;
    nonce: number;
  } | null;
  onConsumePendingPrompt: () => void;
  onNavigate: (section: NavSection) => void;
  modelConfig: ModelProviderConfig;
  onChangeModelConfig: (next: ModelProviderConfig) => void;
  isDeveloper: boolean;
  trainingExamples: TrainingExample[];
  onExecuteAction: (action: FriendActionInstance) => { ok: boolean; message: string };
}

const MODE_OPTIONS: Array<{
  id: AssistantMode;
  labelEn: string;
  labelHi: string;
}> = [
  { id: "general", labelEn: "Companion", labelHi: "साथी" },
  { id: "translate", labelEn: "Translate", labelHi: "अनुवाद" },
  { id: "draft", labelEn: "Draft", labelHi: "ड्राफ्ट" },
  { id: "planner", labelEn: "Planner", labelHi: "प्लानर" },
  { id: "technical", labelEn: "Technical", labelHi: "तकनीकी" },
  { id: "social", labelEn: "Social", labelHi: "सोशल" },
  { id: "whatsapp", labelEn: "WhatsApp", labelHi: "WhatsApp" },
];

const QUICK_STARTERS: Record<Language, Array<{ label: string; prompt: string; mode: AssistantMode }>> = {
  en: [
    {
      label: "Explain platform readiness honestly",
      prompt: "Summarize what is live now inside FRIEND AI versus what requires external configuration.",
      mode: "general",
    },
    {
      label: "Translate English to natural Hindi",
      prompt: "Translate into natural Hindi: 'Every Gmail send and PC automation action waits for your approval first.'",
      mode: "translate",
    },
    {
      label: "Draft a calm update email",
      prompt: "Draft a short, professional email updating a collaborator on Windows PC regression testing.",
      mode: "draft",
    },
    {
      label: "Write a WhatsApp Status",
      prompt: "Write a short, warm WhatsApp Status line in Hinglish about building my own personal AI workspace.",
      mode: "whatsapp",
    },
  ],
  hi: [
    {
      label: "आज के काम की योजना बनाएँ",
      prompt: "मेरे लिए Gmail रिव्यू, फ़ोन-लैपटॉप सिंक और Windows टेस्टिंग की सरल दैनिक योजना बनाओ।",
      mode: "planner",
    },
    {
      label: "English से सहज हिंदी अनुवाद",
      prompt: "सहज हिंदी में अनुवाद करो: 'Every Gmail send and PC automation action waits for your approval first.'",
      mode: "translate",
    },
    {
      label: "विनम्र ईमेल ड्राफ्ट लिखें",
      prompt: "एक सहयोगी को प्रोजेक्ट के अपडेट और अगले चरणों के लिए संक्षिप्त ईमेल ड्राफ्ट लिखो।",
      mode: "draft",
    },
    {
      label: "WhatsApp स्टेटस लाइन",
      prompt: "अपना खुद का पर्सनल AI सिस्टम बनाने पर एक अच्छी सी हिंदी/Hinglish WhatsApp स्टेटस लाइन लिखो।",
      mode: "whatsapp",
    },
  ],
};

function formatTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function AssistantView({
  language,
  messages,
  setMessages,
  memories,
  customSkills,
  pendingPrompt,
  onConsumePendingPrompt,
  onNavigate,
  modelConfig,
  onChangeModelConfig,
  isDeveloper,
  trainingExamples,
  onExecuteAction,
}: AssistantViewProps) {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<AssistantMode>("general");
  const [tier, setTier] = useState<"standard" | "premium">("premium");
  const [activeSkillId, setActiveSkillId] = useState<string>("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [imageAttachment, setImageAttachment] = useState<{
    mimeType: string;
    data: string;
    preview: string;
    name: string;
  } | null>(null);
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const activeMemories = memories.filter((m) => m.includeInAssistant);
  const enabledSkills = customSkills.filter((s) => s.enabled);
  const selectedSkill = enabledSkills.find((s) => s.id === activeSkillId) || null;

  useEffect(() => {
    fetch(apiUrl("/api/assistant/status"))
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.configured === "boolean") {
          setBackendConfigured(data.configured);
        }
      })
      .catch(() => setBackendConfigured(null));
  }, []);

  useEffect(() => {
    if (pendingPrompt) {
      setMode(pendingPrompt.mode);
      setInput(pendingPrompt.text);
      if (pendingPrompt.skillId) {
        setActiveSkillId(pendingPrompt.skillId);
      }
      onConsumePendingPrompt();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const speakText = (text: string) => {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 600));
      utterance.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-US";
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis playback failures silently
    }
  };

  const toggleVoiceInput = () => {
    setVoiceNotice(null);
    if (voiceActive) {
      recognitionRef.current?.stop();
      setVoiceActive(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setVoiceNotice(
        language === "hi"
          ? "इस ब्राउज़र में वॉइस डिक्टेशन समर्थित नहीं है। कृपया टाइप करें।"
          : "Voice dictation is not supported in this browser. Please type your message.",
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = language === "hi" ? "hi-IN" : "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => {
        setVoiceActive(false);
        setVoiceNotice(
          language === "hi"
            ? "माइक्रोफ़ोन से ऑडियो नहीं मिल पाया। अनुमति जाँचें।"
            : "Could not capture audio. Please check microphone permissions.",
        );
      };
      recognition.onend = () => {
        setVoiceActive(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setVoiceActive(true);
    } catch {
      setVoiceActive(false);
      setVoiceNotice(
        language === "hi" ? "वॉइस इनपुट शुरू नहीं हो सका।" : "Unable to start voice input.",
      );
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setVoiceNotice(
        language === "hi" ? "कृपया केवल इमेज फ़ाइल चुनें।" : "Please select an image file.",
      );
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setVoiceNotice(
        language === "hi"
          ? "इमेज का आकार 4.5 MB से कम होना चाहिए।"
          : "Please choose an image smaller than 4.5 MB.",
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.split(",")[1] || "";
      if (base64) {
        setImageAttachment({
          mimeType: file.type,
          data: base64,
          preview: result,
          name: file.name,
        });
        setVoiceNotice(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if ((!textToSend && !imageAttachment) || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: textToSend || (language === "hi" ? "इस इमेज का विश्लेषण करो।" : "Analyze this image."),
      imagePreview: imageAttachment?.preview,
      timestamp: formatTime(),
    };

    const assistantId = `asst-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      timestamp: formatTime(),
      tier,
    };

    const historyPayload = messages
      .filter((m) => !m.error && m.text.trim())
      .map((m) => ({ role: m.role, text: m.text }));

    const currentImage = imageAttachment;

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    if (!overrideText) setInput("");
    setImageAttachment(null);
    setVoiceNotice(null);
    setIsStreaming(true);

    let fullReply = "";

    try {
      const idToken = await getCurrentIdToken();
      const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) reqHeaders.Authorization = `Bearer ${idToken}`;

      const activeFewShot = [...trainingExamples]
        .filter((ex) => ex.enabled)
        .sort((a, b) => Number(Boolean(b.isCustom)) - Number(Boolean(a.isCustom)))
        .slice(0, 8)
        .map((ex) => ({
          userPrompt: ex.userPrompt,
          assistantReply: ex.assistantReply,
          action: ex.expectedAction?.action,
          params: ex.expectedAction?.params,
        }));

      const response = await fetch(apiUrl("/api/assistant/chat"), {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          language,
          mode,
          tier,
          modelConfig: isDeveloper ? modelConfig : { provider: "builtin" },
          customSkillPrompt: selectedSkill?.systemInstruction,
          fewShotExamples: activeFewShot,
          memories: activeMemories.map((m) => ({
            title: m.title,
            content: m.content,
            category: m.category,
          })),
          image: currentImage
            ? { mimeType: currentImage.mimeType, data: currentImage.data }
            : undefined,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(
          errJson.error ||
            (language === "hi"
              ? "असिस्टेंट से उत्तर नहीं मिल सका।"
              : "Could not reach the assistant service."),
        );
      }

      if (!response.body) {
        throw new Error("Streaming response unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const chunk of parts) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr);
            if (event.type === "delta" && typeof event.text === "string") {
              fullReply += event.text;
              const visibleReply = fullReply.replace(/```friend-action[\s\S]*?(?:```|$)/gi, "").trim();
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: visibleReply || fullReply } : m,
                ),
              );
            } else if (event.type === "error") {
              throw new Error(event.error || "Assistant error.");
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== "Unexpected end of JSON input") {
              throw parseErr;
            }
          }
        }
      }

      if (!fullReply.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text:
                    language === "hi"
                      ? "इस अनुरोध के लिए कोई उत्तर प्राप्त नहीं हुआ।"
                      : "No response text was returned for this prompt.",
                }
              : m,
          ),
        );
      } else {
        const { cleanText, actions } = parseFriendActionBlocks(fullReply, isDeveloper);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: cleanText || (actions.length > 0 ? (language === "hi" ? "मैंने नीचे यह कार्रवाई तैयार की है। कृपया पुष्टि करें:" : "I prepared the action below. Please review and approve:") : fullReply),
                  actions: actions.length > 0 ? actions : undefined,
                }
              : m,
          ),
        );
        speakText(cleanText || fullReply);
      }
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : language === "hi"
            ? "उत्तर तैयार करने में त्रुटि हुई।"
            : "Something went wrong while generating the response.";
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: errMsg, error: true } : m)),
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const handleClear = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setMessages([]);
    setImageAttachment(null);
    setVoiceNotice(null);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] lg:h-[calc(100vh-116px)] min-h-[520px] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Premium vs Standard Switch */}
          <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
            <button
              type="button"
              onClick={() => setTier("standard")}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                tier === "standard"
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "स्टैंडर्ड" : "Standard"}
            </button>
            <button
              type="button"
              onClick={() => setTier("premium")}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                tier === "premium"
                  ? "bg-[#1E40AF] text-white shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "प्रीमियम मोड" : "Premium Mode"}
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {isDeveloper && (
              <select
                value={modelConfig.provider}
                onChange={(e) =>
                  onChangeModelConfig({
                    ...modelConfig,
                    provider: e.target.value === "custom" ? "custom" : "builtin",
                  })
                }
                aria-label="Active AI model engine"
                className="px-2 py-1 text-xs rounded-md border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] font-medium"
              >
                <option value="builtin">
                  {language === "hi" ? "इंजन: बिल्ट-इन" : "Engine: Built-in"}
                </option>
                <option value="custom">
                  {language === "hi"
                    ? `इंजन: ${modelConfig.customModelName || "कस्टम"}`
                    : `Engine: ${modelConfig.customModelName || "Custom"}`}
                </option>
              </select>
            )}

            <button
              type="button"
              onClick={() => onNavigate("memory")}
              className="text-[#475569] dark:text-[#94A3B8] hover:text-[#1E40AF] whitespace-nowrap tabular-nums"
            >
              {language === "hi"
                ? `मेमोरी: ${activeMemories.length}`
                : `Memory: ${activeMemories.length}`}
            </button>

            <button
              type="button"
              onClick={() => setSpeakReplies((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs font-medium ${
                speakReplies
                  ? "border-[#1E40AF] text-[#1E40AF] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                  : "border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8]"
              }`}
              title={UI_TEXT.speakReplies[language]}
            >
              {speakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8]"
                title={UI_TEXT.clearChat[language]}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto max-w-full">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  mode === opt.id
                    ? "bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA]"
                    : "text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                }`}
              >
                {language === "hi" ? opt.labelHi : opt.labelEn}
              </button>
            ))}
          </div>

          {enabledSkills.length > 0 && (
            <select
              value={activeSkillId}
              onChange={(e) => setActiveSkillId(e.target.value)}
              aria-label="Active custom skill"
              className="px-2.5 py-1 text-xs rounded-md border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            >
              <option value="">{language === "hi" ? "कोई कस्टम स्किल नहीं" : "No custom skill"}</option>
              {enabledSkills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {backendConfigured === false && modelConfig.provider === "builtin" && (
        <div className="px-5 py-2.5 bg-[#FFFBEB] dark:bg-[#451A03]/40 border-b border-[#FDE68A] dark:border-[#78350F] text-xs text-[#92400E] dark:text-[#FCD34D]">
          {language === "hi"
            ? "सर्वर AI इंजन अभी कॉन्फ़िगर नहीं है। सर्वर सीक्रेट्स जाँचें या मॉडल राउटर से अपना कस्टम मॉडल चुनें।"
            : "The built-in server AI engine is not configured yet. Check server secrets or switch to your own custom model in Model Router."}
        </div>
      )}

      {/* Conversation Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-6 space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi"
                  ? "नमस्ते, मैं आपका पर्सनल FRIEND AI हूँ।"
                  : "Hello, I am your personal FRIEND AI."}
              </h2>
              <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                {language === "hi"
                  ? "प्रीमियम डीप मोड में गहरे और विस्तृत उत्तर पाएं। हिंदी, English या Hinglish में बात करें, आवाज़ से बोलें, इमेज जोड़ें या नए फीचर खुद जोड़ने के लिए Self-Update Skills खोलें।"
                  : "Switch between fast Standard and deeper Premium reasoning. Chat in English, Hindi, or Hinglish, use voice input, attach images, or install new custom skills anytime."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {QUICK_STARTERS[language].map((starter, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setMode(starter.mode);
                    void handleSend(starter.prompt);
                  }}
                  className="text-left p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#1E40AF] dark:hover:border-[#60A5FA] bg-[#F8F9FB] dark:bg-[#0B0F17] transition-colors space-y-1.5"
                >
                  <p className="text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                    {MODE_OPTIONS.find((m) => m.id === starter.mode)?.[
                      language === "hi" ? "labelHi" : "labelEn"
                    ]}
                  </p>
                  <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {starter.label}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"} space-y-1`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums px-1">
                    <span>
                      {isUser
                        ? language === "hi"
                          ? "आप"
                          : "You"
                        : msg.tier === "premium"
                          ? "FRIEND AI · Premium"
                          : "FRIEND AI"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? "bg-[#1E40AF] text-white"
                        : msg.error
                          ? "bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#991B1B] text-[#991B1B] dark:text-[#FCA5A5]"
                          : "bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]"
                    }`}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Attached visual input"
                        className="max-h-56 rounded-lg mb-2.5 border border-white/20"
                      />
                    )}
                    {msg.text ||
                      (isStreaming && !isUser
                        ? language === "hi"
                          ? "उत्तर तैयार हो रहा है..."
                          : "Thinking..."
                        : "")}
                  </div>

                  {!isUser && msg.actions && msg.actions.length > 0 && (
                    <div className="w-full max-w-[92%] sm:max-w-[82%] space-y-2 pt-1">
                      {msg.actions.map((act) => {
                        const spec = OPERATION_BY_NAME.get(act.action);
                        const title = spec
                          ? language === "hi"
                            ? spec.labelHi
                            : spec.labelEn
                          : act.action;
                        return (
                          <div
                            key={act.id}
                            className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] space-y-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                                  <ShieldAlert className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                                  <span>{title}</span>
                                </p>
                                <p className="text-[#64748B] dark:text-[#94A3B8]">{act.reason}</p>
                              </div>
                              <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                                {act.action}
                              </span>
                            </div>

                            {Object.keys(act.params).length > 0 && (
                              <pre className="p-2 rounded-lg bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-mono text-[#334155] dark:text-[#CBD5E1] overflow-x-auto">
                                {JSON.stringify(act.params, null, 2)}
                              </pre>
                            )}

                            {act.status === "pending" && (
                              <div className="flex items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const outcome = onExecuteAction(act);
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? {
                                              ...m,
                                              actions: m.actions?.map((a) =>
                                                a.id === act.id
                                                  ? {
                                                      ...a,
                                                      status: outcome.ok ? "executed" : "blocked",
                                                      resultMessage: outcome.message,
                                                    }
                                                  : a,
                                              ),
                                            }
                                          : m,
                                      ),
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white font-medium"
                                >
                                  <Play className="w-3 h-3" />
                                  {language === "hi" ? "अनुमति दें और चलाएँ" : "Approve & Run"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? {
                                              ...m,
                                              actions: m.actions?.map((a) =>
                                                a.id === act.id
                                                  ? {
                                                      ...a,
                                                      status: "cancelled",
                                                      resultMessage:
                                                        language === "hi"
                                                          ? "यूज़र द्वारा रद्द किया गया।"
                                                          : "Cancelled by user.",
                                                    }
                                                  : a,
                                              ),
                                            }
                                          : m,
                                      ),
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] font-medium hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                                >
                                  <XCircle className="w-3 h-3" />
                                  {language === "hi" ? "रद्द करें" : "Cancel"}
                                </button>
                              </div>
                            )}

                            {act.status === "executed" && (
                              <p className="inline-flex items-center gap-1.5 text-[#15803D] dark:text-[#4ADE80] font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {act.resultMessage ||
                                  (language === "hi" ? "सफलतापूर्वक पूरा हुआ।" : "Executed.")}
                              </p>
                            )}

                            {act.status === "cancelled" && (
                              <p className="text-[#64748B] dark:text-[#94A3B8]">
                                {act.resultMessage ||
                                  (language === "hi" ? "रद्द किया गया।" : "Cancelled.")}
                              </p>
                            )}

                            {act.status === "blocked" && (
                              <p className="text-[#B91C1C] dark:text-[#F87171] font-medium">
                                {act.resultMessage ||
                                  (language === "hi" ? "अनुमति नहीं है।" : "Blocked by policy.")}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8F9FB] dark:bg-[#0B0F17] space-y-2">
        {imageAttachment && (
          <div className="max-w-3xl mx-auto flex items-center gap-3 p-2 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
            <img
              src={imageAttachment.preview}
              alt="Selected attachment preview"
              className="w-10 h-10 object-cover rounded"
            />
            <span className="text-xs text-[#475569] dark:text-[#CBD5E1] truncate flex-1">
              {imageAttachment.name}
            </span>
            <button
              type="button"
              onClick={() => setImageAttachment(null)}
              className="p-1 text-[#64748B]"
              aria-label="Remove attachment"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {voiceNotice && (
          <p className="max-w-3xl mx-auto text-xs text-[#B45309] dark:text-[#FBBF24]">
            {voiceNotice}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="max-w-3xl mx-auto flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleImagePick}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#475569] dark:text-[#CBD5E1] shrink-0"
            title={UI_TEXT.attachImage[language]}
            aria-label={UI_TEXT.attachImage[language]}
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-2.5 rounded-lg border shrink-0 ${
              voiceActive
                ? "border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#450A0A]/50 dark:text-[#FCA5A5]"
                : "border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#475569] dark:text-[#CBD5E1]"
            }`}
            title={voiceActive ? UI_TEXT.stopListening[language] : UI_TEXT.voiceInput[language]}
            aria-label={voiceActive ? UI_TEXT.stopListening[language] : UI_TEXT.voiceInput[language]}
          >
            {voiceActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={1}
            placeholder={
              language === "hi"
                ? "हिंदी या English में संदेश लिखें..."
                : "Ask in English, Hindi, or Hinglish..."
            }
            className="flex-1 min-h-[42px] max-h-36 resize-y px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
          />

          <button
            type="submit"
            disabled={isStreaming || (!input.trim() && !imageAttachment)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 h-[42px] text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{UI_TEXT.sendMessage[language]}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

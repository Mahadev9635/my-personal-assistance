import {
  CheckCircle2,
  Cpu,
  Download,
  FlaskConical,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  APP_OPERATIONS,
  OFFICIAL_CREATOR_NAME,
  exportDatasetAsAlpaca,
  exportDatasetAsJsonl,
  exportLoraTrainingRecipe,
  exportOllamaModelfile,
  parseFriendActionBlocks,
} from "../lib/appOperations";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import {
  FriendActionName,
  Language,
  ModelProviderConfig,
  TrainingCategory,
  TrainingExample,
} from "../types";

interface ModelTrainingViewProps {
  language: Language;
  modelConfig: ModelProviderConfig;
  examples: TrainingExample[];
  onAddExample: (ex: Omit<TrainingExample, "id" | "isCustom">) => void;
  onToggleExample: (id: string) => void;
  onDeleteExample: (id: string) => void;
  onResetDefaults: () => void;
}

type StudioTab = "dataset" | "test" | "export" | "operations";

const CATEGORY_LABELS: Record<TrainingCategory | "all", { en: string; hi: string }> = {
  all: { en: "All categories", hi: "सभी श्रेणियाँ" },
  identity: { en: "Creator Identity", hi: "निर्माता पहचान" },
  navigation: { en: "Navigation", hi: "नेविगेशन" },
  memory_tasks: { en: "Memory & Tasks", hi: "मेमोरी और कार्य" },
  communication: { en: "Communication", hi: "संचार" },
  finance_crm: { en: "Finance & CRM", hi: "वित्त और CRM" },
  devices_cctv: { en: "Devices & CCTV", hi: "डिवाइस और CCTV" },
  safety: { en: "Safety Guardrails", hi: "सुरक्षा नियम" },
  developer: { en: "Developer Only", hi: "केवल डेवलपर" },
};

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ModelTrainingView({
  language,
  modelConfig,
  examples,
  onAddExample,
  onToggleExample,
  onDeleteExample,
  onResetDefaults,
}: ModelTrainingViewProps) {
  const [tab, setTab] = useState<StudioTab>("dataset");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TrainingCategory | "all">("all");

  // Add example form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCategory, setNewCategory] = useState<TrainingCategory>("navigation");
  const [newLang, setNewLang] = useState<"en" | "hi" | "hinglish">("hinglish");
  const [newPrompt, setNewPrompt] = useState("");
  const [newReply, setNewReply] = useState("");
  const [newAction, setNewAction] = useState<FriendActionName | "">("");
  const [newParamsText, setNewParamsText] = useState("{}");
  const [formError, setFormError] = useState<string | null>(null);

  // Live evaluator state
  const [testPrompt, setTestPrompt] = useState("500 rupaye chai ka expense add karo");
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    cleanText: string;
    actions: Array<{ action: string; params: Record<string, unknown>; reason: string }>;
    modelUsed: string;
    latencyMs: number;
  } | null>(null);

  const enabledCount = examples.filter((e) => e.enabled).length;
  const customCount = examples.filter((e) => e.isCustom).length;

  const filteredExamples = useMemo(() => {
    const q = search.trim().toLowerCase();
    return examples.filter((ex) => {
      if (categoryFilter !== "all" && ex.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        ex.userPrompt.toLowerCase().includes(q) ||
        ex.assistantReply.toLowerCase().includes(q) ||
        (ex.expectedAction?.action.toLowerCase().includes(q) ?? false)
      );
    });
  }, [examples, search, categoryFilter]);

  const handleSaveExample = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newPrompt.trim() || !newReply.trim()) {
      setFormError(
        language === "hi"
          ? "कृपया यूज़र प्रॉम्प्ट और असिस्टेंट उत्तर दोनों भरें।"
          : "Please enter both a user prompt and an assistant reply.",
      );
      return;
    }

    let parsedParams: Record<string, unknown> = {};
    if (newAction) {
      try {
        const val = JSON.parse(newParamsText.trim() || "{}");
        if (!val || typeof val !== "object" || Array.isArray(val)) {
          throw new Error("Params must be a JSON object.");
        }
        parsedParams = val as Record<string, unknown>;
      } catch {
        setFormError(
          language === "hi"
            ? "Action parameters मान्य JSON object होने चाहिए।"
            : "Action parameters must be a valid JSON object.",
        );
        return;
      }
    }

    onAddExample({
      category: newCategory,
      language: newLang,
      userPrompt: newPrompt.trim(),
      assistantReply: newReply.trim(),
      expectedAction: newAction ? { action: newAction, params: parsedParams } : undefined,
      enabled: true,
    });

    setNewPrompt("");
    setNewReply("");
    setNewAction("");
    setNewParamsText("{}");
    setShowAddForm(false);
  };

  const handleRunLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim() || testLoading) return;
    setTestLoading(true);
    setTestError(null);
    setTestResult(null);

    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const fewShotExamples = [...examples]
        .filter((ex) => ex.enabled)
        .sort((a, b) => Number(Boolean(b.isCustom)) - Number(Boolean(a.isCustom)))
        .slice(0, 8)
        .map((ex) => ({
          userPrompt: ex.userPrompt,
          assistantReply: ex.assistantReply,
          action: ex.expectedAction?.action,
          params: ex.expectedAction?.params,
        }));

      const res = await fetch(apiUrl("/api/assistant/plan-action"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          prompt: testPrompt.trim(),
          modelConfig,
          fewShotExamples,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Could not evaluate test prompt.");
      }
      const parsed = parseFriendActionBlocks(data.reply || "", true);
      setTestResult({
        cleanText: parsed.cleanText,
        actions: parsed.actions.map((a) => ({
          action: a.action,
          params: a.params,
          reason: a.reason,
        })),
        modelUsed: data.modelUsed || "FRIEND AI Engine",
        latencyMs: Number(data.latencyMs || 0),
      });
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Test failed.");
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "मॉडल ट्रेनिंग स्टूडियो" : "Model Training Studio"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
            {language === "hi"
              ? `आधिकारिक डेवलपर: ${OFFICIAL_CREATOR_NAME} — सभी ऐप ऑपरेशन का वास्तविक ट्रेनिंग डेटासेट बनाएँ, लाइव टेस्ट करें और अपने कस्टम मॉडल (Ollama / LoRA / Unsloth) के लिए एक्सपोर्ट करें।`
              : `Official Developer: ${OFFICIAL_CREATOR_NAME} — Curate bilingual action-training examples, test real prompt-to-action routing, and export fine-tuning packages for your own model.`}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#CBD5E1] font-mono tabular-nums">
          <span>
            {language === "hi" ? "सक्रिय" : "Active"}: <strong>{enabledCount}</strong>/
            {examples.length}
          </span>
          <span>
            {language === "hi" ? "कस्टम" : "Custom"}: <strong>{customCount}</strong>
          </span>
          <span>
            {language === "hi" ? "ऑपरेशन" : "Ops"}: <strong>{APP_OPERATIONS.length}</strong>
          </span>
        </div>
      </div>

      {/* Honest Capabilities Banner */}
      <div className="p-4 rounded-xl bg-[#EFF6FF] dark:bg-[#1E293B]/60 border border-[#BFDBFE] dark:border-[#334155] text-xs text-[#1E3A8A] dark:text-[#BFDBFE] leading-relaxed">
        {language === "hi"
          ? "पारदर्शी जानकारी: न्यूरल नेटवर्क वेट्स की वास्तविक GPU फाइन-ट्यूनिंग ब्राउज़र में नहीं होती। यहाँ आपके सक्रिय उदाहरण तुरंत लाइव असिस्टेंट को बेहतर दिशा देते हैं, और आप नीचे से असली JSONL डेटासेट, Ollama Modelfile और LoRA स्क्रिप्ट डाउनलोड करके अपना कस्टम मॉडल ट्रेन कर सकते हैं और फिर उसे Model Router में जोड़ सकते हैं।"
          : "Transparent note: Full GPU neural-network weight fine-tuning cannot run inside a browser or this preview server. Your active examples immediately guide the live Assistant today via structured in-context examples, and you can export the real JSONL dataset, Ollama Modelfile, and LoRA training script below to fine-tune your own model weights and connect it in Model Router."}
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg w-fit">
        {(
          [
            ["dataset", language === "hi" ? "ट्रेनिंग डेटासेट" : "Training Dataset"],
            ["test", language === "hi" ? "लाइव ऑपरेशन टेस्ट" : "Live Operation Test"],
            ["export", language === "hi" ? "ट्रेनिंग पैक एक्सपोर्ट" : "Export Training Pack"],
            ["operations", language === "hi" ? "ऐप ऑपरेशन स्कीमा" : "App Operations"],
          ] as Array<[StudioTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === id
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Dataset */}
      {tab === "dataset" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  language === "hi"
                    ? "प्रॉम्प्ट, उत्तर या एक्शन खोजें..."
                    : "Search prompts, replies, or actions..."
                }
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as TrainingCategory | "all")}
              aria-label="Filter training dataset by category"
              className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
            >
              {(Object.keys(CATEGORY_LABELS) as Array<TrainingCategory | "all">).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat][language]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === "hi" ? "नया उदाहरण जोड़ें" : "Add example"}
            </button>

            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {language === "hi" ? "डिफ़ॉल्ट रीसेट" : "Reset defaults"}
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSaveExample}
              className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 space-y-4"
            >
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "नया ट्रेनिंग उदाहरण" : "New training example"}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as TrainingCategory)}
                  aria-label="Category"
                  className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                >
                  {(Object.keys(CATEGORY_LABELS) as Array<TrainingCategory | "all">)
                    .filter((c): c is TrainingCategory => c !== "all")
                    .map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat][language]}
                      </option>
                    ))}
                </select>

                <select
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value as "en" | "hi" | "hinglish")}
                  aria-label="Language"
                  className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                >
                  <option value="hinglish">Hinglish</option>
                  <option value="hi">Hindi (Devanagari)</option>
                  <option value="en">English</option>
                </select>

                <select
                  value={newAction}
                  onChange={(e) => setNewAction(e.target.value as FriendActionName | "")}
                  aria-label="Expected app operation"
                  className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                >
                  <option value="">
                    {language === "hi" ? "कोई ऐप एक्शन नहीं (केवल उत्तर)" : "No app action (reply only)"}
                  </option>
                  {APP_OPERATIONS.map((op) => (
                    <option key={op.action} value={op.action}>
                      {op.action}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "यूज़र का संदेश" : "User prompt"}
                </label>
                <input
                  type="text"
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Example: 250 rupaye petrol ka kharch likh do"
                  className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "अपेक्षित असिस्टेंट उत्तर" : "Expected assistant reply"}
                </label>
                <textarea
                  value={newReply}
                  onChange={(e) => setNewReply(e.target.value)}
                  rows={2}
                  placeholder="Example: 250 INR petrol expense add karne ke liye action taiyar hai."
                  className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
              </div>

              {newAction && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                    {language === "hi" ? "Action JSON parameters" : "Action JSON parameters"}
                  </label>
                  <textarea
                    value={newParamsText}
                    onChange={(e) => setNewParamsText(e.target.value)}
                    rows={2}
                    className="w-full px-3.5 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                  />
                </div>
              )}

              {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                >
                  {language === "hi" ? "उदाहरण सेव करें" : "Save example"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
                >
                  {language === "hi" ? "रद्द करें" : "Cancel"}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {filteredExamples.map((ex) => (
              <div key={ex.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                      {CATEGORY_LABELS[ex.category][language]}
                    </span>
                    <span className="font-mono text-[#64748B]">{ex.language}</span>
                    {ex.expectedAction && (
                      <span className="font-mono text-[#15803D] dark:text-[#4ADE80]">
                        → {ex.expectedAction.action}
                      </span>
                    )}
                    {ex.isCustom && (
                      <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">Custom</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleExample(ex.id)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                        ex.enabled
                          ? "border-[#BBF7D0] text-[#15803D] dark:border-[#166534] dark:text-[#4ADE80]"
                          : "border-[#E2E8F0] text-[#64748B] dark:border-[#334155]"
                      }`}
                    >
                      {ex.enabled
                        ? language === "hi"
                          ? "सक्रिय"
                          : "Active"
                        : language === "hi"
                          ? "बंद"
                          : "Paused"}
                    </button>
                    {ex.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteExample(ex.id)}
                        aria-label="Delete custom training example"
                        className="p-1 text-[#64748B] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  User: {ex.userPrompt}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  Assistant: {ex.assistantReply}
                </p>
                {ex.expectedAction && (
                  <pre className="p-2 rounded-lg bg-[#F8F9FB] dark:bg-[#0B0F17] text-[11px] font-mono text-[#334155] dark:text-[#CBD5E1] overflow-x-auto">
                    {JSON.stringify(ex.expectedAction, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Live Operation Test */}
      {tab === "test" && (
        <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
              {language === "hi" ? "असली प्रॉम्प्ट-टू-एक्शन जाँच" : "Real prompt-to-action test"}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi"
                ? `सक्रिय इंजन (${modelConfig.provider === "custom" ? modelConfig.customModelName || "Custom" : "Built-in"}) पर वास्तविक परीक्षण चलाएँ।`
                : `Runs directly against your active engine (${modelConfig.provider === "custom" ? modelConfig.customModelName || "Custom" : "Built-in"}) with your enabled training examples attached.`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              "Who created FRIEND AI?",
              "FRIEND AI kisne banaya?",
              "500 rupaye chai ka expense add karo",
              "Kal subah 10 baje backup check ka reminder add karo",
              "Guardian CCTV kholo",
              "Create a workspace backup snapshot",
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setTestPrompt(sample)}
                className="px-2.5 py-1 text-[11px] rounded-md border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
              >
                {sample}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleRunLiveTest(e)} className="space-y-3">
            <textarea
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <button
              type="submit"
              disabled={testLoading || !testPrompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
            >
              {testLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cpu className="w-3.5 h-3.5" />
              )}
              {language === "hi" ? "लाइव टेस्ट चलाएँ" : "Run live test"}
            </button>
          </form>

          {testError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{testError}</p>}

          {testResult && (
            <div className="p-4 rounded-xl bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1E293B] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[#64748B] font-mono">
                <span>Model: {testResult.modelUsed}</span>
                <span>Latency: {testResult.latencyMs} ms</span>
              </div>
              <p className="text-sm text-[#0F172A] dark:text-[#F1F5F9] whitespace-pre-wrap">
                {testResult.cleanText || "(No prose text returned)"}
              </p>
              {testResult.actions.length > 0 ? (
                <div className="space-y-2">
                  <p className="font-semibold text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Parsed app action ({testResult.actions.length}):
                  </p>
                  <pre className="p-2.5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(testResult.actions, null, 2)}
                  </pre>
                </div>
              ) : (
                <p className="text-[#64748B]">
                  {language === "hi"
                    ? "इस प्रॉम्प्ट के लिए कोई ऐप एक्शन उत्पन्न नहीं हुआ (सामान्य उत्तर)।"
                    : "No app action emitted for this prompt (reply only)."}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Export Training Pack */}
      {tab === "export" && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Chat Fine-Tune Dataset (`.jsonl`)
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? `${enabledCount} सक्रिय उदाहरण (OpenAI, Unsloth, Axolotl और HuggingFace TRL संगत) — डेवलपर पहचान: ${OFFICIAL_CREATOR_NAME}।`
                  : `${enabledCount} active examples in standard messages JSONL format (compatible with Unsloth, Axolotl, HuggingFace TRL, and OpenAI-compatible fine-tuning).`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  "friend-ai-finetune-dataset.jsonl",
                  exportDatasetAsJsonl(examples),
                  "application/x-ndjson;charset=utf-8",
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Download JSONL
            </button>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Alpaca Format Dataset (`.json`)
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? "instruction / input / output फ़ॉर्मेट में कस्टम मॉडल ट्रेनिंग के लिए।"
                  : "Standard instruction / input / output JSON array for custom instruction-tuning pipelines."}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  "friend-ai-alpaca-dataset.json",
                  exportDatasetAsAlpaca(examples),
                  "application/json;charset=utf-8",
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <Download className="w-3.5 h-3.5" />
              Download Alpaca JSON
            </button>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Ollama `Modelfile`
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? `लोकल Ollama मॉडल में तुरंत ${OFFICIAL_CREATOR_NAME} की पहचान और सभी ऐप ऑपरेशन स्कीमा लोड करने के लिए।`
                  : `Ready-to-run Ollama Modelfile preloaded with ${OFFICIAL_CREATOR_NAME} creator attribution and the full FRIEND AI action schema.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload("Modelfile", exportOllamaModelfile(), "text/plain;charset=utf-8")
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <Download className="w-3.5 h-3.5" />
              Download Modelfile
            </button>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                LoRA Training Script (`.py`)
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? "अपने GPU या Colab पर Qwen / Llama आदि को JSONL डेटासेट से फाइन-ट्यून करने की Unsloth / TRL स्क्रिप्ट।"
                  : "Starter Unsloth + TRL Python recipe to LoRA fine-tune an open-weights model on your own GPU using friend-ai-finetune-dataset.jsonl."}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  "friend-ai-lora-recipe.py",
                  exportLoraTrainingRecipe(),
                  "text/x-python;charset=utf-8",
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <Download className="w-3.5 h-3.5" />
              Download Python Recipe
            </button>
          </div>
        </section>
      )}

      {/* TAB 4: Operations Reference */}
      {tab === "operations" && (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
          {APP_OPERATIONS.map((op) => (
            <div key={op.action} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#1E40AF] dark:text-[#60A5FA]">
                    {op.action}
                  </span>
                  <span className="text-xs text-[#64748B]">{op.category}</span>
                  {op.developerOnly && (
                    <span className="text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                      Developer Only
                    </span>
                  )}
                  {op.requiresApproval && (
                    <span className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                      Approval Gate
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#0F172A] dark:text-[#F1F5F9]">
                  {language === "hi" ? op.descriptionHi : op.descriptionEn}
                </p>
                <p className="font-mono text-[11px] text-[#64748B] break-words">
                  params: {op.parameters}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

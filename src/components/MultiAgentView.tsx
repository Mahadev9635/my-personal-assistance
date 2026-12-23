import { CheckCircle2, Loader2, Plus, ShieldAlert, Workflow } from "lucide-react";
import { useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import { Language, ModelProviderConfig } from "../types";

interface AgentStep {
  order: number;
  agent: "Planner" | "Researcher" | "Builder" | "Reviewer" | "Security";
  task: string;
  outputExpected: string;
  requiresApproval: boolean;
}

interface OrchestrationPlan {
  selectedRoute: string;
  summary: string;
  steps: AgentStep[];
  safetyChecks: string[];
}

interface MultiAgentViewProps {
  language: Language;
  isDeveloper: boolean;
  modelConfig: ModelProviderConfig;
  onChangeModelConfig: (next: ModelProviderConfig) => void;
  onAddTaskFromStep: (title: string, priority: "Normal" | "Important") => void;
}

const ROUTES = [
  { id: "fast", labelEn: "Fast", labelHi: "तेज़", note: "Low thinking latency" },
  { id: "balanced", labelEn: "Balanced", labelHi: "संतुलित", note: "Everyday multi-step planning" },
  { id: "deep", labelEn: "Deep Reasoning", labelHi: "गहरा तर्क", note: "High thinking depth" },
  { id: "code", labelEn: "Coding & DevOps", labelHi: "कोडिंग और DevOps", note: "Architecture & testing" },
  { id: "research", labelEn: "Research Synthesis", labelHi: "रिसर्च योजना", note: "Structured investigation" },
];

export function MultiAgentView({
  language,
  isDeveloper,
  modelConfig,
  onChangeModelConfig,
  onAddTaskFromStep,
}: MultiAgentViewProps) {
  const [goal, setGoal] = useState("");
  const [route, setRoute] = useState("balanced");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testState, setTestState] = useState<{
    loading: boolean;
    ok?: boolean;
    message?: string;
  }>({ loading: false });
  const [result, setResult] = useState<{
    plan: OrchestrationPlan;
    modelUsed: string;
    thinkingLevel: string;
  } | null>(null);
  const [addedOrders, setAddedOrders] = useState<number[]>([]);

  const handleTestModel = async () => {
    setTestState({ loading: true });
    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/assistant/test-model"), {
        method: "POST",
        headers,
        body: JSON.stringify({ modelConfig }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setTestState({
          loading: false,
          ok: false,
          message: data?.error || "Could not verify the selected model engine.",
        });
        return;
      }
      setTestState({ loading: false, ok: true, message: data.detail || "Connected." });
    } catch {
      setTestState({
        loading: false,
        ok: false,
        message: "Server unreachable while testing the model engine.",
      });
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goal.trim().length < 5 || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setAddedOrders([]);

    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/v3/orchestrate"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          goal: goal.trim(),
          route,
          language,
          modelConfig: isDeveloper ? modelConfig : { provider: "builtin" },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Orchestration failed.");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate plan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "मॉडल राउटर और मल्टी-एजेंट ऑर्केस्ट्रेटर"
            : "AI model router & multi-agent coordinator"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
          {language === "hi"
            ? "बिल्ट-इन इंजन या अपना खुद का कस्टम मॉडल चुनें — और जटिल लक्ष्यों को Planner, Researcher, Builder, Reviewer और Security चरणों में बाँटें।"
            : "Choose the built-in server engine or connect your own custom OpenAI-compatible model, then route goals across Planner, Researcher, Builder, Reviewer, and Security roles."}
        </p>
      </div>

      {/* Pluggable Model Engine Adapter (Developer Only) */}
      {isDeveloper && (
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "मॉडल इंजन चयन" : "Active AI model engine"}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {language === "hi"
                ? "कोई भी OpenAI-compatible मॉडल (अपना मॉडल, Ollama, vLLM, OpenRouter आदि) इस्तेमाल करें।"
                : "Bring your own custom model or any OpenAI-compatible server without locking into a single provider."}
            </p>
          </div>

          <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
            <button
              type="button"
              onClick={() => {
                onChangeModelConfig({ ...modelConfig, provider: "builtin" });
                setTestState({ loading: false });
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                modelConfig.provider === "builtin"
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "बिल्ट-इन इंजन" : "Built-in Engine"}
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeModelConfig({ ...modelConfig, provider: "custom" });
                setTestState({ loading: false });
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                modelConfig.provider === "custom"
                  ? "bg-[#1E40AF] text-white shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "कस्टम / अपना मॉडल" : "Custom / My Model"}
            </button>
          </div>
        </div>

        {modelConfig.provider === "custom" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                {language === "hi" ? "मॉडल का नाम" : "Model name / ID"}
              </label>
              <input
                type="text"
                value={modelConfig.customModelName}
                onChange={(e) =>
                  onChangeModelConfig({ ...modelConfig, customModelName: e.target.value })
                }
                placeholder="my-custom-model / llama3.2 / qwen2.5"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                {language === "hi"
                  ? "HTTPS एंडपॉइंट URL (वैकल्पिक — खाली रखने पर सर्वर का CUSTOM_AI_BASE_URL)"
                  : "HTTPS endpoint URL (optional — defaults to server CUSTOM_AI_BASE_URL)"}
              </label>
              <input
                type="url"
                value={modelConfig.customEndpointUrl}
                onChange={(e) =>
                  onChangeModelConfig({ ...modelConfig, customEndpointUrl: e.target.value })
                }
                placeholder="https://your-model-server.example.com/v1"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
            </div>

            <p className="md:col-span-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi"
                ? "सुरक्षा के लिए कोई भी API कुंजी ब्राउज़र में नहीं ली जाती — अपने सर्वर के CUSTOM_AI_API_KEY env variable में रखें। लोकल Ollama/vLLM के लिए अपने खुद के सर्वर पर CUSTOM_AI_BASE_URL सेट करें।"
                : "For security, API keys are never entered in the browser — store your provider key in the server environment variable CUSTOM_AI_API_KEY (and CUSTOM_AI_BASE_URL for local Ollama/vLLM servers)."}
            </p>
          </div>
        ) : (
          <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
            {language === "hi"
              ? "FRIEND AI का डिफ़ॉल्ट सर्वर इंजन सक्रिय है (स्ट्रीमिंग, मल्टीमोडल और डीप रीजनिंग सपोर्ट)। आप कभी भी ऊपर से अपना कस्टम मॉडल चुन सकते हैं।"
              : "Using the default server-side FRIEND AI Engine with streaming, multimodal analysis, and adjustable reasoning depth. Switch to Custom / My Model anytime."}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleTestModel()}
            disabled={testState.loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            {testState.loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {language === "hi" ? "मॉडल कनेक्शन जाँचें" : "Test engine"}
          </button>

          {testState.message && (
            <span
              className={`text-xs ${
                testState.ok
                  ? "text-[#15803D] dark:text-[#4ADE80]"
                  : "text-[#B91C1C] dark:text-[#F87171]"
              }`}
            >
              {testState.message}
            </span>
          )}
        </div>
      </section>
      )}

      {/* Orchestration Form */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
        <form onSubmit={(e) => void handleRun(e)} className="space-y-4">
          <div className="flex flex-wrap gap-1.5 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg w-fit">
            {ROUTES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoute(r.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  route === r.id
                    ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                    : "text-[#64748B]"
                }`}
              >
                {language === "hi" ? r.labelHi : r.labelEn}
              </button>
            ))}
          </div>

          <textarea
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            rows={3}
            placeholder={
              language === "hi"
                ? "उदाहरण: Android ऐप और Windows बैकएंड के बीच सुरक्षित फ़ाइल सिंक की जाँच और रिलीज़ योजना बनाएँ..."
                : "Example: Design a safe rollout and rollback plan to enable encrypted cross-device file sync between Windows and Android..."
            }
            className="w-full px-4 py-3 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
          />

          <button
            type="submit"
            disabled={loading || goal.trim().length < 5}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Workflow className="w-4 h-4" />}
            {language === "hi" ? "मल्टी-एजेंट योजना बनाएँ" : "Generate coordinated plan"}
          </button>
        </form>

        {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}
      </section>

      {result && (
        <section className="space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] font-mono">
              <span>Route: {result.plan.selectedRoute}</span>
              <span>Model: {result.modelUsed} · thinking: {result.thinkingLevel}</span>
            </div>
            <p className="text-sm text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">
              {result.plan.summary}
            </p>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {result.plan.steps.map((step) => {
              const added = addedOrders.includes(step.order);
              return (
                <div key={step.order} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                        Step {step.order} · {step.agent}
                      </span>
                      {step.requiresApproval && (
                        <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#FBBF24] font-medium">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Approval gate
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                      {step.task}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Expected output: {step.outputExpected}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={added}
                    onClick={() => {
                      onAddTaskFromStep(
                        `[${step.agent}] ${step.task}`,
                        step.requiresApproval ? "Important" : "Normal",
                      );
                      setAddedOrders((prev) => [...prev, step.order]);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {added ? "Added" : "Add to Tasks"}
                  </button>
                </div>
              );
            })}
          </div>

          {result.plan.safetyChecks.length > 0 && (
            <div className="p-5 bg-[#FFFBEB] dark:bg-[#451A03]/30 border border-[#FDE68A] dark:border-[#78350F] rounded-xl space-y-2">
              <h3 className="text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
                Safety & Release Checks
              </h3>
              <ul className="space-y-1 text-xs text-[#78350F] dark:text-[#FDE68A]">
                {result.plan.safetyChecks.map((check, i) => (
                  <li key={i}>• {check}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

import { Loader2, Play, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import { CustomSkill, Language, ModelProviderConfig } from "../types";

interface SelfUpdateSkillsViewProps {
  language: Language;
  modelConfig: ModelProviderConfig;
  skills: CustomSkill[];
  onInstallSkill: (skill: Omit<CustomSkill, "id" | "installedAt" | "enabled">) => void;
  onToggleSkill: (id: string) => void;
  onDeleteSkill: (id: string) => void;
  onRunSkill: (skill: CustomSkill) => void;
}

const IDEAS = {
  en: [
    "Personal expense & budget coach in Hindi/English",
    "Daily interview preparation & quiz trainer",
    "Client invoice & payment follow-up drafter",
    "Smart reading notes & key takeaways extractor",
  ],
  hi: [
    "दैनिक खर्च और बजट सलाहकार",
    "प्रतियोगी परीक्षा और इंटरव्यू प्रैक्टिस कोच",
    "बिज़नेस फ़ॉलो-अप और पेमेंट रिमाइंडर लेखक",
    "लंबे लेख और नोट्स का त्वरित सार निर्माता",
  ],
};

export function SelfUpdateSkillsView({
  language,
  modelConfig,
  skills,
  onInstallSkill,
  onToggleSkill,
  onDeleteSkill,
  onRunSkill,
}: SelfUpdateSkillsViewProps) {
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleBuildFeature = async (overrideGoal?: string) => {
    const text = (overrideGoal ?? goal).trim();
    if (text.length < 4 || loading) return;

    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/assistant/propose-feature"), {
        method: "POST",
        headers,
        body: JSON.stringify({ goal: text, language, modelConfig }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Could not create feature module.");
      }
      if (!data?.skill?.name) {
        throw new Error("Incomplete feature proposal received.");
      }
      onInstallSkill({
        name: data.skill.name,
        category: data.skill.category || "Assistant",
        description: data.skill.description || "",
        starterPrompt: data.skill.starterPrompt || text,
        systemInstruction: data.skill.systemInstruction || "",
        safetyNote: data.skill.safetyNote || "",
        version: data.skill.version || "1.0",
      });
      setGoal("");
      setSuccessMsg(
        language === "hi"
          ? `"${data.skill.name}" सफलतापूर्वक FRIEND AI में जुड़ गया!`
          : `Installed "${data.skill.name}" into your FRIEND AI workspace.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === "hi"
            ? "नया फीचर जोड़ने में समस्या आई।"
            : "Failed to build the new skill.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "सेल्फ-अपडेट स्किल्स और नए फीचर"
            : "Self-updating skills studio"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
          {language === "hi"
            ? "किसी बाहरी प्लेटफ़ॉर्म पर निर्भर रहे बिना, जो नया फीचर या वर्कफ़्लो चाहिए उसे लिखें — FRIEND AI खुद उसका स्किल मॉड्यूल तैयार कर इस ऐप में जोड़ देगा।"
            : "Extend FRIEND AI directly without waiting on external plugins or third-party marketplaces. Describe any workflow you need, and FRIEND AI designs and installs a reusable skill right inside your Assistant."}
        </p>
      </div>

      {/* Generator Card */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleBuildFeature();
          }}
          className="space-y-3"
        >
          <label className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] block">
            {language === "hi"
              ? "कौन-सा नया फीचर जोड़ना चाहते हैं?"
              : "What new capability should FRIEND AI build & add?"}
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={
                language === "hi"
                  ? "उदाहरण: रोज़ सुबह का हिंदी-English बिज़नेस प्लानिंग कोच..."
                  : "Example: Weekly goal reviewer and habit accountability coach..."
              }
              className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <button
              type="submit"
              disabled={loading || goal.trim().length < 4}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {language === "hi" ? "फीचर बनाएँ और जोड़ें" : "Build & Install"}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "त्वरित विचार:" : "Quick ideas:"}
          </span>
          {IDEAS[language].map((idea, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => void handleBuildFeature(idea)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:border-[#1E40AF] dark:hover:border-[#60A5FA] transition-colors"
            >
              {idea}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>
        )}
        {successMsg && (
          <p className="text-xs text-[#15803D] dark:text-[#4ADE80] font-medium">{successMsg}</p>
        )}
      </section>

      {/* Installed Skills */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
          {language === "hi"
            ? `इंस्टॉल की गई स्किल्स (${skills.length})`
            : `Installed skills (${skills.length})`}
        </h2>

        {skills.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl text-sm text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi"
              ? "अभी कोई कस्टम स्किल इंस्टॉल नहीं है। ऊपर अपनी ज़रूरत लिखकर पहला फीचर जोड़ें।"
              : "No custom skills installed yet. Describe a workflow above to build your first self-installed module."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {skills.map((skill) => (
              <div
                key={skill.id}
                className="p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#1E40AF] dark:text-[#60A5FA]">
                      {skill.category} · v{skill.version}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleSkill(skill.id)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                        skill.enabled
                          ? "border-[#15803D] text-[#15803D] dark:border-[#4ADE80] dark:text-[#4ADE80]"
                          : "border-[#E2E8F0] dark:border-[#334155] text-[#64748B]"
                      }`}
                    >
                      {skill.enabled
                        ? language === "hi"
                          ? "सक्रिय"
                          : "Enabled"
                        : language === "hi"
                          ? "बंद"
                          : "Paused"}
                    </button>
                  </div>

                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {skill.name}
                  </h3>
                  <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                    {skill.description}
                  </p>

                  {skill.safetyNote && (
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] inline-flex items-start gap-1.5 pt-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#15803D] dark:text-[#4ADE80]" />
                      <span>{skill.safetyNote}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                  <button
                    type="button"
                    onClick={() => onRunSkill(skill)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    <Play className="w-3 h-3" />
                    {language === "hi" ? "असिस्टेंट में चलाएँ" : "Launch in Assistant"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSkill(skill.id)}
                    aria-label="Remove skill"
                    className="p-2 text-[#94A3B8] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

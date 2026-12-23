import { Download, LayoutGrid, List, Search, ShieldAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { FRIEND_FEATURES, STATUS_META } from "../data/friendAiData";
import { UI_TEXT } from "../data/translations";
import { FeatureCategory, FriendFeature, Language, ReadinessStatus } from "../types";

interface FeaturesRegistryViewProps {
  language: Language;
  selectedFeature: FriendFeature | null;
  onSelectFeature: (feature: FriendFeature | null) => void;
  effectiveStatuses: Record<string, ReadinessStatus>;
  auditNotes: Record<string, string>;
  onUpdateFeatureAudit: (featureId: string, status: ReadinessStatus, note: string) => void;
  onLaunchPrompt: (prompt: string, mode: FriendFeature["assistantMode"]) => void;
}

const CATEGORIES: FeatureCategory[] = [
  "Intelligence",
  "Communication",
  "Devices & PC",
  "Productivity",
  "Trust & Security",
  "Personal & Home",
];

const STATUS_KEYS: ReadinessStatus[] = [
  "recorded_pass",
  "in_progress",
  "pending_verification",
  "not_configured",
  "planned",
];

export function FeaturesRegistryView({
  language,
  selectedFeature,
  onSelectFeature,
  effectiveStatuses,
  auditNotes,
  onUpdateFeatureAudit,
  onLaunchPrompt,
}: FeaturesRegistryViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReadinessStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<FeatureCategory | "all">("all");
  const [letterFilter, setLetterFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const [draftNote, setDraftNote] = useState("");
  const [draftStatus, setDraftStatus] = useState<ReadinessStatus>("planned");

  const openInspector = (feature: FriendFeature) => {
    setDraftStatus(effectiveStatuses[feature.id] ?? feature.status);
    setDraftNote(auditNotes[feature.id] ?? "");
    onSelectFeature(feature);
  };

  const filteredFeatures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FRIEND_FEATURES.filter((feat) => {
      const currentStatus = effectiveStatuses[feat.id] ?? feat.status;
      if (statusFilter !== "all" && currentStatus !== statusFilter) return false;
      if (categoryFilter !== "all" && feat.category !== categoryFilter) return false;
      if (letterFilter !== "all" && feat.letter !== letterFilter) return false;
      if (!q) return true;
      const haystack = [
        feat.letter,
        feat.titleEn,
        feat.titleHi,
        feat.category,
        ...feat.bulletsEn,
        ...feat.bulletsHi,
        feat.noteEn || "",
        feat.noteHi || "",
        feat.guardrailEn || "",
        feat.guardrailHi || "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [search, statusFilter, categoryFilter, letterFilter, effectiveStatuses]);

  const handleExportMarkdown = () => {
    const lines: string[] = [
      "# FRIEND AI — A–Z Feature & Readiness Audit",
      "",
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      "",
      "| Key | Capability | Category | Status | Note |",
      "| --- | --- | --- | --- | --- |",
    ];
    for (const f of FRIEND_FEATURES) {
      const st = effectiveStatuses[f.id] ?? f.status;
      const note = auditNotes[f.id] || f.noteEn || f.guardrailEn || "";
      lines.push(
        `| ${f.letter} | ${f.titleEn} | ${f.category} | ${STATUS_META[st].labelEn} | ${note.replace(/\|/g, "/")} |`,
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "friend-ai-az-audit.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setLetterFilter("all");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "A–Z फीचर सूची" : "A–Z capability registry"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === "hi"
              ? `${filteredFeatures.length} / 26 फीचर दिखाई जा रहे हैं`
              : `Showing ${filteredFeatures.length} of 26 capabilities`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportMarkdown}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          {UI_TEXT.exportAudit[language]}
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={UI_TEXT.searchPlaceholder[language]}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as FeatureCategory | "all")}
              aria-label="Filter by category"
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
            >
              <option value="all">{UI_TEXT.allCategories[language]}</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReadinessStatus | "all")}
              aria-label="Filter by readiness status"
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
            >
              <option value="all">{UI_TEXT.allStatuses[language]}</option>
              {STATUS_KEYS.map((key) => (
                <option key={key} value={key}>
                  {language === "hi" ? STATUS_META[key].labelHi : STATUS_META[key].labelEn}
                </option>
              ))}
            </select>

            <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg border border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                className={`p-1.5 rounded-md ${
                  viewMode === "grid"
                    ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                    : "text-[#64748B]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                className={`p-1.5 rounded-md ${
                  viewMode === "table"
                    ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                    : "text-[#64748B]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Letter Jump Strip */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setLetterFilter("all")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              letterFilter === "all"
                ? "bg-[#1E40AF] text-white"
                : "text-[#64748B] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#1E293B]"
            }`}
          >
            All
          </button>
          {FRIEND_FEATURES.map((f) => (
            <button
              key={f.letter}
              type="button"
              onClick={() => setLetterFilter(f.letter === letterFilter ? "all" : f.letter)}
              className={`w-7 h-7 text-xs font-mono font-medium rounded-md shrink-0 transition-colors ${
                letterFilter === f.letter
                  ? "bg-[#1E40AF] text-white"
                  : "text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#1E293B]"
              }`}
            >
              {f.letter}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {filteredFeatures.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-3">
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {language === "hi"
              ? "इस फ़िल्टर से कोई फीचर नहीं मिला।"
              : "No capabilities match your current filters."}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1D4ED8]"
          >
            {UI_TEXT.resetFilters[language]}
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredFeatures.map((feat) => {
            const st = effectiveStatuses[feat.id] ?? feat.status;
            const meta = STATUS_META[st];
            const bullets = language === "hi" ? feat.bulletsHi : feat.bulletsEn;
            const note = auditNotes[feat.id] || (language === "hi" ? feat.noteHi : feat.noteEn);
            const guardrail = language === "hi" ? feat.guardrailHi : feat.guardrailEn;

            return (
              <div
                key={feat.id}
                onClick={() => openInspector(feat)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openInspector(feat);
                  }
                }}
                className="text-left p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#1E40AF]/60 dark:hover:border-[#60A5FA]/60 rounded-xl transition-colors cursor-pointer flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                      {feat.letter} · {feat.category}
                    </span>
                    <span className={`font-medium whitespace-nowrap ${meta.textClass}`}>
                      {language === "hi" ? meta.labelHi : meta.labelEn}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {language === "hi" ? feat.titleHi : feat.titleEn}
                  </h3>

                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
                    {bullets.join(" · ")}
                  </p>
                </div>

                {(guardrail || note) && (
                  <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] line-clamp-2">
                    {guardrail || note}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-3 px-4 w-12">Key</th>
                <th className="py-3 px-4">
                  {language === "hi" ? "क्षमता" : "Capability"}
                </th>
                <th className="py-3 px-4 hidden sm:table-cell">
                  {language === "hi" ? "श्रेणी" : "Category"}
                </th>
                <th className="py-3 px-4">
                  {language === "hi" ? "स्थिति" : "Readiness"}
                </th>
                <th className="py-3 px-4 text-right">
                  {language === "hi" ? "क्रिया" : "Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-sm">
              {filteredFeatures.map((feat) => {
                const st = effectiveStatuses[feat.id] ?? feat.status;
                const meta = STATUS_META[st];
                return (
                  <tr
                    key={feat.id}
                    className="hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                      {feat.letter}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      {language === "hi" ? feat.titleHi : feat.titleEn}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] hidden sm:table-cell">
                      {feat.category}
                    </td>
                    <td className={`py-2.5 px-4 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
                      {language === "hi" ? meta.labelHi : meta.labelEn}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openInspector(feat)}
                        className="text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                      >
                        {language === "hi" ? "खोलें" : "Inspect"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Inspector Drawer */}
      {selectedFeature && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div
            className="flex-1"
            onClick={() => onSelectFeature(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-lg bg-white dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1E293B] h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#1E293B] pb-4">
              <div>
                <p className="text-xs font-mono text-[#1E40AF] dark:text-[#60A5FA]">
                  {selectedFeature.letter} · {selectedFeature.category}
                </p>
                <h2 className="text-xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {language === "hi" ? selectedFeature.titleHi : selectedFeature.titleEn}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  {language === "hi" ? selectedFeature.titleEn : selectedFeature.titleHi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectFeature(null)}
                aria-label="Close inspector"
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                {language === "hi" ? "शामिल क्षमताएँ" : "Included capabilities"}
              </h3>
              <ul className="space-y-2 text-sm text-[#0F172A] dark:text-[#E2E8F0]">
                {(language === "hi" ? selectedFeature.bulletsHi : selectedFeature.bulletsEn).map(
                  (b, i) => (
                    <li key={i} className="pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B] last:border-b-0">
                      {b}
                    </li>
                  ),
                )}
              </ul>
            </div>

            {(selectedFeature.guardrailEn || selectedFeature.guardrailHi) && (
              <div className="p-4 rounded-xl bg-[#FFFBEB] dark:bg-[#451A03]/30 border border-[#FDE68A] dark:border-[#78350F] space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {UI_TEXT.safetyRule[language]}
                </p>
                <p className="text-sm text-[#78350F] dark:text-[#FDE68A]">
                  {language === "hi" ? selectedFeature.guardrailHi : selectedFeature.guardrailEn}
                </p>
              </div>
            )}

            {(selectedFeature.noteEn || selectedFeature.noteHi) && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {UI_TEXT.verificationNote[language]}
                </h3>
                <p className="text-sm text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? selectedFeature.noteHi : selectedFeature.noteEn}
                </p>
              </div>
            )}

            {/* Local Verification Override */}
            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
              <h3 className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                {UI_TEXT.personalNoteLabel[language]}
              </h3>

              <select
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as ReadinessStatus)}
                aria-label="Update local readiness status"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              >
                {STATUS_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {language === "hi" ? STATUS_META[key].labelHi : STATUS_META[key].labelEn}
                  </option>
                ))}
              </select>

              <textarea
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                rows={3}
                placeholder={
                  language === "hi"
                    ? "अपने टेस्ट परिणाम या अगले कदम यहाँ लिखें..."
                    : "Record test findings or next verification step locally..."
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateFeatureAudit(selectedFeature.id, draftStatus, draftNote);
                  }}
                  className="px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  {UI_TEXT.saveNote[language]}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const prompt =
                      language === "hi"
                        ? selectedFeature.assistantPromptHi
                        : selectedFeature.assistantPromptEn;
                    const mode = selectedFeature.assistantMode;
                    onSelectFeature(null);
                    onLaunchPrompt(prompt, mode);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                >
                  {UI_TEXT.tryInAssistant[language]}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

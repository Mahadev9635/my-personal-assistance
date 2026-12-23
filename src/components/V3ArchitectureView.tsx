import { Download, ExternalLink, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { V3_DOMAINS, V3_RELEASE_CHECKLIST, V3_STAGE_META } from "../data/v3EcosystemData";
import { InferenceMode, Language, NavSection, V3LifecycleStage } from "../types";

interface V3ArchitectureViewProps {
  language: Language;
  onNavigate: (section: NavSection) => void;
}

const STAGES: V3LifecycleStage[] = [
  "PLANNED",
  "IMPLEMENTED",
  "CONFIGURED",
  "UNIT_TESTED",
  "INTEGRATION_TESTED",
  "VERIFIED",
  "PRODUCTION_READY",
];

export function V3ArchitectureView({ language, onNavigate }: V3ArchitectureViewProps) {
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<V3LifecycleStage | "all">("all");
  const [inferenceFilter, setInferenceFilter] = useState<InferenceMode | "all">("all");
  const [expandedId, setExpandedId] = useState<string | null>(V3_DOMAINS[0].id);

  const stageCounts = useMemo(() => {
    const map: Record<V3LifecycleStage, number> = {
      PLANNED: 0,
      IMPLEMENTED: 0,
      CONFIGURED: 0,
      UNIT_TESTED: 0,
      INTEGRATION_TESTED: 0,
      VERIFIED: 0,
      PRODUCTION_READY: 0,
    };
    for (const d of V3_DOMAINS) map[d.stage]++;
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return V3_DOMAINS.filter((d) => {
      if (stageFilter !== "all" && d.stage !== stageFilter) return false;
      if (inferenceFilter !== "all" && d.inference !== inferenceFilter) return false;
      if (!q) return true;
      return (
        d.titleEn.toLowerCase().includes(q) ||
        d.titleHi.toLowerCase().includes(q) ||
        d.apiContract.toLowerCase().includes(q) ||
        d.stage.toLowerCase().includes(q)
      );
    });
  }, [search, stageFilter, inferenceFilter]);

  const exportReport = () => {
    const lines = [
      "# FRIEND AI V3 — Release Readiness Report (Isolated Dev Workspace)",
      "",
      "Official Creator & Developer: Nishant Agnihotri",
      `Generated: ${new Date().toISOString()}`,
      "Protected Windows/VPS Production: UNTOUCHED",
      "",
      "| # | Domain | Inference | Stage | Evidence |",
      "| --- | --- | --- | --- | --- |",
      ...V3_DOMAINS.map(
        (d) =>
          `| ${d.order} | ${d.titleEn} | ${d.inference} | ${d.stage} | ${d.evidenceEn.replace(/\|/g, "/")} |`,
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "friend-ai-v3-readiness-report.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi"
              ? "FRIEND AI V3 आर्किटेक्चर और रिलीज़ स्थिति"
              : "V3 architecture & release matrix"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[68ch]">
            {language === "hi"
              ? "22 आवश्यक डोमेन की वास्तविक 7-चरणीय स्थिति — कोई भी UI या एडाप्टर बिना परीक्षण के COMPLETE या PRODUCTION_READY नहीं माना गया है।"
              : "Honest 7-stage lifecycle reporting across all 22 V3 ecosystem domains. No feature is labeled VERIFIED or PRODUCTION_READY solely because its UI exists."}
          </p>
        </div>

        <button
          type="button"
          onClick={exportReport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Release Report
        </button>
      </div>

      {/* Protected Production Guardrail */}
      <div className="p-4 rounded-xl bg-[#F0FDF4] dark:bg-[#052E16]/30 border border-[#BBF7D0] dark:border-[#166534] flex items-start gap-2.5 text-sm text-[#166534] dark:text-[#86EFAC]">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {language === "hi"
            ? "प्रोडक्शन सुरक्षा: मौजूदा Windows/VPS प्रोडक्शन सेवाएँ, डेटाबेस और कॉन्फ़िगरेशन पूरी तरह सुरक्षित और अपरिवर्तित हैं। यह पूरा विकास आइसोलेटेड वेब वर्कस्पेस में है।"
            : "Protected production constraint: Existing Windows/VPS production services, user data, databases, auth, and deployments remain untouched in this isolated development workspace."}
        </span>
      </div>

      {/* Honest Stage Distribution Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
        {STAGES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(stageFilter === st ? "all" : st)}
            className={`p-3.5 text-left transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 ${
              stageFilter === st ? "bg-[#EFF6FF] dark:bg-[#1E293B]" : ""
            }`}
          >
            <p className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
              {st}
            </p>
            <p className={`text-xl font-semibold tabular-nums font-display mt-1 ${V3_STAGE_META[st].textClass}`}>
              {stageCounts[st]}
            </p>
          </button>
        ))}
      </section>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={language === "hi" ? "डोमेन, API या स्थिति खोजें..." : "Search domains, APIs, or stage..."}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
          />
        </div>
        <select
          value={inferenceFilter}
          onChange={(e) => setInferenceFilter(e.target.value as InferenceMode | "all")}
          aria-label="Filter by inference mode"
          className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
        >
          <option value="all">All inference modes</option>
          <option value="cloud">Cloud</option>
          <option value="local">Local</option>
          <option value="hybrid">Hybrid</option>
        </select>
        {stageFilter !== "all" && (
          <button
            type="button"
            onClick={() => setStageFilter("all")}
            className="px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
          >
            Clear stage
          </button>
        )}
      </div>

      {/* 22 Domains List */}
      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
        {filtered.map((domain) => {
          const isOpen = expandedId === domain.id;
          const stMeta = V3_STAGE_META[domain.stage];
          return (
            <div key={domain.id}>
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : domain.id)}
                className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/30 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span className="font-mono text-[#64748B] mr-2 tabular-nums">
                      {String(domain.order).padStart(2, "0")}.
                    </span>
                    {language === "hi" ? domain.titleHi : domain.titleEn}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {domain.inference} · {language === "hi" ? domain.evidenceHi : domain.evidenceEn}
                  </p>
                </div>
                <span className={`text-xs font-mono font-medium shrink-0 ${stMeta.textClass}`}>
                  {domain.stage}
                </span>
              </button>

              {isOpen && (
                <div className="px-5 pb-5 pt-1 bg-[#F8F9FB] dark:bg-[#0B0F17]/60 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#475569] dark:text-[#94A3B8]">API Contract</p>
                    <p className="font-mono text-[#0F172A] dark:text-[#E2E8F0] break-words">
                      {domain.apiContract}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#475569] dark:text-[#94A3B8]">Data Model</p>
                    <p className="font-mono text-[#0F172A] dark:text-[#E2E8F0] break-words">
                      {domain.dataModel}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#475569] dark:text-[#94A3B8]">Dependencies</p>
                    <p className="text-[#475569] dark:text-[#CBD5E1]">
                      {domain.dependencies.join(" · ")}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#475569] dark:text-[#94A3B8]">Owner Maintenance</p>
                    <p className="text-[#475569] dark:text-[#CBD5E1]">
                      {language === "hi" ? domain.ownerMaintenanceHi : domain.ownerMaintenanceEn}
                    </p>
                  </div>
                  {domain.linkedSection && (
                    <div className="md:col-span-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate(domain.linkedSection!)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {language === "hi" ? "मॉड्यूल खोलें" : "Open module workspace"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 11-Step Standard Release Process */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "11-चरणीय रिलीज़ और सुरक्षा प्रक्रिया"
            : "Required 11-step development & release gate"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
          {V3_RELEASE_CHECKLIST.map((step) => (
            <p key={step} className="py-1 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              {step}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}

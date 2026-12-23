import { ArrowRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { FRIEND_FEATURES } from "../data/friendAiData";
import { V3_DOMAINS } from "../data/v3EcosystemData";
import {
  CrmProject,
  CustomSkill,
  FinanceEntry,
  Language,
  MemoryItem,
  NavSection,
  SocialDraft,
  TaskReminder,
  WhatsAppContact,
} from "../types";

interface PersonalSearchViewProps {
  language: Language;
  isDeveloper: boolean;
  memories: MemoryItem[];
  tasks: TaskReminder[];
  contacts: WhatsAppContact[];
  drafts: SocialDraft[];
  skills: CustomSkill[];
  financeEntries: FinanceEntry[];
  crmProjects: CrmProject[];
  onNavigate: (section: NavSection) => void;
}

interface SearchHit {
  id: string;
  source: string;
  title: string;
  snippet: string;
  section: NavSection;
}

export function PersonalSearchView({
  language,
  isDeveloper,
  memories,
  tasks,
  contacts,
  drafts,
  skills,
  financeEntries,
  crmProjects,
  onNavigate,
}: PersonalSearchViewProps) {
  const [query, setQuery] = useState("");

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: SearchHit[] = [];

    if (isDeveloper) {
      for (const d of V3_DOMAINS) {
        const hay = `${d.titleEn} ${d.titleHi} ${d.stage} ${d.apiContract} ${d.evidenceEn}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `v3-${d.id}`,
            source: "V3 Domain",
            title: language === "hi" ? d.titleHi : d.titleEn,
            snippet: `${d.stage} · ${d.apiContract}`,
            section: d.linkedSection || "v3hub",
          });
        }
      }

      for (const f of FRIEND_FEATURES) {
        const hay = `${f.letter} ${f.titleEn} ${f.titleHi} ${f.bulletsEn.join(" ")} ${f.bulletsHi.join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `az-${f.id}`,
            source: `A–Z (${f.letter})`,
            title: language === "hi" ? f.titleHi : f.titleEn,
            snippet: (language === "hi" ? f.bulletsHi : f.bulletsEn).slice(0, 2).join(" · "),
            section: "features",
          });
        }
      }
    }

    for (const m of memories) {
      if (`${m.title} ${m.content} ${m.category}`.toLowerCase().includes(q)) {
        hits.push({
          id: `mem-${m.id}`,
          source: "Memory",
          title: m.title,
          snippet: m.content,
          section: "memory",
        });
      }
    }

    for (const t of tasks) {
      if (`${t.title} ${t.dueLabel}`.toLowerCase().includes(q)) {
        hits.push({
          id: `task-${t.id}`,
          source: "Task",
          title: t.title,
          snippet: `${t.dueLabel} · ${t.completed ? "Completed" : "Open"}`,
          section: "memory",
        });
      }
    }

    for (const c of contacts) {
      if (`${c.name} ${c.phone} ${c.note}`.toLowerCase().includes(q)) {
        hits.push({
          id: `wa-${c.id}`,
          source: "WhatsApp",
          title: c.name,
          snippet: `+${c.phone}${c.note ? ` · ${c.note}` : ""}`,
          section: "whatsapp",
        });
      }
    }

    for (const s of drafts) {
      if (`${s.platform} ${s.topic} ${s.content}`.toLowerCase().includes(q)) {
        hits.push({
          id: `soc-${s.id}`,
          source: "Social Draft",
          title: s.topic,
          snippet: `${s.platform} · ${s.content.slice(0, 120)}`,
          section: "social",
        });
      }
    }

    if (isDeveloper) {
      for (const k of skills) {
        if (`${k.name} ${k.category} ${k.description}`.toLowerCase().includes(q)) {
          hits.push({
            id: `sk-${k.id}`,
            source: "Custom Skill",
            title: k.name,
            snippet: k.description,
            section: "updates",
          });
        }
      }
    }

    for (const fe of financeEntries) {
      if (`${fe.note} ${fe.category} ${fe.type} ${fe.amount}`.toLowerCase().includes(q)) {
        hits.push({
          id: `fin-${fe.id}`,
          source: "Finance",
          title: `${fe.type === "income" ? "+" : "-"}${fe.amount} · ${fe.note}`,
          snippet: `${fe.date} · ${fe.category}`,
          section: "business",
        });
      }
    }

    for (const p of crmProjects) {
      if (`${p.name} ${p.client} ${p.stage} ${p.nextStep}`.toLowerCase().includes(q)) {
        hits.push({
          id: `crm-${p.id}`,
          source: "CRM",
          title: p.name,
          snippet: `${p.client} · ${p.stage} · ${p.nextStep}`,
          section: "business",
        });
      }
    }

    return hits.slice(0, 50);
  }, [query, language, isDeveloper, memories, tasks, contacts, drafts, skills, financeEntries, crmProjects]);

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "पर्सनल सर्च इंजन" : "Unified personal search"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
          {language === "hi"
            ? "A–Z फीचर, V3 डोमेन, मेमोरी, कार्य, WhatsApp संपर्क, वित्त, CRM और सोशल ड्राफ्ट एक साथ खोजें।"
            : "Search simultaneously across V3 domains, A–Z features, memories, tasks, WhatsApp contacts, social drafts, installed skills, finance, and CRM."}
        </p>
      </div>

      <div className="relative">
        <Search className="w-5 h-5 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            language === "hi"
              ? "कुछ भी खोजें (जैसे: Gmail, CCTV, backup, SQLite, OTP)..."
              : "Search anything (e.g., Gmail, CCTV, backup, SQLite, OTP, invoice)..."
          }
          className="w-full pl-12 pr-4 py-3.5 text-base rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
        />
      </div>

      {!query.trim() ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {["Gmail", "CCTV", "Backup", "SQLite", "OTP", "Security", "Cloud"].map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] hover:border-[#1E40AF]"
            >
              {term}
            </button>
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl text-sm text-[#64748B]">
          No local matches found for &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
          {results.map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => onNavigate(hit.section)}
              className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition-colors"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-mono text-[#1E40AF] dark:text-[#60A5FA]">
                  {hit.source}
                </p>
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {hit.title}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                  {hit.snippet}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

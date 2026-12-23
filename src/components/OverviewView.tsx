import { ArrowRight, MessageSquare, ShieldCheck, Laptop, Smartphone } from "lucide-react";
import { useState } from "react";
import {
  DEVICES_IMAGE_PATH,
  FRIEND_FEATURES,
  HERO_IMAGE_PATH,
  PLATFORMS,
  STATUS_META,
} from "../data/friendAiData";
import { UI_TEXT } from "../data/translations";
import { FriendFeature, Language, NavSection, ReadinessStatus } from "../types";

interface OverviewViewProps {
  language: Language;
  isDeveloper: boolean;
  effectiveStatuses: Record<string, ReadinessStatus>;
  activeMemoryCount: number;
  pendingTaskCount: number;
  onNavigate: (section: NavSection) => void;
  onOpenFeature: (feature: FriendFeature) => void;
  onLaunchPrompt: (prompt: string, mode: FriendFeature["assistantMode"]) => void;
}

export function OverviewView({
  language,
  isDeveloper,
  effectiveStatuses,
  activeMemoryCount,
  pendingTaskCount,
  onNavigate,
  onOpenFeature,
  onLaunchPrompt,
}: OverviewViewProps) {
  const [heroError, setHeroError] = useState(false);
  const [devicesError, setDevicesError] = useState(false);

  const counts = FRIEND_FEATURES.reduce(
    (acc, feat) => {
      const st = effectiveStatuses[feat.id] ?? feat.status;
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    {} as Record<ReadinessStatus, number>,
  );

  const recordedPass = counts.recorded_pass || 0;
  const activeWork = (counts.in_progress || 0) + (counts.pending_verification || 0);
  const roadmapOrUnset = (counts.planned || 0) + (counts.not_configured || 0);

  const spotlightLetters = ["A", "D", "N", "T"];
  const spotlightFeatures = spotlightLetters
    .map((letter) => FRIEND_FEATURES.find((f) => f.letter === letter))
    .filter((f): f is FriendFeature => Boolean(f));

  return (
    <div className="space-y-10 pb-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8] tracking-wide">
              {language === "hi"
                ? "पर्सनल AI प्लेटफ़ॉर्म · हिंदी और English"
                : "Personal AI Platform · Hindi & English"}
            </p>
            <h1 className="text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.08] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] [text-wrap:balance]">
              {UI_TEXT.tagline[language]}
            </h1>
            <p className="text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1] max-w-[60ch]">
              {UI_TEXT.subtitle[language]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("assistant")}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] focus-visible:ring-offset-2"
            >
              <MessageSquare className="w-4 h-4" />
              {UI_TEXT.openAssistant[language]}
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isDeveloper ? "features" : "search")}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0F172A] dark:text-[#E2E8F0] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#334155] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isDeveloper
                ? UI_TEXT.exploreFeatures[language]
                : language === "hi"
                  ? "पर्सनल सर्च खोलें"
                  : "Open personal search"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-[62ch]">
            {UI_TEXT.readinessDisclaimer[language]}
          </p>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B] bg-[#E2E8F0]/40 dark:bg-[#111827] min-h-[260px]">
          {!heroError ? (
            <img
              src={HERO_IMAGE_PATH}
              alt="FRIEND AI connected personal workspace desk with desktop display and phone dock"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] dark:from-[#0F172A] dark:to-[#1E293B]">
              <Laptop className="w-10 h-10 text-[#1E40AF] dark:text-[#60A5FA] mb-3" />
              <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">FRIEND AI</p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                {UI_TEXT.tagline[language]}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Honest Computed Readiness Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] rounded-xl border px-2">
        <div className="p-5 border-r border-b lg:border-b-0 border-[#E2E8F0] dark:border-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "A–Z कुल फीचर" : "A–Z capabilities"}
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums font-display">
            {FRIEND_FEATURES.length}
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "A से Z तक सूचीबद्ध" : "Documented A through Z"}
          </p>
        </div>

        <div className="p-5 lg:border-r border-b lg:border-b-0 border-[#E2E8F0] dark:border-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "परीक्षण पास रिकॉर्ड" : "Recorded pass"}
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#15803D] dark:text-[#4ADE80] tabular-nums font-display">
            {recordedPass}
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "A, L, N, Q रिकॉर्ड उपलब्ध" : "Explicitly recorded pass"}
          </p>
        </div>

        <div className="p-5 border-r border-[#E2E8F0] dark:border-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "प्रगति या सत्यापन बाकी" : "In progress / pending"}
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#B45309] dark:text-[#FBBF24] tabular-nums font-display">
            {activeWork}
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "एंड-टू-एंड पुष्टि बाकी" : "Awaiting E2E verification"}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "रोडमैप या कॉन्फ़िगर नहीं" : "Planned / not configured"}
          </p>
          <p className="mt-2 text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums font-display">
            {roadmapOrUnset}
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi" ? "भविष्य के एकीकरण" : "Future or unlinked services"}
          </p>
        </div>
      </section>

      {/* Core Highlights */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "मुख्य क्षमताएँ और सुरक्षा सिद्धांत" : "Core pillars & guardrails"}
            </h2>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
              {language === "hi"
                ? "हर मॉड्यूल की वास्तविक स्थिति, अनुमति नियम और त्वरित असिस्टेंट डेमो।"
                : "Honest status, explicit permission boundaries, and quick Assistant workflows."}
            </p>
          </div>
          {isDeveloper && (
            <button
              type="button"
              onClick={() => onNavigate("features")}
              className="text-sm font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              {language === "hi" ? "सभी 26 देखें →" : "View all 26 →"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {spotlightFeatures.map((feature) => {
            const st = effectiveStatuses[feature.id] ?? feature.status;
            const meta = STATUS_META[st];
            const title = language === "hi" ? feature.titleHi : feature.titleEn;
            const bullets = language === "hi" ? feature.bulletsHi : feature.bulletsEn;
            const guardrail = language === "hi" ? feature.guardrailHi : feature.guardrailEn;
            const note = language === "hi" ? feature.noteHi : feature.noteEn;

            return (
              <div
                key={feature.id}
                className="flex flex-col justify-between p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {feature.letter} · {feature.category}
                    </span>
                    <span className={`font-medium ${meta.textClass}`}>
                      {language === "hi" ? meta.labelHi : meta.labelEn}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {title}
                  </h3>

                  <ul className="space-y-1.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
                    {bullets.slice(0, 3).map((b, i) => (
                      <li key={i} className="leading-snug">
                        {b}
                      </li>
                    ))}
                  </ul>

                  {(guardrail || note) && (
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                      {guardrail || note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 pt-4 mt-4 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  {isDeveloper && (
                    <button
                      type="button"
                      onClick={() => onOpenFeature(feature)}
                      className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] whitespace-nowrap"
                    >
                      {language === "hi" ? "विवरण देखें" : "Inspect details"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchPrompt(
                        language === "hi" ? feature.assistantPromptHi : feature.assistantPromptEn,
                        feature.assistantMode,
                      )
                    }
                    className="text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                  >
                    {UI_TEXT.tryInAssistant[language]}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Platform Coverage & Local Workspace Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 sm:h-52 relative bg-[#E2E8F0]/50 dark:bg-[#0F172A]">
            {!devicesError ? (
              <img
                src={DEVICES_IMAGE_PATH}
                alt="Unified personal device ecosystem including laptop, phone, tablet, and smart hub"
                referrerPolicy="no-referrer"
                onError={() => setDevicesError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#64748B]">
                <Smartphone className="w-8 h-8" />
              </div>
            )}
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {language === "hi"
                    ? "7 लक्षित प्लेटफ़ॉर्म कवरेज"
                    : "7 intended platforms"}
                </h2>
                {isDeveloper && (
                  <button
                    type="button"
                    onClick={() => onNavigate("platforms")}
                    className="text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                  >
                    {language === "hi" ? "रोडमैप खोलें →" : "Open matrix →"}
                  </button>
                )}
              </div>
              <div className="mt-4 divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {PLATFORMS.slice(0, 4).map((p) => {
                  const meta = STATUS_META[p.status];
                  return (
                    <div
                      key={p.id}
                      className="py-2.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {p.order}. {language === "hi" ? p.nameHi : p.name}
                        </span>
                      </div>
                      <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${meta.textClass}`}>
                        {language === "hi" ? p.statusLabelHi : p.statusLabelEn}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi"
                ? "macOS, Linux, और Cloud/VPS भी रोडमैप में शामिल हैं।"
                : "macOS, Linux, Web Browser, and Cloud / VPS are detailed in the Platforms view."}
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "आपका लोकल वर्कस्पेस" : "Your local workspace"}
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              {language === "hi"
                ? "जो पर्सनल मेमोरी नोट्स आप यहाँ सेव करते हैं, वे इस ब्राउज़र में सुरक्षित रहते हैं और चालू होने पर लाइव असिस्टेंट को संदर्भ देते हैं।"
                : "Memory notes, reminders, and audit choices saved here persist in your browser and supply live context to the Assistant when toggled on."}
            </p>

            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] pt-2">
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "सक्रिय मेमोरी नोट्स" : "Active memory notes"}
                </span>
                <span className="font-mono font-medium text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {activeMemoryCount}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "बाकी कार्य व रिमाइंडर" : "Open tasks & reminders"}
                </span>
                <span className="font-mono font-medium text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {pendingTaskCount}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "Google Calendar कनेक्टर" : "Google Calendar connector"}
                </span>
                <span className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
                  NOT_CONFIGURED
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => onNavigate("memory")}
              className="px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              {language === "hi" ? "मेमोरी और कार्य प्रबंधित करें" : "Manage memory & tasks"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("security")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {language === "hi" ? "अनुमति नियम" : "Approval rules"}
            </button>
          </div>
        </div>
      </section>

      <footer className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
        <span>FRIEND AI — {UI_TEXT.tagline[language]}</span>
        <button
          type="button"
          onClick={() => onNavigate("about")}
          className="font-medium text-[#0F172A] dark:text-[#E2E8F0] hover:text-[#1E40AF] dark:hover:text-[#60A5FA]"
        >
          Creator & Developer: Nishant Agnihotri
        </button>
      </footer>
    </div>
  );
}

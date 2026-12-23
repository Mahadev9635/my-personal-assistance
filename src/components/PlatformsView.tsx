import { CheckSquare, Cloud, Globe, Laptop, Monitor, Smartphone, Square } from "lucide-react";
import { useState } from "react";
import { DEVICES_IMAGE_PATH, PLATFORMS, STATUS_META } from "../data/friendAiData";
import { UI_TEXT } from "../data/translations";
import { Language } from "../types";

interface PlatformsViewProps {
  language: Language;
  checklistState: Record<string, boolean>;
  onToggleChecklist: (itemId: string, label: string) => void;
}

function getPlatformIcon(id: string) {
  switch (id) {
    case "windows-pc":
      return Monitor;
    case "android-phone":
    case "ios":
      return Smartphone;
    case "macos":
    case "linux":
      return Laptop;
    case "web-browser":
      return Globe;
    default:
      return Cloud;
  }
}

export function PlatformsView({
  language,
  checklistState,
  onToggleChecklist,
}: PlatformsViewProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-3">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] [text-wrap:balance]">
            {language === "hi"
              ? "FRIEND AI कहाँ-कहाँ उपलब्ध होगा?"
              : "Intended platform coverage"}
          </h1>
          <p className="text-sm sm:text-base text-[#475569] dark:text-[#CBD5E1] leading-relaxed max-w-[60ch]">
            {UI_TEXT.readinessDisclaimer[language]}
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] pt-1">
            {language === "hi"
              ? "हर प्लेटफ़ॉर्म के नीचे रिलीज़ सत्यापन चेकलिस्ट लोकल रूप से सेव होती है।"
              : "Verification checklists below persist locally in your browser as you audit each deployment."}
          </p>
        </div>

        <div className="lg:col-span-5 min-h-[200px] bg-[#E2E8F0]/50 dark:bg-[#0F172A]">
          {!imgError ? (
            <img
              src={DEVICES_IMAGE_PATH}
              alt="Connected devices ecosystem representing Windows, mobile, web, and cloud"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-[#64748B]">
              <Monitor className="w-10 h-10" />
            </div>
          )}
        </div>
      </section>

      {/* 7 Platforms Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {PLATFORMS.map((platform) => {
          const Icon = getPlatformIcon(platform.id);
          const meta = STATUS_META[platform.status];
          const doneCount = platform.checklist.filter(
            (c) => checklistState[c.id] ?? c.defaultDone,
          ).length;

          return (
            <div
              key={platform.id}
              className="p-6 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#F1F5F9] dark:bg-[#1E293B] flex items-center justify-center text-[#1E40AF] dark:text-[#60A5FA] shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {platform.order}. {language === "hi" ? platform.nameHi : platform.name}
                      </h2>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {platform.scope}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-medium text-right shrink-0 ${meta.textClass}`}>
                    {language === "hi" ? platform.statusLabelHi : platform.statusLabelEn}
                  </span>
                </div>

                <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  {language === "hi" ? platform.summaryHi : platform.summaryEn}
                </p>
              </div>

              <div className="pt-4 border-t border-[#F1F5F9] dark:border-[#1E293B] space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <span>
                    {language === "hi" ? "सत्यापन चेकलिस्ट" : "Release checklist"}
                  </span>
                  <span className="font-mono tabular-nums">
                    {doneCount}/{platform.checklist.length}
                  </span>
                </div>
                <ul className="space-y-2">
                  {platform.checklist.map((item) => {
                    const checked = checklistState[item.id] ?? item.defaultDone;
                    const text = language === "hi" ? item.textHi : item.textEn;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onToggleChecklist(item.id, `${platform.name}: ${text}`)}
                          className="w-full flex items-start gap-2.5 text-left text-xs py-1 rounded hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition-colors"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
                          )}
                          <span
                            className={
                              checked
                                ? "line-through text-[#64748B] dark:text-[#94A3B8]"
                                : "text-[#0F172A] dark:text-[#E2E8F0]"
                            }
                          >
                            {text}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

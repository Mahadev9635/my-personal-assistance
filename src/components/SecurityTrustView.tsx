import { ShieldAlert, ShieldCheck } from "lucide-react";
import { ApprovalPolicy, AuditLogEntry, Language } from "../types";
import { OwnerAccessPanel } from "./OwnerAccessPanel";

interface SecurityTrustViewProps {
  language: Language;
  isDeveloper: boolean;
  policies: ApprovalPolicy[];
  auditLogs: AuditLogEntry[];
  onChangePolicy: (id: string, policy: ApprovalPolicy["policy"]) => void;
}

const POLICY_LABELS: Record<ApprovalPolicy["policy"], Record<Language, string>> = {
  always_ask: { en: "Always ask", hi: "हमेशा पूछें" },
  read_only: { en: "Read-only", hi: "केवल पढ़ें" },
  blocked: { en: "Blocked", hi: "प्रतिबंधित" },
};

export function SecurityTrustView({
  language,
  isDeveloper,
  policies,
  auditLogs,
  onChangePolicy,
}: SecurityTrustViewProps) {
  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "ट्रस्ट, अनुमति और सुरक्षा"
            : "Trust, permissions & audit trail"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
          {language === "hi"
            ? "N (Network & Security), D/P (PC Control), T (Guardian), U (Health) और Z (Zero-trust) से जुड़े प्रमुख सुरक्षा सिद्धांत और अनुमति नियम।"
            : "Core permission boundaries and safety rules governing Desktop automation (D/P), Communication (E), Guardian (T), Health (U), and Zero-trust (Z)."}
        </p>
      </div>

      {/* Explicit Non-Negotiable Principles */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">
            <ShieldCheck className="w-4 h-4" />
            {language === "hi" ? "N · गेटवे आइसोलेशन" : "N · Gateway isolation"}
          </p>
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {language === "hi"
              ? "मल्टी-यूज़र आइसोलेशन टेस्ट PASS रिकॉर्ड किए गए हैं।"
              : "Gateway multi-user isolation tests have recorded PASS status."}
          </p>
        </div>

        <div className="p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
            <ShieldAlert className="w-4 h-4" />
            {language === "hi" ? "D / T · मानव अनुमति" : "D / T · Human approval"}
          </p>
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {language === "hi"
              ? "PC कमांड के लिए अनुमति अनिवार्य है और Guardian कभी भी स्वतः पुलिस रिपोर्ट नहीं भेजेगा।"
              : "PC commands require owner approval; Guardian never auto-files police reports."}
          </p>
        </div>

        <div className="p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
            <ShieldAlert className="w-4 h-4" />
            {language === "hi" ? "U · स्वास्थ्य सीमा" : "U · Health boundary"}
          </p>
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {language === "hi"
              ? "हेल्थ असिस्टेंट रिकॉर्ड और तैयारी के लिए है, डॉक्टर या निदान का विकल्प नहीं।"
              : "Health Assistant organizes records and reminders only — never replaces a doctor."}
          </p>
        </div>
      </section>

      {/* Owner-only Approved User Access Panel (hidden from regular users) */}
      {isDeveloper && <OwnerAccessPanel language={language} />}

      {/* Permission Policy Table */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "अनुमति नीतियाँ (लोकल)" : "Local action policies"}
          </h2>
        </div>

        <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
          {policies.map((item) => (
            <div
              key={item.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  <span className="font-mono text-[#1E40AF] dark:text-[#60A5FA] mr-2">
                    {item.featureLetter}
                  </span>
                  {language === "hi" ? item.actionNameHi : item.actionNameEn}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {language === "hi" ? item.descriptionHi : item.descriptionEn}
                </p>
              </div>

              {isDeveloper ? (
                <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg shrink-0 self-start sm:self-center">
                  {(["always_ask", "read_only", "blocked"] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => onChangePolicy(item.id, level)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        item.policy === level
                          ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                          : "text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      {POLICY_LABELS[level][language]}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="px-3 py-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg shrink-0 self-start sm:self-center">
                  {POLICY_LABELS[item.policy][language]}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Audit Log */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "गतिविधि और ऑडिट लॉग" : "Workspace audit log"}
          </h2>
        </div>

        {auditLogs.length === 0 ? (
          <p className="px-6 py-8 text-sm text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi"
              ? "मेमोरी, कार्य, स्थिति या नीतियों में किए गए बदलाव यहाँ दिखेंगे।"
              : "Changes to memories, tasks, readiness notes, and policies will appear here."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-6 font-medium">Time</th>
                  <th className="py-2.5 px-4 font-medium">Event</th>
                  <th className="py-2.5 px-6 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {auditLogs.slice(0, 20).map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-6 font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                      {entry.decision}
                    </td>
                    <td className="py-2.5 px-6 text-[#475569] dark:text-[#CBD5E1]">
                      {entry.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

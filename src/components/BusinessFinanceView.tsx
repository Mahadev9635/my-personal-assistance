import { Download, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CrmProject, FinanceEntry, Language } from "../types";

interface BusinessFinanceViewProps {
  language: Language;
  entries: FinanceEntry[];
  projects: CrmProject[];
  onAddFinance: (e: Omit<FinanceEntry, "id">) => void;
  onDeleteFinance: (id: string) => void;
  onAddProject: (p: Omit<CrmProject, "id">) => void;
  onUpdateProjectStage: (id: string, stage: CrmProject["stage"]) => void;
  onDeleteProject: (id: string) => void;
}

const EXPENSE_CATEGORIES = ["General", "Software", "Travel", "Operations", "Client", "Salary", "Food"];
const STAGES: CrmProject["stage"][] = ["Lead", "Active", "Review", "Done"];

export function BusinessFinanceView({
  language,
  entries,
  projects,
  onAddFinance,
  onDeleteFinance,
  onAddProject,
  onUpdateProjectStage,
  onDeleteProject,
}: BusinessFinanceViewProps) {
  const [tab, setTab] = useState<"finance" | "crm">("finance");

  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("General");
  const [note, setNote] = useState("");

  const [projName, setProjName] = useState("");
  const [projClient, setProjClient] = useState("");
  const [projValue, setProjValue] = useState("");
  const [projNext, setProjNext] = useState("");

  const totalIncome = entries
    .filter((e) => e.type === "income")
    .reduce((sum, e) => sum + e.amount, 0);
  const totalExpense = entries
    .filter((e) => e.type === "expense")
    .reduce((sum, e) => sum + e.amount, 0);
  const net = totalIncome - totalExpense;

  const handleFinanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    onAddFinance({
      type,
      amount: num,
      category,
      note: note.trim() || category,
      date: new Date().toISOString().slice(0, 10),
    });
    setAmount("");
    setNote("");
  };

  const handleExportCsv = () => {
    const header = "Date,Type,Category,Amount,Note";
    const rows = entries.map(
      (e) =>
        `${e.date},${e.type},${e.category},${e.amount},"${e.note.replace(/"/g, '""')}"`,
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "friend-ai-finance-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim() || !projClient.trim()) return;
    onAddProject({
      name: projName.trim(),
      client: projClient.trim(),
      stage: "Lead",
      valueLabel: projValue.trim() || "—",
      nextStep: projNext.trim() || "Follow up",
    });
    setProjName("");
    setProjClient("");
    setProjValue("");
    setProjNext("");
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "वित्त, खर्च और CRM प्रोजेक्ट्स" : "Finance, expenses & CRM"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === "hi"
              ? "लोकल बहीखाता और क्लाइंट प्रोजेक्ट बोर्ड — कोई बाहरी बैंक API जुड़ा नहीं है।"
              : "Local ledger and lightweight CRM pipeline persisted privately in your workspace."}
          </p>
        </div>

        <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
          <button
            type="button"
            onClick={() => setTab("finance")}
            className={`px-4 py-1.5 text-xs font-medium rounded-md ${
              tab === "finance"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B]"
            }`}
          >
            {language === "hi" ? "वित्त और खर्च" : "Finance Ledger"}
          </button>
          <button
            type="button"
            onClick={() => setTab("crm")}
            className={`px-4 py-1.5 text-xs font-medium rounded-md ${
              tab === "crm"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B]"
            }`}
          >
            {language === "hi" ? "CRM और प्रोजेक्ट्स" : "Projects & CRM"}
          </button>
        </div>
      </div>

      {tab === "finance" ? (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Total income</p>
              <p className="text-2xl font-semibold text-[#15803D] dark:text-[#4ADE80] tabular-nums font-display mt-1">
                {totalIncome.toLocaleString()}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Total expenses</p>
              <p className="text-2xl font-semibold text-[#B91C1C] dark:text-[#F87171] tabular-nums font-display mt-1">
                {totalExpense.toLocaleString()}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B]">Net balance</p>
              <p className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums font-display mt-1">
                {net.toLocaleString()}
              </p>
            </div>
          </section>

          <form
            onSubmit={handleFinanceSubmit}
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <select
              value={type}
              onChange={(e) => setType(e.target.value as "income" | "expense")}
              aria-label="Transaction type"
              className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <input
              type="number"
              min="0.01"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              className="px-3 py-2 text-sm font-mono rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Category"
              className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note / vendor"
              className="px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Log entry
            </button>
          </form>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
              <h2 className="text-sm font-semibold">Transactions ({entries.length})</h2>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}
            </div>
            {entries.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#64748B]">
                No transactions logged yet. Add one above or scan a receipt in Document & OCR.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-xs text-[#64748B]">
                      <th className="py-2.5 px-5 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Note</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-5 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 px-5 font-mono text-xs text-[#64748B] tabular-nums">
                          {entry.date}
                        </td>
                        <td className="py-2.5 px-4">{entry.note}</td>
                        <td className="py-2.5 px-4 text-xs text-[#64748B]">{entry.category}</td>
                        <td
                          className={`py-2.5 px-4 font-mono text-xs font-medium text-right tabular-nums ${
                            entry.type === "income"
                              ? "text-[#15803D] dark:text-[#4ADE80]"
                              : "text-[#B91C1C] dark:text-[#F87171]"
                          }`}
                        >
                          {entry.type === "income" ? "+" : "-"}
                          {entry.amount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteFinance(entry.id)}
                            aria-label="Delete transaction"
                            className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleProjectSubmit}
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <input
              type="text"
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="Project name"
              className="px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <input
              type="text"
              value={projClient}
              onChange={(e) => setProjClient(e.target.value)}
              placeholder="Client / contact"
              className="px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <input
              type="text"
              value={projValue}
              onChange={(e) => setProjValue(e.target.value)}
              placeholder="Budget / value"
              className="px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <input
              type="text"
              value={projNext}
              onChange={(e) => setProjNext(e.target.value)}
              placeholder="Next action"
              className="px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add project
            </button>
          </form>

          {projects.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl text-sm text-[#64748B]">
              No CRM projects yet. Add your first client or internal initiative above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="p-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {p.name}
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        {p.client} · {p.valueLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(p.id)}
                      aria-label="Delete project"
                      className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">Next: {p.nextStep}</p>
                  <div className="flex flex-wrap gap-1 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                    {STAGES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateProjectStage(p.id, st)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                          p.stage === st
                            ? "border-[#1E40AF] text-[#1E40AF] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                            : "border-[#E2E8F0] dark:border-[#334155] text-[#64748B]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

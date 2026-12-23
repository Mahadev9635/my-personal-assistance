import { CheckSquare, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { Language, MemoryItem, TaskReminder } from "../types";

interface MemoryTasksViewProps {
  language: Language;
  memories: MemoryItem[];
  tasks: TaskReminder[];
  onAddMemory: (item: Omit<MemoryItem, "id" | "createdAt">) => void;
  onToggleMemoryContext: (id: string) => void;
  onDeleteMemory: (id: string) => void;
  onAddTask: (item: Omit<TaskReminder, "id" | "createdAt" | "completed">) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

const MEMORY_CATEGORIES: MemoryItem["category"][] = [
  "Preference",
  "Project",
  "Knowledge",
  "Contact",
  "Health Note",
];

export function MemoryTasksView({
  language,
  memories,
  tasks,
  onAddMemory,
  onToggleMemoryContext,
  onDeleteMemory,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: MemoryTasksViewProps) {
  const [memTitle, setMemTitle] = useState("");
  const [memContent, setMemContent] = useState("");
  const [memCategory, setMemCategory] = useState<MemoryItem["category"]>("Knowledge");
  const [memSearch, setMemSearch] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskReminder["priority"]>("Normal");

  const filteredMemories = memories.filter((m) => {
    const q = memSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.content.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    );
  });

  const handleCreateMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    onAddMemory({
      title: memTitle.trim(),
      content: memContent.trim(),
      category: memCategory,
      includeInAssistant: true,
    });
    setMemTitle("");
    setMemContent("");
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask({
      title: taskTitle.trim(),
      dueLabel: taskDue.trim() || (language === "hi" ? "कोई समय-सीमा नहीं" : "Flexible"),
      priority: taskPriority,
    });
    setTaskTitle("");
    setTaskDue("");
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "मेमोरी, कार्य और रिमाइंडर" : "Personal memory & tasks"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
          {language === "hi"
            ? "लोकल कॉन्टेक्स्ट और कार्य सूची। चालू किए गए मेमोरी नोट्स असिस्टेंट के उत्तरों में संदर्भ देते हैं।"
            : "Local knowledge base and daily task planner. Enabled memories feed directly into the live Assistant."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Context & Memory Column */}
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "C · कॉन्टेक्स्ट और मेमोरी" : "C · Context & memory"}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                {language === "hi"
                  ? `${memories.filter((m) => m.includeInAssistant).length} नोट्स असिस्टेंट में सक्रिय`
                  : `${memories.filter((m) => m.includeInAssistant).length} active in Assistant`}
              </p>
            </div>
            <input
              type="search"
              value={memSearch}
              onChange={(e) => setMemSearch(e.target.value)}
              placeholder={language === "hi" ? "मेमोरी खोजें..." : "Search memory..."}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          {/* Add Memory Form */}
          <form onSubmit={handleCreateMemory} className="space-y-3 pb-5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                placeholder={language === "hi" ? "शीर्षक (जैसे: कार्य प्राथमिकता)" : "Title (e.g., Work preference)"}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              />
              <select
                value={memCategory}
                onChange={(e) => setMemCategory(e.target.value as MemoryItem["category"])}
                aria-label="Memory category"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder={
                  language === "hi"
                    ? "महत्वपूर्ण विवरण जो FRIEND AI याद रखे..."
                    : "Detail for FRIEND AI to keep in mind..."
                }
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {language === "hi" ? "जोड़ें" : "Save memory"}
              </button>
            </div>
          </form>

          {/* Memory List */}
          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {filteredMemories.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi" ? "कोई मेमोरी नोट नहीं मिला।" : "No matching memory entries."}
              </p>
            ) : (
              filteredMemories.map((mem) => (
                <div key={mem.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span>{mem.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{mem.createdAt}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {mem.title}
                    </h3>
                    <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                      {mem.content}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMemoryContext(mem.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        mem.includeInAssistant
                          ? "border-[#15803D] text-[#15803D] dark:border-[#4ADE80] dark:text-[#4ADE80]"
                          : "border-[#E2E8F0] dark:border-[#334155] text-[#64748B]"
                      }`}
                    >
                      {mem.includeInAssistant
                        ? language === "hi"
                          ? "सक्रिय"
                          : "Active"
                        : language === "hi"
                          ? "बंद"
                          : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      aria-label="Delete memory"
                      className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Tasks & Reminders Column */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "O / K · कार्य और रिमाइंडर" : "O / K · Tasks & reminders"}
            </h2>
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171] mt-1">
              {language === "hi"
                ? "Google Calendar कनेक्टर अभी NOT_CONFIGURED है — ये कार्य लोकल रूप से सेव रहते हैं।"
                : "External Calendar connector is NOT_CONFIGURED — tasks are stored locally."}
            </p>
          </div>

          <form onSubmit={handleCreateTask} className="space-y-2.5 pb-5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder={language === "hi" ? "नया कार्य या रिमाइंडर..." : "Add a task or reminder..."}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                placeholder={language === "hi" ? "समय या नोट" : "Due label"}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskReminder["priority"])}
                aria-label="Task priority"
                className="px-2.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]"
              >
                <option value="Normal">Normal</option>
                <option value="Important">Important</option>
              </select>
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
              >
                {language === "hi" ? "जोड़ें" : "Add"}
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {tasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi" ? "कोई कार्य नहीं है।" : "No tasks logged yet."}
              </p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          task.completed
                            ? "line-through text-[#64748B] dark:text-[#94A3B8]"
                            : "text-[#0F172A] dark:text-[#F1F5F9]"
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {task.dueLabel}
                        {task.priority === "Important" ? " · Important" : ""}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label="Delete task"
                    className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

import {
  BookOpen,
  Database,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_APPROVAL_POLICIES,
  DEFAULT_MEMORIES,
  DEFAULT_TASKS,
  FRIEND_FEATURES,
} from "./data/friendAiData";
import { NAV_LABELS, UI_TEXT } from "./data/translations";
import {
  ApprovalPolicy,
  AuditLogEntry,
  ChatMessage,
  FriendFeature,
  Language,
  MemoryItem,
  NavSection,
  ReadinessStatus,
  TaskReminder,
} from "./types";
import { AssistantView } from "./components/AssistantView";
import { FeaturesRegistryView } from "./components/FeaturesRegistryView";
import { MemoryTasksView } from "./components/MemoryTasksView";
import { OverviewView } from "./components/OverviewView";
import { PlatformsView } from "./components/PlatformsView";
import { SecurityTrustView } from "./components/SecurityTrustView";

const STORAGE_KEY = "friend_ai_workspace_v1";

interface PersistedState {
  language: Language;
  darkMode: boolean;
  memories: MemoryItem[];
  tasks: TaskReminder[];
  policies: ApprovalPolicy[];
  auditLogs: AuditLogEntry[];
  statusOverrides: Record<string, ReadinessStatus>;
  auditNotes: Record<string, string>;
  checklistState: Record<string, boolean>;
}

function loadState(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function makeTimestamp(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const NAV_ITEMS: Array<{ id: NavSection; icon: typeof LayoutDashboard }> = [
  { id: "overview", icon: LayoutDashboard },
  { id: "assistant", icon: MessageSquare },
  { id: "features", icon: BookOpen },
  { id: "platforms", icon: Smartphone },
  { id: "memory", icon: Database },
  { id: "security", icon: ShieldCheck },
];

export default function App() {
  const initial = useMemo(() => loadState(), []);

  const [section, setSection] = useState<NavSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [language, setLanguage] = useState<Language>(initial.language ?? "en");
  const [darkMode, setDarkMode] = useState<boolean>(initial.darkMode ?? false);

  const [memories, setMemories] = useState<MemoryItem[]>(initial.memories ?? DEFAULT_MEMORIES);
  const [tasks, setTasks] = useState<TaskReminder[]>(initial.tasks ?? DEFAULT_TASKS);
  const [policies, setPolicies] = useState<ApprovalPolicy[]>(
    initial.policies ?? DEFAULT_APPROVAL_POLICIES,
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initial.auditLogs ?? []);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, ReadinessStatus>>(
    initial.statusOverrides ?? {},
  );
  const [auditNotes, setAuditNotes] = useState<Record<string, string>>(initial.auditNotes ?? {});
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>(
    initial.checklistState ?? {},
  );

  const [selectedFeature, setSelectedFeature] = useState<FriendFeature | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingPrompt, setPendingPrompt] = useState<{
    text: string;
    mode: FriendFeature["assistantMode"];
    nonce: number;
  } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    try {
      const state: PersistedState = {
        language,
        darkMode,
        memories,
        tasks,
        policies,
        auditLogs,
        statusOverrides,
        auditNotes,
        checklistState,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    language,
    darkMode,
    memories,
    tasks,
    policies,
    auditLogs,
    statusOverrides,
    auditNotes,
    checklistState,
  ]);

  const effectiveStatuses = useMemo(() => {
    const map: Record<string, ReadinessStatus> = {};
    for (const f of FRIEND_FEATURES) {
      map[f.id] = statusOverrides[f.id] ?? f.status;
    }
    return map;
  }, [statusOverrides]);

  const appendLog = (decision: AuditLogEntry["decision"], detail: string) => {
    setAuditLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: makeTimestamp(),
        action: decision,
        decision,
        detail,
      },
      ...prev.slice(0, 49),
    ]);
  };

  const navigate = (next: NavSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const handleLaunchPrompt = (text: string, mode: FriendFeature["assistantMode"]) => {
    setPendingPrompt({ text, mode, nonce: Date.now() });
    setSection("assistant");
    setMobileMenuOpen(false);
  };

  const handleOpenFeature = (feature: FriendFeature) => {
    setSelectedFeature(feature);
    setSection("features");
  };

  const handleUpdateFeatureAudit = (
    featureId: string,
    status: ReadinessStatus,
    note: string,
  ) => {
    setStatusOverrides((prev) => ({ ...prev, [featureId]: status }));
    setAuditNotes((prev) => ({ ...prev, [featureId]: note }));
    const feat = FRIEND_FEATURES.find((f) => f.id === featureId);
    appendLog("Status Updated", `${feat?.letter ?? featureId}: ${status}${note ? ` — ${note}` : ""}`);
  };

  const handleToggleChecklist = (itemId: string, label: string) => {
    setChecklistState((prev) => {
      const nextVal = !prev[itemId];
      appendLog("Status Updated", `${nextVal ? "Checked" : "Unchecked"}: ${label}`);
      return { ...prev, [itemId]: nextVal };
    });
  };

  const handleAddMemory = (item: Omit<MemoryItem, "id" | "createdAt">) => {
    const newItem: MemoryItem = {
      ...item,
      id: `mem-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setMemories((prev) => [newItem, ...prev]);
    appendLog("Note Saved", `Saved memory: ${item.title}`);
  };

  const handleToggleMemoryContext = (id: string) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, includeInAssistant: !m.includeInAssistant } : m)),
    );
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddTask = (item: Omit<TaskReminder, "id" | "createdAt" | "completed">) => {
    const newTask: TaskReminder = {
      ...item,
      id: `task-${Date.now()}`,
      completed: false,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setTasks((prev) => [newTask, ...prev]);
    appendLog("Task Added", `Added task: ${item.title}`);
  };

  const handleToggleTask = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleChangePolicy = (id: string, policy: ApprovalPolicy["policy"]) => {
    setPolicies((prev) => prev.map((p) => (p.id === id ? { ...p, policy } : p)));
    const target = policies.find((p) => p.id === id);
    appendLog("Policy Updated", `${target?.actionNameEn ?? id} → ${policy}`);
  };

  const activeMemoryCount = memories.filter((m) => m.includeInAssistant).length;
  const pendingTaskCount = tasks.filter((t) => !t.completed).length;

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="h-[60px] px-5 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            FRIEND AI
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#64748B]"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA]"
                    : "text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#111827] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{NAV_LABELS[id][language]}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Language + Theme */}
      <div className="p-4 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
        <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === "en"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B] dark:text-[#94A3B8]"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("hi")}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === "hi"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B] dark:text-[#94A3B8]"
            }`}
          >
            हिंदी
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {darkMode ? UI_TEXT.lightMode[language] : UI_TEXT.darkMode[language]}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-[#1E293B] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/40">
          <aside className="w-[260px] bg-white dark:bg-[#0F172A] h-full border-r border-[#E2E8F0] dark:border-[#1E293B]">
            {sidebarContent}
          </aside>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-[60px] sticky top-0 z-30 bg-[#F8F9FB]/95 dark:bg-[#0B0F17]/95 backdrop-blur border-b border-[#E2E8F0] dark:border-[#1E293B] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/50 dark:hover:bg-[#1E293B]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap hidden sm:inline">
                FRIEND AI
              </span>
              <span className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">/</span>
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {NAV_LABELS[section][language]}
              </span>
            </div>
          </div>

          {section !== "assistant" ? (
            <button
              type="button"
              onClick={() => navigate("assistant")}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {UI_TEXT.openAssistant[language]}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("features")}
              className="px-4 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {NAV_LABELS.features[language]}
            </button>
          )}
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          {section === "overview" && (
            <OverviewView
              language={language}
              effectiveStatuses={effectiveStatuses}
              activeMemoryCount={activeMemoryCount}
              pendingTaskCount={pendingTaskCount}
              onNavigate={navigate}
              onOpenFeature={handleOpenFeature}
              onLaunchPrompt={handleLaunchPrompt}
            />
          )}

          {section === "assistant" && (
            <AssistantView
              language={language}
              messages={messages}
              setMessages={setMessages}
              memories={memories}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              onNavigate={navigate}
            />
          )}

          {section === "features" && (
            <FeaturesRegistryView
              language={language}
              selectedFeature={selectedFeature}
              onSelectFeature={setSelectedFeature}
              effectiveStatuses={effectiveStatuses}
              auditNotes={auditNotes}
              onUpdateFeatureAudit={handleUpdateFeatureAudit}
              onLaunchPrompt={handleLaunchPrompt}
            />
          )}

          {section === "platforms" && (
            <PlatformsView
              language={language}
              checklistState={checklistState}
              onToggleChecklist={handleToggleChecklist}
            />
          )}

          {section === "memory" && (
            <MemoryTasksView
              language={language}
              memories={memories}
              tasks={tasks}
              onAddMemory={handleAddMemory}
              onToggleMemoryContext={handleToggleMemoryContext}
              onDeleteMemory={handleDeleteMemory}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {section === "security" && (
            <SecurityTrustView
              language={language}
              policies={policies}
              auditLogs={auditLogs}
              onChangePolicy={handleChangePolicy}
            />
          )}
        </main>
      </div>
    </div>
  );
}
